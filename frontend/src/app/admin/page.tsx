"use client";

import Link from "next/link";
import { PeopleChart } from "@/components/charts";
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Trash2 } from "@/components/icons";
import { NeonLiveFeed } from "@/components/NeonLiveFeed";
import { Busy, Notice } from "@/components/ui";
import { collectProduct, deleteReview, downloadJson, exportEvalDataset, fetchAdminOverview, fetchCollectedImage } from "@/lib/api";
import { useApp } from "@/lib/app-state";
import { shrinkPhoto } from "@/lib/photo";
import type { AdminOverview } from "@/lib/types";

/** Staff page, English only. The server checks the admin role on every request. */
export default function AdminPage() {
  const { user } = useApp();
  const [data, setData] = useState<AdminOverview | null>(null);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const isAdmin = user?.role === "admin";

  const attempt = useCallback(async (work: () => Promise<unknown>, done?: string) => {
    setMessage(null);
    try {
      await work();
      if (done) setMessage({ tone: "good", text: done });
    } catch (err) {
      setMessage({ tone: "bad", text: err instanceof Error ? err.message : "Request failed" });
    }
  }, []);
  const load = useCallback(() => attempt(async () => setData(await fetchAdminOverview())), [attempt]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchAdminOverview()
      .then(setData)
      .catch((err: Error) => setMessage({ tone: "bad", text: err.message }));
  }, [isAdmin]);

  if (user === undefined) return <Busy label="Checking your account" />;
  if (!isAdmin) {
    return (
      <div className="card space-y-3">
        <p>This page is for admins.</p>
        <Link href="/login" className="btn-main">
          Sign in
        </Link>
      </div>
    );
  }

  const collect = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formElement = e.currentTarget;
    const body = new FormData(formElement);
    body.set("is_high_risk", String(body.has("is_high_risk")));
    setSaving(true);
    await attempt(async () => {
      for (const field of ["front_image", "back_image"]) {
        const file = body.get(field);
        if (file instanceof File && file.size > 0) body.set(field, await shrinkPhoto(file), `${field}.jpg`);
        else body.delete(field);
      }
      for (const field of ["price_inr", "barcode"]) if (!body.get(field)) body.delete(field);
      await collectProduct(body);
      formElement.reset();
      await load();
    }, "Pack saved.");
    setSaving(false);
  };

  const today = data?.daily_units[0];
  const busiest = Math.max(1, ...(data?.daily_people.map((d) => d.accounts + d.guests) ?? []));
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Admin</h1>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {!data && !message && <Busy label="Loading" />}
      {data && (
        <>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Accounts", data.stats.total_users],
              ["New accounts, 7 days", data.stats.new_users_7d],
              ["Active accounts, 24 hours", data.stats.active_users_24h],
              ["Active accounts, 7 days", data.stats.active_users_7d],
              ["Scans", data.stats.total_scans],
              ["Scans in 24 hours", data.stats.scans_24h],
              ["Wrong-label flags", data.stats.flagged_reviews],
              ["AI units, latest day", `${today?.units ?? 0} / ${data.daily_unit_cap}`],
            ].map(([label, value]) => (
              <div key={label} className="card">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <section className="card">
            <h2 className="font-semibold">People using the scanner, last 14 days</h2>
            <p className="mb-3 text-sm text-muted">
              Days are in UTC. Guests are counted by network, so people sharing one Wi-Fi count once.
            </p>
            <PeopleChart days={data.daily_people} />
            <table className="mt-4 w-full text-sm">
              <thead className="text-muted">
                <tr>
                  {["Day", "People", "Accounts", "Guests", "Scans"].map((h) => (
                    <th key={h} scope="col" className={`py-2 pe-2 text-start font-medium ${h === "People" ? "w-2/5" : ""}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.daily_people.map((d) => (
                  <tr key={d.day} className="border-t border-line">
                    <th scope="row" className="whitespace-nowrap py-2 pe-2 text-start font-normal">
                      {new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}
                    </th>
                    <td className="pe-2">
                      <span className="flex items-center gap-2 font-semibold">
                        <span className="w-6 shrink-0">{d.accounts + d.guests}</span>
                        <span className="h-2.5 flex-1 rounded-full bg-lilac" aria-hidden>
                          <span className="navy block h-full rounded-full" style={{ width: `${((d.accounts + d.guests) / busiest) * 100}%` }} />
                        </span>
                      </span>
                    </td>
                    <td>{d.accounts}</td>
                    <td>{d.guests}</td>
                    <td>{d.scans}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2 className="mb-3 font-semibold">Health, last 24 hours</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-sm">
                <thead className="text-muted">
                  <tr>
                    {["What", "Calls", "Failed", "Average", "Slowest"].map((h) => (
                      <th key={h} scope="col" className="py-2 pe-4 text-start font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.health_24h.map((h) => (
                    <tr key={h.name} className="border-t border-line">
                      <th scope="row" className="py-2 pe-4 text-start font-normal">{h.name}</th>
                      <td className="pe-4">{h.total}</td>
                      <td className={`pe-4 ${h.failed ? "font-semibold text-rose-700" : ""}`}>{h.failed}</td>
                      <td className="whitespace-nowrap pe-4">{(h.average_ms / 1000).toFixed(1)} s</td>
                      <td className="whitespace-nowrap">{(h.slowest_ms / 1000).toFixed(1)} s</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <NeonLiveFeed />
            <section className="card">
              <h2 className="mb-3 font-semibold">Recent scans</h2>
              <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
                {data.recent_scans.map((s) => (
                  <li key={s.id} className="flex justify-between gap-3 rounded-xl bg-mist p-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{s.product_name}</span>
                      <span className="text-xs text-muted">{s.source} · {s.engine}</span>
                    </span>
                    <span className="shrink-0">{s.health_score === null ? "Not scored" : `${s.health_score}/100`}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card">
              <h2 className="mb-3 font-semibold">Recent reviews</h2>
              <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
                {data.recent_reviews.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-3 rounded-xl bg-mist p-3">
                    <span className="min-w-0">
                      <span className="block font-medium">
                        {r.product_name} · {r.rating}/5 {r.flag_wrong_label && <span className="text-amber-900">· wrong label</span>}
                      </span>
                      <span className="text-muted">{r.comment}</span>
                    </span>
                    <button type="button" aria-label={`Delete review ${r.id}`} onClick={() => attempt(() => deleteReview(r.id).then(load))} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-lilac">
                      <Trash2 className="h-4 w-4" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card">
              <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="font-semibold">Collected packs</h2>
                <button type="button" onClick={() => attempt(async () => downloadJson(await exportEvalDataset(), "collected_eval_dataset.json"))} className="btn-soft">
                  <Download className="h-4 w-4" aria-hidden /> Export
                </button>
              </div>
              <ul className="max-h-80 space-y-2 overflow-y-auto text-sm">
                {data.collected_products.map((p) => (
                  <li key={p.id} className="rounded-xl bg-mist p-3">
                    <span className="font-medium">{p.name}</span> · {p.is_high_risk ? "high risk" : "not high risk"} · {p.expected_additives.join(", ") || "no additives"}
                    <span className="flex gap-4">
                      {p.images.map((side) => (
                        <button key={side} type="button" className="min-h-11 underline" onClick={() => attempt(async () => window.open(await fetchCollectedImage(p.id, side)))}>
                          {side} photo
                        </button>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <form onSubmit={collect} className="card grid gap-3 sm:grid-cols-2">
            <h2 className="font-semibold sm:col-span-2">Add a pack to the evaluation set</h2>
            <label>Product name<input name="name" required maxLength={300} className="field" /></label>
            <label>Barcode<input name="barcode" inputMode="numeric" pattern="\d{8,14}" className="field" /></label>
            <label>Price in rupees<input name="price_inr" type="number" min="0" step="0.5" className="field" /></label>
            <label>Additives printed on the pack<input name="expected_additives" placeholder="INS 322, INS 476" className="field" /></label>
            <label>Front photo<input name="front_image" type="file" accept="image/*" className="field" /></label>
            <label>Back photo<input name="back_image" type="file" accept="image/*" className="field" /></label>
            <label className="sm:col-span-2">Notes<input name="notes" maxLength={2000} className="field" /></label>
            <label className="flex min-h-11 items-center gap-3">
              <input name="is_high_risk" type="checkbox" className="h-6 w-6 accent-brand" /> High risk or best avoided
            </label>
            <button type="submit" disabled={saving} className="btn-main">
              {saving && <Loader2 className="h-5 w-5 animate-spin" aria-hidden />} Save pack
            </button>
          </form>
        </>
      )}
    </div>
  );
}
