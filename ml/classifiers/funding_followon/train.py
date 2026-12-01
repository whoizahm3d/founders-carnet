
import argparse

from ml.classifiers.common.training import run_seeded_training
from ml.classifiers.funding_followon.features import get_models
from ml.classifiers.funding_followon.load import load_data


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--seeds", type=int, default=5, choices=range(3, 6))
    args = parser.parse_args()

    features, _ = load_data()

    factories = {
        name: lambda x, seed, model_name=name: get_models(x, seed)[model_name]
        for name in get_models(features)
    }

    run_seeded_training(
        "funding_followon",
        load_data,
        factories,
        seed_count=args.seeds,
        cv_folds=5,
    )


if __name__ == "__main__":
    main()
