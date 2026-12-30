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
    if (path.includes("/get-session")) {
      if (path.includes("neon_auth_session_verifier=good")) session = true;
      return route.fulfill({ json: { user: session ? { name: "Asha", email: "a@example.test" } : null } });
    }
    if (path.endsWith("/sign-in/social")) return route.fulfill({ json: { url: "https://accounts.google.test/start" } });
    session = !path.endsWith("/sign-out");
    return route.fulfill({ json: {} });
  });
  return requests;
}

/** Most tests are about a phone where the health questions were already answered. */
const answered = (page: Page) =>
  page.addInitScript(() => localStorage.getItem("akhanda_profile") ?? localStorage.setItem("akhanda_profile", JSON.stringify({ health_asked: true, language: "en-IN" })));

const fits = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

const scanPhoto = (page: Page) => page.locator("input[type=file]").first().setInputFiles(PHOTO);

async function chooseLanguage(page: Page, code: string) {
  await page.locator("header button[aria-haspopup=dialog]").click();
  await page.locator(`dialog [data-language="${code}"]`).click();
}

test("every language fits the screen and keeps English beside the warnings", async ({ page }) => {
  test.setTimeout(120_000);
  await mock(page, { "/api/analyze/label": report, "/api/translate": 503 });
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  for (const { code } of LANGUAGES) {
    await chooseLanguage(page, code);
    await expect(page.locator("html")).toHaveAttribute("dir", RTL.includes(code) ? "rtl" : "ltr");
    await expect(page.getByText("High risk").first()).toBeVisible();
    await expect(page.getByText("Allergy warning").first()).toBeVisible();
    await fits(page);
  }
  for (const path of ["/", "/profile", "/login", "/history", "/privacy", "/home", "/login/done", "/welcome", "/compare", "/additives", "/today", "/card"]) {
    await page.goto(path);
    await fits(page);
  }
});

const SCANS = ["high_risk", "safe", "high_risk", "insufficient_data"].map((verdict, i) => ({
  id: `s${i + 1}`, product_name: `Pack ${i + 1}`, verdict, health_score: verdict === "insufficient_data" ? null : 16 + i, created_at: "2026-12-28T10:00:00Z",
}));
const ACCOUNT = { "/api/me": { id: "u1", email: "a@example.test", role: "user" }, "/api/me/scans": { scans: SCANS }, "/api/me/scans/s1": report };

test("the landing page and the user's home page fit in every language", async ({ page }) => {
  test.setTimeout(120_000);
  await mock(page, ACCOUNT, true);
  await answered(page);
  for (const path of ["/", "/home"]) {
    await page.goto(path);
    await expect(page.getByRole("link", { name: "Start scanning" }).first()).toBeVisible();
    for (const { code } of LANGUAGES) {
      await chooseLanguage(page, code);
      await expect(page.locator("html")).toHaveAttribute("dir", RTL.includes(code) ? "rtl" : "ltr");
      await fits(page);
    }
    await chooseLanguage(page, "en-IN");
  }
});

test("the landing page leads a guest to the scanner and to sign-in", async ({ page }) => {
  await mock(page);
  await page.goto("/");
  await expect(page.getByText("Example report")).toBeVisible();
  await expect(page.locator("nav")).toHaveCount(0);
  await page.getByRole("button", { name: /Hindi/ }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "hi");
  await page.getByRole("button", { name: "English" }).click();
  await page.locator("main").getByRole("link", { name: "Sign in" }).click();
  await expect(page.getByRole("button", { name: "Continue with Google" })).toBeVisible();
  await page.goBack();
  await page.getByRole("link", { name: "Start scanning" }).first().click();
  await expect(page.getByText("Take a photo", { exact: true })).toBeVisible();
  await expect(page.locator("nav").getByRole("link")).toHaveCount(4);
});

test("the Google button opens Google", async ({ page }) => {
  await mock(page);
  await page.route("https://accounts.google.test/**", (route) => route.fulfill({ body: "Google page" }));
  await page.goto("/login");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await expect(page.getByText("Google page")).toBeVisible();
});

