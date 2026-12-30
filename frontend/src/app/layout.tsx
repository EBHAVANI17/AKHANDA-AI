import type { Metadata, Viewport } from "next";
import {
  Anek_Bangla,
  Anek_Devanagari,
  Anek_Gujarati,
  Anek_Gurmukhi,
  Anek_Kannada,
  Anek_Malayalam,
  Anek_Odia,
  Anek_Tamil,
  Anek_Telugu,
  Bricolage_Grotesque,
  Noto_Sans_Meetei_Mayek,
  Noto_Sans_Ol_Chiki,
  Plus_Jakarta_Sans,
} from "next/font/google";
import { AppShell } from "@/components/AppShell";
import { AppProvider } from "@/lib/app-state";
import "./globals.css";

// Bricolage Grotesque for titles and buttons, Plus Jakarta Sans for reading.
// Anek is one family drawn in India for the Indian scripts. A browser downloads a script only when the page shows it.
const latin = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--f-latin", display: "swap" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-display", display: "swap" });
const devanagari = Anek_Devanagari({ preload: false, variable: "--f-deva", display: "swap" });
const bengali = Anek_Bangla({ preload: false, variable: "--f-beng", display: "swap" });
const gujarati = Anek_Gujarati({ preload: false, variable: "--f-gujr", display: "swap" });
const gurmukhi = Anek_Gurmukhi({ preload: false, variable: "--f-guru", display: "swap" });
const kannada = Anek_Kannada({ preload: false, variable: "--f-knda", display: "swap" });
const malayalam = Anek_Malayalam({ preload: false, variable: "--f-mlym", display: "swap" });
const odia = Anek_Odia({ preload: false, variable: "--f-orya", display: "swap" });
const tamil = Anek_Tamil({ preload: false, variable: "--f-taml", display: "swap" });
const telugu = Anek_Telugu({ preload: false, variable: "--f-telu", display: "swap" });
const olChiki = Noto_Sans_Ol_Chiki({ preload: false, variable: "--f-olck", display: "swap" });
const meetei = Noto_Sans_Meetei_Mayek({ preload: false, variable: "--f-mtei", display: "swap" });
const FONTS = [latin, display, devanagari, bengali, gujarati, gurmukhi, kannada, malayalam, odia, tamil, telugu, olChiki, meetei].map((f) => f.variable).join(" ");

export const metadata: Metadata = {
  title: "Akhanda Food Scanner",
  description:
    "Scan packaged food and hear about its additives, sugar, salt and allergens in English or any of 22 Indian languages.",
  appleWebApp: { capable: true, title: "Akhanda", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#eef1f6",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The provider sets lang and dir once the saved language is known
    <html lang="en" className={FONTS} suppressHydrationWarning>
      <body className="min-h-dvh font-sans antialiased">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
