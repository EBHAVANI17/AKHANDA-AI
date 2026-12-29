"use client";

import { useEffect, useRef } from "react";
import { animate, onScroll, stagger } from "animejs";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Anime.js: the words of a title turn up one after another. Split by words only, because Indian letters join. */
export function Words({ text }: { text: string }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (still()) return;
    const words = box.current!.querySelectorAll("[data-word]");
    const run = animate(words, { y: ["0.7em", "0em"], rotateX: [-70, 0], opacity: [0, 1], duration: 900, delay: stagger(80), ease: "outExpo" });
    return () => {
      run.revert();
    };
  }, [text]);
  return (
    <span ref={box} className="perspective-[900px]">
      {text.split(" ").map((word, i) => (
        <span key={`${i}-${word}`}>
          {i > 0 && " "}
          <span data-word className="inline-block origin-bottom">
            {word}
          </span>
        </span>
      ))}
    </span>
  );
}

/** Anime.js: a number counts up to its value. */
export function CountUp({ value }: { value: number }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (still()) return;
    const at = { n: 0 };
    const node = box.current!;
    const run = animate(at, { n: value, duration: 1100, ease: "outExpo", onUpdate: () => (node.textContent = String(Math.round(at.n))) });
    return () => {
      run.cancel();
      node.textContent = String(value);
    };
  }, [value]);
  return <span ref={box}>{value}</span>;
}

/** Anime.js: the children pop in from the middle outwards when they are scrolled into view. */
export function Ripple({ className, children }: { className?: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (still()) return;
    const node = box.current!;
    const run = animate(node.children, {
      scale: [0.7, 1],
      y: [24, 0],
      duration: 900,
      delay: stagger(28, { from: "center" }),
      ease: "outElastic(1, .7)",
      autoplay: onScroll({ target: node, enter: "bottom top" }),
    });
    return () => {
      run.revert();
    };
  }, []);
  return (
    <div ref={box} className={className}>
      {children}
    </div>
  );
}