test("coming back from Google opens the user's home page", async ({ page }) => {
  await mock(page, ACCOUNT);
  await answered(page);
  await page.goto("/login/done?neon_auth_session_verifier=good");
  await page.waitForURL("**/home");
  await expect(page.getByRole("heading", { name: "Welcome, Asha" })).toBeVisible();
  await expect(page.locator("dl")).toContainText("Packs scanned4");
  await expect(page.locator("dl")).toContainText("High-risk packs2");
  await expect(page.locator("main li.card")).toHaveCount(3);
  await expect(page.locator("nav").getByRole("link")).toHaveCount(5);
  await page.locator("main li.card").getByRole("link", { name: /Pack 1/ }).click();
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { name: "Welcome, Asha" })).toBeVisible();
});

for (const query of ["", "?error=access_denied", "?neon_auth_session_verifier=used"]) {
  test(`an unfinished Google sign-in is explained (${query || "no code"})`, async ({ page }) => {
    await mock(page, ACCOUNT);
    await page.goto(`/login/done${query}`);
    await expect(page.getByText("The Google sign-in did not finish")).toBeVisible();
    await expect(page).toHaveURL(/\/login\/done$/);
  });
}

test("the sign-in service is reached only from this site and only for listed calls", async ({ request }) => {
  const google = (origin?: string) =>
    request.post("/api/neon-auth/sign-in/social", { headers: origin ? { origin } : {}, data: { callbackURL: "https://evil.test" } });
  expect((await google("https://evil.test")).status()).toBe(403);
  expect((await google()).status()).toBe(403);
  expect((await google("null")).status()).toBe(403);
  expect((await google("http://localhost:3200")).status()).toBe(503); // allowed through; the test login service is switched off
  expect((await request.get("/api/neon-auth/list-sessions")).status()).toBe(404);
});

test("the first visit after sign-in asks about health, once, and the answers go with a scan", async ({ page }) => {
  const requests = await mock(page, { ...ACCOUNT, "/api/analyze/label": report }, true);
  await page.goto("/home");
  await page.waitForURL("**/welcome");
  await page.getByRole("button", { name: "60 or older" }).click();
  await page.getByRole("button", { name: "High blood pressure" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Peanut" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Lose weight" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  await page.waitForURL("**/home");
  await expect(page.getByText("60 or older")).toBeVisible();
  await expect(page.getByText("High blood pressure")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome, Asha" })).toBeVisible();
  await page.locator("nav").getByRole("link", { name: "Scan", exact: true }).click();
  await scanPhoto(page);
  await expect(page.getByText("High risk").first()).toBeVisible();
  const sent = requests.find((r) => r.path === "/api/analyze/label")!.body;
  for (const part of ['"age_group":"senior"', "high_blood_pressure", "weight_loss", '"sensitivities":["peanut"]']) expect(sent).toContain(part);
});

test("the health questions can be skipped", async ({ page }) => {
  await mock(page, ACCOUNT, true);
  await page.goto("/home");
  await page.getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Asha" })).toBeVisible();
});

test("the user's home page asks guests to sign in", async ({ page }) => {
  await mock(page);
  await page.goto("/home");
  await expect(page.getByText("Sign in to see your own page")).toBeVisible();
});

test("allergies saved on the phone are sent with the photo and shown first", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report });
  await page.goto("/profile");
  await page.getByRole("button", { name: "Peanut" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: "Peanut" })).toHaveAttribute("aria-pressed", "true");
  await page.locator("nav").getByRole("link", { name: "Scan", exact: true }).click();
  await scanPhoto(page);
  const alert = page.getByRole("alert").filter({ hasText: "cashew" });
  await expect(alert).toBeVisible();
  await expect(page.getByText("That does not prove they are absent")).toBeVisible();
  const sent = requests.find((r) => r.path === "/api/analyze/label")!.body;
  expect(sent).toContain('"sensitivities":["peanut"]');
  expect(sent).toContain('"share_health_with_ai":false');
});

