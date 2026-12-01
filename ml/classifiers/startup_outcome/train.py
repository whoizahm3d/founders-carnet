
import argparse

from ml.classifiers.common.training import run_seeded_training
from ml.classifiers.startup_outcome.features import build_models
from ml.classifiers.startup_outcome.load import load_data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--seeds", type=int, default=5, choices=range(3, 6)
    )
    args = parser.parse_args()

    features, _ = load_data()

    factories = {
        name: lambda x, seed, model_name=name: build_models(x, seed)[model_name]
        for name in build_models(features)
    }

    run_seeded_training(
        "startup_outcome",
        load_data,
        factories,
        seed_count=args.seeds,
        cv_folds=5,
        split_strategy="founding_date",
    )


if __name__ == "__main__":
    main()
