import Image from "next/image";
import logo from "@/assets/logo.png";
import mark from "@/assets/logo-mark.png";

/** The Akhanda AI logo. Its letters are dark blue, so it always sits on white. */
export function Logo({ className }: { className?: string }) {
  return <Image src={logo} alt="" sizes="260px" loading="eager" className={className} />;
}

/** The symbol of the logo, for small places. */
export function LogoMark({ className }: { className?: string }) {
  return <Image src={mark} alt="" sizes="64px" loading="eager" className={className} />;
}

/** A line drawing of a pack with a moving scan line, for the scan screen. Decoration only. */
export function PackArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 260" className={className} fill="none" stroke="var(--color-ink)" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <defs>
        <linearGradient id="pack-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="var(--color-brand)" stopOpacity=".1" />
          <stop offset="1" stopColor="var(--color-brand)" stopOpacity=".03" />
        </linearGradient>
        <linearGradient id="pack-beam" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="var(--color-brand)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-brand)" stopOpacity=".3" />
        </linearGradient>
      </defs>
      <path d="M52 52 78 30h118l-26 22Z" fill="var(--color-brand)" fillOpacity=".06" strokeOpacity=".55" />
      <path d="m170 52 26-22v172l-26 26Z" fill="var(--color-brand)" fillOpacity=".03" strokeOpacity=".55" />
      <path d="M52 52h118v176H52Z" fill="url(#pack-face)" strokeOpacity=".8" />
      <g strokeOpacity=".55">
        <path d="M68 76h54" strokeWidth="6" strokeOpacity=".9" />
        <path d="M68 92h34M68 116h86M68 126h86M68 136h62" />
        <path d="M68 154h86v36H68zM68 166h86M68 178h86M122 154v36" strokeOpacity=".35" />
        <path d="M68 202v14M72 202v14M78 202v14M81 202v14M87 202v14M92 202v14M95 202v14M101 202v14" strokeWidth="2" />
      </g>
      <g className="scan" style={{ "--scan": "150px" } as React.CSSProperties}>
        <path d="M52 34h118v32H52Z" fill="url(#pack-beam)" stroke="none" />
        <path d="M34 66h154" stroke="var(--color-brand)" strokeWidth="2.5" />
      </g>
      <path d="M24 40V18h22M194 14h22v22M216 222v22h-22M46 244H24v-22" stroke="var(--color-brand)" strokeWidth="2.5" />
    </svg>
  );
}
