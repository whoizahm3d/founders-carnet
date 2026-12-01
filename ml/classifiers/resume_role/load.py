
from pathlib import Path

import pandas as pd
from ml.classifiers.config import DATA_DIR

RAW_CSV = DATA_DIR / "resume" / "Resume dataset.csv"

SOURCE_CATEGORY_MAP = {
    "Java Developers/Architects Resumes": "Java Developers",
    "Web Developer Resumes": "Web Developer",
    "SQL Developers Resumes": "SQL Developers",
    "Network and Systems Administrators Resumes":
        "Network and Systems Administrators",
    "Datawarehousing, ETL, Informatica Resumes": "Datawarehousing/ETL",
    "Business Intelligence, Business Object Resumes":
        "Business Intelligence",
}

TECH_CATEGORIES = (
    "Java Developers",
    "Web Developer",
    "SQL Developers",
    "Network and Systems Administrators",
    "Datawarehousing/ETL",
    "Business Intelligence",
)


def load_resume_data(
    csv_path: str | Path = RAW_CSV,
) -> tuple[pd.Series, pd.Series]:
    """Load and clean the six technical resume categories."""

    print("Loading raw resume dataset...")
    df = pd.read_csv(csv_path, low_memory=False)
    print(f"Raw rows: {len(df)}")

    df = df[df["category"].isin(SOURCE_CATEGORY_MAP)].copy()
    print(f"Rows in six technical categories: {len(df)}")

    df["label"] = df["category"].map(SOURCE_CATEGORY_MAP)
    df["Text"] = df["Text"].fillna("").astype(str).str.strip()
    df = df[df["Text"] != ""].copy()
    print(f"Rows with non-empty text: {len(df)}")

    # Remove text appearing under more than one category.
    category_counts = df.groupby("Text")["label"].nunique()
    conflicting_texts = category_counts[category_counts > 1].index
    print(f"Cross-category conflicting texts: {len(conflicting_texts)}")
    df = df[~df["Text"].isin(conflicting_texts)].copy()
    print(f"Rows after conflict removal: {len(df)}")

    before = len(df)
    df = df.drop_duplicates(subset="Text", keep="first").copy()
    print(f"Duplicate texts removed: {before - len(df)}")
    print(f"Final resume rows: {len(df)}")

    print("\nClass distribution:")
    print(df["label"].value_counts().reindex(TECH_CATEGORIES, fill_value=0))

    features = df["Text"].reset_index(drop=True)
    features.name = "Text"
    labels = df["label"].reset_index(drop=True)

    return features, labels


def load_data():
    return load_resume_data()


if __name__ == "__main__":
    load_data()
