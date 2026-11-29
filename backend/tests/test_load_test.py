import pytest

import scripts.load_test as load_test
from scripts.load_test import _percentile, run_load


def test_percentile_uses_nearest_rank():
    assert _percentile([10, 20, 30, 40], 0.95) == 40


def test_load_test_requires_authenticated_absolute_paths():
    with pytest.raises(ValueError, match="bearer token"):
        run_load(
            base_url="http://127.0.0.1:8000",
            cases=[
                {"token": "", "path": "/api/v1/matching/me"},
                {"token": "another-private-token", "path": "/api/v1/matching/me"},
            ],
            concurrency=1,
            iterations=1,
            timeout=1,
        )


def test_load_test_reports_http_statuses_without_printing_tokens(monkeypatch):
    class FakeResponse:
        status = 200

        def __enter__(self):
            return self

        def __exit__(self, *_args):
            return None

        def read(self):
            return b"{}"

    def fake_urlopen(request, timeout):
        assert request.get_header("Authorization").startswith("Bearer private-token")
        assert timeout == 2
        return FakeResponse()

    monkeypatch.setattr(load_test, "urlopen", fake_urlopen)
    result = run_load(
        base_url="http://127.0.0.1:8000",
        cases=[
            {"token": "private-token-1", "path": "/api/v1/matching/me"},
            {"token": "private-token-2", "path": "/api/v1/matching/me"},
        ],
        concurrency=2,
        iterations=2,
        timeout=2,
    )

    assert result["requests"] == 4
    assert result["successful_responses"] == 4
    assert result["failed_responses"] == 0
    assert "private-token" not in str(result)
