// Measures the live app and saves small summaries in docs/metrics/ (explained in docs/metrics.md).
//   npm run metrics                      all steps
//   npm run metrics -- api bundle        only some: lighthouse, lighthouse-throttled, accessibility, api, bundle
//   BASE_URL=...                         another app (default: the live site)
//   LOCAL_URL=http://localhost:5173      also times /score and /match there; start it freshly for a real cold request
// Gentle on the server: one request at a time, and only demo addresses, so Nominatim is not asked.
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BASE = (process.env.BASE_URL || "https://getlagecheck.duckdns.org").replace(/\/$/, "");
const LOCAL = process.env.LOCAL_URL?.replace(/\/$/, "");
const LIGHTHOUSE = "13.9.1";
const RUNS = 3;                  // Lighthouse runs per page and mode
const WARM = 20;                 // warm API requests per endpoint
const OUT = fileURLToPath(new URL("../../docs/metrics/", import.meta.url));
const DIST = fileURLToPath(new URL("../dist/", import.meta.url));

// demo addresses, with their points (backend/app/demo_data/addresses.json)
const LEO = { address: "Leopoldstraße 50, München", lat: 48.1578048, lon: 11.5853266 };
const HERZOG = { address: "Herzogstraße 61, München", lat: 48.162454, lon: 11.5759519 };
const SIEGFRIED = { address: "Siegfriedstraße 11, München", lat: 48.1631897, lon: 11.5840622 };
const point = (a) => `${a.lat},${a.lon}`;
const q = (params) => "?" + new URLSearchParams(params);

const PAGES = {
  home: "/",
  "check-start": "/check" + q({ city: "munich" }),
  "check-result": "/check" + q({ address: LEO.address, point: point(LEO), type: "cafe" }),
  compare: "/compare" + q({ a: LEO.address, pa: point(LEO), b: HERZOG.address, pb: point(HERZOG), c: SIEGFRIED.address, pc: point(SIEGFRIED), type: "cafe" }),
  match: "/match" + q({ address: LEO.address, point: point(LEO), previous_use: "none" }),
  report: "/report" + q({ address: LEO.address, point: point(LEO), type: "cafe" }),
  "shop-report": "/report" + q({ address: LEO.address, point: point(LEO), previous_use: "none" }),
  brokers: "/brokers", how: "/how", pricing: "/pricing", about: "/about", legal: "/legal", rate: "/rate",
};
const withLang = (path, lang) => `${BASE}${path}${path.includes("?") ? "&" : "?"}lang=${lang}`;

// On Windows the headless browser draws the map through the GPU (as in screenshots.mjs).
const GPU = process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : [];

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const sorted = (xs) => [...xs].sort((a, b) => a - b);
const round = (x, digits = 0) => Number(x.toFixed(digits));

function median(xs) {
  const s = sorted(xs);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function p95(xs) {
  return sorted(xs)[Math.ceil(0.95 * xs.length) - 1];
}

function save(name, data) {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ date: new Date().toISOString().slice(0, 10), ...data }, null, 2) + "\n");
  console.log(`saved docs/metrics/${name}.json`);
}

// ---------- 1. Lighthouse ----------
// Twice: "simulate" is the Lighthouse default and gives the usual scores. It loads the page fast and only
// calculates the slow network, which gives a far too good LCP and FCP for this app (the page is empty until
// the script has run). "devtools" really slows down network and CPU, so its LCP and FCP are measured.

const CATEGORIES = { performance: "performance", accessibility: "accessibility", bestPractices: "best-practices", seo: "seo" };
const TIMINGS = { lcpMs: "largest-contentful-paint", fcpMs: "first-contentful-paint", tbtMs: "total-blocking-time", cls: "cumulative-layout-shift", speedIndexMs: "speed-index" };

