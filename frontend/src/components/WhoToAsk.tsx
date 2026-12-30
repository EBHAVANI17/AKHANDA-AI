"use client";

import { useApp } from "@/lib/app-state";
import type { ProductData } from "@/lib/types";
import { Building, CircleAlert, Phone, ShieldCheck, Stethoscope } from "./icons";
import { English } from "./ui";

// Official numbers: foodregulatory.fssai.gov.in/helpdesk and consumerhelpline.gov.in (checked December 2026)
const FSSAI = "1800112100";
const CONSUMER = "1915";

/** Toll-free numbers and emails printed on the pack. Only what the photo shows, never a guess. */
export function printedContacts(text: string): { phones: string[]; emails: string[] } {
  const phones = (text.match(/\b1800[\s-]?\d{2,4}[\s-]?\d{3,4}\b/g) ?? []).map((p) => p.replace(/\D/g, "")).filter((p) => p !== FSSAI && p.length >= 10 && p.length <= 12);
  const emails = text.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/gi) ?? [];
  return { phones: [...new Set(phones)].slice(0, 2), emails: [...new Set(emails.map((e) => e.toLowerCase()))].slice(0, 2) };
}

/** Every report ends with real people to ask, because a label scan cannot answer everything. */
export function WhoToAsk({ product }: { product: ProductData }) {
  const { t, en } = useApp();
  const { phones, emails } = printedContacts(product.raw_ocr_text ?? "");
  const maker = product.manufacturer_company || product.brand;
  const links = [...phones.map((p) => [`tel:${p}`, p]), ...emails.map((e) => [`mailto:${e}`, e])];

  return (
    <section className="card p-6 sm:p-8">
      <h2 className="text-xl font-semibold">{t("who_ask_title")}</h2>
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        <Ask Icon={Stethoscope}>
          {t("ask_doctor")}
          <English text={en("ask_doctor")} />
        </Ask>
        <Ask Icon={Building}>
          {t("ask_company")}
          {maker && <bdi className="mt-1 block font-semibold text-ink">{maker}</bdi>}
          {links.map(([href, text]) => (
            <Call key={href} href={href} text={text} />
          ))}
          {links.length > 0 && <span className="block text-sm text-muted">{t("ask_printed")}</span>}
        </Ask>
        {product.kind !== "medicine" && (
          <Ask Icon={ShieldCheck}>
            {t("ask_food")}
            <Call href={`tel:${FSSAI}`} text="1800 112 100" />
          </Ask>
        )}
        <Ask Icon={Phone}>
          {t("ask_buy")}
          <Call href={`tel:${CONSUMER}`} text={CONSUMER} />
        </Ask>
      </ul>
    </section>
  );
}

function Ask({ Icon, children }: { Icon: typeof Phone; children: React.ReactNode }) {
  return (
    <li className="flex gap-3 rounded-2xl border border-line bg-mist p-4 leading-relaxed text-body">
      <Icon className="mt-0.5 h-6 w-6 shrink-0 text-cobalt" aria-hidden />
      <div className="min-w-0">{children}</div>
    </li>
  );
}

function Call({ href, text }: { href: string; text: string }) {
  return (
    <a href={href} className="flex min-h-11 items-center text-lg font-semibold text-cobalt underline underline-offset-4">
      <bdi dir="ltr">{text}</bdi>
    </a>
  );
}

/** Says plainly what is missing, so that a gap is never mistaken for good news. */
export function Unconfirmed({ missing }: { missing: string[] }) {
  const { t } = useApp();
  if (missing.length === 0) return null;
  return (
    <section className="card flex gap-3 text-body">
      <CircleAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-700" aria-hidden />
      <div>
        <h2 className="text-lg font-semibold text-ink">{t("gaps_title")}</h2>
        <p className="mt-1 font-medium">{missing.join(", ")}</p>
        <p className="mt-1 text-sm">{t("gaps_text")}</p>
      </div>
    </section>
  );
}
