"use client";

import { useState } from "react";
import { Plus, X } from "@/components/icons";
import { useApp, type TextKey } from "@/lib/app-state";
import type { AgeGroup, HealthGoal } from "@/lib/types";
import { FoodArc, personaOf } from "./FoodArc";
import { FOODS } from "./ReportView";
import { Both, Notice } from "./ui";

// Every answer here changes what the label rules check; see _health_warnings in rule_engine.py
export const AGES: { id: AgeGroup; label: TextKey }[] = [
  { id: "child", label: "who_child" },
  { id: "teen", label: "who_teen" },
  { id: "adult", label: "who_adult" },
  { id: "senior", label: "who_senior" },
];
export const CONDITIONS: { id: HealthGoal; label: TextKey }[] = [
  { id: "diabetes_metabolic", label: "goal_diabetes" },
  { id: "high_blood_pressure", label: "condition_bp" },
  { id: "heart_cholesterol", label: "condition_heart" },
  { id: "kidney_disease", label: "condition_kidney" },
  { id: "hormonal_pcos", label: "goal_pcos" },
  { id: "pregnancy", label: "condition_pregnancy" },
];
const GOALS: { id: HealthGoal; label: TextKey }[] = [
  { id: "general_wellness", label: "goal_general" },
  { id: "low_sugar", label: "goal_low_sugar" },
  { id: "weight_loss", label: "goal_weight" },
  { id: "skin_acne_sensitive", label: "goal_skin" },
  { id: "gut_preservative_sensitive", label: "goal_gut" },
];
const MAX_FOODS = 20;

const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

function Choice({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={`chip ${on ? "chip-on" : ""}`}>
      {children}
    </button>
  );
}

export function WhoField() {
  const { t, profile, updateProfile } = useApp();
  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold text-ink">{t("who_title")}</h2>
      <FoodArc persona={personaOf(profile)} />
      <div className="grid gap-2 sm:grid-cols-2">
        {AGES.map(({ id, label }) => (
          <Choice key={id} on={profile.age_group === id} onClick={() => updateProfile({ age_group: profile.age_group === id ? null : id })}>
            {t(label)}
          </Choice>
        ))}
      </div>
    </section>
  );
}

function GoalChips({ list }: { list: { id: HealthGoal; label: TextKey }[] }) {
  const { profile, updateProfile } = useApp();
  return (
    <div className="flex flex-wrap gap-2">
      {list.map(({ id, label }) => (
        <Choice key={id} on={profile.goals.includes(id)} onClick={() => updateProfile({ goals: toggle(profile.goals, id) })}>
          <Both k={label} />
        </Choice>
      ))}
    </div>
  );
}

export function ConditionsField() {
  const { t } = useApp();
  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold text-ink">{t("conditions_title")}</h2>
      <GoalChips list={CONDITIONS} />
    </section>
  );
}

export function GoalsField() {
  const { t } = useApp();
  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold text-ink">{t("goals_title")}</h2>
      <GoalChips list={GOALS} />
    </section>
  );
}

export function FoodsField() {
  const { t, profile, updateProfile } = useApp();
  const [other, setOther] = useState("");
  const { sensitivities } = profile;
  const custom = sensitivities.filter((s) => !FOODS.some((f) => f.value === s));
  const needsAi = !profile.share_health_with_ai && custom.some((s) => /[^\x00-\x7f]/.test(s));

  return (
    <section className="card space-y-3">
      <h2 className="text-lg font-semibold text-ink">{t("avoid_title")}</h2>
      <p className="text-sm text-muted">{t("avoid_help")}</p>
      <div className="flex flex-wrap gap-2">
        {FOODS.map(({ value, label }) => (
          <Choice key={value} on={sensitivities.includes(value)} onClick={() => updateProfile({ sensitivities: toggle(sensitivities, value) })}>
            <Both k={label} />
          </Choice>
        ))}
        {custom.map((value) => (
          <button key={value} type="button" aria-label={`${t("delete")}: ${value}`} onClick={() => updateProfile({ sensitivities: toggle(sensitivities, value) })} className="chip chip-on">
            {value}
            <X className="h-4 w-4" aria-hidden />
          </button>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const value = other.trim();
          if (value && !sensitivities.includes(value)) updateProfile({ sensitivities: [...sensitivities, value] });
          setOther("");
        }}
      >
        <input value={other} maxLength={60} onChange={(e) => setOther(e.target.value)} placeholder={t("avoid_other")} aria-label={t("avoid_other")} className="field min-w-0 flex-1" />
        <button type="submit" disabled={!other.trim() || sensitivities.length >= MAX_FOODS} aria-label={t("add")} className="btn-soft shrink-0">
          <Plus className="h-5 w-5" aria-hidden />
        </button>
      </form>
      {needsAi && <Notice tone="bad">{t("avoid_script_note")}</Notice>}
    </section>
  );
}
