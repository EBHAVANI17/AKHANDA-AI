"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { useApp } from "@/lib/app-state";
import { Notice } from "./ui";

interface Props {
  onDetected: (barcode: string) => void;
  onClose: () => void;
}

export function BarcodeCamera({ onDetected, onClose }: Props) {
  const { t } = useApp();
  const [blocked, setBlocked] = useState(false);
  const detected = useRef(onDetected);
  useEffect(() => {
    detected.current = onDetected;
  });

  useEffect(() => {
    let finished = false;
    let stop = () => {};

    async function start() {
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
      if (finished) return;
      const reader = new Html5Qrcode("barcode-reader", {
        // Food barcodes only: a QR code on a pack is a web link, not a product number
        formatsToSupport: [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E],
        verbose: false,
      });
      await reader.start(
        { facingMode: "environment" },
        { fps: 10, qrbox: (width, height) => ({ width: Math.floor(width * 0.85), height: Math.floor(height * 0.45) }) },
        (text) => {
          if (finished) return;
          finished = true;
          detected.current(text);
        },
        undefined
      );
      stop = () => {
        reader
          .stop()
          .then(() => reader.clear())
          .catch(() => {});
      };
      if (finished) stop();
    }

    start().catch(() => !finished && setBlocked(true));
    return () => {
      finished = true;
      stop();
    };
  }, []);

  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-100">{t("point_barcode")}</p>
        <button type="button" onClick={onClose} aria-label={t("close")} className="grid h-11 w-11 place-items-center rounded-xl hover:bg-slate-800">
          <X className="h-6 w-6" aria-hidden />
        </button>
      </div>
      {blocked ? <Notice tone="bad">{t("camera_blocked")}</Notice> : <div id="barcode-reader" className="overflow-hidden rounded-xl" />}
    </div>
  );
}
