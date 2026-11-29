import asyncio
import os
from types import SimpleNamespace

from app.services import feature_ai


def test_model_cache_detection_requires_config_and_weights(tmp_path, monkeypatch):
    monkeypatch.setattr(feature_ai, "_RAG_MODEL_CACHE", tmp_path)
    snapshot = (
        tmp_path
        / "models--intfloat--multilingual-e5-base"
        / "snapshots"
        / "test-revision"
    )
    snapshot.mkdir(parents=True)
    (snapshot / "config.json").write_text("{}", encoding="utf-8")

    assert not feature_ai._model_is_cached("intfloat/multilingual-e5-base")

    (snapshot / "model.safetensors").write_bytes(b"cached-weight")
    assert feature_ai._model_is_cached("intfloat/multilingual-e5-base")


def test_get_encoder_sets_hf_offline_only_for_cached_model(monkeypatch):
    created = []

    class FakeEncoder:
        def __init__(self, model_name):
            created.append(model_name)

    monkeypatch.setattr(
        feature_ai, "get_settings", lambda: SimpleNamespace(embedding_model_name="test/model")
    )
    monkeypatch.setattr(feature_ai, "SentenceTransformerEncoder", FakeEncoder)
    monkeypatch.setattr(feature_ai, "_model_is_cached", lambda _: True)
    monkeypatch.delenv("HF_HUB_OFFLINE", raising=False)
    feature_ai.get_encoder.cache_clear()
    try:
        first = feature_ai.get_encoder()
        second = feature_ai.get_encoder()
        assert first is second
        assert created == ["test/model"]
        assert os.environ["HF_HUB_OFFLINE"] == "1"
    finally:
        feature_ai.get_encoder.cache_clear()


def test_warm_feature_encoder_loads_the_shared_encoder_once(monkeypatch):
    class FakeEncoder:
        def __init__(self):
            self.inputs = []

        def encode(self, texts):
            self.inputs.extend(texts)
            return ((1.0, 0.0),)

    encoder = FakeEncoder()
    monkeypatch.setattr(feature_ai, "get_encoder", lambda: encoder)

    assert feature_ai.warm_feature_encoder() is encoder
    assert encoder.inputs == ["Founders Carnet startup matching warmup"]


def test_fastapi_lifespan_configures_rate_limits_and_warms_encoder(monkeypatch):
    from app import main

    events = []
    encoder = object()
    monkeypatch.setattr(
        main, "configure_rate_limiter_storage", lambda: events.append("limiter")
    )
    monkeypatch.setattr(
        main,
        "warm_feature_encoder",
        lambda: events.append("encoder") or encoder,
    )
    monkeypatch.setattr(main, "close_compliance_answer_service", lambda: None)
    monkeypatch.setattr(main, "clear_matching_embedding_caches", lambda: None)
    monkeypatch.setattr(main, "clear_feature_clients", lambda: None)

    async def run_lifespan():
        async with main.lifespan(main.app):
            assert main.app.state.embedding_encoder is encoder
            assert events == ["limiter", "encoder"]

    asyncio.run(run_lifespan())
