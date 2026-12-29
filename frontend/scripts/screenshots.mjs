// Screenshots of every screen and state at 1440 px and 375 px, for checking the design.
// Needs the app (npm run dev) and the backend running. Saves to frontend/screenshots/ (not in git).
//   npm run screenshots                 BASE_URL=http://localhost:5173 by default
//   UI_LANG=de npm run screenshots      the German version, saved as <name>-de-<width>.png
import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BASE = process.env.BASE_URL || "http://localhost:5173";
const OUT = fileURLToPath(new URL("../screenshots/", import.meta.url));
mkdirSync(OUT, { recursive: true });

const LEO = "Leopoldstraße 50, München";
const HERZOG = "Herzogstraße 61, München";
const SIEGFRIED = "Siegfriedstraße 11, München";
const ORANIEN = "Oranienstraße 188, Berlin";
const UI_LANG = process.env.UI_LANG || "en";
const SUFFIX = UI_LANG === "de" ? "-de" : "";
const q = (params) => "?" + new URLSearchParams(params);

// [name, path, options]  options.route: fake an API answer; options.type: text to type into the
// address field (suggestions); options.keys: keys to press after that; options.click: a button to click (CSS);
// options.zoom: map zoom to show; options.popup: open the popup of the nearest competitor (or shop)
const SHOTS = [
  ["home", "/"],
  ["home-berlin", "/" + q({ city: "berlin" })],
  ["check-start", "/check"],
  ["check-start-berlin", "/check" + q({ city: "berlin" })],
  ["check-suggest-leopoldstr", "/check", { type: "Leopoldstr" }],
  ["check-suggest-leopoldstrasse-50", "/check", { type: "Leopoldstraße 50", keys: ["ArrowDown", "ArrowDown"] }],
  ["check-leopold-cafe", "/check" + q({ address: LEO, type: "cafe" })],
  ["check-leopold-cafe-zoom14", "/check" + q({ address: LEO, type: "cafe" }), { zoom: 14 }],
  ["check-leopold-cafe-zoom16", "/check" + q({ address: LEO, type: "cafe" }), { zoom: 16 }],
  ["check-leopold-cafe-zoom18", "/check" + q({ address: LEO, type: "cafe" }), { zoom: 18 }],
  ["check-leopold-cafe-popup", "/check" + q({ address: LEO, type: "cafe" }), { zoom: 17, popup: true }],
  // U-Bahn and S-Bahn markers (a picked point, so no address lookup)
  ["check-marienplatz-cafe-zoom16", "/check" + q({ address: "Marienplatz, München", point: "48.13743,11.57549", type: "cafe" }), { zoom: 16 }],
  ["check-maria-nindl-cafe", "/check" + q({ address: "Maria-Nindl-Platz 2, München", type: "cafe" })],
  ["check-geissblatt-cafe", "/check" + q({ address: "Geißblattstraße 4, München", type: "cafe" })],
  ["check-herzog-cafe", "/check" + q({ address: HERZOG, type: "cafe" })],
  ["check-siegfried-hair-salon", "/check" + q({ address: SIEGFRIED, type: "hair_salon" })],
  ["check-leopold-car-repair", "/check" + q({ address: LEO, type: "car_repair" })],
  ["check-berlin-cafe", "/check" + q({ address: ORANIEN, type: "cafe" })],
  ["check-loading", "/check" + q({ address: LEO, type: "cafe" }), { route: { path: "**/api/score**", hang: true } }],
  ["check-outside", "/check" + q({ address: "Marienplatz 1, Augsburg", type: "cafe" })],
  ["check-not-found", "/check" + q({ address: "Marienplatz 1, Hamburg", type: "cafe" })],
  ["check-network-error", "/check" + q({ address: LEO, type: "cafe" }), { route: { path: "**/api/**", abort: true } }],
  ["compare-start", "/compare"],
  ["compare-three", "/compare" + q({ a: LEO, b: HERZOG, c: SIEGFRIED, type: "cafe" })],
  ["compare-three-show-b", "/compare" + q({ a: LEO, b: HERZOG, c: SIEGFRIED, type: "cafe" }), { click: ".map-choice button:nth-child(2)" }],
  ["match-start", "/match"],
  ["match-leopold", "/match" + q({ address: LEO, previous_use: "none" })],
  ["match-berlin", "/match" + q({ address: ORANIEN, previous_use: "none" })],
  ["match-herzog-previous-cafe", "/match" + q({ address: HERZOG, previous_use: "cafe" })],
  ["match-unavailable", "/match" + q({ address: LEO, previous_use: "none" }), { route: { path: "**/api/{match,previous-uses}**", status: 503 } }],
  ["report-leopold-cafe", "/report" + q({ address: LEO, type: "cafe" })],
  ["report-shop-leopold", "/report" + q({ address: LEO, previous_use: "none" })],
  ["brokers", "/brokers"],
  ["how", "/how"],
  ["pricing", "/pricing"],
  ["about", "/about"],
  ["legal", "/legal"],
  ["rate", "/rate"],
];

