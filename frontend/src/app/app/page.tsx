"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Barcode, Camera, ImageIcon, Pencil, RotateCcw, ShieldCheck } from "@/components/icons";
import type { First } from "@/components/AskBox";
import { ASK_FIRST_ID, AskFirst, type FirstQuestion } from "@/components/AskFirst";
import { BarcodeCamera } from "@/components/BarcodeCamera";
import { Expiring } from "@/components/Expiring";
import { foodLabel, ReportView, RISKS } from "@/components/ReportView";
import { ScanRow } from "@/components/ScanRow";
import { Food, Person, personaOf } from "@/components/FoodArc";
import { Both, Notice, Scanning } from "@/components/ui";
import { analyzeBarcode, analyzeLabel, analyzeManual } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { EXAMPLE_PACK } from "@/lib/example";
import { keepOnPhone } from "@/lib/phone-scans";
import { shrinkPhoto } from "@/lib/photo";
import { useScans } from "@/lib/scans";
import type { AnalysisResponse } from "@/lib/types";

export default function ScanPage() {
  const { t, profile, ready } = useApp();
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<TextKey | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const [example, setExample] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [note, setNote] = useState<FirstQuestion>("");
  const [first, setFirst] = useState<First | null>(null);
  const noteNow = useRef(note);
  const top = useRef<HTMLDivElement>(null);
  const resultShown = useRef(false);

  useEffect(() => {
    resultShown.current = Boolean(result);
  }, [result]);

  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  // Also called when a recording ends because the report has just opened
  const keepNote = (value: FirstQuestion) => {
    noteNow.current = value;
    setNote(value);
  };
  const changeNote = (value: FirstQuestion) => {
    if (typeof value !== "string" && resultShown.current) setFirst({ question: value, ask: true });
    else keepNote(value);
  };

  const run = async (label: TextKey, photo: boolean, work: () => Promise<AnalysisResponse>, { keep = true, replaces }: { keep?: boolean; replaces?: string | null } = {}) => {
    setBusy(label);
    setError(null);
    setCameraOpen(false);
    top.current?.scrollIntoView();
    try {
      const found = await work();
      // An account keeps its own scans; a guest's stay on the phone
      const next = keep && !found.scan_id ? keepOnPhone(found, replaces) : found;
      const question = noteNow.current;
      if (typeof question !== "string" || question.trim()) {
        setFirst({ question, ask: document.activeElement?.id !== ASK_FIRST_ID });
        keepNote("");
      }
      setResult(next);
    } catch (err) {
      setError(errorKey(err, photo));
    } finally {
      setBusy(null);
      top.current?.scrollIntoView();
    }
  };

  const lookUp = (code: string) => {
    const digits = code.replace(/\D/g, "");
    setBarcode(digits);
    if (digits.length < 8 || digits.length > 14) {
      setCameraOpen(false);
      setError("error_barcode_number");
      return;
    }
    setPhotoUrl(null);
    setExample(false);
    void run("looking_up", false, () => analyzeBarcode(digits, profile));
  };

  const readFile = (file: File, forBarcode?: string | null) => {
    setExample(false);
    void run("reading_label", true, async () => {
      const photo = await shrinkPhoto(file);
      setPhotoUrl(URL.createObjectURL(photo));
      return analyzeLabel(photo, profile, forBarcode);
    });
  };

  const readPhoto = (e: React.ChangeEvent<HTMLInputElement>, forBarcode?: string | null) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same photo be chosen again
    if (file) readFile(file, forBarcode);
  };

  const drop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file || !ready) return;
    if (file.type.startsWith("image/")) readFile(file, pendingBarcode);
    else setError("error_file");
  };

  const showExample = () => {
    setPhotoUrl(null);
    setBarcode("");
    setExample(true);
    void run("looking_up", false, () => analyzeManual(EXAMPLE_PACK, profile), { keep: false });
  };

  const reset = () => {
    setExample(false);
    setResult(null);
    setPhotoUrl(null);
    setBarcode("");
    setError(null);
    setFirst(null);
  };

  // The unknown barcode is kept so that a following photo is saved with it
  const pendingBarcode = barcode.length >= 8 && barcode.length <= 14 ? barcode : null;
  const medicine = Boolean(result?.report.medicine);
  const incomplete = !medicine && (result?.report.overall_verdict === "insufficient_data" || result?.report.health_score === null);

  const start = !busy && !result;
  // One tree for every state, so that a question being typed or spoken is not lost when the scan starts or ends
  return (
    <div ref={top} className={`grid scroll-mt-20 items-start gap-4 lg:gap-5 ${start ? "xl:grid-cols-[minmax(0,1fr)_21rem]" : ""}`}>
      <div className="min-w-0 space-y-4 lg:space-y-5">
        {error && <Notice tone="bad">{t(error)}</Notice>}
        {busy && <Scanning label={t(busy)} />}

        {!busy && result && (
          <>
            {example && <Notice>{t("example_report")}</Notice>}
            {(incomplete || result.product.source === "open_food_facts") && (
              <div className="space-y-3">
                <Notice>
                  <Both k={incomplete ? "label_missing" : "public_record"} />
                </Notice>
                <PhotoButton plain capture label={t("take_photo")} onChange={(e) => readPhoto(e, result.product.barcode)} />
              </div>
            )}
            <ReportView
              key={result.scan_id ?? result.report.executive_summary}
              result={result}
              photoUrl={photoUrl}
              first={first}
              onFirstSent={() => setFirst(null)}
              onCorrect={(product) => run("looking_up", false, () => analyzeManual(product, profile), { keep: !example, replaces: result.scan_id })}
            />
            <button type="button" onClick={reset} className="btn-soft w-full">
              <RotateCcw className="h-5 w-5" aria-hidden />
              {t("scan_another")}
            </button>
          </>
        )}

        {start && (
          <fieldset disabled={!ready} className="enter min-w-0 space-y-4 lg:space-y-5">
            <header
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setDragging(false)}
              onDrop={drop}
              className="panel grid grid-cols-1 p-6 sm:p-9 md:min-h-80 md:grid-cols-[1.15fr_1fr] md:items-center md:gap-4"
            >
              <div className="min-w-0 space-y-5">
                <h1 className={`font-semibold tracking-tight ${profile.language === "en-IN" ? "text-3xl leading-tight sm:text-4xl sm:leading-tight" : "text-2xl leading-snug sm:text-3xl sm:leading-snug"}`}>{t("scan_title")}</h1>
                <p className="max-w-lg text-base leading-relaxed text-body sm:text-lg sm:leading-relaxed">{t("scan_help")}</p>
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <PhotoButton main capture label={t("take_photo")} onChange={(e) => readPhoto(e, pendingBarcode)} />
                  <PhotoButton label={t("choose_photo")} onChange={(e) => readPhoto(e, pendingBarcode)} />
                </div>
                <p className="hidden text-sm text-muted [@media(hover:hover)]:block">{t("drop_photo")}</p>
              </div>
              <Person persona={personaOf(profile)} eager className="-mb-9 hidden h-auto w-full self-end md:block" />
              {dragging && (
                <span aria-hidden className="pointer-events-none absolute inset-3 grid place-items-center rounded-2xl border-2 border-dashed border-ice bg-cobalt/90">
                  <ImageIcon className="h-20 w-20" />
                </span>
              )}
            </header>

            <div className="grid gap-4 md:grid-cols-2 lg:gap-5">
              <div className="flex flex-col justify-between gap-5 rounded-3xl bg-white p-5 shadow-soft sm:p-6">
                <span aria-hidden className="flex h-14 items-stretch gap-1.5" dir="ltr">
                  {[3, 1, 2, 1, 4, 1, 1, 3, 2, 1, 4, 1, 2, 3, 1, 1, 2].map((w, i) => (
                    <span key={i} className="bg-ink" style={{ flexGrow: w }} />
                  ))}
                </span>
                {cameraOpen ? (
                  <BarcodeCamera onDetected={lookUp} onClose={() => setCameraOpen(false)} />
                ) : (
                  <button type="button" onClick={() => setCameraOpen(true)} className="btn-soft w-full">
                    <Barcode className="h-5 w-5" aria-hidden />
                    {t("scan_barcode")}
                  </button>
                )}
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    lookUp(barcode);
                  }}
                >
                  <label htmlFor="barcode" className="block text-sm font-medium">
                    {t("type_barcode")}
                  </label>
                  <div className="flex gap-2">
                    <input id="barcode" value={barcode} onChange={(e) => setBarcode(e.target.value)} inputMode="numeric" autoComplete="off" maxLength={20} dir="ltr" placeholder="8901234567890" className="field min-w-0 flex-1 rounded-full" />
                    <button type="submit" disabled={!barcode.trim()} className="btn-soft shrink-0">
                      {t("look_up")}
                    </button>
                  </div>
                </form>
              </div>

              <button type="button" onClick={showExample} className="group flex flex-col justify-between gap-5 sky p-5 text-start transition hover:shadow-lift sm:p-6">
                <span className="flex w-full items-center justify-between gap-3">
                  <span className="font-display text-xl font-semibold leading-snug">{t("example_report")}</span>
                  <span className="go">
                    <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
                  </span>
                </span>
                <span className="grid w-full grid-cols-2 gap-2">
                  {([["19.72 g", "added_sugar"], ["INS 102", "risk_high"]] as const).map(([value, label]) => (
                    <span key={value} className="flex min-w-0 flex-col rounded-2xl bg-white/70 p-3">
                      <bdi className="font-display text-xl font-semibold">{value}</bdi>
                      <span className="text-sm text-muted">{t(label)}</span>
                    </span>
                  ))}
                </span>
                <span className="flex w-full items-center gap-4">
                  <span className="min-w-0 flex-1 leading-relaxed text-body">{t("example_text")}</span>
                  <Food name="biscuit" className="h-auto w-28 shrink-0" />
                </span>
              </button>
            </div>
          </fieldset>
        )}
        {!result && <AskFirst value={note} onChange={changeNote} />}
      </div>
      {start && <Side />}
    </div>
  );
}

