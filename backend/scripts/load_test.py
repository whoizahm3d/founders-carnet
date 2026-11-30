"""Measure a local backend route with concurrent authenticated virtual clients.

The JSON case file must contain a list of objects with ``token`` and ``path``.
Each case represents a client identity. Keep the file outside version control.
"""

from __future__ import annotations

import argparse
import json
import math
import statistics
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


def _percentile(values: list[float], percentile: float) -> float:
    ordered = sorted(values)
    return ordered[max(0, math.ceil(percentile * len(ordered)) - 1)]


def _request(base_url: str, case: dict[str, str], timeout: float) -> tuple[float, int]:
    request = Request(
        base_url.rstrip("/") + case["path"],
        headers={"Authorization": f"Bearer {case['token']}"},
        method="GET",
    )
    started = time.perf_counter()
    try:
        with urlopen(request, timeout=timeout) as response:
            response.read()
            return (time.perf_counter() - started) * 1000, response.status
    except HTTPError as exc:
        exc.read()
        return (time.perf_counter() - started) * 1000, exc.code
    except (URLError, TimeoutError, OSError):
        return (time.perf_counter() - started) * 1000, 0


def run_load(
    *,
    base_url: str,
    cases: list[dict[str, str]],
    concurrency: int,
    iterations: int,
    timeout: float,
) -> dict[str, object]:
    if not cases or any(
        not item.get("token") or not item.get("path", "").startswith("/")
        for item in cases
    ):
        raise ValueError("Each case needs a bearer token and an absolute API path")
    if concurrency < 1 or iterations < 1 or timeout <= 0:
        raise ValueError("Concurrency, iterations, and timeout must be positive")
    distinct_tokens = {item["token"] for item in cases}
    if len(cases) < concurrency or len(distinct_tokens) < concurrency:
        raise ValueError(
            "Provide one distinct bearer token per concurrent virtual user"
        )

    requests = [cases[index % len(cases)] for index in range(concurrency * iterations)]
    started = time.perf_counter()
    latencies: list[float] = []
    statuses: list[int] = []
    with ThreadPoolExecutor(max_workers=concurrency) as executor:
        futures = [executor.submit(_request, base_url, case, timeout) for case in requests]
        for future in as_completed(futures):
            latency, status = future.result()
            latencies.append(latency)
            statuses.append(status)
    elapsed = time.perf_counter() - started
    successful = sum(200 <= status < 300 for status in statuses)
    return {
        "base_url": base_url,
        "concurrency": concurrency,
        "distinct_cases": len(cases),
        "requests": len(requests),
        "successful_responses": successful,
        "failed_responses": len(statuses) - successful,
        "elapsed_seconds": round(elapsed, 3),
        "requests_per_second": round(len(statuses) / elapsed, 2),
        "latency_ms": {
            "median": round(statistics.median(latencies), 2),
            "p95": round(_percentile(latencies, 0.95), 2),
            "p99": round(_percentile(latencies, 0.99), 2),
            "max": round(max(latencies), 2),
        },
        "http_status_counts": {
            str(status): statuses.count(status) for status in sorted(set(statuses))
        },
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--base-url",
        required=True,
        help="Local API origin, for example http://127.0.0.1:8000",
    )
    parser.add_argument(
        "--cases",
        required=True,
        type=Path,
        help="Private JSON file with token and path entries",
    )
    parser.add_argument("--concurrency", type=int, default=50)
    parser.add_argument(
        "--iterations", type=int, default=1, help="Requests per concurrent client"
    )
    parser.add_argument("--timeout", type=float, default=30)
    parser.add_argument(
        "--output", type=Path, help="Optional JSON result path outside the repository"
    )
    args = parser.parse_args()

    cases = json.loads(args.cases.read_text(encoding="utf-8"))
    if not isinstance(cases, list):
        raise SystemExit("The cases file must contain a JSON array")
    result = run_load(
        base_url=args.base_url,
        cases=cases,
        concurrency=args.concurrency,
        iterations=args.iterations,
        timeout=args.timeout,
    )
    output = json.dumps(result, indent=2)
    print(output)
    if args.output is not None:
        args.output.write_text(output + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