const WIDTHS = [[1440, 900], [375, 812]];
// ONLY=zoom,popup takes only the shots whose name contains one of these words
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;

// Headless software WebGL sometimes leaves a blank patch in the map; use the GPU on Windows.
const args = process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : [];
const browser = await chromium.launch({ args });
for (const [width, height] of WIDTHS) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  for (const [name, path, opt = {}] of SHOTS) {
    if (ONLY && !ONLY.some((w) => name.includes(w))) continue;
    const page = await context.newPage();
    page.on("console", (m) => { if (m.type() === "error") console.log(`  console (${name}): ${m.text()}`); });
    if (opt.route) {
      await page.route(opt.route.path, (route) => {
        if (opt.route.hang) return;                      // never answers: loading state
        if (opt.route.abort) return route.abort();
        return route.fulfill({ status: opt.route.status, contentType: "application/json", body: '{"detail":{"code":"model_not_built","message":"model not built yet"}}' });
      });
    }
    await page.goto(`${BASE}${path}${path.includes("?") ? "&" : "?"}lang=${UI_LANG}`);
    if (opt.route?.hang) await page.waitForTimeout(1500);
    else {
      await page.waitForLoadState("networkidle").catch(() => {});
      // on phones the map is below the result and starts when it comes into view (without a result it is hidden)
      const map = page.locator(".map").first();
      if (await map.isVisible()) {
        await map.scrollIntoViewIfNeeded();
        await page.locator('.map[data-map-idle="yes"]').first().waitFor({ timeout: 20000 }).catch(() => {});
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await page.waitForTimeout(3000);
    }
    if (opt.type) {
      await page.locator("#address").pressSequentially(opt.type, { delay: 60 });
      await page.locator('[role="listbox"]:not([hidden])').first().waitFor({ timeout: 8000 })
        .catch(() => console.log(`  no suggestions shown (${name})`));
      for (const key of opt.keys || []) await page.keyboard.press(key);
      await page.waitForTimeout(400);
    }
    if (opt.zoom) {
      await page.evaluate((z) => {
        // center on the address: the middle of the 200 m ring
        const map = document.querySelector(".map").map;
        const ring = map.getSource("rings").serialize().data.features[0].geometry.coordinates[0];
        const mid = (i) => ring.reduce((s, c) => s + c[i], 0) / ring.length;
        map.jumpTo({ zoom: z, center: [mid(0), mid(1)] });
      }, opt.zoom);
      await page.locator('.map[data-map-idle="yes"]').first().waitFor({ timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(800);
    }
    if (opt.popup) {
      const at = await page.evaluate(() => {
        const map = document.querySelector(".map").map;
        const c = map.getCenter();
        const near = (f) => Math.hypot(f.geometry.coordinates[0] - c.lng, f.geometry.coordinates[1] - c.lat);
        const dots = map.queryRenderedFeatures({ layers: ["dots"] });
        const found = dots.filter((f) => f.properties.layer === "competitors");
        const list = found.length ? found : dots.filter((f) => f.properties.layer === "food");
        const f = list.sort((a, b) => near(a) - near(b))[0];
        const p = map.project(f.geometry.coordinates);
        const r = map.getCanvas().getBoundingClientRect();
        return { x: r.left + p.x, y: r.top + p.y };
      });
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(600);
    }
    if (opt.click) {
      await page.locator(opt.click).click();
      await page.waitForTimeout(2000);
    }
    // the home page lays out its lower sections only when they come near: a full-page picture needs all
    await page.addStyleTag({ content: "* { content-visibility: visible !important; }" });
    const file = `${OUT}${name}${SUFFIX}-${width}.png`;
    await page.screenshot({ path: file, fullPage: width < 800 });
    console.log("saved", file);

    if (name.startsWith("report") && width > 800) {
      await page.emulateMedia({ media: "print" });
      await page.screenshot({ path: `${OUT}${name}${SUFFIX}-print-preview.png`, fullPage: true });
      await page.pdf({ path: `${OUT}${name}${SUFFIX}.pdf`, format: "A4", printBackground: true });
      console.log("saved print preview and PDF");
    }
    await page.close();
  }
  await context.close();
}
await browser.close();
