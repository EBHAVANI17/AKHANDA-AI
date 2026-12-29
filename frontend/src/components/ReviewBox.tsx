"use client";

import { useState } from "react";
import { Star } from "@/components/icons";
import { submitReview } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import type { ProductData } from "@/lib/types";
import { Notice, Section } from "./ui";

export function ReviewBox({ product }: { product: ProductData }) {
  const { t } = useApp();
  const [correct, setCorrect] = useState<boolean | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<TextKey | null>(null);

  const send = async () => {
    setStatus("sending");
    setError(null);
    try {
      await submitReview({
        product_name: product.product_name,
        barcode: product.barcode,
        rating,
        report_accurate: correct === true,
        flag_wrong_label: correct === false,
        comment,
      });
      setStatus("sent");
    } catch (err) {
      setError(errorKey(err));
      setStatus("idle");
    }
  };

  return (
    <Section title={t("review_title")}>
      {status === "sent" ? (
        <Notice tone="good">{t("review_thanks")}</Notice>
      ) : (
        <>
          <div className="flex flex-wrap gap-2">
            {[true, false].map((value) => (
              <button
                key={String(value)}
                type="button"
                aria-pressed={correct === value}
                onClick={() => setCorrect(value)}
                className={`chip ${correct === value ? "chip-on" : ""}`}
              >
                {t(value ? "review_correct" : "review_wrong")}
              </button>
            ))}
          </div>
          <fieldset>
            <legend className="mb-1">{t("review_rate")}</legend>
            <div className="flex">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" aria-label={`${n} / 5`} aria-pressed={rating === n} onClick={() => setRating(n)} className="grid h-11 w-11 place-items-center">
                  <Star className={`h-7 w-7 ${n <= rating ? "fill-amber-400 text-amber-500" : "text-muted"}`} aria-hidden />
                </button>
              ))}
            </div>
          </fieldset>
          <textarea rows={2} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("review_comment")} aria-label={t("review_comment")} className="field" />
          <button type="button" onClick={send} disabled={status === "sending" || correct === null || rating === 0} className="btn-soft w-full">
            {t("review_send")}
          </button>
          {error && <Notice tone="bad">{t(error)}</Notice>}
        </>
      )}
    </Section>
  );
}
