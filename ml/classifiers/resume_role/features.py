
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC


def make_model_pipeline(n_documents=2, seed=42):
    if n_documents < 2:
        raise ValueError("at least 2 training documents are required")

    return Pipeline([
        ("tfidf", TfidfVectorizer(max_features=30000)),
        ("classifier", LogisticRegression(
            class_weight="balanced",
            max_iter=3000,
            random_state=seed,
        )),
    ])


def build_models(features=None, seed=42):
    return {
        "logistic_regression": make_model_pipeline(seed=seed),
        "linear_svm": Pipeline([
            ("tfidf", TfidfVectorizer(max_features=30000)),
            ("classifier", LinearSVC(
                class_weight="balanced",
                max_iter=5000,
                random_state=seed,
            )),
        ]),
    }
