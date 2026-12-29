"""
PEFT / LoRA Fine-Tuning Pipeline for Indian Food-Label Structured Extraction.
Trains a lightweight LoRA adapter on `dataset/train/products.jsonl` to map
raw ingredient/nutrition text -> normalized JSON.

Requirements (GPU recommended):
    pip install torch transformers peft datasets accelerate bitsandbytes

PAUSED: the training target holds nutrition values and brand names that are not in the prompt, so a model
trained on it learns to invent them. Fix `build_sft_examples` (put every target value in the input) first.
"""

import argparse
import json
from pathlib import Path


def build_sft_examples(jsonl_path: Path) -> list[dict[str, str]]:
    examples = []
    for line in jsonl_path.read_text(encoding="utf-8").splitlines():
        if not line.strip():
            continue
        rec = json.loads(line)
        ing = rec.get("ingredients_text") or ""
        if not ing:
            continue
        target = {
            "product_name": rec.get("product_name"),
            "brand": rec.get("brand"),
            "additives_tags": rec.get("additives_tags", []),
            "nutrition_per_100g": rec.get("nutrition_per_100g", {}),
        }
        prompt = (
            "### Instruction:\nExtract structured food label JSON from the ingredients below.\n\n"
            f"### Input:\nProduct: {rec.get('product_name')}\nIngredients: {ing[:1000]}\n\n"
            f"### Response:\n{json.dumps(target, ensure_ascii=False)}"
        )
        examples.append({"text": prompt})
    return examples


def train_lora(train_jsonl: Path, base_model: str, output_dir: Path, epochs: int = 1) -> None:
    from datasets import Dataset
    from peft import LoraConfig, get_peft_model
    from transformers import AutoModelForCausalLM, AutoTokenizer, DataCollatorForLanguageModeling, Trainer, TrainingArguments

    rows = build_sft_examples(train_jsonl)
    if not rows:
        raise RuntimeError(f"No training examples with ingredients found in {train_jsonl}")

    tokenizer = AutoTokenizer.from_pretrained(base_model)
    if tokenizer.pad_token is None:
        tokenizer.pad_token = tokenizer.eos_token

    ds = Dataset.from_list(rows).map(
        lambda b: tokenizer(b["text"], truncation=True, max_length=512),
        batched=True,
        remove_columns=["text"],
    )

    model = AutoModelForCausalLM.from_pretrained(base_model)
    lora_cfg = LoraConfig(
        r=8,
        lora_alpha=16,
        target_modules=["q_proj", "v_proj"],
        lora_dropout=0.05,
        bias="none",
        task_type="CAUSAL_LM",
    )
    model = get_peft_model(model, lora_cfg)
    model.print_trainable_parameters()

    args = TrainingArguments(
        output_dir=str(output_dir),
        num_train_epochs=epochs,
        per_device_train_batch_size=2,
        learning_rate=2e-4,
        logging_steps=10,
        save_strategy="epoch",
        fp16=False,
    )
    trainer = Trainer(
        model=model,
        args=args,
        train_dataset=ds,
        data_collator=DataCollatorForLanguageModeling(tokenizer=tokenizer, mlm=False),
    )
    trainer.train()
    model.save_pretrained(str(output_dir))
    print(f"Saved LoRA adapter -> {output_dir}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--train-jsonl", type=Path, default=Path("dataset/train/products.jsonl"))
    parser.add_argument("--base-model", type=str, default="Qwen/Qwen2.5-1.5B-Instruct")
    parser.add_argument("--output-dir", type=Path, default=Path("models/lora_food_extractor"))
    parser.add_argument("--epochs", type=int, default=1)
    args = parser.parse_args()
    train_lora(args.train_jsonl, args.base_model, args.output_dir, args.epochs)
