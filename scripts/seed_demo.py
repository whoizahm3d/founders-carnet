#!/usr/bin/env python3
"""Seed fictional dashboard data for local demonstrations."""

import argparse
import os
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1] / "backend"
sys.path.insert(0, str(BACKEND))

from app.database import SessionLocal  # noqa: E402
from app.demo_seed import seed_demo  # noqa: E402
from app.services.feature_ai import get_encoder  # noqa: E402


def main() -> int:
    password = os.environ.get("DEMO_SEED_PASSWORD")
    if not password:
        print("DEMO_SEED_PASSWORD is required.", file=sys.stderr)
        return 2
    if len(password) < 12:
        print("DEMO_SEED_PASSWORD must contain at least 12 characters.", file=sys.stderr)
        return 2
    parser = argparse.ArgumentParser(description="Seed fictional demo accounts and dashboard data")
    parser.parse_args()
    with SessionLocal() as session:
        seed_demo(session, password, encoder=get_encoder())
    print("Demo data is ready.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