/** Beside the scanner: the last packs, or how it works; the foods to avoid; and the way to the additive guide. */
function Side() {
  const { t, profile } = useApp();
  const { scans } = useScans();
  return (
    <aside className="enter grid min-w-0 items-start gap-4 md:grid-cols-2 lg:gap-5 xl:grid-cols-1">
      {scans && scans.length > 0 ? (
        <section className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-2 px-1">
            <h2 className="text-lg font-semibold">{t("recent_scans")}</h2>
            <Link href="/history" className="grid h-11 w-11 place-items-center rounded-full hover:bg-white" aria-label={t("see_all_scans")}>
              <ArrowRight className="h-5 w-5 rtl:-scale-x-100" aria-hidden />
            </Link>
          </div>
          <ul className="space-y-3">
            {scans.slice(0, 3).map((scan) => (
              <ScanRow key={scan.id} scan={scan} />
            ))}
          </ul>
        </section>
      ) : (
        <section className="card space-y-4">
          <h2 className="text-lg font-semibold">{t("how_title")}</h2>
          <ol className="space-y-4">
            {(["how_1", "how_2", "how_3"] as const).map((step, i) => (
              <li key={step} className="flex gap-3 text-sm leading-relaxed text-body">
                <span aria-hidden className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-lilac font-display font-semibold text-brand">
                  {i + 1}
                </span>
                {t(step)}
              </li>
            ))}
          </ol>
        </section>
      )}
      {scans && <Expiring scans={scans} />}
      <section className="card space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="text-lg font-semibold leading-snug">{t("avoid_title")}</h2>
          <Link href="/profile" aria-label={t("edit")} className="-me-2 -mt-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-lilac">
            <Pencil className="h-5 w-5" aria-hidden />
          </Link>
        </div>
        {profile.sensitivities.length ? (
          <ul className="flex flex-wrap gap-2">
            {profile.sensitivities.map((value) => (
              <li key={value} className="rounded-full bg-rose-100 px-3 py-1.5 text-sm font-semibold text-rose-900">
                {foodLabel(value, t)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm leading-relaxed text-body">{t("feature_allergy_text")}</p>
        )}
        <Link href="/card" className="btn-soft w-full">
          <ShieldCheck className="h-5 w-5" aria-hidden />
          {t("card_title")}
        </Link>
      </section>
      <Link href="/additives" className="block space-y-4 rounded-3xl bg-white p-5 shadow-soft transition hover:shadow-lift">
        <span className="flex items-center justify-between gap-3">
          <span className="font-display text-lg font-semibold leading-snug">{t("feature_additives")}</span>
          <ArrowRight className="h-5 w-5 shrink-0 rtl:-scale-x-100" aria-hidden />
        </span>
        <span className="flex flex-wrap gap-2">
          {([["INS 102", "high"], ["INS 621", "moderate"], ["INS 330", "low"]] as const).map(([code, risk]) => (
            <bdi key={code} className={`rounded-full px-3 py-1.5 text-sm font-semibold ${RISKS[risk].style}`}>
              {code}
            </bdi>
          ))}
        </span>
      </Link>
    </aside>
  );
}

function PhotoButton({ label, main, plain, capture, onChange }: { label: string; main?: boolean; plain?: boolean; capture?: boolean; onChange: React.ChangeEventHandler<HTMLInputElement> }) {
  const Icon = capture ? Camera : ImageIcon;
  return (
    <label className={`${plain ? "btn-main min-h-16 w-full text-lg" : main ? "btn-main min-h-14 px-7 text-lg" : "btn-soft min-h-14 px-6"} cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-[#7c97f5]`}>
      <Icon className="h-6 w-6 shrink-0" aria-hidden />
      {label}
      <input type="file" accept="image/*" capture={capture ? "environment" : undefined} onChange={onChange} className="sr-only" />
    </label>
  );
}