test("a report says what it could not confirm and who to ask", async ({ page }) => {
  const product = {
    ...report.product, manufacturer_company: null, expiry_date: null,
    raw_ocr_text: "Customer care: 1800-425-1234, Care@Maker.example FSSAI Lic. No. 10012022000123, 1800 112 100",
    nutrition: { ...report.product.nutrition, sodium_mg: null },
  };
  await mock(page, { "/api/analyze/label": { ...report, product } });
  await page.goto("/app");
  await scanPhoto(page);
  const gaps = page.locator("section", { has: page.getByRole("heading", { name: "What we could not confirm" }) });
  await expect(gaps).toContainText("Expiry date");
  await expect(gaps).toContainText("Company that makes it");
  const ask = page.locator("section", { has: page.getByRole("heading", { name: "Who to ask" }) });
  // Only the numbers printed on the pack and the two official helplines, each once; a licence number is not a phone number
  expect(await ask.getByRole("link").evaluateAll((links) => links.map((a) => a.getAttribute("href")))).toEqual([
    "tel:18004251234", "mailto:care@maker.example", "tel:1800112100", "tel:1915",
  ]);
  await expect(page.getByText("Ask about this food")).toBeVisible();
});

/** Holds the scan until the test lets it finish. */
async function slowScan(page: Page) {
  let finish = () => {};
  const gate = new Promise<void>((resolve) => (finish = resolve));
  await page.route("http://api.test/api/analyze/label", async (route) => {
    await gate;
    await route.fallback();
  });
  return finish;
}
const ANSWER = { question: "Is it fine for my child?", answer_text: "Only now and then.", language: "en-IN", audio_base64: null, mime_type: null };

test("a question typed while the pack is being read is answered with the report", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report, "/api/voice-qa": ANSWER });
  const finish = await slowScan(page);
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByText("Reading the label")).toBeVisible();
  await page.getByLabel("What do you want to know about this pack?").fill("Is it fine for my child?");
  await page.getByLabel("What do you want to know about this pack?").blur();
  expect(requests.filter((r) => r.path === "/api/voice-qa")).toHaveLength(0); // no answer before the product is known
  finish();
  await expect(page.getByText("Only now and then.")).toBeVisible();
  const asked = requests.filter((r) => r.path === "/api/voice-qa");
  expect(asked).toHaveLength(1);
  expect(asked[0].body).toContain("Is it fine for my child?");
  await fits(page);
});

test("a half-typed question is kept, not sent, when the report opens", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report, "/api/voice-qa": ANSWER });
  const finish = await slowScan(page);
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByLabel("What do you want to know about this pack?").fill("Is it fi");
  finish();
  await expect(page.getByLabel("Ask about this food")).toHaveValue("Is it fi");
  expect(requests.filter((r) => r.path === "/api/voice-qa")).toHaveLength(0);
});

test("a question still being spoken when the scan ends is sent as voice", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  });
  const requests = await mock(page, { "/api/analyze/label": report, "/api/voice-qa": ANSWER });
  const finish = await slowScan(page);
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByRole("button", { name: "Ask by voice" }).click();
  await expect(page.getByText("Listening. Tap to finish.")).toBeVisible();
  await page.waitForTimeout(500);
  finish();
  await expect(page.getByText("Only now and then.")).toBeVisible();
  expect(requests.filter((r) => r.path === "/api/voice-qa")).toHaveLength(1);
});

test("an unknown barcode asks for a photo and keeps the number", async ({ page }) => {
  const requests = await mock(page, { "/api/analyze/label": report });
  await page.goto("/app");
  await page.getByLabel("Or type the barcode number").fill("8901058851298");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("This barcode is not in our list")).toBeVisible();
  await scanPhoto(page);
  await expect(page.getByText("High risk").first()).toBeVisible();
  expect(requests.findLast((r) => r.path === "/api/analyze/label")!.body).toContain("8901058851298");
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
    await chooseLanguage(page, code);
    await expect(page.getByText("Please contact a doctor or pharmacist before taking it").first()).toBeVisible();
    await expect(page.getByText("/100")).toHaveCount(0);
    await fits(page);
  }
  await chooseLanguage(page, "en-IN");
  await expect(page.getByText("Ask about this food")).toHaveCount(0);
  await page.getByRole("button", { name: "This is food, not a medicine" }).click();
  await expect(page.getByText("High risk").first()).toBeVisible();
  expect(requests.findLast((r) => r.path === "/api/analyze/manual")!.body).toContain('"kind":"food"');
});

