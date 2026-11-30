
from pathlib import Path

import numpy as np
import pandas as pd
import scipy.sparse as sp

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = (
    PROJECT_ROOT
    / "classifier_data"
    / "preprocessed"
    / "startup_outcome_classifier"
)

# Columns that must not appear in model features because they either
# encode the outcome directly or are identifiers.
_STARTUP_EXCLUDED_COLUMNS: frozenset[str] = frozenset(
    {
        "status",
        "funding_total_usd",
        "funding_rounds",
        "last_funding_at",
        "closed_at",
        "exit_date",
        "name",
        "permalink",
    }
)

# Only these status values receive a binary label.
# "operating" rows are dropped entirely.
_POSITIVE_STATUSES: frozenset[str] = frozenset({"acquired", "ipo"})
_NEGATIVE_STATUS: str = "closed"


def load_startup_data(csv_path: str | Path) -> tuple[pd.DataFrame, pd.Series]:
    """Load a raw startup CSV and return (features, labels).

    Population: rows whose status is 'closed', 'acquired', or 'ipo'.
    Label: 1 for acquired/ipo, 0 for closed.
    Features: all columns except those in _STARTUP_EXCLUDED_COLUMNS
    that are present in the file, plus any that do not exist are simply
    skipped.

    Returns
    -------
    features : pd.DataFrame with post-outcome and identifier columns removed.
    labels   : pd.Series of int (0 or 1) aligned with features.
    """
    df = pd.read_csv(csv_path)

    # Drop operating rows; keep only closed/acquired/ipo.
    keep_statuses = _POSITIVE_STATUSES | {_NEGATIVE_STATUS}
    df = df[df["status"].isin(keep_statuses)].copy()

    labels = df["status"].map(
        lambda s: 1 if s in _POSITIVE_STATUSES else 0
    ).astype(int)

    # Remove excluded columns that are present.
    drop_cols = [c for c in df.columns if c in _STARTUP_EXCLUDED_COLUMNS]
    features = df.drop(columns=drop_cols)

    features = features.reset_index(drop=True)
    labels = labels.reset_index(drop=True)
    return features, labels


def load_data():

    # Load feature matrices
    X_train = sp.load_npz(DATA_DIR / "X_train.npz")
    X_val = sp.load_npz(DATA_DIR / "X_val.npz")
    X_test = sp.load_npz(DATA_DIR / "X_test.npz")

    # Load target labels
    y_train = pd.read_csv(DATA_DIR / "y_train.csv").iloc[:, -1].to_numpy()
    y_val = pd.read_csv(DATA_DIR / "y_val.csv").iloc[:, -1].to_numpy()
    y_test = pd.read_csv(DATA_DIR / "y_test.csv").iloc[:, -1].to_numpy()

    # Convert labels to integers
    y_train = np.asarray(y_train, dtype=int)
    y_val = np.asarray(y_val, dtype=int)
    y_test = np.asarray(y_test, dtype=int)

    # Basic validation
    assert X_train.shape[0] == len(y_train), "Training data mismatch"
    assert X_val.shape[0] == len(y_val), "Validation data mismatch"
    assert X_test.shape[0] == len(y_test), "Test data mismatch"

    return {
        "X_train": X_train,
        "X_val": X_val,
        "X_test": X_test,
        "y_train": y_train,
        "y_val": y_val,
        "y_test": y_test,
    }


if __name__ == "__main__":

    data = load_data()

    for key, value in data.items():
        print(f"{key}: {value.shape}")

    print("\nTraining class distribution:")
    print(pd.Series(data["y_train"]).value_counts().sort_index())

    print("\nValidation class distribution:")
    print(pd.Series(data["y_val"]).value_counts().sort_index())

    print("\nTest class distribution:")
    print(pd.Series(data["y_test"]).value_counts().sort_index())
