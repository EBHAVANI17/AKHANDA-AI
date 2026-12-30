"use client";

import { Notice } from "@/components/ui";
import { useApp, useTranslated } from "@/lib/app-state";

// Changing what this page promises means changing POLICY_VERSION in backend/app/routers/account.py too
const SECTIONS: { title: string; points: string[] }[] = [
  {
    title: "What stays on your phone",
    points: [
      "Your age group, health conditions, goals, allergies, foods to avoid and language are saved on this phone, not in your account.",
      "If you scan without an account, your last 30 reports are saved on this phone. A saved report can show which of your allergies or health conditions matched. Anyone who uses this phone can open them.",
      "The packs you mark as saved or used up, and what you say you ate in the last 7 days, are remembered on this phone. You can delete all of this in your profile.",
    ],
  },
  {
    title: "What is sent when you scan",
    points: [
      "The label photo is sent to Sarvam AI to read the text. Location details inside the photo are removed first. Our server does not keep the photo.",
      "A barcode is looked up in Open Food Facts, a public food database.",
      "To suggest healthier packs, our server asks Open Food Facts for one kind of food, such as biscuits. Nothing about you is sent to it.",
      "Your age group, health conditions, goals and allergies go to our server with each scan, and when it looks for healthier packs, so that it can check them against the label. For guests they are not stored.",
      "These answers go to the AI company only if you turn on sharing in your profile.",
      "When you listen to, translate or ask about a report, that text is sent to Sarvam AI. It can include an allergy or health warning.",
      "If Sarvam AI is busy, label text may go to another AI company that we have set up as a backup.",
    ],
  },
  {
    title: "What we keep",
    points: [
      "If you sign in, we keep your email, your scan reports and your reviews. A saved report can show which of your allergies or health conditions matched.",
      "If you sign in with Google, Google gives our login service your name, email and profile picture address. We never see your Google password.",
      "For guests we keep the product name and the result, without anything that identifies you.",
      "To prevent misuse we count requests using a scrambled form of your internet address, and delete those counts after 14 days.",
      "Scans are deleted after one year.",
    ],
  },
  {
    title: "Your choices",
    points: [
      "You can use the scanner without an account.",
      "In your profile you can download or delete everything we keep about you. Your login itself is held by Neon Auth and is not removed by that button.",
    ],
  },
];

export default function PrivacyPage() {
  const { t, profile } = useApp();
  const { tr, status } = useTranslated(
    SECTIONS.flatMap((s) => [s.title, ...s.points]),
    profile.language
  );
  return (
    <div className="enter mx-auto max-w-4xl space-y-5">
      <h1 className="text-3xl font-semibold tracking-tight text-ink">{t("privacy")}</h1>
      {status === "working" && <Notice>{t("translating")}</Notice>}
      {status === "failed" && <Notice>{t("translate_failed")}</Notice>}
      {SECTIONS.map((section) => (
        <section key={section.title} className="card space-y-2">
          <h2 className="text-lg font-semibold text-ink">{tr(section.title)}</h2>
          <ul className="list-disc space-y-2 ps-5 text-base leading-relaxed text-body">
            {section.points.map((point) => (
              <li key={point}>{tr(point)}</li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