test("the admin page shows how many people use the app, failures, and fits a phone", async ({ page }) => {
  await mock(page, {
    "/api/me": { id: "u1", email: "boss@example.test", role: "admin" },
    "/api/admin/overview": {
      stats: { total_users: 1, new_users_7d: 1, active_users_24h: 1, active_users_7d: 1, total_scans: 2, scans_24h: 2, collected_products: 0, total_reviews: 0, flagged_reviews: 0 },
      health_24h: [{ name: "POST /api/analyze/label", total: 9, failed: 3, average_ms: 8200, slowest_ms: 14000 }],
      daily_people: [{ day: "2026-12-29", accounts: 12, guests: 30, scans: 55 }, { day: "2026-12-28", accounts: 0, guests: 0, scans: 0 }],
      daily_unit_cap: 5000, daily_units: [], recent_scans: [], recent_reviews: [], collected_products: [],
    },
  }, true);
  await page.goto("/admin");
  await expect(page.getByRole("row", { name: "29 Dec 42 12 30 55" })).toBeVisible();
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
  await answered(page);
  await page.goto("/history");
  await page.locator("main").getByRole("link", { name: "Sign in" }).click();
  await page.getByLabel("Email").fill("a@example.test");
  await page.getByLabel("Password").fill("long-enough");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL("**/home");
  await page.locator("nav").getByRole("link", { name: "History" }).click();
  await page.getByRole("link", { name: /^16/ }).click();
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  expect(requests.find((r) => r.path === "/api/me/scans")!.auth).toMatch(/^Bearer /);
  await page.locator("nav").getByRole("link", { name: "Profile" }).click();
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

test("the phone reads the report when our voice service is down", async ({ page }) => {
  await page.addInitScript(() => {
    const said: string[] = [];
    Object.assign(window, { said });
    Object.defineProperty(window, "SpeechSynthesisUtterance", {
      value: class { lang = ""; voice = null; onend = null; onerror = null; constructor(public text: string) {} },
    });
    Object.defineProperty(window, "speechSynthesis", {
      value: { getVoices: () => [{ lang: "en-IN" }], speak: (u: { text: string }) => void (u.text && said.push(u.text)), cancel: () => {} },
    });
  });
  await mock(page, { "/api/analyze/label": report, "/api/tts": 503, "/api/translate": 503 });
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByRole("button", { name: "Listen to the report" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { said: string[] }).said)).toHaveLength(1);
  // No voice for this language on the phone: say so instead of staying silent
  await page.getByRole("button", { name: "Stop" }).click();
  await page.evaluate(() => Object.assign(window.speechSynthesis, { getVoices: () => [] }));
  await page.getByRole("button", { name: "Listen to the report" }).click();
  await expect(page.getByRole("button", { name: "Stop" })).toHaveCount(0);
  await expect(page.getByText("The service is busy", { exact: false })).toBeVisible();
});

test("a visitor without a pack can open the example report, with their own allergies", async ({ page }) => {
  await mock(page, { "/api/analyze/manual": report });
  await page.goto("/app");
  const sent = page.waitForRequest("**/api/analyze/manual");
  await page.getByRole("button", { name: "Example report" }).click();
  const body = (await sent).postDataJSON();
  expect(body.product.product_name).toBe("Cashew biscuits");
  expect(body.profile).toBeTruthy();
  await expect(page.getByText("Example report")).toBeVisible();
  await expect(page.getByRole("button", { name: "Listen to the report" })).toBeVisible();
  await page.getByRole("button", { name: "Scan another" }).click();
  await expect(page.getByRole("button", { name: "Example report" })).toBeVisible();
});

test("foods follow the finger round the chosen person", async ({ page }) => {
  await mock(page);
  await page.goto("/");
  const senior = page.getByRole("button", { name: "60 or older" });
  await senior.click();
  await expect(senior).toHaveAttribute("aria-pressed", "true");
  const stage = page.locator("[data-persona=senior]");
  await stage.scrollIntoViewIfNeeded();
  const box = (await stage.boundingBox())!;
  const food = stage.locator("[data-follow]").last();
  const before = (await food.boundingBox())!;
  await stage.dispatchEvent("pointermove", { clientX: box.x + box.width - 5, clientY: box.y + 20 });
  await expect.poll(async () => (await food.boundingBox())!.x - before.x).toBeGreaterThan(20);
  await expect(stage.locator("[data-person]")).toHaveAttribute("style", /rotate\([1-4]/);
  await fits(page);
});

/** The report of another pack, better than the usual one. */
const OATS = {
  product: { ...report.product, product_name: "Plain oats", nutrition: { ...report.product.nutrition, sugars_g: 1, added_sugars_g: 0, sodium_mg: 5 } },
  report: { ...report.report, health_score: 92, overall_verdict: "safe", allergen_alerts: [], preservatives_and_additives: [] },
};

test("a guest's scans stay on the phone, can be found, saved, compared and deleted", async ({ page }) => {
  const routes: Record<string, unknown> = { "/api/analyze/label": report };
  const requests = await mock(page, routes);
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  await page.getByRole("button", { name: "Scan another" }).click();
  await expect(page.locator("aside li.card")).toHaveCount(1);
  routes["/api/analyze/label"] = OATS;
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: "Plain oats" })).toBeVisible();
  await page.getByRole("button", { name: "Save: Plain oats" }).click();

  await page.locator("nav").getByRole("link", { name: "History" }).click();
  const rows = page.locator("main li.card");
  await expect(rows).toHaveCount(2);
  await expect(page.getByText("saved only on this phone")).toBeVisible();
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "Saved", exact: true }).click();
  await page.getByRole("button", { name: "High risk" }).click();
  await expect(rows).toHaveCount(1);
  await page.getByRole("button", { name: "High risk" }).click();
  await page.getByLabel("Search").fill("OATS");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Plain oats");
  await page.getByLabel("Search").fill("");
  await fits(page);

  await page.getByRole("link", { name: "Compare" }).click();
  const salt = page.locator("dl > div", { hasText: "Sodium" });
  await expect(salt.locator("dd").first()).toContainText("5 mg"); // the newest pack is on the left
  await expect(salt.locator("dd").first().getByLabel("Good points")).toBeVisible();
  await expect(salt.locator("dd").last().getByLabel("Good points")).toHaveCount(0);
  await fits(page);

  await page.reload();
  await page.locator("nav").getByRole("link", { name: "History" }).click();
  await rows.first().getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Plain oats" })).toBeVisible();
  await page.locator("nav").getByRole("link", { name: "History" }).click();
  await page.getByRole("button", { name: "Delete: Plain oats" }).click();
  await expect(rows).toHaveCount(1);
  await page.locator("nav").getByRole("link", { name: "Profile" }).click();
  await page.getByRole("button", { name: "Delete all my data" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(page.getByText("Your data has been deleted.")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("akhanda_scans"))).toBe("[]");
  expect(requests.filter((r) => r.path.startsWith("/api/me"))).toHaveLength(0);
});

