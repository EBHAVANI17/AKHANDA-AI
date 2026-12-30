import type { TextKey } from "./app-state";
import type { Intake } from "./phone-scans";

/**
 * Daily amounts for an adult that Indian food labels are measured against:
 * FSSAI, Food Safety and Standards (Labelling and Display) Regulations, 2020.
 */
export const DAILY: { field: keyof Intake; label: TextKey; unit: string; limit: number }[] = [
  { field: "added_sugars_g", label: "added_sugar", unit: "g", limit: 50 },
  { field: "sodium_mg", label: "sodium", unit: "mg", limit: 2000 },
  { field: "saturated_fat_g", label: "saturated_fat", unit: "g", limit: 22 },
  { field: "energy_kcal", label: "energy", unit: "kcal", limit: 2000 },
];

const DAY = 86_400_000;
const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);

export const sameDay = (iso: string, now: number) => midnight(Date.parse(iso)) === midnight(now);

/** Days until the date on the pack, counted on from what was left on the day of the scan. */
export const daysLeft = (scannedAt: string, remaining: number, now: number) => remaining - Math.round((midnight(now) - midnight(Date.parse(scannedAt))) / DAY);

/** A calendar entry on the last day, with a reminder at 9 in the morning three days before, or one day before when time is short. */
export function calendarFile(title: string, days: number, now: number): Blob {
  const at = new Date(midnight(now));
  at.setDate(at.getDate() + days);
  const date = [at.getFullYear(), at.getMonth() + 1, at.getDate()].map((n) => String(n).padStart(2, "0")).join("");
  const text = title.replace(/[\r\n]+/g, " ").replace(/([\\;,])/g, "\\$1");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Akhanda//Food Scanner//EN", "BEGIN:VEVENT",
    `UID:${now}-${date}@akhanda`, `DTSTAMP:${new Date(now).toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART;VALUE=DATE:${date}`, `SUMMARY:${text}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${text}`, `TRIGGER:${days > 3 ? "-P2DT15H" : "-PT15H"}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ];
  return new Blob([lines.join("\r\n")], { type: "text/calendar" });
}
