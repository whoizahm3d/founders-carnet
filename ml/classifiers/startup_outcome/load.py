
import numpy as np
import pandas as pd
from ml.classifiers.config import DATA_DIR

RAW_CSV = DATA_DIR / "outcome" / "big_startup_secsees_dataset.csv"

POSITIVE_STATUSES = {"acquired", "ipo"}
NEGATIVE_STATUS = "closed"


def load_startup_data(csv_path=RAW_CSV):
    """Load startup data using only features available before the outcome."""

    print("Loading raw startup dataset...")
    df = pd.read_csv(csv_path, low_memory=False)
    print(f"Raw rows: {len(df)}")

    df.columns = df.columns.str.strip()
    df["status"] = df["status"].astype(str).str.strip().str.lower()

    # Keep only startups with a known outcome.
    allowed = POSITIVE_STATUSES | {NEGATIVE_STATUS}
    df = df[df["status"].isin(allowed)].copy()
    print(f"Rows after excluding operating/other statuses: {len(df)}")

    labels = df["status"].isin(POSITIVE_STATUSES).astype(int)

    print("Class distribution:")
    print(
        labels.value_counts()
        .sort_index()
        .rename(index={0: "Closed", 1: "Acquired/IPO"})
    )

    # Parse dates before applying any founding-date filter.
    founded = pd.to_datetime(df["founded_at"], errors="coerce")
    first_funding = pd.to_datetime(
        df["first_funding_at"], errors="coerce"
    )

    # Apply the 1990–2015 filter only if at least 10,000
    # labeled rows would remain.
    date_mask = (
        founded.notna()
        & founded.dt.year.between(1990, 2015)
    )

    eligible_rows = int(date_mask.sum())
    print(f"Labeled rows within 1990–2015: {eligible_rows}")

    if eligible_rows >= 10_000:
        df = df.loc[date_mask].copy()
        labels = labels.loc[date_mask]
        founded = founded.loc[date_mask]
        first_funding = first_funding.loc[date_mask]
        print("Applied 1990–2015 founding-date filter.")
    else:
        print(
            "Skipped 1990–2015 filter: fewer than 10,000 "
            "labeled rows would remain."
        )

    founding_year = founded.dt.year.astype("float64")

    # Calculate elapsed time between founding and first funding.
    elapsed_years = (
        (first_funding - founded).dt.days / 365.25
    ).astype("float64")

    # Negative intervals indicate impossible or inconsistent dates.
    impossible = elapsed_years < 0
    print(
        f"Impossible negative date intervals: "
        f"{int(impossible.sum())}"
    )
    elapsed_years.loc[impossible] = np.nan

    # Keep only information available before the startup outcome.
    category = (
        df["category_list"]
        .fillna("")
        .astype(str)
        .str.split("|")
        .str[0]
        .str.strip()
        .replace("", np.nan)
    )

    features = pd.DataFrame(
        {
            "first_category": category,
            "country_code": df["country_code"],
            "region": df["region"],
            "founding_year": founding_year,
            "years_to_first_funding": elapsed_years,
        },
        index=df.index,
    )

    # Use np.nan consistently for missing values.
    features = features.replace("", np.nan)
    features = features.reset_index(drop=True)
    labels = labels.reset_index(drop=True)

    print(f"Final feature rows: {len(features)}")
    print(
        "Missing founding year: "
        f"{int(features['founding_year'].isna().sum())}"
    )
    print(
        "Missing years to first funding: "
        f"{int(features['years_to_first_funding'].isna().sum())}"
    )
    print(f"Feature columns: {list(features.columns)}")

    return features, labels


def load_data():
    return load_startup_data()


if __name__ == "__main__":
    load_data()