test("a scan kept by an account is not copied to the phone, and the example is not kept", async ({ page }) => {
  await mock(page, { ...ACCOUNT, "/api/analyze/label": { ...report, scan_id: "s1" }, "/api/analyze/manual": report }, true);
  await answered(page);
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
  await page.getByRole("button", { name: "Scan another" }).click();
  await page.getByRole("button", { name: "Example report" }).click();
  await expect(page.getByRole("button", { name: "Listen to the report" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("akhanda_scans"))).toBeNull();
});

test("a corrected scan replaces the wrong one", async ({ page }) => {
  await mock(page, { "/api/analyze/label": report, "/api/analyze/manual": OATS });
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByText("Correct what was read").click();
  await page.getByRole("button", { name: "Check again" }).click();
  await expect(page.getByRole("heading", { name: "Plain oats" })).toBeVisible();
  await page.locator("nav").getByRole("link", { name: "History" }).click();
  await expect(page.locator("main li.card")).toHaveCount(1);
});

test("a photo can be dragged onto the page, and another kind of file is explained", async ({ page }) => {
  await mock(page, { "/api/analyze/label": report });
  await page.goto("/app");
  const zone = page.locator("fieldset > header");
  await expect(page.locator("fieldset")).toBeEnabled();
  const file = (name: string, type: string, base64: string) =>
    page.evaluateHandle(([n, t, b]) => {
      const data = new DataTransfer();
      data.items.add(new File([Uint8Array.from(atob(b), (c) => c.charCodeAt(0))], n, { type: t }));
      return data;
    }, [name, type, base64]);
  await zone.dispatchEvent("drop", { dataTransfer: await file("a.txt", "text/plain", "aGk=") });
  await expect(page.getByText("This photo could not be used")).toBeVisible();
  await zone.dispatchEvent("drop", { dataTransfer: await file("label.png", "image/png", PHOTO.buffer.toString("base64")) });
  await expect(page.getByRole("heading", { name: report.product.product_name })).toBeVisible();
});

test("sharing sends the result but nothing about the person", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "share", { value: async (data: unknown) => void Object.assign(window, { shared: data }) });
  });
  await mock(page, { "/api/analyze/label": report });
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByRole("button", { name: "Share" }).click();
  const { text } = await page.evaluate(() => (window as unknown as { shared: { text: string } }).shared);
  expect(text).toContain(report.product.product_name);
  expect(text).toContain("High risk");
  for (const alert of report.report.allergen_alerts) expect(text).not.toContain(alert);
});

