"""
Splits collected datasets (hand-photographed + Open Food Facts JSONL) into
Train (70%), Validation (15%), and Test (15%) splits strictly by product_id
to prevent data leakage.
"""

import argparse
import json
import random
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
DATASET_DIR = ROOT_DIR / "dataset"


def split_dataset(jsonl_path: Path, seed: int = 42) -> None:
    records = [json.loads(line) for line in jsonl_path.read_text(encoding="utf-8").splitlines() if line.strip()]
    by_id: dict[str, dict] = {r["product_id"]: r for r in records if "product_id" in r}
    ids = list(by_id.keys())
    random.Random(seed).shuffle(ids)

    n = len(ids)
    n_train = int(n * 0.70)
    n_val = int(n * 0.15)

    splits = {
        "train": ids[:n_train],
        "validation": ids[n_train : n_train + n_val],
        "test": ids[n_train + n_val :],
    }

    for split_name, split_ids in splits.items():
        out_dir = DATASET_DIR / split_name
        out_dir.mkdir(parents=True, exist_ok=True)
        out_file = out_dir / "products.jsonl"
        with out_file.open("w", encoding="utf-8") as f:
            for pid in split_ids:
                f.write(json.dumps(by_id[pid], ensure_ascii=False) + "\n")
        print(f"Wrote {len(split_ids)} records -> {out_file}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", type=Path, required=True, help="Path to processed .jsonl file")
    args = parser.parse_args()
    split_dataset(args.input)