// Uses the installed Google Chrome (or CHROME_PATH), with a temporary profile.
function runLighthouse(url, mode, method, file) {
  if (!process.env.npm_execpath) throw new Error("start this script with npm run metrics");
  const args = [process.env.npm_execpath, "exec", "--yes", `--package=lighthouse@${LIGHTHOUSE}`, "--", "lighthouse", url,
    "--quiet", "--output=json", `--throttling-method=${method}`, `--output-path=${file}`, `--chrome-flags=${["--headless=new", ...GPU].join(" ")}`,
    ...(mode === "desktop" ? ["--preset=desktop"] : [])];
  return new Promise((resolve, reject) => {
    execFile(process.execPath, args, { timeout: 180000 }, (error, _out, err) => {
      // on Windows, Lighthouse can fail to delete its temporary profile after it saved the report
      if (existsSync(file)) resolve(JSON.parse(readFileSync(file, "utf8")));
      else reject(new Error(`Lighthouse gave no report: ${err || error}`));
    });
  });
}

async function lighthouse(name, method) {
  const raw = mkdtempSync(join(tmpdir(), "lagecheck-lighthouse-"));
  console.log("full reports (not kept in git):", raw);
  const results = [];
  let chrome = "";
  for (const page of ["home", "check-result"]) {
    for (const mode of ["mobile", "desktop"]) {
      const reports = [];
      for (let i = 1; i <= RUNS; i++) {
        const r = await runLighthouse(withLang(PAGES[page], "en"), mode, method, join(raw, `${page}-${mode}-${i}.json`));
        if (r.runtimeError) throw new Error(r.runtimeError.message);
        reports.push(r);
        chrome = r.environment.hostUserAgent.match(/Chrome\/([\d.]+)/)?.[1];
        console.log(page, mode, i, "performance", Math.round(r.categories.performance.score * 100));
      }
      const row = { page, mode, performanceRuns: reports.map((r) => Math.round(r.categories.performance.score * 100)) };
      for (const [key, id] of Object.entries(CATEGORIES)) row[key] = Math.round(median(reports.map((r) => r.categories[id].score)) * 100);
      for (const [key, id] of Object.entries(TIMINGS)) row[key] = round(median(reports.map((r) => r.audits[id].numericValue)), key === "cls" ? 3 : 0);
      row.transferKb = round(median(reports.map((r) => r.audits["total-byte-weight"].numericValue)) / 1024);
      // what Lighthouse marks as not good (metrics themselves left out), from the first run
      row.findings = Object.values(reports[0].audits)
        .filter((a) => a.score !== null && a.score < 0.9 && !Object.values(TIMINGS).includes(a.id))
        .map((a) => ({ id: a.id, title: a.title, value: a.displayValue }));
      results.push(row);
    }
  }
  save(name, { url: BASE, lighthouse: LIGHTHOUSE, chrome, runs: RUNS, throttling: method, note: "median of the runs", results });
}

// ---------- 2. Accessibility ----------

async function waitForPage(page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
  if (!await page.locator(".map, .map-wrap").count()) return;      // a page without a map
  // on phones the map is below the result and starts when it comes into view
  await page.locator(".map").first().scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {});
  await page.locator('.map[data-map-idle="yes"], .map-wrap.later').first().waitFor({ state: "attached", timeout: 20000 }).catch(() => console.log("  map not idle"));
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(500);
}

async function axeAll(browser) {
  let version = "";
  // both sizes at the same time
  const both = await Promise.all([["desktop", { width: 1440, height: 900 }], ["phone", { width: 375, height: 812 }]].map(async ([size, viewport]) => {
    const results = [];
    const context = await browser.newContext({ viewport });
    for (const lang of ["en", "de"]) {
      for (const [name, path] of Object.entries(PAGES)) {
        const page = await context.newPage();
        await page.goto(withLang(path, lang));
        await waitForPage(page);
        const found = await new AxeBuilder({ page }).analyze();
        version = found.testEngine.version;
        const small = (list) => list.map((v) => ({
          id: v.id, impact: v.impact, help: v.help, wcag: v.tags.some((t) => /^wcag\d/.test(t)),
          elements: v.nodes.length, example: v.nodes[0].target.join(" "),
        }));
        results.push({ page: name, lang, size, violations: small(found.violations), needsReview: small(found.incomplete) });
        console.log("axe", size, lang, name, found.violations.map((v) => `${v.id} (${v.impact}, ${v.nodes.length})`).join(", ") || "no violations");
        await page.close();
      }
    }
    await context.close();
    return results;
  }));
  return { version, results: both.flat() };
}

