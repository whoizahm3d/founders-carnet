
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, SGDClassifier
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import LinearSVC


def make_pipeline(features, classifier):
    numeric = features.select_dtypes(include="number").columns.tolist()
    categorical = [
        column for column in features.columns
        if column not in numeric
    ]

    transformers = []

    if numeric:
        transformers.append((
            "numeric",
            Pipeline([
                ("imputer", SimpleImputer(strategy="median")),
                ("scaler", StandardScaler()),
            ]),
            numeric,
        ))

    if categorical:
        transformers.append((
            "categorical",
            Pipeline([
                ("imputer", SimpleImputer(strategy="most_frequent")),
                ("encoder", OneHotEncoder(handle_unknown="ignore")),
            ]),
            categorical,
        ))

    preprocessing = ColumnTransformer(transformers)

    return Pipeline([
        ("preprocessing", preprocessing),
        ("classifier", classifier),
    ])


def build_models(features, seed=42):
    return {
        "logistic_regression": make_pipeline(
            features,
            LogisticRegression(
                class_weight="balanced",
                max_iter=3000,
                random_state=seed,
            ),
        ),
        "linear_svm": make_pipeline(
            features,
            LinearSVC(
                class_weight="balanced",
                max_iter=3000,
                random_state=seed,
            ),
        ),
        "sgd_classifier": make_pipeline(
            features,
            SGDClassifier(
                loss="log_loss",
                class_weight="balanced",
                max_iter=2000,
                random_state=seed,
            ),
        ),
    }
