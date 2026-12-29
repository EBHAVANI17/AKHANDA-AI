"""Machine-translates the app's screen text (frontend/src/i18n/en-IN.json) into every other language.

    python scripts/translate_ui.py            only missing or changed strings
    python scripts/translate_ui.py hi-IN ta-IN    redo these languages completely

The results are NOT reviewed by native speakers. Hand corrections are kept until the English text changes.
"""

import asyncio
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings
from app.services.languages import LANGUAGES, translate_many

I18N = Path(__file__).resolve().parents[2] / "frontend" / "src" / "i18n"
SOURCES = I18N / "translated-from.json"  # per language: which English text each translation was made from


def digest(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def load(path: Path) -> dict[str, str]:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def save(path: Path, data: dict) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


async def main(redo: list[str]) -> int:
    settings.database_url = ""  # no cache: this must not write to the live database
    english = load(I18N / "en-IN.json")
    sources = load(SOURCES)
    failed = 0
    for code in [c for c in LANGUAGES if c != "en-IN" and (not redo or c in redo)]:
        path = I18N / f"{code}.json"
        old = {} if code in redo else load(path)
        seen = {} if code in redo else sources.get(code, {})
        stale = [k for k, text in english.items() if k not in old or seen.get(k) != digest(text)]
        done = await translate_many([english[k] for k in stale], code) if stale else []
        fresh = {k: v for k, v in zip(stale, done, strict=True) if v}
        failed += len(stale) - len(fresh)
        save(path, {k: fresh.get(k) or old[k] for k in english if k in fresh or k in old})
        sources[code] = {k: digest(english[k]) for k in english if k in fresh or (k in old and k not in stale)}
        save(SOURCES, sources)
        print(f"{code}: {len(fresh)} translated, {len(stale) - len(fresh)} failed", flush=True)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1:])))