// The main flow without a mouse: choose a type and a city on the home page, go on, type an address, pick, start, read the result.
async function keyboardFlow(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const steps = [];
  const step = (name, ok, detail) => { steps.push({ name, ok: Boolean(ok), detail }); console.log("keyboard", ok ? "ok  " : "FAIL", name, "-", detail); };
  const focused = () => page.evaluate(() => {
    const e = document.activeElement;
    const s = getComputedStyle(e);
    const label = e.getAttribute("aria-label") || e.labels?.[0]?.textContent || e.textContent || "";
    return { id: e.id, tag: e.tagName.toLowerCase(), submit: e.type === "submit", label: label.trim().slice(0, 50),
      visible: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none", inPanel: Boolean(e.closest(".panel")) };
  });
  const stops = [];
  async function tabUntil(found, max = 40) {
    for (let i = 1; i <= max; i++) {
      await page.keyboard.press("Tab");
      const f = await focused();
      stops.push(f);
      if (found(f)) return i;
    }
    return 0;
  }

  await page.goto(withLang(PAGES.home, "en"));
  await waitForPage(page);
  let n = await tabUntil((f) => f.id === "type");
  await page.keyboard.type("a bak", { delay: 50 });
  step("choose a business type", (await page.inputValue("#type")) === "bakery", `${n} x Tab, value: ${await page.inputValue("#type")}`);
  n = await tabUntil((f) => f.id === "city");
  await page.keyboard.press("ArrowDown");
  const berlin = await page.inputValue("#city");
  await page.keyboard.press("ArrowUp");
  step("choose a city", berlin === "berlin" && (await page.inputValue("#city")) === "munich", `${n} x Tab, value: ${berlin}, then ${await page.inputValue("#city")}`);
  n = await tabUntil((f) => f.submit);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(500);
  step("go on to the address field", (await focused()).id === "address", `${n} x Tab, then Enter: the address field has the focus`);
  await page.keyboard.type("Leopoldstraße 50", { delay: 50 });
  const list = await page.locator('[role="listbox"]:not([hidden]) [role="option"]').first().waitFor({ timeout: 8000 }).then(() => true, () => false);
  if (list) {
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
  }
  step("pick a suggestion", list && (await page.inputValue("#address")).includes("Leopoldstraße 50"), `field: ${await page.inputValue("#address")}`);
  n = await tabUntil((f) => f.submit);
  await page.keyboard.press("Enter");
  const score = page.locator(".score-number").first();
  const shown = await score.waitFor({ timeout: 15000 }).then(() => true, () => false);
  step("start the check", shown, `${n} x Tab, then Enter; score ${shown ? await score.textContent() : "not shown"}`);
  await waitForPage(page);
  step("result sits in a live region", await page.locator(".panel").getAttribute("aria-live"), "aria-live is set on the result panel, so screen readers announce it");
  n = await tabUntil((f) => f.inPanel);
  step("reach the result", n, `${n} x Tab from the button`);
  const scrolled = () => page.locator(".panel").evaluate((e) => e.scrollTop);
  const before = await scrolled();
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(500);
  step("scroll the result", (await scrolled()) > before, "Page Down on the result panel");
  const hidden = stops.filter((f) => !f.visible).map((f) => f.label || f.tag);
  step("focus is always visible", hidden.length === 0, hidden.length ? `no outline on: ${[...new Set(hidden)].join(", ")}` : `${stops.length} stops`);
  await context.close();
  return { steps, tabStops: stops.map((f) => `${f.tag}: ${f.label}`) };
}

async function accessibility() {
  const browser = await chromium.launch({ args: GPU });
  const { version, results } = await axeAll(browser);
  const keyboard = await keyboardFlow(browser);
  const chrome = browser.version();
  await browser.close();
  save("accessibility", { url: BASE, axeCore: version, chrome, keyboard, results });
}

// ---------- 3. API response times ----------

const ENDPOINTS = {
  "/score": { path: "/score" + q({ ...LEO, type: "cafe" }) },
  "/compare": { path: "/compare", body: { addresses: [LEO, HERZOG, SIEGFRIED], type: "cafe" } },
  "/match": { path: "/match" + q({ ...LEO, previous_use: "none" }) },
  "/heatmap": { path: "/heatmap" + q({ ...LEO, type: "cafe" }) },
};

// time from sending the request until the whole answer is here
function timed(base, { path, body }, agent) {
  const url = new URL(`${base}/api${path}`);
  const data = body && JSON.stringify(body);
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const req = (url.protocol === "https:" ? https : http).request(url, {
      agent, method: data ? "POST" : "GET",
      headers: { "Accept-Encoding": "gzip", ...(data ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(data) } : {}) },
    }, (res) => {
      let bytes = 0;
      res.on("data", (c) => { bytes += c.length; });
      res.on("end", () => (res.statusCode === 200 ? resolve({ ms: performance.now() - start, bytes }) : reject(new Error(`${path}: ${res.statusCode}`))));
    });
    req.on("error", reject);
    req.end(data);
  });
}

