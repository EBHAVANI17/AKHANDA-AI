"use client";

import { useEffect, useRef } from "react";
import type { TextKey } from "@/lib/app-state";
import type { UserProfile } from "@/lib/types";

export type Persona = "gym" | "women" | "senior" | "youth";

const FOOD = {
  shaker: "M8.5 8h7l-1 12.5h-5ZM8 5h8v3H8ZM10.5 5V3h3v2M9 13h6",
  egg: "M12 3c3.4 0 6 5.4 6 10a6 6 0 0 1-12 0c0-4.6 2.6-10 6-10ZM9 13.5a3 3 0 0 0 2 2.8",
  banana: "M6 3.5c.5 8 4.5 13 13 13.5l1 2c-9.5 3-17-3-16-15ZM9 9c1 4 4 6.5 8 7.7",
  milk: "M8 9.5 10 6V3h4v3l2 3.500V21H8ZM8 12.500h8M8 17h8",
  nuts: "M12 4c4 2 6 6 4 10-1.5 3.5-5 5.5-8 6-2-3-2.5-7-1-10 1-2.5 3-5 5-6ZM12 7c-.5 4-1.5 7.5-3 10.5",
  leaf: "M4 20C4 10 10 4 20 4c0 10-6 16-16 16ZM4 20 14 10M10 14V9.500M10 14h4.5",
  bowl: "M3 11h18c0 5-3.5 9-9 9s-9-4-9-9ZM7 11c0-3 2-5 5-5s5 2 5 5M9.5 6 8 3.5",
  apple: "M12 7c-4-2.5-8 0-8 5s3.5 9 6 9c1 0 1.3-.5 2-.5s1 .5 2 .5c2.5 0 6-4 6-9s-4-7.5-8-5ZM12 7c0-2 1-4 3-4.5",
  salt: "M8 8h8l1.5 13h-11ZM8 8V6a4 4 0 0 1 8 0v2M10.5 5.500v.1M13.5 5.500v.1M10 14h4",
  tea: "M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5ZM16 11h2a2.5 2.5 0 0 1 0 5h-2M8 6V3M12 6V3",
  bread: "M5 11a3.5 3.5 0 0 1 2-6.500h10a3.5 3.5 0 0 1 2 6.500v9H5ZM9 10v6M13 10v6",
  drink: "M7 8h10l-1.2 13H8.200ZM6 8h12M12 8l1.5-5H17M8 13h8",
  chips: "M6 4h12l-1 3 1.5 10L17 20.500H7L5.5 17 7 7ZM8.5 12.500a3.5 2.5 0 0 1 7 0 3.5 2.5 0 0 1-7 0",
  biscuit: "M12 3.500a8.5 8.5 0 1 0 8.5 8.5 3 3 0 0 1-4-4 3 3 0 0 1-4.5-4.500ZM9 10v.1M9.5 15.500v.1M14.5 14.500v.1",
};

const COLOURS: Record<keyof typeof FOOD, string> = {
  shaker: "#86c5ff", egg: "#ffe3b3", banana: "#ffd24a", milk: "#eef2fb", nuts: "#e0a36b", leaf: "#6fd39a", bowl: "#6fd39a",
  apple: "#ff8f8f", salt: "#eef2fb", tea: "#f2b98a", bread: "#f0c27a", drink: "#ff9d6e", chips: "#ffb347", biscuit: "#e0a36b",
};

/** What each person's report looks at first on a label, with foods they often buy. */
export const PERSONAS: { id: Persona; label: TextKey; checks: TextKey[]; foods: (keyof typeof FOOD)[] }[] = [
  { id: "gym", label: "goal_weight", checks: ["protein", "energy", "added_sugar", "fat"], foods: ["banana", "egg", "shaker", "nuts", "milk"] },
  { id: "women", label: "goal_pcos", checks: ["added_sugar", "carbohydrate", "fibre", "additives"], foods: ["leaf", "apple", "bowl", "nuts", "biscuit"] },
  { id: "senior", label: "who_senior", checks: ["sodium", "sugar", "saturated_fat", "fibre"], foods: ["bread", "salt", "tea", "apple", "milk"] },
  { id: "youth", label: "who_teen", checks: ["added_sugar", "energy", "additives", "fat"], foods: ["biscuit", "drink", "chips", "banana", "egg"] },
];

export function personaOf(profile: UserProfile): Persona {
  if (profile.goals.includes("hormonal_pcos") || profile.goals.includes("pregnancy")) return "women";
  if (profile.age_group === "senior") return "senior";
  return profile.age_group === "child" || profile.age_group === "teen" ? "youth" : "gym";
}

