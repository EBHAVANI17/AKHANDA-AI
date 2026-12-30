"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/lib/app-state";
import { DAILY } from "@/lib/daily";
import { per100 } from "@/lib/nutrition";
import { addEaten, type Intake } from "@/lib/phone-scans";
import type { ProductData } from "@/lib/types";
import { Check } from "./icons";

const LARGEST = 5000; // grams; more is a typing mistake

/** Adds what was eaten of this pack to today's list. Hidden when the label gives nothing to add up. */
export function AteThis({ product }: { product: ProductData }) {
  const { t } = useApp();
  const facts = per100(product.nutrition);
  const [amount, setAmount] = useState(String(product.nutrition.serving_size_g || 30));
  const [added, setAdded] = useState(false);
  if (!facts || DAILY.every(({ field }) => typeof facts[field] !== "number")) return null;

  const unit = facts.basis === "per_100ml" ? "ml" : "g";
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const eaten = Number(amount);
    const share = (value?: number | null) => (typeof value === "number" ? (value * eaten) / 100 : null);
    addEaten({
      name: product.product_name,
      amount: `${eaten} ${unit}`,
      ...(Object.fromEntries(DAILY.map(({ field }) => [field, share(facts[field])])) as Intake),
    });
    setAdded(true);
  };

  return (
    <form onSubmit={submit} className="card space-y-3">
      <label htmlFor="eaten" className="block text-lg font-semibold">
        {t("amount")}
      </label>
      <div className="flex gap-2">
        <span className="relative min-w-0 flex-1" dir="ltr">
          <input id="eaten" type="number" inputMode="decimal" required min="1" max={LARGEST} step="any" value={amount} onChange={(e) => (setAmount(e.target.value), setAdded(false))} className="field pe-12" />
          <span aria-hidden className="absolute inset-y-0 right-4 grid place-items-center text-muted">
            {unit}
          </span>
        </span>
        <button type="submit" disabled={added} className="btn-main shrink-0">
          {added && <Check className="h-5 w-5" aria-hidden />}
          {t("ate_this")}
        </button>
      </div>
      <p role="status">
        {added && (
          <Link href="/today" className="inline-flex min-h-11 items-center font-medium text-brand underline underline-offset-4">
            {t("today_title")}
          </Link>
        )}
      </p>
    </form>
  );
}
