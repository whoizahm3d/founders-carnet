from types import SimpleNamespace

from app.services import feature_ai


def test_gateway_receives_configured_fallback_model(monkeypatch, tmp_path):
    settings = SimpleNamespace(
        gemini_api_key=SimpleNamespace(get_secret_value=lambda: "test-key"),
        gemini_models=["primary-model", "fallback-model"],
        gemini_request_timeout_ms=60_000,
        llm_cache_dir=tmp_path,
    )
    captured = {}

    def fake_gateway(**kwargs):
        captured.update(kwargs)
        return kwargs

    monkeypatch.setattr(feature_ai, "get_settings", lambda: settings)
    monkeypatch.setattr(feature_ai, "GeminiGateway", fake_gateway)
    feature_ai.get_gateway.cache_clear()

    try:
        feature_ai.get_gateway()
    finally:
        feature_ai.get_gateway.cache_clear()

    assert captured["models"] == ["primary-model", "fallback-model"]
