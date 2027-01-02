"use client";

import { useEffect, useRef, useState } from "react";
import { useApp, type TextKey } from "@/lib/app-state";
import type { UserProfile } from "@/lib/types";

/** Photo-like pictures made by AI, cut out, without brands. Their files are in public/food. */
export type FoodName =
  | "apple" | "banana" | "biscuit" | "bowl" | "bread" | "chips" | "cookies" | "drink" | "egg" | "leaf" | "milk" | "noodles" | "nuts" | "salt" | "shaker" | "tea";
export type Persona = "gym" | "women" | "senior" | "youth";

/** What each person's report looks at first on a label, with foods they often buy. The people are made by AI and do not exist. */
export const PERSONAS: { id: Persona; label: TextKey; checks: TextKey[]; foods: FoodName[] }[] = [
  { id: "gym", label: "goal_general", checks: ["protein", "energy", "added_sugar", "fat"], foods: ["banana", "egg", "shaker", "nuts", "milk"] },
  { id: "women", label: "goal_low_sugar", checks: ["added_sugar", "carbohydrate", "fibre", "additives"], foods: ["leaf", "apple", "bowl", "nuts", "milk"] },
  { id: "senior", label: "who_senior", checks: ["sodium", "sugar", "saturated_fat", "fibre"], foods: ["bread", "salt", "tea", "apple", "milk"] },
  { id: "youth", label: "who_adult", checks: ["added_sugar", "energy", "additives", "fat"], foods: ["cookies", "drink", "chips", "noodles", "biscuit"] },
];

export function personaOf(profile: UserProfile): Persona {
  if (profile.goals.includes("hormonal_pcos") || profile.goals.includes("pregnancy")) return "women";
  if (profile.age_group === "senior") return "senior";
  return profile.age_group === "child" || profile.age_group === "teen" ? "youth" : "gym";
}

const RADIUS = 114;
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
    let held = 0; // when a mouse or finger last moved here
    let seen = false;
    const room = () => Math.max(30, box.clientWidth / 2 - 90);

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
      // The person leans to where the arc has gone
      const lean = Math.max(-1, Math.min(1, now[0].x / room()));
      const person = box.querySelector<HTMLElement>("[data-person]");
      if (person) person.style.transform = `translateX(${(lean * 14).toFixed(1)}px) rotate(${(lean * 4).toFixed(2)}deg)`;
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
      held = Date.now();
      const r = box.getBoundingClientRect();
      const clamp = (v: number, most: number) => Math.max(-most, Math.min(most, v));
      go(clamp(e.clientX - r.left - r.width / 2, room()), clamp(e.clientY - r.top - r.height * 0.5, r.height * 0.16));
    };
    const home = () => go(0, 0);
    box.addEventListener("pointermove", follow);
    box.addEventListener("pointerdown", follow);
    box.addEventListener("pointerleave", home);
    box.addEventListener("pointercancel", home);

    // Left alone, the person glances about, which also shows phone users that the arc moves
    const glances = [-0.7, 0.6, 0, 0.8, -0.4, 0];
    let turn = 0;
    const idle = setInterval(() => {
      if (seen && Date.now() - held > 4000) go(glances[turn++ % glances.length] * 45, 0);
    }, 2600);
    const watch = new IntersectionObserver(([entry]) => (seen = entry.isIntersecting));
    watch.observe(box);
    return () => {
      clearInterval(idle);
      watch.disconnect();
      cancelAnimationFrame(frame);
      box.removeEventListener("pointermove", follow);
      box.removeEventListener("pointerdown", follow);
      box.removeEventListener("pointerleave", home);
      box.removeEventListener("pointercancel", home);
    };
  }, []);

  return (
    <div ref={stage} aria-hidden dir="ltr" data-persona={persona} className={`relative isolate h-80 touch-pan-y select-none overflow-hidden sky text-brand ${className}`}>
      {/* Rings like those round a printed offer */}
      <span className="absolute left-1/2 top-[62%] -z-10 aspect-square w-[34rem] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3.5rem] border-white/50" />
      <span className="absolute left-1/2 top-[62%] -z-10 aspect-square w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/70" />
      <div className="pointer-events-none absolute left-1/2 top-1/2">
        <svg data-follow viewBox="-160 -160 320 320" className="absolute -left-40 -top-40 h-80 w-80 overflow-visible" fill="none" stroke="currentColor" strokeWidth="2">
          <path d={`M${-RADIUS} 0A${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} 0`} strokeOpacity=".55" strokeDasharray="2 8" strokeLinecap="round" />
        </svg>
        {OFFSETS.map(({ x, y }, i) => (
          <span key={i} data-follow className="absolute" style={{ left: x - 36, top: y - 36 }}>
            <span className="float block" style={{ animationDelay: `${i * -1.3}s` }}>
              <Food key={foods[i]} name={foods[i]} className="pop h-18 w-18 max-w-none object-contain" style={{ animationDelay: `${i * 60}ms` }} />
            </span>
          </span>
        ))}
      </div>
      {/* In front, so that no food ever covers the face */}
      <div className="pointer-events-none absolute inset-x-0 -bottom-5 flex h-[76%] justify-center">
        <Person key={persona} persona={persona} className="h-full w-auto max-w-none origin-bottom" />
      </div>
    </div>
  );
}

