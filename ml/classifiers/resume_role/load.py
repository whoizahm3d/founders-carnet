
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import scipy.sparse as sp

PROJECT_ROOT = Path(__file__).resolve().parents[3]

DATA_DIR = (
    PROJECT_ROOT
    / "classifier_data"
    / "preprocessed"
    / "resume_classifier"
)

# Map raw CSV category names to the 6 canonical tech labels.
# Order: Java first, then Web, then the remaining four.
SOURCE_CATEGORY_MAP: dict[str, str] = {
    "Java Developers/Architects Resumes": "Java Developers",
    "Web Developer Resumes": "Web Developer",
    "SQL Developer Resumes": "SQL Developers",
    "Network Admin and Systems Administrator Resumes": "Network and Systems Administrators",
    "Datawarehousing, ETL, Informatica Resumes": "Datawarehousing/ETL",
    "Business-Intelligence Resumes": "Business Intelligence",
}

# Canonical label order for the 6 tech categories.
TECH_CATEGORIES: tuple[str, ...] = (
    "Java Developers",
    "Web Developer",
    "SQL Developers",
    "Network and Systems Administrators",
    "Datawarehousing/ETL",
    "Business Intelligence",
)


def load_resume_data(csv_path: str | Path) -> tuple[pd.Series, pd.Series]:
    """Load raw resume CSV and return (features, labels).

    Steps applied before returning:
    1. Keep only rows whose category column maps to a known tech label.
    2. Drop texts that appear in more than one category entirely.
    3. Drop duplicate texts (keep first occurrence).

    Returns
    -------
    features : pd.Series named "Text", dtype str, 1-D, unique values.
    labels   : pd.Series of tech label strings aligned with features.
    """
    df = pd.read_csv(csv_path)

    # Keep only rows from known source categories.
    df = df[df["category"].isin(SOURCE_CATEGORY_MAP)].copy()
    df["label"] = df["category"].map(SOURCE_CATEGORY_MAP)

    # Drop texts that appear across more than one category entirely.
    category_counts = df.groupby("Text")["label"].nunique()
    cross_category = category_counts[category_counts > 1].index
    df = df[~df["Text"].isin(cross_category)]

    # Drop duplicate Text rows within the remaining data.
    df = df.drop_duplicates(subset=["Text"], keep="first")

    df = df.reset_index(drop=True)
    features = df["Text"].astype(str)
    features.name = "Text"
    labels = df["label"].reset_index(drop=True)
    return features, labels


def load_data():
    """Load preprocessed resume classification data."""

    # Load TF-IDF feature matrices
    X_train = sp.load_npz(DATA_DIR / "X_train_tfidf.npz")
    X_val = sp.load_npz(DATA_DIR / "X_val_tfidf.npz")
    X_test = sp.load_npz(DATA_DIR / "X_test_tfidf.npz")

    # Load labels
    splits = joblib.load(DATA_DIR / "data_splits.pkl")

    y_train = np.asarray(splits["y_train"])
    y_val = np.asarray(splits["y_val"])
    y_test = np.asarray(splits["y_test"])

    # Load label encoder
    label_encoder = joblib.load(
        DATA_DIR / "label_encoder.pkl"
    )

    return {
        "X_train": X_train,
        "X_val": X_val,
        "X_test": X_test,
        "y_train": y_train,
        "y_val": y_val,
        "y_test": y_test,
        "label_encoder": label_encoder,
    }
