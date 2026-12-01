
from pathlib import Path

import numpy as np
import pandas as pd
from ml.classifiers.config import DATA_DIR

RAW_CSV = DATA_DIR / "funding" / "investments_VC.csv"

FIRST_FUNDING_CUTOFF_YEAR = 2013

FEATURE_COLUMNS = [
    "seed_amount",
    "market",
    "first_category",
    "country_code",
    "state_code",
    "founding_year",
    "years_to_first_funding",
]


def funding_feature_columns(columns):
    """Return only approved early-stage funding features."""
    allowed = {"market", "country_code", "seed"}
    return [column for column in columns if column in allowed]


def _numeric(series: pd.Series) -> pd.Series:
    return pd.to_numeric(
        series.astype(str).str.replace(",", "", regex=False),
        errors="coerce",
    )


def load_funding_data(
    csv_path: str | Path = RAW_CSV,
) -> tuple[pd.DataFrame, pd.Series]:
    """Load seed-funded startups and predict whether they raised round A."""

    print("Loading raw funding dataset...")
    df = pd.read_csv(csv_path, encoding="latin-1", low_memory=False)
    df.columns = df.columns.str.strip()
    print(f"Raw rows: {len(df)}")


    if "funding_total_usd" in df.columns:
        missing_count = int(df["funding_total_usd"].isna().sum())
        missing_pct = (
            missing_count / len(df) * 100 if len(df) else 0.0
        )
        print(
            "funding_total_usd missing: "
            f"{missing_count} ({missing_pct:.2f}%)"
        )
        print(
            "Missing funding_total_usd rule: retain eligible rows; "
            "exclude this column from model features."
        )

    # Seed-funded population.
    df["seed_num"] = _numeric(df["seed"])
    df = df[df["seed_num"] > 0].copy()
    print(f"Rows with seed funding > 0: {len(df)}")

    # Parse funding dates and enforce the observation cutoff.
    df["founded_date"] = pd.to_datetime(
        df["founded_at"], errors="coerce"
    )
    df["first_date"] = pd.to_datetime(
        df["first_funding_at"], errors="coerce"
    )

    df = df[df["first_date"].notna()].copy()
    df = df[
        df["first_date"].dt.year <= FIRST_FUNDING_CUTOFF_YEAR
    ].copy()

    print(f"Rows first funded by {FIRST_FUNDING_CUTOFF_YEAR}: {len(df)}")

    # Exclude known impossible date intervals. Missing founding dates remain.
    negative = (
        df["founded_date"].notna()
        & (df["first_date"] < df["founded_date"])
    )

    print(f"Impossible negative date intervals: {int(negative.sum())}")

    df = df[~negative].copy()
    print(f"Rows after date validation: {len(df)}")

    # Round A is the only positive-label event.
    round_a = _numeric(df["round_A"]).fillna(0)
    labels = (round_a > 0).astype(int)

    # Build only the approved early-stage features.
    category = (
        df["category_list"]
        .fillna("")
        .astype(str)
        .str.replace(r"^\s*\|+", "", regex=True)
        .str.split("|")
        .str[0]
        .str.strip()
        .replace("", np.nan)
        )

    founding_year = df["founded_date"].dt.year

    elapsed = (
        df["first_date"] - df["founded_date"]
    ).dt.days / 365.25

    features = pd.DataFrame({
        "seed_amount": df["seed_num"],
        "market": df["market"],
        "first_category": category,
        "country_code": df["country_code"],
        "state_code": df["state_code"],
        "founding_year": founding_year,
        "years_to_first_funding": elapsed,
    })

    # Use np.nan consistently for missing values.
    features = features.replace("", np.nan)
    features = features.reset_index(drop=True)
    labels = labels.reset_index(drop=True)

    print(f"Final feature rows: {len(features)}")
    print("Class distribution:")
    print(
        labels.value_counts()
        .sort_index()
        .rename(index={0: "No round A", 1: "Raised round A"})
    )
    print("Feature columns:", list(features.columns))

    return features, labels


def load_data():
    return load_funding_data()


if __name__ == "__main__":
    load_data()