async function timeEndpoints(base, names) {
  const out = {};
  for (const name of names) {
    // a new agent has no open connection, so the cold request also pays for DNS, TCP and TLS
    const agent = new (base.startsWith("https") ? https : http).Agent({ keepAlive: true, maxSockets: 1 });
    const cold = await timed(base, ENDPOINTS[name], agent);
    const warm = [];
    for (let i = 0; i < WARM; i++) {
      await pause(200);
      warm.push((await timed(base, ENDPOINTS[name], agent)).ms);
    }
    agent.destroy();
    out[name] = { coldMs: round(cold.ms), warmMedianMs: round(median(warm)), warmP95Ms: round(p95(warm)), answerKb: round(cold.bytes / 1024, 1) };
    console.log(base, name, JSON.stringify(out[name]));
  }
  return out;
}

async function api() {
  const live = await timeEndpoints(BASE, Object.keys(ENDPOINTS));
  const local = LOCAL ? await timeEndpoints(LOCAL, ["/score", "/match"]) : undefined;
  save("api", { url: BASE, node: process.version, warmRequests: WARM, note: "cold: first request on a new connection; warm: same connection, one at a time", live, local });
}

// ---------- 4. Size of the production build ----------

function bundle() {
  const dir = join(DIST, "assets");
  if (!existsSync(dir)) throw new Error("no build found: run npm run build first");
  const files = readdirSync(dir).filter((f) => /\.(m?js|css)$/.test(f)).map((f) => {
    const data = readFileSync(join(dir, f));
    return { file: f.replace(/-[\w-]{8}\./, "."), type: f.endsWith(".css") ? "css" : "js", rawKb: round(data.length / 1024, 1), gzipKb: round(gzipSync(data).length / 1024, 1) };
  });
  const total = (type) => {
    const of = files.filter((f) => f.type === type);
    return { rawKb: round(of.reduce((s, f) => s + f.rawKb, 0), 1), gzipKb: round(of.reduce((s, f) => s + f.gzipKb, 0), 1) };
  };
  save("bundle", { files, js: total("js"), css: total("css") });
}

const STEPS = {
  lighthouse: () => lighthouse("lighthouse", "simulate"),
  "lighthouse-throttled": () => lighthouse("lighthouse-throttled", "devtools"),
  accessibility, api, bundle,
};
const wanted = process.argv.slice(2);
const unknown = wanted.filter((w) => !STEPS[w]);
if (unknown.length) {
  console.error(`unknown step: ${unknown.join(", ")} (known: ${Object.keys(STEPS).join(", ")})`);
  process.exit(1);
}
for (const name of wanted.length ? wanted : Object.keys(STEPS)) await STEPS[name]();
