from app.services.matching import (
    cache_candidate_embedding,
    clear_matching_embedding_caches,
    encode_text_cached,
)


def test_encoder_reuses_same_text_embedding():
    class CountingEncoder:
        model_name = "test-model"

        def __init__(self):
            self.calls = 0

        def encode(self, texts):
            self.calls += 1
            return ((0.5, 0.5),)

    encoder = CountingEncoder()
    clear_matching_embedding_caches()
    try:
        assert encode_text_cached(encoder, "startup profile") == (0.5, 0.5)
        assert encode_text_cached(encoder, "startup profile") == (0.5, 0.5)
        assert encoder.calls == 1
    finally:
        clear_matching_embedding_caches()


def test_candidate_vector_cache_is_versioned_and_copies_values():
    clear_matching_embedding_caches()
    try:
        first = cache_candidate_embedding(4, "hash-a", "model-a", [0.1, 0.9])
        same_version = cache_candidate_embedding(4, "hash-a", "model-a", [0.8, 0.2])
        changed_profile = cache_candidate_embedding(4, "hash-b", "model-a", [0.7, 0.3])
        changed_model = cache_candidate_embedding(4, "hash-a", "model-b", [0.4, 0.6])

        assert first == (0.1, 0.9)
        assert same_version == first
        assert changed_profile == (0.7, 0.3)
        assert changed_model == (0.4, 0.6)
    finally:
        clear_matching_embedding_caches()
