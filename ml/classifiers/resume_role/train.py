
import argparse

from ml.classifiers.common.training import run_seeded_training
from ml.classifiers.resume_role.features import build_models
from ml.classifiers.resume_role.load import load_data


def main():
    parser = argparse.ArgumentParser(
        description="Train and evaluate resume role classifiers."
    )
    parser.add_argument(
        "--seeds",
        type=int,
        default=5,
        choices=range(3, 6),
        help="Number of random seeds to evaluate (3 to 5).",
    )
    args = parser.parse_args()

    factories = {
        name: (
            lambda x, seed, model_name=name:
            build_models(x, seed)[model_name]
        )
        for name in build_models()
    }

    run_seeded_training(
        "resume_role",
        load_data,
        factories,
        seed_count=args.seeds,
        cv_folds=5,
    )


if __name__ == "__main__":
    main()
