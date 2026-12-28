"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, X } from "lucide-react";

interface BarcodeCameraProps {
  onDetected: (barcode: string) => void;
}

export function BarcodeCamera({ onDetected }: BarcodeCameraProps) {
  const [open, setOpen] = useState(false);
  const [camError, setCamError] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCamError(null);

    async function startScanner() {
      try {
        const { Html5Qrcode } = await import("html5-qrcode");
        if (cancelled) return;
        const qr = new Html5Qrcode("akhanda-barcode-reader");
        scannerRef.current = qr;
        await qr.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 140 } },
          (decodedText) => {
            onDetected(decodedText);
            setOpen(false);
          },
          () => {
            // ignore frame-level decode misses
          }
        );
      } catch (err) {
        if (!cancelled) {
          setCamError(
            err instanceof Error
              ? err.message
              : "Camera access failed. Use HTTPS or localhost and allow camera permission."
          );
        }
      }
    }

    startScanner();

    return () => {
      cancelled = true;
      const qr = scannerRef.current;
      scannerRef.current = null;
      if (qr) {
        qr.stop()
          .then(() => qr.clear())
          .catch(() => {});
      }
    };
  }, [open, onDetected]);

  return (
    <div>
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
        >
          <Camera className="h-3.5 w-3.5" />
          Scan Barcode with Live Camera
        </button>
      ) : (
        <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-emerald-300">Point camera at barcode</span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div id="akhanda-barcode-reader" className="w-full overflow-hidden rounded-lg" />
          {camError && <p className="mt-2 text-xs text-rose-300">{camError}</p>}
        </div>
      )}
    </div>
  );
}
