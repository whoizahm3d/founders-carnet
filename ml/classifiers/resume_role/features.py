
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
from sklearn.svm import LinearSVC


def make_model_pipeline(n_documents: int) -> Pipeline:
    """Return a TF-IDF + LogisticRegression Pipeline for resume text.

    Parameters
    ----------
    n_documents:
        Number of training documents. Must be at least 2 so that
        TfidfVectorizer can compute meaningful IDF weights and
        stratified cross-validation has enough examples per class.

    Raises
    ------
    ValueError
        If n_documents < 2.
    """
    if n_documents < 2:
        raise ValueError(
            "make_model_pipeline requires at least 2 training documents"
        )
    return Pipeline(
        [
            ("tfidf", TfidfVectorizer()),
            ("classifier", LogisticRegression(max_iter=2000, class_weight="balanced")),
        ]
    )


def build_models():
    """Create models for resume classification."""

    models = {
        "logistic_regression": LogisticRegression(
            max_iter=2000,
            class_weight="balanced",
            random_state=42,
        ),
        "linear_svm": LinearSVC(
            class_weight="balanced",
            random_state=42,
            max_iter=5000,
        ),
        "multinomial_nb": MultinomialNB(alpha=0.5),
    }

    return models