test("the additive guide finds a code however it is written", async ({ page }) => {
  await mock(page);
  await page.goto("/additives");
  for (const query of ["102", "INS 102", "e102", "tartraz"]) {
    await page.getByLabel("Search").fill(query);
    await expect(page.locator("main li")).toHaveCount(1);
    await expect(page.locator("main li")).toContainText("Tartrazine");
  }
  await page.locator("main summary").click();
  await expect(page.locator("main li")).toContainText("Synthetic azo dye");
  await page.getByLabel("Search").fill("");
  await page.getByRole("button", { name: /^High concern/ }).click();
  await expect(page.locator("main li")).toHaveCount(24);
  await fits(page);
});

const PACK = { product_name: "Oat biscuits", brand: "Test", barcode: "12345678", health_score: 82, verdict: "safe", additives: 0, nutrition: OATS.product.nutrition };

test("a bad score comes with better packs, or says that there are none", async ({ page }) => {
  const routes: Record<string, unknown> = { "/api/analyze/label": report, "/api/alternatives": { items: [PACK] } };
  const requests = await mock(page, routes);
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByText("Oat biscuits")).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Food Facts" })).toHaveAttribute("href", /12345678$/);
  await fits(page);
  for (const [answer, text] of [[{ items: [] }, "We found no better pack"], [502, "Something went wrong"]] as const) {
    routes["/api/alternatives"] = answer;
    await page.getByRole("button", { name: "Scan another" }).click();
    await scanPhoto(page);
    await expect(page.locator("section", { hasText: "Healthier packs" }).last()).toContainText(text);
  }
  const before = requests.filter((r) => r.path === "/api/alternatives").length;
  routes["/api/analyze/label"] = OATS;
  await page.getByRole("button", { name: "Scan another" }).click();
  await scanPhoto(page);
  await expect(page.getByRole("heading", { name: "Plain oats" })).toBeVisible();
  expect(requests.filter((r) => r.path === "/api/alternatives")).toHaveLength(before);
});

