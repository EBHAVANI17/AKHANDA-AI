import { defineConfig, devices } from "@playwright/test";

// Phone sizes in Chromium. Safari behaves differently in places, so still try a real iPhone before a release.
const PORT = 3200;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "en-IN",
    screenshot: "only-on-failure",
    channel: process.env.CI ? undefined : "chrome", // the installed browser, so nothing is downloaded
  },
  projects: [
    { name: "android", use: { ...devices["Pixel 7"] } },
    { name: "iphone-size", use: { ...devices["iPhone 15"], browserName: "chromium" } },
    { name: "small-phone", use: { ...devices["Pixel 7"], viewport: { width: 320, height: 568 } } },
  ],
  webServer: {
    command: `npm run build && npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 180_000,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      NEXT_PUBLIC_API_BASE_URL: "http://api.test",
      NEON_AUTH_BASE_URL: "http://127.0.0.1:9/unused", // sign-in is mocked in the browser
    },
  },
});
