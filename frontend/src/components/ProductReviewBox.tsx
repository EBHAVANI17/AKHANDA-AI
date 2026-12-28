"use client";

import { useEffect, useState } from "react";
import { Flag, Loader2, MessageSquare, Star, ThumbsDown, ThumbsUp } from "lucide-react";
import { ProductReview, fetchProductReviews, submitProductReview } from "@/lib/api";

interface ProductReviewBoxProps {
  productName: string;
  barcode?: string | null;
}

export function ProductReviewBox({ productName, barcode }: ProductReviewBoxProps) {
  const [reviews, setReviews] = useState<ProductReview[]>([]);
  const [rating, setRating] = useState(5);
  const [accurate, setAccurate] = useState(true);
  const [flagWrong, setFlagWrong] = useState(false);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchProductReviews(productName).then((rows) => {
      if (active) setReviews(rows);
    });
    return () => {
      active = false;
    };
  }, [productName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSavedMsg(null);
    setError(null);
    try {
      const created = await submitProductReview({
        product_name: productName,
        barcode,
        rating,
        report_accurate: accurate,
        flag_wrong_label: flagWrong,
        comment,
      });
      setReviews((prev) => [created, ...prev]);
      setComment("");
      setFlagWrong(false);
      setSavedMsg("Thanks! Your review and accuracy feedback were saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
          <MessageSquare className="h-4 w-4 text-amber-400" />
          Product Review &amp; Report Accuracy Feedback
        </h3>
        <span className="text-xs text-slate-400">{reviews.length} review(s)</span>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-1">
            <span className="mr-1 text-slate-400">Rating:</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                className="p-0.5 transition hover:scale-110"
                aria-label={`Rate ${n} star`}
              >
                <Star
                  className={`h-4 w-4 ${n <= rating ? "fill-amber-400 text-amber-400" : "text-slate-600"}`}
                />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setAccurate(true)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
                accurate
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-200"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              <ThumbsUp className="h-3 w-3" /> Accurate
            </button>
            <button
              type="button"
              onClick={() => setAccurate(false)}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
                !accurate
                  ? "border-rose-500/50 bg-rose-500/15 text-rose-200"
                  : "border-slate-700 text-slate-400"
              }`}
            >
              <ThumbsDown className="h-3 w-3" /> Needs Fix
            </button>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-slate-300">
            <input
              type="checkbox"
              checked={flagWrong}
              onChange={(e) => setFlagWrong(e.target.checked)}
              className="h-3.5 w-3.5 accent-amber-500"
            />
            <Flag className="h-3 w-3 text-amber-400" />
            Flag wrong / missing label data
          </label>
        </div>

        <textarea
          rows={2}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          placeholder="Share your experience (e.g. skin reaction, taste, price, or missing ingredient on pack)..."
          className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white focus:border-amber-500 focus:outline-none"
        />

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
          >
            {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Submit Review
          </button>
          {savedMsg && <span className="text-xs text-emerald-300">{savedMsg}</span>}
          {error && <span className="text-xs text-rose-300">{error}</span>}
        </div>
      </form>

      {reviews.length > 0 && (
        <div className="space-y-2 border-t border-slate-800 pt-3">
          {reviews.map((rev) => (
            <div key={rev.id} className="rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium text-amber-300">
                  {"★".repeat(rev.rating)}
                  {"☆".repeat(Math.max(0, 5 - rev.rating))}
                </span>
                <div className="flex items-center gap-2 text-[10px]">
                  <span className={rev.report_accurate ? "text-emerald-300" : "text-rose-300"}>
                    {rev.report_accurate ? "Accurate" : "Needs Fix"}
                  </span>
                  {rev.flag_wrong_label && (
                    <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-amber-300">
                      Label Flagged
                    </span>
                  )}
                </div>
              </div>
              {rev.comment && <p className="mt-1 text-slate-300">{rev.comment}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