test("what was eaten adds up for today and can be taken out", async ({ page }) => {
  await mock(page, { "/api/analyze/label": report });
  await answered(page);
  await page.addInitScript(() => {
    const at = new Date(Date.now() - 2 * 86_400_000).toISOString();
    localStorage.setItem("akhanda_eaten", JSON.stringify([{ id: "old", at, name: "Eaten earlier", amount: "1 g", energy_kcal: 9000, added_sugars_g: 900, saturated_fat_g: 90, sodium_mg: 9000 }]));
  });
  await page.goto("/app");
  await scanPhoto(page);
  await page.getByLabel("How much did you eat?").fill("50");
  await page.getByRole("button", { name: "I ate this" }).click();
  await page.locator("article").getByRole("link", { name: "What you ate today" }).click();
  await page.waitForURL("**/today");
  await expect(page.getByText("Eaten earlier")).toHaveCount(0);
  const sugar = Math.round((report.product.nutrition.added_sugars_g / 2) * 10) / 10;
  await expect(page.locator("main li", { hasText: "Added sugar" })).toContainText(`${sugar} / 50 g`);
  await fits(page);
  await page.getByRole("button", { name: /^Delete: / }).click();
  await expect(page.getByText("Nothing here yet")).toBeVisible();
  await expect(page.locator("main li", { hasText: "Added sugar" })).toContainText("0 / 50 g");
});

test("the allergy card speaks another language and keeps the English", async ({ page }) => {
  await mock(page);
  await page.addInitScript(() => localStorage.setItem("akhanda_profile", JSON.stringify({ health_asked: true, language: "en-IN", sensitivities: ["peanut", "kiwi"] })));
  await page.goto("/card");
  const card = page.locator("[data-card]");
  await expect(card).toContainText("I must not eat these foods");
  await page.locator("main select").selectOption("ta-IN");
  await expect(card).toHaveAttribute("lang", "ta");
  await expect(card).toContainText("சாப்பிடக்கூடாது");
  await expect(card).toContainText("I must not eat these foods");
  await expect(card).toContainText("Peanut");
  await expect(card).toContainText("kiwi");
  await expect(page.locator("html")).toHaveAttribute("lang", "en"); // the app itself stays as it was
  await page.locator("main select").selectOption("ur-IN");
  await expect(card).toHaveAttribute("dir", "rtl");
  await fits(page);
});

test("packs that expire soon are listed, go into the calendar and can be ticked off", async ({ page }) => {
  const scan = (id: string, days_remaining: number | null, ago = 0) => ({ ...SCANS[0], id, product_name: `Pack ${id}`, days_remaining, created_at: new Date(Date.now() - ago * 86_400_000).toISOString() });
  await mock(page, { ...ACCOUNT, "/api/me/scans": { scans: [scan("soon", 12, 2), scan("gone", 1, 3), scan("far", 200), scan("none", null)] } }, true);
  await answered(page);
  await page.goto("/today");
  const rows = page.locator("section", { hasText: "Packs to use first" }).locator("li");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("Expired");
  await expect(rows.last()).toContainText("Days left: 10");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Add to calendar: Pack soon" }).click();
  expect((await file).suggestedFilename()).toBe("akhanda.ics");
  await page.getByRole("button", { name: "Delete: Pack gone" }).click();
  await expect(rows).toHaveCount(1);
  await page.reload();
  await expect(rows).toHaveCount(1);
});

test("a report prints as one plain page", async ({ page }) => {
  await mock(page, { "/api/analyze/label": report });
  await page.goto("/app");
  await scanPhoto(page);
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator("nav")).toBeHidden();
  await expect(page.locator("main").locator("a:visible, button:visible")).toHaveCount(0);
  await expect(page.locator("article:visible")).toHaveCount(1);
  await expect(page.locator("article:visible")).toContainText(report.product.ingredients_text);
  const pdf = (await page.pdf({ format: "A4", preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
});
