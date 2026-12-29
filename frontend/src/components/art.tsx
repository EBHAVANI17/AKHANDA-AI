"use client";

import Image from "next/image";
import { useRef } from "react";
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

/** A line drawing of a pack with a moving scan line, for dark panels. Decoration only. */
export function PackArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 240 260" className={className} fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" aria-hidden>
      <defs>
        <linearGradient id="pack-face" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#fff" stopOpacity=".16" />
          <stop offset="1" stopColor="#8fb2ff" stopOpacity=".05" />
        </linearGradient>
        <linearGradient id="pack-beam" x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#86c5ff" stopOpacity="0" />
          <stop offset="1" stopColor="#86c5ff" stopOpacity=".3" />
        </linearGradient>
      </defs>
      <path d="M52 52 78 30h118l-26 22Z" fill="#fff" fillOpacity=".1" strokeOpacity=".55" />
      <path d="m170 52 26-22v172l-26 26Z" fill="#fff" fillOpacity=".03" strokeOpacity=".55" />
      <path d="M52 52h118v176H52Z" fill="url(#pack-face)" strokeOpacity=".8" />
      <g strokeOpacity=".55">
        <path d="M68 76h54" strokeWidth="6" strokeOpacity=".9" />
        <path d="M68 92h34M68 116h86M68 126h86M68 136h62" />
        <path d="M68 154h86v36H68zM68 166h86M68 178h86M122 154v36" strokeOpacity=".35" />
        <path d="M68 202v14M72 202v14M78 202v14M81 202v14M87 202v14M92 202v14M95 202v14M101 202v14" strokeWidth="2" />
      </g>
      <g className="scan" style={{ "--scan": "150px" } as React.CSSProperties}>
        <path d="M52 34h118v32H52Z" fill="url(#pack-beam)" stroke="none" />
        <path d="M34 66h154" stroke="#86c5ff" strokeWidth="2.5" />
      </g>
      <path d="M24 40V18h22M194 14h22v22M216 222v22h-22M46 244H24v-22" stroke="#86c5ff" strokeWidth="2.5" />
    </svg>
  );
}

/** Rings that spread from a shield: something on the label matched. */
export function AlertArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 120" className={className} fill="none" stroke="#8fb2ff" strokeWidth="1.5" aria-hidden>
      {[0, 1.2, 2.4].map((delay) => (
        <circle key={delay} cx="100" cy="60" r="56" className="ping-out" style={{ animationDelay: `${delay}s` }} />
      ))}
      <path d="M100 38 82 45v15c0 11 7 19 18 23 11-4 18-12 18-23V45Z" fill="#0c1630" stroke="#fff" />
      <path d="M100 52v12M100 70.5v.5" stroke="#86c5ff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** A turning molecule. */
export function MoleculeArt({ className }: { className?: string }) {
  const ring = [0, 1, 2, 3, 4, 5].map((i) => [100 + 26 * Math.cos((i * Math.PI) / 3), 60 + 26 * Math.sin((i * Math.PI) / 3)].map((n) => Number(n.toFixed(2))));
  const arms = ring.map(([x, y]) => [100 + (x - 100) * 1.9, 60 + (y - 60) * 1.9]);
  return (
    <svg viewBox="0 0 200 120" className={className} fill="none" strokeWidth="1.5" aria-hidden>
      <g className="orbit">
        <path d={`M${ring.map((p) => p.join(" ")).join("L")}Z`} stroke="#fff" />
        {ring.map(([x, y], i) => (
          <g key={i}>
            {i % 2 === 0 && <path d={`M${x} ${y}L${arms[i][0]} ${arms[i][1]}`} stroke="#8fb2ff" />}
            {i % 2 === 0 && <circle cx={arms[i][0]} cy={arms[i][1]} r="6" fill="#86c5ff" />}
            <circle cx={x} cy={y} r="5" fill="#0c1630" stroke="#fff" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** A sound wave. */
export function VoiceArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 120" className={className} stroke="#8fb2ff" strokeWidth="3" strokeLinecap="round" aria-hidden>
      {[8, 16, 30, 48, 34, 62, 80, 54, 36, 66, 44, 24, 38, 18, 8].map((h, i) => (
        <path key={i} d={`M${30 + i * 10} ${60 - h / 2}v${h}`} stroke={i % 5 === 1 ? "#86c5ff" : undefined} className="wave" style={{ transformBox: "fill-box", animationDelay: `${i * 0.09}s` }} />
      ))}
    </svg>
  );
}

/** A capsule with light running round its outline. */
export function CapsuleArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 120" className={className} fill="none" strokeWidth="1.5" aria-hidden>
      <g transform="rotate(-28 100 60)">
        <rect x="44" y="38" width="112" height="44" rx="22" stroke="#fff" strokeOpacity=".5" />
        <path d="M100 38v44" stroke="#fff" strokeOpacity=".5" />
        <path d="M100 38h34a22 22 0 0 1 0 44h-34Z" fill="#8fb2ff" fillOpacity=".25" />
        <rect x="44" y="38" width="112" height="44" rx="22" stroke="#86c5ff" strokeWidth="2.5" pathLength="200" className="flow" />
      </g>
    </svg>
  );
}

/** Tilts towards the mouse in 3D, and lights the card under it. Touch and keyboard users get a still card. */
export function Tilt({ className, children }: { className?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const set = (x: number, y: number) => {
    if (box.current) box.current.style.transform = x || y ? `perspective(900px) rotateX(${-y * 5}deg) rotateY(${x * 5}deg)` : "";
  };
  return (
    <div
      ref={box}
      className={`transition-transform duration-200 ease-out motion-reduce:transform-none! ${className ?? ""}`}
      onPointerMove={(e) => {
        if (e.pointerType !== "mouse") return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty("--mx", `${e.clientX - r.left}px`);
        e.currentTarget.style.setProperty("--my", `${e.clientY - r.top}px`);
        set((e.clientX - r.left) / r.width - 0.5, (e.clientY - r.top) / r.height - 0.5);
      }}
      onPointerLeave={() => set(0, 0)}
    >
      {children}
    </div>
  );
}
