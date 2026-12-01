
import json
from collections.abc import Callable, Mapping
from pathlib import Path

import numpy as np
import pandas as pd
from ml.classifiers.common.report import write_results
from sklearn.dummy import DummyClassifier
from sklearn.metrics import (
    classification_report,
    confusion_matrix,
    f1_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_score

DataLoader = Callable[[], tuple[object, pd.Series]]
ModelFactory = Callable[[object, int], object]

ARTIFACTS_DIR = Path("ml/classifiers/artifacts")


def prepare_model_input(features):
    """Return resume text as a Series; preserve tabular DataFrames."""
    if isinstance(features, pd.DataFrame):
        if list(features.columns) == ["Text"]:
            return features["Text"].fillna("").astype(str)
        return features.copy()
    if isinstance(features, pd.Series):
        return features.fillna("").astype(str)
    return features


def print_comparison_table(comparisons):
    print(f"\n{'Model':<25} {'CV macro F1':>22} {'Test macro F1':>22}")
    print("-" * 75)

    for name, scores in comparisons.items():
        cv = np.asarray(scores["cv"], dtype=float)
        test = np.asarray(scores["test"], dtype=float)

        cv_std = cv.std(ddof=1) if len(cv) > 1 else 0.0
        test_std = test.std(ddof=1) if len(test) > 1 else 0.0

        print(
            f"{name:<25} "
            f"{cv.mean():.4f} +/- {cv_std:.4f}".rjust(22)
            + " "
            + f"{test.mean():.4f} +/- {test_std:.4f}".rjust(22)
        )


def _take_rows(data, indices):
    if hasattr(data, "iloc"):
        return data.iloc[indices]
    return data[indices]


def _make_split(features, labels, seed, split_strategy):
    """Return train/test row indices for a reproducible split."""

    if split_strategy == "stratified":
        from sklearn.model_selection import train_test_split

        train_idx, test_idx = train_test_split(
            np.arange(len(labels)),
            test_size=0.20,
            random_state=seed,
            stratify=labels,
        )
        return train_idx, test_idx

    if split_strategy == "founding_date":
        if not isinstance(features, pd.DataFrame):
            raise TypeError("Founding-date split requires a DataFrame.")

        years = pd.to_numeric(
            features["founding_year"], errors="coerce"
        ).to_numpy()

        known_idx = np.flatnonzero(np.isfinite(years))
        missing_idx = np.flatnonzero(~np.isfinite(years))

        if len(known_idx) < 10:
            raise ValueError("Not enough known founding years for date split.")

        ordered_idx = known_idx[np.argsort(years[known_idx])]
        split_position = int(len(ordered_idx) * 0.80)
        split_position = min(max(split_position, 1), len(ordered_idx) - 1)

        cutoff_year = years[ordered_idx[split_position]]

        train_idx = np.concatenate([
            missing_idx,
            known_idx[years[known_idx] < cutoff_year],
        ])
        test_idx = known_idx[years[known_idx] >= cutoff_year]

        print(f"Chronological test cutoff year: {cutoff_year:.0f}")
        print(
            "Rows with missing founding year assigned to training:",
            len(missing_idx),
        )

        if len(train_idx) == 0 or len(test_idx) == 0:
            raise ValueError("Chronological split produced an empty partition.")

        return train_idx, test_idx

    raise ValueError(f"Unknown split strategy: {split_strategy}")


def _save_split(name, seed, train_idx, test_idx):
    split_dir = ARTIFACTS_DIR / name / "splits"
    split_dir.mkdir(parents=True, exist_ok=True)

    path = split_dir / f"seed_{seed}.npz"
    np.savez_compressed(
        path,
        train_indices=train_idx,
        test_indices=test_idx,
        seed=np.asarray(seed),
    )
    print(f"Split saved: {path}")


def _save_evaluation(name, model_name, seed, y_true, predictions, labels):
    report_dir = ARTIFACTS_DIR / name / "evaluation"
    report_dir.mkdir(parents=True, exist_ok=True)

    report = classification_report(
        y_true,
        predictions,
        labels=labels,
        output_dict=True,
        zero_division=0,
    )

    matrix = confusion_matrix(y_true, predictions, labels=labels)

    result = {
        "classifier": name,
        "model": model_name,
        "seed": int(seed),
        "labels": [str(label) for label in labels],
        "macro_f1": float(
            f1_score(y_true, predictions, average="macro", zero_division=0)
        ),
        "classification_report": report,
        "confusion_matrix": matrix.tolist(),
        "normalized_confusion_matrix": (
            matrix / np.maximum(matrix.sum(axis=1, keepdims=True), 1)
        ).tolist(),
    }

    path = report_dir / f"{model_name}_seed_{seed}.json"
    with path.open("w", encoding="utf-8") as file:
        json.dump(result, file, indent=2)

    print(f"Evaluation saved: {path}")


def run_seeded_training(
    name: str,
    load_data: DataLoader,
    model_factories,
    *,
    seed_count: int = 5,
    cv_folds: int = 5,
    split_strategy: str = "stratified",
) -> Path:
    if not 3 <= seed_count <= 5:
        raise ValueError("seed_count must be between 3 and 5")
    if cv_folds < 2:
        raise ValueError("cv_folds must be at least 2")

    if callable(model_factories):
        factories = {"model": model_factories}
    elif isinstance(model_factories, Mapping) and model_factories:
        factories = dict(model_factories)
    else:
        raise ValueError("At least one model factory is required")

    features, labels = load_data()
    features = prepare_model_input(features)
    labels = np.asarray(labels)

    if len(features) != len(labels):
        raise ValueError("Feature and label row counts do not match")

    classes = np.unique(labels)
    if len(classes) < 2:
        raise ValueError("At least two classes are required")

    seeds = list(range(42, 42 + seed_count))
    comparisons = {
        "Dummy": {"cv": [], "test": []},
        **{model_name: {"cv": [], "test": []} for model_name in factories},
    }

    print(f"\nDataset: {name}")
    print(f"Rows: {len(labels)}")
    print("Class distribution:")
    print(pd.Series(labels).value_counts().sort_index().to_string())

    for seed in seeds:
        print(f"\nSeed {seed}")

        train_idx, test_idx = _make_split(
            features, labels, seed, split_strategy
        )
        _save_split(name, seed, train_idx, test_idx)

        x_train = _take_rows(features, train_idx)
        x_test = _take_rows(features, test_idx)
        y_train = labels[train_idx]
        y_test = labels[test_idx]

        train_classes, train_counts = np.unique(y_train, return_counts=True)
        if len(train_classes) < 2 or train_counts.min() < cv_folds:
            raise ValueError(
                f"Seed {seed}: training data needs at least "
                f"{cv_folds} examples per class for CV."
            )

        splitter = StratifiedKFold(
            n_splits=cv_folds, shuffle=True, random_state=seed
        )

        dummy = DummyClassifier(strategy="most_frequent")
        dummy_cv = cross_val_score(
            dummy,
            x_train,
            y_train,
            cv=splitter,
            scoring="f1_macro",
            error_score="raise",
        )
        dummy.fit(x_train, y_train)
        dummy_predictions = dummy.predict(x_test)

        dummy_test = f1_score(
            y_test,
            dummy_predictions,
            average="macro",
            zero_division=0,
        )

        comparisons["Dummy"]["cv"].append(float(dummy_cv.mean()))
        comparisons["Dummy"]["test"].append(float(dummy_test))

        _save_evaluation(
            name, "Dummy", seed, y_test, dummy_predictions, classes
        )

        for model_name, factory in factories.items():
            print(f"Evaluating {model_name}...")

            model = factory(x_train, seed)
            cv_values = cross_val_score(
                model,
                x_train,
                y_train,
                cv=splitter,
                scoring="f1_macro",
                error_score="raise",
            )

            model.fit(x_train, y_train)
            predictions = model.predict(x_test)

            test_value = f1_score(
                y_test,
                predictions,
                average="macro",
                zero_division=0,
            )

            comparisons[model_name]["cv"].append(float(cv_values.mean()))
            comparisons[model_name]["test"].append(float(test_value))

            _save_evaluation(
                name, model_name, seed, y_test, predictions, classes
            )

            print(f"  Test macro-F1: {test_value:.4f}")

    print_comparison_table(comparisons)

    primary_model = max(
        factories,
        key=lambda model_name: np.mean(comparisons[model_name]["cv"]),
    )

    print(f"\nSelected model based on CV macro-F1: {primary_model}")

    result_path = write_results(
        name,
        seeds,
        comparisons["Dummy"]["test"],
        comparisons[primary_model]["test"],
        selected_model=primary_model,
        comparison_scores=comparisons,
    )

    print(f"\nResults saved: {result_path}")
    return result_path
