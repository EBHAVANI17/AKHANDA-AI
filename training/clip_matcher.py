"""
CLIP Visual Product Matcher (Computer Vision).
Matches front-of-pack food images (e.g., dataset/raw/AKH001/front.jpg) against
product names & categories using pretrained CLIP (openai/clip-vit-base-patch32).

Note: CLIP supports visual product matching and category classification—it does
NOT replace OCR or verified ingredient rules.

Requirements:
    pip install torch transformers pillow
"""

import argparse
import json
from pathlib import Path
from PIL import Image


def match_front_image(image_path: Path, candidates: list[str], top_k: int = 3) -> list[tuple[str, float]]:
    import torch
    from transformers import CLIPModel, CLIPProcessor

    model_id = "openai/clip-vit-base-patch32"
    processor = CLIPProcessor.from_pretrained(model_id)
    model = CLIPModel.from_pretrained(model_id)
    model.eval()

    image = Image.open(image_path).convert("RGB")
    inputs = processor(text=candidates, images=image, return_tensors="pt", padding=True)

    with torch.no_grad():
        outputs = model(**inputs)
        probs = outputs.logits_per_image.softmax(dim=1)[0].tolist()

    ranked = sorted(zip(candidates, probs), key=lambda x: x[1], reverse=True)
    return ranked[:top_k]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--image", type=Path, default=Path("dataset/raw/AKH001/front.jpg"))
    args = parser.parse_args()

    ann_path = Path("dataset/annotations/products.json")
    items = json.loads(ann_path.read_text(encoding="utf-8"))
    labels = [f"{it['product_name']} - {it['brand']}" for it in items]

    results = match_front_image(args.image, labels)
    print(f"CLIP Top Matches for {args.image}:")
    for label, score in results:
        print(f"  {score:.4f} | {label}")
