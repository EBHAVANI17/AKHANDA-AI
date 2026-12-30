"""Writes the additive list that the web page /additives shows, from app/data/additives.json.

python scripts/export_additives.py
"""

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "backend/app/data/additives.json"
TARGET = ROOT / "frontend/src/data/additives.json"


def build() -> list[dict[str, Any]]:
    additives = json.loads(SOURCE.read_text(encoding="utf-8"))["additives"]
    return [{"id": number, **additives[number]} for number in sorted(additives, key=lambda n: (int("".join(c for c in n if c.isdigit()) or 0), n))]


if __name__ == "__main__":
    TARGET.write_text(json.dumps(build(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
