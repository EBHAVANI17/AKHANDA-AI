import { expect, test, type Page } from "@playwright/test";
import { LANGUAGES, RTL } from "../src/lib/languages";
import report from "./report.json" with { type: "json" };

const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
const PHOTO = { name: "label.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64") };

/** Answers every call to our API and to the login service; anything not listed fails the test's request with 404. */
async function mock(page: Page, routes: Record<string, unknown> = {}, signedIn = false) {
  const requests: { path: string; body: string; auth?: string }[] = [];
  await page.route("http://api.test/**", async (route) => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS });
    const path = new URL(request.url()).pathname;
    requests.push({ path, body: request.postData() ?? "", auth: request.headers().authorization });
    const answer = routes[path];
    if (typeof answer === "number") return route.fulfill({ status: answer, headers: CORS, json: { detail: "x" } });
    return route.fulfill({ status: answer === undefined ? 404 : 200, headers: CORS, json: answer ?? {} });
  });
  let session = signedIn;
  await page.route("**/api/neon-auth/**", (route) => {
    const path = route.request().url();
    if (path.endsWith("/token")) {
      const claims = Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 900 })).toString("base64url");
      return session ? route.fulfill({ json: { token: `x.${claims}.x` } }) : route.fulfill({ status: 401, json: {} });
    }
    session = !path.endsWith("/sign-out");
    return route.fulfill({ json: {} });
  });
  return requests;
}

const fits = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const scanPhoto = (page: Page) => page.locator("input[type=file]").first().setInputFiles(PHOTO);

test("every language fits the screen and keeps English beside the warnings", async ({ page }) => {
  test.setTimeout(120_000);
  await mock(page, { "/api/analyze/label": report, "/api/translate": 503 });
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  for (const { code } of LANGUAGES) {
    await page.locator("header select").selectOption(code);
    await expect(page.locator("html")).toHaveAttribute("dir", RTL.includes(code) ? "rtl" : "ltr");
    await expect(page.getByText("High risk").first()).toBeVisible();
    await expect(page.getByText("Allergy warning").first()).toBeVisible();
    await fits(page);
  }
  for (const path of ["/", "/profile", "/login", "/history", "/privacy"]) {
    await page.goto(path);
    await fits(page);
  }
});

test("allergies saved on the phone are sent with the photo and shown first", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Peanut" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Peanut" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("link", { name: "Scan", exact: true }).click();
  await scanPhoto(page);
  const alert = page.getByRole("alert").filter({ hasText: "cashew" });
  await expect(alert).toBeVisible();
  await expect(page.getByText("That does not prove they are absent")).toBeVisible();
  const sent = requests.find((r) => r.path === "/api/analyze/label")!.body;
  expect(sent).toContain('"sensitivities":["peanut"]');
  expect(sent).toContain('"share_health_with_ai":false');
});

test("an unknown barcode asks for a photo and keeps the number", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report });
  await page.goto("/app");
  await page.getByLabel("Or type the barcode number").fill("8901058851298");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("This barcode is not in our list")).toBeVisible();
  await scanPhoto(page);
  await expect(page.getByText("High risk").first()).toBeVisible();
  expect(requests.at(-1)!.body).toContain("8901058851298");
});

test("a barcode result says it comes from a public list and offers a photo", async ({ page }) => {
  await mock(page, { "/api/analyze/barcode": { ...report, product: { ...report.product, source: "open_food_facts" } } });
  await page.goto("/app");
  await page.getByLabel("Or type the barcode number").fill("8901058851298");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("This comes from a public food list")).toBeVisible();
  await expect(page.getByText("Take a photo", { exact: true })).toBeVisible();
});

test("a medicine shows facts and the doctor notice, never a score, in every language", async ({ page }) => {
  test.setTimeout(120_000);
  const medicine = {
    product: { ...report.product, kind: "medicine", product_name: "Dolo 650", brand: null, ingredients_text: "Paracetamol IP 650 mg" },
    report: {
      ...report.report, health_score: null, overall_verdict: "insufficient_data", allergen_alerts: [], language: "en-IN",
      medicine: {
        ingredients: [{ name: "Paracetamol", used_for: "Fever and mild to moderate pain.", caution: "Too much can harm the liver." }],
        prescription_only: true,
      },
    },
  };
  const requests = await mock(page, { "/api/analyze/label": medicine, "/api/translate": 503, "/api/analyze/manual": report });
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByText("Fever and mild to moderate pain.")).toBeVisible();
  for (const { code } of LANGUAGES) {
    await page.locator("header select").selectOption(code);
    await expect(page.getByText("Please contact a doctor or pharmacist before taking it").first()).toBeVisible();
    await expect(page.getByText("/100")).toHaveCount(0);
    await fits(page);
  }
  await page.locator("header select").selectOption("en-IN");
  await expect(page.getByText("Ask about this food")).toHaveCount(0);
  await page.getByRole("button", { name: "This is food, not a medicine" }).click();
  await expect(page.getByText("High risk").first()).toBeVisible();
  expect(requests.at(-1)!.body).toContain('"kind":"food"');
});

test("the admin page shows failures and fits a phone", async ({ page }) => {
  await mock(page, {
    "/api/me": { id: "u1", email: "boss@example.test", role: "admin" },
    "/api/admin/overview": {
      stats: { total_users: 1, total_scans: 2, scans_24h: 2, collected_products: 0, total_reviews: 0, flagged_reviews: 0 },
      health_24h: [{ name: "POST /api/analyze/label", total: 9, failed: 3, average_ms: 8200, slowest_ms: 14000 }],
      daily_unit_cap: 5000, daily_units: [], recent_scans: [], recent_reviews: [], collected_products: [],
    },
  }, true);
  await page.goto("/admin");
  await expect(page.getByRole("row", { name: /analyze\/label 9 3 8.2 s/ })).toBeVisible();
  await fits(page);
});

for (const [status, message] of [[429, "reached the limit"], [503, "service is busy"], [502, "could not be read"]] as const) {
  test(`error ${status} is explained`, async ({ page }) => {
    await mock(page, { "/api/analyze/label": status });
    await page.goto("/app");
    await scanPhoto(page);
    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByText("Take a photo", { exact: true })).toBeVisible();
  });
}

test("sign in, history and deleting data", async ({ page }) => {
  const scan = { id: "s1", product_name: "Kaju Biskut", verdict: "high_risk", health_score: 16, created_at: "2026-12-28T10:00:00Z" };
  const requests = await mock(page, {
    "/api/me": { id: "u1", email: "a@example.test", role: "user" },
    "/api/me/scans": { scans: [scan] },
    "/api/me/scans/s1": report,
  });
  await page.goto("/history");
  await page.locator("main").getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("a@example.test");
  await page.getByLabel("Password").fill("long-enough");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/app");
  await page.getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: /^16/ }).click();
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  expect(requests.find((r) => r.path === "/api/me/scans")!.auth).toMatch(/^Bearer /);
  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Your data has been deleted.")).toBeVisible();
});

test("guests cannot open the admin page", async ({ page }) => {
  await mock(page);
  await page.goto("/admin");
  await expect(page.getByText("This page is for admins.")).toBeVisible();
});

test("the app can be installed on a phone", async ({ request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
});
