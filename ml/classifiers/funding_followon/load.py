
from pathlib import Path

import pandas as pd
from scipy.sparse import load_npz

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = (
    PROJECT_ROOT
    / "classifier_data"
    / "preprocessed"
    / "startup_investment_classifier"
)

# Post-event columns reveal outcomes that happened after the seed round,
# so they would leak the label into the features.
# Identifier columns carry no predictive signal.
_POST_EVENT_COLUMNS: frozenset[str] = frozenset(
    {
        "round_A",
        "round_B",
        "round_C",
        "round_D",
        "round_E",
        "round_F",
        "round_G",
        "round_H",
        "venture",
        "funding_total_usd",
        "funding_rounds",
        "last_funding_at",
        "status",
        "post_ipo_equity",
        "private_equity",
        "angel",
    }
)

_IDENTIFIER_COLUMNS: frozenset[str] = frozenset({"permalink", "name"})

# Rows whose first_funding_at year is on or after this cutoff are dropped.
# The dataset was collected through 2013; a 2014 first-funding date means
# the company entered our data after the observation window closed, so it
# cannot have a reliable follow-on label.
FIRST_FUNDING_CUTOFF_YEAR: int = 2014


def funding_feature_columns(columns: list[str]) -> list[str]:
    """Return feature-safe column names, preserving input order.

    Excludes post-event columns (which leak the follow-on outcome) and
    identifier columns (permalink, name). All other columns are kept,
    including 'seed', which is a feature as well as the population filter.

    Parameters
    ----------
    columns:
        Full list of column names from the dataset.

    Returns
    -------
    List of safe feature column names in the same order as the input.
    """
    excluded = _POST_EVENT_COLUMNS | _IDENTIFIER_COLUMNS
    return [c for c in columns if c not in excluded]


def load_funding_data(csv_path: str | Path) -> tuple[pd.DataFrame, pd.Series]:
    """Load a raw funding CSV and return (features, labels).

    Population: rows with seed > 0 and first_funding_at before
    FIRST_FUNDING_CUTOFF_YEAR (see constant for rationale).

    Label: 1 if the startup raised at least one follow-on round (sum of
    round_A through round_H and venture columns is positive), else 0.

    Features: all columns that pass funding_feature_columns(), which
    excludes post-event and identifier columns.

    The file is read with latin-1 encoding to handle the source dataset's
    non-UTF-8 characters.

    Returns
    -------
    features : pd.DataFrame with post-event and identifier columns removed.
    labels   : pd.Series of int (0 or 1) aligned with features.
    """
    df = pd.read_csv(csv_path, encoding="latin-1")

    # Restrict to the seed-funded population.
    df = df[df["seed"] > 0].copy()

    # Drop rows whose first funding arrived after the observation window.
    if "first_funding_at" in df.columns:
        years = pd.to_datetime(df["first_funding_at"], errors="coerce").dt.year
        df = df[years < FIRST_FUNDING_CUTOFF_YEAR].copy()

    # Build binary follow-on label from round columns that are present.
    followon_cols = [
        c
        for c in ["round_A", "round_B", "round_C", "round_D",
                   "round_E", "round_F", "round_G", "round_H", "venture"]
        if c in df.columns
    ]
    if followon_cols:
        labels = (df[followon_cols].fillna(0).sum(axis=1) > 0).astype(int)
    else:
        labels = pd.Series(0, index=df.index, dtype=int)

    # Keep only feature-safe columns.
    safe_cols = funding_feature_columns(list(df.columns))
    features = df[safe_cols].reset_index(drop=True)
    labels = labels.reset_index(drop=True)
    return features, labels


def load_data():
    print("Loading Startup Investment data...")

    X_train = load_npz(DATA_DIR / "X_train.npz")
    X_val = load_npz(DATA_DIR / "X_val.npz")
    X_test = load_npz(DATA_DIR / "X_test.npz")

    y_train = pd.read_csv(DATA_DIR / "y_train.csv").iloc[:, -1].astype(int)
    y_val = pd.read_csv(DATA_DIR / "y_val.csv").iloc[:, -1].astype(int)
    y_test = pd.read_csv(DATA_DIR / "y_test.csv").iloc[:, -1].astype(int)

    assert X_train.shape[0] == len(y_train)
    assert X_val.shape[0] == len(y_val)
    assert X_test.shape[0] == len(y_test)

    print("\nDataset shapes:")
    print("Training:", X_train.shape)
    print("Validation:", X_val.shape)
    print("Testing:", X_test.shape)

    print("\nTraining distribution:")
    print(y_train.value_counts().sort_index())

    print("\nValidation distribution:")
    print(y_val.value_counts().sort_index())

    print("\nTesting distribution:")
    print(y_test.value_counts().sort_index())

    return {
        "X_train": X_train,
        "X_val": X_val,
        "X_test": X_test,
        "y_train": y_train,
        "y_val": y_val,
        "y_test": y_test,
    }


if __name__ == "__main__":
    load_data()
