import type { NextConfig } from "next";

const API = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8010";
const LIVE = process.env.NEXT_PUBLIC_NEON_REALTIME_URL || ""; // the admin page's live feed
const DEV = process.env.NODE_ENV === "development"; // the development tools use eval

const contentPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${DEV ? " 'unsafe-eval'" : ""}`, // Next.js starts each page with inline scripts
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self' ${API} ${LIVE} ${LIVE.replace(/^http/, "ws")}${DEV ? " ws:" : ""}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  devIndicators: false, // the developer badge covers the first tab on a phone
  output: "standalone",
  outputFileTracingRoot: import.meta.dirname, // not the repository root, which has its own lockfile
  // Tests build into their own folder so that they never disturb a running `next dev`
  distDir: process.env.NEXT_DIST_DIR || ".next",
  headers: async () => [{ source: "/(.*)", headers: securityHeaders }],
};

export default nextConfig;
