import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Akhanda Food Scanner | Sarvam AI",
  description: "Scan any packaged food for preservatives, sugar, skin/hormonal triggers, and future health risks with multilingual voice reports.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
