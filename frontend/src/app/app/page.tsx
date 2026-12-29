"use client";

import { useEffect, useRef, useState } from "react";
import { Barcode, Camera, ImageIcon, RotateCcw, ScanLine } from "@/components/icons";
import type { First } from "@/components/AskBox";
import { ASK_FIRST_ID, AskFirst, type FirstQuestion } from "@/components/AskFirst";
import { BarcodeCamera } from "@/components/BarcodeCamera";
import { ReportView } from "@/components/ReportView";
import { Person, personaOf } from "@/components/FoodArc";
import { Both, Notice, Scanning } from "@/components/ui";
import { analyzeBarcode, analyzeLabel, analyzeManual } from "@/lib/api";
import { errorKey, useApp, type TextKey } from "@/lib/app-state";
import { EXAMPLE_PACK } from "@/lib/example";
import { shrinkPhoto } from "@/lib/photo";
import type { AnalysisResponse } from "@/lib/types";

export default function ScanPage() {
  const { t, profile, ready } = useApp();
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState<TextKey | null>(null);
  const [error, setError] = useState<TextKey | null>(null);
  const [example, setExample] = useState(false);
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

  const run = async (label: TextKey, photo: boolean, work: () => Promise<AnalysisResponse>) => {
    setBusy(label);
    setError(null);
    setCameraOpen(false);
    top.current?.scrollIntoView();
    try {
      const next = await work();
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

  const readPhoto = (e: React.ChangeEvent<HTMLInputElement>, forBarcode?: string | null) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // lets the same photo be chosen again
    if (!file) return;
    setExample(false);
    void run("reading_label", true, async () => {
      const photo = await shrinkPhoto(file);
      setPhotoUrl(URL.createObjectURL(photo));
      return analyzeLabel(photo, profile, forBarcode);
    });
  };

  const showExample = () => {
    setPhotoUrl(null);
    setBarcode("");
    setExample(true);
    void run("looking_up", false, () => analyzeManual(EXAMPLE_PACK, profile));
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

  return (
    <div ref={top} className="mx-auto max-w-4xl scroll-mt-20 space-y-4">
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
              <PhotoButton main capture label={t("take_photo")} onChange={(e) => readPhoto(e, result.product.barcode)} />
            </div>
          )}
          <ReportView
            key={result.scan_id ?? result.report.executive_summary}
            result={result}
            photoUrl={photoUrl}
            first={first}
            onFirstSent={() => setFirst(null)}
            onCorrect={(product) => run("looking_up", false, () => analyzeManual(product, profile))}
          />
          <button type="button" onClick={reset} className="btn-soft w-full">
            <RotateCcw className="h-5 w-5" aria-hidden />
            {t("scan_another")}
          </button>
        </>
      )}

      {!busy && !result && (
        <fieldset disabled={!ready} className="enter space-y-4">
          <header className="panel flex items-center gap-4 p-6 sm:p-10">
            <div className="min-w-0 flex-1 space-y-3">
              <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{t("scan_title")}</h1>
              <p className="text-base leading-relaxed text-white/90">{t("scan_help")}</p>
            </div>
            <Person persona={personaOf(profile)} className="-mb-6 -me-2 hidden h-40 w-auto shrink-0 self-end min-[400px]:block sm:-mt-6 sm:h-64 sm:-mb-10" />
          </header>
          <PhotoButton main capture label={t("take_photo")} onChange={(e) => readPhoto(e, pendingBarcode)} />
          <PhotoButton label={t("choose_photo")} onChange={(e) => readPhoto(e, pendingBarcode)} />
          {cameraOpen ? (
            <BarcodeCamera onDetected={lookUp} onClose={() => setCameraOpen(false)} />
          ) : (
            <button type="button" onClick={() => setCameraOpen(true)} className="btn-soft w-full">
              <Barcode className="h-5 w-5" aria-hidden />
              {t("scan_barcode")}
            </button>
          )}
          <form
            className="card space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              lookUp(barcode);
            }}
          >
            <label htmlFor="barcode" className="block text-sm text-body">
              {t("type_barcode")}
            </label>
            <div className="flex gap-2">
              <input
                id="barcode"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                inputMode="numeric"
                autoComplete="off"
                maxLength={20}
                dir="ltr"
                className="field min-w-0 flex-1"
              />
              <button type="submit" disabled={!barcode.trim()} className="btn-main shrink-0">
                {t("look_up")}
              </button>
            </div>
          </form>
          <button type="button" onClick={showExample} className="btn-soft w-full">
            <ScanLine className="h-5 w-5" aria-hidden />
            {t("example_report")}
          </button>
        </fieldset>
      )}
      {!result && <AskFirst value={note} onChange={changeNote} />}
    </div>
  );
}

function PhotoButton({ label, main, capture, onChange }: { label: string; main?: boolean; capture?: boolean; onChange: React.ChangeEventHandler<HTMLInputElement> }) {
  const Icon = capture ? Camera : ImageIcon;
  return (
    <label className={`${main ? "btn-main min-h-16 text-lg" : "btn-soft"} w-full cursor-pointer focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-brand`}>
      <Icon className="h-6 w-6" aria-hidden />
      {label}
      <input type="file" accept="image/*" capture={capture ? "environment" : undefined} onChange={onChange} className="sr-only" />
    </label>
  );
}
