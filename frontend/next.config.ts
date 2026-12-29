import type { NextConfig } from "next";

const securityHeaders = [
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
