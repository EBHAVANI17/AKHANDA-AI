"use client";

import { useEffect, useRef } from "react";
import type { TextKey } from "@/lib/app-state";
import type { UserProfile } from "@/lib/types";

export type Persona = "gym" | "women" | "senior" | "youth";

/** What each person's report looks at first on a label, with foods they often buy. */
export const PERSONAS: { id: Persona; label: TextKey; checks: TextKey[]; foods: string[]; glow: string }[] = [
  { id: "gym", label: "goal_weight", checks: ["protein", "energy", "added_sugar", "fat"], foods: ["banana", "egg", "shaker", "nuts", "milk"], glow: "#2f6bff" },
  { id: "women", label: "goal_pcos", checks: ["added_sugar", "carbohydrate", "fibre", "additives"], foods: ["leaf", "apple", "bowl", "nuts", "biscuit"], glow: "#e0358f" },
  { id: "senior", label: "who_senior", checks: ["sodium", "sugar", "saturated_fat", "fibre"], foods: ["bread", "salt", "tea", "apple", "milk"], glow: "#129c86" },
  { id: "youth", label: "who_teen", checks: ["added_sugar", "energy", "additives", "fat"], foods: ["biscuit", "drink", "chips", "banana", "egg"], glow: "#8b5cff" },
];

export function personaOf(profile: UserProfile): Persona {
  if (profile.goals.includes("hormonal_pcos") || profile.goals.includes("pregnancy")) return "women";
  if (profile.age_group === "senior") return "senior";
  return profile.age_group === "child" || profile.age_group === "teen" ? "youth" : "gym";
}

const VIEWS = 9; // must match the pictures in public/people
const RADIUS = 122;
const COUNT = 5;
// From left to right over the top, in the order of the foods
const OFFSETS = Array.from({ length: COUNT }, (_, i) => {
  const angle = Math.PI * (1 - (0.06 + (0.88 * i) / (COUNT - 1)));
  return { x: Math.round(RADIUS * Math.cos(angle)), y: Math.round(-RADIUS * Math.sin(angle)) };
});

/** Foods in an arc round a person. The arc follows the mouse or finger, each food a little later than the last. Decoration only. */
export function FoodArc({ persona, className = "" }: { persona: Persona; className?: string }) {
  const stage = useRef<HTMLDivElement>(null);
  const { foods, glow } = PERSONAS.find((p) => p.id === persona)!;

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
      // The person turns to look where the arc has gone
      const look = Math.max(-1, Math.min(1, now[0].x / room()));
      const view = Math.round(((look + 1) / 2) * (VIEWS - 1));
      const person = box.querySelector<HTMLElement>("[data-person]");
      if (person) person.style.objectPosition = `${(view / (VIEWS - 1)) * 100}% 50%`;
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
      if (seen && Date.now() - held > 4000) go(glances[turn++ % glances.length] * Math.min(room(), 120), 0);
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
    <div ref={stage} aria-hidden dir="ltr" data-persona={persona} className={`panel h-80 touch-pan-y select-none ${className}`}>
      <span className="absolute inset-0 -z-10 transition-colors duration-700" style={{ background: `radial-gradient(70% 75% at 50% 85%, ${glow}, transparent 75%)` }} />
      <div className="pointer-events-none absolute left-1/2 top-1/2">
        <svg data-follow viewBox="-160 -160 320 320" className="absolute -left-40 -top-40 h-80 w-80 overflow-visible" fill="none" stroke="#fff" strokeWidth="1.5">
          <path d={`M${-RADIUS} 0A${RADIUS} ${RADIUS} 0 0 1 ${RADIUS} 0`} strokeOpacity=".4" strokeDasharray="2 8" strokeLinecap="round" />
        </svg>
        {OFFSETS.map(({ x, y }, i) => (
          <span key={i} data-follow className="absolute" style={{ left: x - 32, top: y - 32 }}>
            <span className="float block" style={{ animationDelay: `${i * -1.3}s` }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- already the size it is shown at */}
              <img key={foods[i]} src={`/people/f_${foods[i]}.webp`} alt="" width={160} height={160} loading="lazy" draggable={false} className="pop h-16 w-16 max-w-none drop-shadow-[0_10px_12px_rgb(0_0_0/0.45)]" style={{ animationDelay: `${i * 60}ms` }} />
            </span>
          </span>
        ))}
      </div>
      {/* In front, so that no food ever covers the face */}
      <div className="absolute pointer-events-none inset-x-0 bottom-0 flex h-[74%] justify-center">
        <Person key={persona} persona={persona} className="rise-up h-full w-auto max-w-none" />
      </div>
    </div>
  );
}

/** One of the four people, looking to a side: 0 is far left, 8 far right. All nine views are in one picture. */
export function Person({ persona, eager, className = "" }: { persona: Persona; eager?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a strip of views: the image service would only blur it
    <img src={`/people/${persona}.webp`} alt="" width={VIEWS * 560} height={560} loading={eager ? "eager" : "lazy"} decoding="async" draggable={false} data-person className={`aspect-square object-cover object-center ${className}`} />
  );
}

const FAMILY: { id: Persona; place: string }[] = [
  { id: "senior", place: "bottom-0 left-[2%] w-[72%]" },
  { id: "youth", place: "bottom-0 right-[1%] w-[74%]" },
  { id: "gym", place: "bottom-0 left-[-6%] w-[52%]" },
  { id: "women", place: "bottom-0 right-[-7%] w-[52%]" },
];

/** All four people together, looking at the mouse. Decoration only. */
export function Family({ className = "" }: { className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const people = [...box.current!.querySelectorAll<HTMLElement>("[data-person]")];
    const look = (e: PointerEvent) => {
      for (const person of people) {
        const r = person.getBoundingClientRect();
        const side = Math.max(-1, Math.min(1, ((e.clientX - r.left - r.width / 2) / window.innerWidth) * 2));
        person.style.objectPosition = `${(Math.round(((side + 1) / 2) * (VIEWS - 1)) / (VIEWS - 1)) * 100}% 50%`;
      }
    };
    window.addEventListener("pointermove", look, { passive: true });
    return () => window.removeEventListener("pointermove", look);
  }, []);
  return (
    <div ref={box} aria-hidden dir="ltr" className={`select-none ${className}`}>
      <span className="absolute -inset-[20%] -z-10 bg-[radial-gradient(32%_34%_at_34%_64%,#2f6bff99,transparent),radial-gradient(32%_34%_at_66%_64%,#e0358f80,transparent),radial-gradient(30%_30%_at_50%_38%,#8b5cff66,transparent)]" />
      {FAMILY.map(({ id, place }) => (
        <Person key={id} persona={id} eager className={`absolute h-auto max-w-none ${place}`} />
      ))}
    </div>
  );
}