/** One cut-out food or pack. Decoration only. */
export function Food({ name, eager, className = "", style }: { name: FoodName; eager?: boolean; className?: string; style?: React.CSSProperties }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already small, and the same file is used at every size
    <img src={`/food/${name}.webp`} alt="" loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} style={style} className={`drop-shadow-[0_10px_12px_rgb(7_25_55/0.35)] ${className}`} />
  );
}

/** A picture of one of the four people, cut out. */
export function Person({ persona, eager, className = "" }: { persona: Persona; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- already small, and the same file is used at every size
    <img src={`/people/${persona}.webp`} alt="" width={920} height={1000} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} data-person className={className} />
  );
}

/** Four tiles with a person in each. One is open at a time: the one under the mouse or finger, else the next in turn. Decoration only. */
export function People({ className = "" }: { className?: string }) {
  const { t } = useApp();
  const [open, setOpen] = useState(1); // starts with the one who smiles at you
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const next = setInterval(() => setOpen((i) => (i + 1) % PERSONAS.length), 3200);
    return () => clearInterval(next);
  }, [held]);
  return (
    <div aria-hidden dir="ltr" onPointerLeave={() => setHeld(false)} className={`flex select-none gap-2 sm:gap-3 ${className}`}>
      {PERSONAS.map(({ id, label }, i) => (
        <div
          key={id}
          onPointerEnter={() => {
            setHeld(true);
            setOpen(i);
          }}
          className={`relative min-w-0 basis-0 transition-[flex-grow] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${open === i ? "grow-[5]" : "grow"}`}
        >
          <span className={`absolute inset-x-0 bottom-0 top-[25%] rounded-3xl sm:rounded-[2rem] ${open === i ? "sky" : "bg-lilac"}`} />
          {/* Open at the top, so that the head stands out above the tile */}
          <div className="absolute inset-0 overflow-hidden rounded-b-3xl sm:rounded-b-[2rem]">
            <Person persona={id} eager className={`absolute bottom-0 left-1/2 w-auto max-w-none origin-bottom -translate-x-1/2 transition-[height] duration-700 ease-[cubic-bezier(0.2,0.8,0.2,1)] ${open === i ? "h-[98%]" : "h-[64%]"}`} />
          </div>
          <span className={`tag absolute bottom-4 left-4 max-w-[calc(100%-2rem)] truncate transition-opacity duration-300 ${open === i ? "opacity-100 delay-300" : "opacity-0"}`}>{t(label)}</span>
        </div>
      ))}
    </div>
  );
}
