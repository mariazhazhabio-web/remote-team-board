// End-to-end test in a real Chromium browser. The Open-Meteo API is mocked, so the test is fast, works offline
// and never depends on live weather.   Run: npm run test:e2e   (first time: npx playwright install chromium)
// No Playwright browser installed? Use one already on the computer: E2E_CHANNEL=msedge (or chrome) npm run test:e2e
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  const path = join("dist", req.url === "/" ? "index.html" : decodeURIComponent(req.url.split("?")[0]));
  try {
    res.writeHead(200, { "Content-Type": types[extname(path)] ?? "application/octet-stream" }).end(await readFile(path));
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

const cebu = { id: 1717512, name: "Cebu City", admin1: "Central Visayas", country: "Philippines", latitude: 10.3167, longitude: 123.8907, timezone: "Asia/Manila" };
let weatherCalls = 0;
let failWeatherOnce = false;

const browser = await chromium.launch(process.env.E2E_CHANNEL ? { channel: process.env.E2E_CHANNEL } : {});
const results = [];
const check = async (name, fn) => {
  try { await fn(); results.push(`ok   ${name}`); } catch (e) { results.push(`FAIL ${name}: ${e.message}`); }
};

const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "Asia/Manila" });
await context.route("https://geocoding-api.open-meteo.com/**", (route) => {
  const q = new URL(route.request().url()).searchParams.get("name");
  route.fulfill({ json: q.toLowerCase().startsWith("ceb") ? { results: [cebu] } : {}, headers: { "Access-Control-Allow-Origin": "*" } });
});
await context.route("https://api.open-meteo.com/**", (route) => {
  weatherCalls++;
  if (failWeatherOnce) { failWeatherOnce = false; return route.fulfill({ status: 500, body: "{}", headers: { "Access-Control-Allow-Origin": "*" } }); }
  route.fulfill({ json: { current: { time: "2026-11-28T12:00", interval: 900, temperature_2m: 29.6, weather_code: 2, is_day: 1 } }, headers: { "Access-Control-Allow-Origin": "*" } });
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.goto(base);

await check("empty state offers an example team", async () => {
  await page.getByRole("button", { name: "Load example team" }).click();
  assert.equal(await page.locator(".card").count(), 3);
  await page.getByText("30°C · Partly cloudy").first().waitFor();
  assert.match(await page.locator(".overlap__summary").textContent(), /no time when everyone is working|Everyone is working/);
});

await check("city search works with the keyboard and adds a teammate", async () => {
  const input = page.getByRole("combobox", { name: "Add a teammate's city" });
  await input.fill("Cebu");
  await page.getByRole("option", { name: /Cebu City/ }).waitFor();
  assert.equal(await input.getAttribute("aria-expanded"), "true");
  await input.press("ArrowDown");
  await input.press("Enter");
  assert.equal(await page.locator(".card").count(), 4);
  assert.equal(await input.inputValue(), "");
});

await check("no-match searches say so", async () => {
  await page.getByRole("combobox").fill("Qqqzz");
  await page.getByText("No places match “Qqqzz”.").waitFor();
  await page.getByRole("combobox").fill("");
});

await check("overlap updates when hours change", async () => {
  // Remove everyone except the two Manila-time teammates, then they overlap fully.
  for (const name of ["Remove Project lead", "Remove Client"]) await page.getByRole("button", { name }).click();
  await page.locator(".overlap__summary", { hasText: "Everyone is working for" }).waitFor();
  const times = page.locator('input[type="time"]');
  await times.nth(0).fill("13:00");
  await page.locator(".overlap__summary", { hasText: "4 h" }).waitFor(); // 13:00–17:00 shared with 09:00–17:00
});

await check("weather errors can be retried", async () => {
  failWeatherOnce = true;
  const before = weatherCalls;
  await page.getByRole("combobox").fill("Cebu");
  await page.getByRole("option", { name: /Cebu City/ }).click();
  await page.getByText(/answered with an error \(500\)/).waitFor();
  await page.getByRole("button", { name: "Retry" }).click();
  await page.locator(".card").last().getByText("30°C").waitFor();
  assert.ok(weatherCalls >= before + 2);
});

await check("team survives a reload", async () => {
  const count = await page.locator(".card").count();
  await page.reload();
  await page.locator(".card").first().waitFor();
  assert.equal(await page.locator(".card").count(), count);
});

for (const width of [320, 375, 768, 1280]) {
  await check(`no sideways scrolling at ${width}px`, async () => {
    await page.setViewportSize({ width, height: 800 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 0, `overflow ${overflow}px`);
  });
}

await check("accessibility basics", async () => {
  const problems = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll("input, select, textarea").forEach((f) => { if (!f.labels?.length && !f.getAttribute("aria-label")) out.push(`unlabelled ${f.type}`); });
    document.querySelectorAll("button").forEach((b) => { if (!b.textContent.trim() && !b.getAttribute("aria-label")) out.push("unnamed button"); });
    if (document.querySelectorAll("h1").length !== 1) out.push("h1 count");
    if (!document.documentElement.lang) out.push("no lang");
    return out;
  });
  assert.deepEqual(problems, []);
});

await check("no console errors (including Content-Security-Policy violations)", async () => {
  // The browser logs the 500 we injected on purpose in the retry test; anything else is a real problem.
  assert.deepEqual(errors.filter((e) => !/status of 500/.test(e)), []);
});

await browser.close();
server.close();
console.log(results.join("\n"));
const failed = results.filter((r) => r.startsWith("FAIL")).length;
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
