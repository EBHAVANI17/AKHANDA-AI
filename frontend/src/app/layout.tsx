import type { Metadata, Viewport } from "next";
import { AppShell } from "@/components/AppShell";
import { AppProvider } from "@/lib/app-state";
import "./globals.css";

export const metadata: Metadata = {
  title: "Akhanda Food Scanner",
  description:
    "Scan packaged food and hear about its additives, sugar, salt and allergens in English or any of 22 Indian languages.",
  appleWebApp: { capable: true, title: "Akhanda", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#090d16",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // The provider sets lang and dir once the saved language is known
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-dvh antialiased">
        <AppProvider>
          <AppShell>{children}</AppShell>
        </AppProvider>
      </body>
    </html>
  );
}