const RADIUS = 112;
const COUNT = 5;
// From left to right over the top, in the order of the foods
const OFFSETS = Array.from({ length: COUNT }, (_, i) => {
  const angle = Math.PI * (1 - (0.06 + (0.88 * i) / (COUNT - 1)));
  return { x: Math.round(RADIUS * Math.cos(angle)), y: Math.round(-RADIUS * Math.sin(angle)) };
});

/** Foods in an arc round a person. The arc follows the mouse or finger, each food a little later than the last. Decoration only. */
export function FoodArc({ persona, className = "" }: { persona: Persona; className?: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const { foods } = PERSONAS.find((p) => p.id === persona)!;

  useEffect(() => {
    const box = stage.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const dots = [...box.querySelectorAll<HTMLElement>("[data-follow]")];
    const now = dots.map(() => ({ x: 0, y: 0, vx: 0, vy: 0 }));
    let goal = { x: 0, y: 0 };
    let frame = 0;
    let last = 0;

    const step = (time: number) => {
      const beats = Math.min(3, last ? (time - last) / 16.7 : 1); // same speed on 60 and 120 Hz screens
      last = time;
      let moving = false;
      dots.forEach((dot, i) => {
        const p = now[i];
        const pull = 0.075 - 0.009 * i;
        p.vx = (p.vx + (goal.x - p.x) * pull * beats) * 0.76 ** beats;
        p.vy = (p.vy + (goal.y - p.y) * pull * beats) * 0.76 ** beats;
        p.x += p.vx * beats;
        p.y += p.vy * beats;
        moving ||= Math.abs(goal.x - p.x) + Math.abs(goal.y - p.y) + Math.abs(p.vx) + Math.abs(p.vy) > 0.3;
        dot.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`;
      });
      frame = moving ? requestAnimationFrame(step) : 0;
    };
    const go = (x: number, y: number) => {
      goal = { x, y };
      if (!frame) {
        last = 0;
        frame = requestAnimationFrame(step);
      }
    };
    const follow = (e: PointerEvent) => {
      const r = box.getBoundingClientRect();
      const clamp = (v: number, room: number) => Math.max(-room, Math.min(room, v));
      go(clamp(e.clientX - r.left - r.width / 2, Math.max(30, r.width / 2 - 90)), clamp(e.clientY - r.top - r.height * 0.54, r.height * 0.2));
    };
    const home = () => go(0, 0);
    box.addEventListener("pointermove", follow);
    box.addEventListener("pointerdown", follow);
    box.addEventListener("pointerleave", home);
    box.addEventListener("pointercancel", home);
    return () => {
      cancelAnimationFrame(frame);
      box.removeEventListener("pointermove", follow);
      box.removeEventListener("pointerdown", follow);
      box.removeEventListener("pointerleave", home);
      box.removeEventListener("pointercancel", home);
    };
  }, []);

  return (
    <div ref={stage} aria-hidden dir="ltr" data-persona={persona} className={`panel h-72 touch-pan-y select-none ${className}`}>
      <Person key={persona} persona={persona} />
      <div className="pointer-events-none absolute left-1/2 top-[54%]">
        <svg data-follow viewBox="-120 -120 240 240" className="absolute -left-[120px] -top-[120px] h-60 w-60 overflow-visible" fill="none" stroke="#8fb2ff" strokeWidth="1.5">
          <path d={`M${-RADIUS} 0A${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} 0`} strokeOpacity=".35" strokeDasharray="3 7" strokeLinecap="round" />
        </svg>
        {OFFSETS.map(({ x, y }, i) => (
          <span key={i} data-follow className="absolute" style={{ left: x - 28, top: y - 28 }}>
            <span key={foods[i]} className="pop grid h-14 w-14 place-items-center rounded-full border border-white/25 bg-[#14234d] text-white shadow-lift" style={{ animationDelay: `${i * 60}ms` }}>
              <svg viewBox="0 0 24 24" className="h-8 w-8" style={{ color: COLOURS[foods[i]] }} fill="currentColor" fillOpacity=".3" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round">
                <path d={FOOD[foods[i]]} />
              </svg>
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

const SKIN = "#e8b48c";
const HAIR = "#5b3a2e";
const INK = "#0c1630";

/** Simple figures that share one body, so that the four people look like one family. */
function Person({ persona }: { persona: Persona }) {
  return (
    <svg viewBox="0 0 200 180" className="rise-up absolute bottom-0 left-1/2 h-[66%] -translate-x-1/2" strokeLinecap="round" strokeLinejoin="round" fill="none">
      {persona === "gym" && (
        <>
          <path d="M66 180v-48q0-26 34-26t34 26v48Z" fill="#2c5cc5" />
          <path d="M70 124 50 92l6-34M130 124l20-32-6-34" stroke={SKIN} strokeWidth="15" />
          <path d="M30 52h140" stroke="#dfe8fb" strokeWidth="5" />
          <path d="M32 34v36M168 34v36" stroke="#86c5ff" strokeWidth="11" />
          <path d="M18 41v22M182 41v22" stroke="#8fb2ff" strokeWidth="8" />
          <path d="M100 96v14" stroke={SKIN} strokeWidth="14" />
          <circle cx="100" cy="80" r="21" fill={SKIN} />
          <path d="M79 78c0-16 9-23 21-23s21 7 21 23c-6-7-12-9-21-9s-15 2-21 9Z" fill={HAIR} />
          <path d="M79 74h42" stroke="#f0b41c" strokeWidth="4" />
        </>
      )}
      {persona === "women" && (
        <>
          <path d="M74 80c0-22 11-33 26-33s26 11 26 33c0 20 6 28 8 44H66c2-16 8-24 8-44Z" fill={HAIR} />
          <path d="M100 98v20" stroke={SKIN} strokeWidth="14" />
          <path d="M58 180c0-44 12-66 34-66 4 6 12 6 16 0 22 0 34 22 34 66Z" fill="#d6568f" />
          <circle cx="100" cy="82" r="21" fill={SKIN} />
          <path d="M79 82c1-17 9-25 21-25s20 8 21 25c-9-3-16-9-21-17-5 8-12 14-21 17Z" fill={HAIR} />
          <circle cx="100" cy="72" r="2.4" fill="#d6568f" />
          <path d="M74 150h52c0 15-11 23-26 23s-26-8-26-23Z" fill="#dfe8fb" />
          <path d="M82 150c0-10 7-13 12-9 3-8 14-7 15 0 6-3 10 2 9 9Z" fill="#4fae7a" />
          <path d="M66 138 76 160M134 138l-10 22" stroke={SKIN} strokeWidth="12" />
        </>
      )}
      {persona === "senior" && (
        <>
          <path d="M62 180v-36q0-30 38-30t38 30v36Z" fill="#6f86bd" />
          <path d="M100 116v64" stroke="#dfe8fb" strokeWidth="4" />
          <g transform="translate(0 15)">
            <path d="M100 88v24" stroke={SKIN} strokeWidth="14" />
          <circle cx="100" cy="70" r="21" fill={SKIN} />
          <path d="M79 72c-4-6-3-14 3-17M121 72c4-6 3-14-3-17M84 53c8-8 24-8 32 0" stroke="#eef2fb" strokeWidth="8" />
          <path d="M90 82q10-6 20 0" stroke="#eef2fb" strokeWidth="5" />
          <path d="M85 70a6 6 0 1 0 12 0 6 6 0 1 0-12 0M103 70a6 6 0 1 0 12 0 6 6 0 1 0-12 0M97 70h6" stroke={INK} strokeWidth="2.5" />
          </g>
          <path d="M136 136 150 142" stroke="#6f86bd" strokeWidth="14" />
          <path d="M156 180v-36q0-10-10-10" stroke="#f0b41c" strokeWidth="6" />
          <circle cx="154" cy="143" r="7" fill={SKIN} />
        </>
      )}
      {persona === "youth" && (
        <>
          <path d="M58 180v-40q0-14 14-14h56q14 0 14 14v40Z" fill="#15306f" />
          <path d="M66 180v-38q0-28 34-28t34 28v38Z" fill="#f0b41c" />
          <path d="M80 118v62M120 118v62" stroke="#15306f" strokeWidth="8" />
          <g transform="translate(0 15)">
            <path d="M100 86v24" stroke={SKIN} strokeWidth="14" />
          <circle cx="100" cy="68" r="21" fill={SKIN} />
          <path d="M78 66c-2-18 10-27 24-26 15 0 22 11 20 26-5-8-10-10-16-10-10 1-20 2-28 10Z" fill={HAIR} />
          <path d="M76 70c0-34 48-34 48 0" stroke="#86c5ff" strokeWidth="5" />
          <path d="M76 66v12M124 66v12" stroke="#86c5ff" strokeWidth="10" />
          </g>
        </>
      )}
      {persona !== "senior" && <path transform={`translate(0 ${persona === "gym" ? 0 : persona === "women" ? 4 : 5})`} d="M93 80v1M107 80v1M94 90q6 5 12 0" stroke={INK} strokeWidth="3" />}
    </svg>
  );
}
