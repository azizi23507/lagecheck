// Checks the built app in a real browser, for example the Docker app (nginx):
// the map must draw something and the console must stay free of errors.
// Fails (exit code 1) if the map canvas stays empty or the console shows an error.
//   npm run check:map                   BASE_URL=http://localhost:5173 by default
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:5173";
const PATH = "/check?" + new URLSearchParams({ address: "Leopoldstraße 50, München", type: "cafe" });
const MIN_COLOURS = 20;          // an empty map is one plain colour; a drawn map has many

// On Windows the headless browser draws WebGL through the GPU (as in screenshots.mjs).
const browser = await chromium.launch({ args: process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : [] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const errors = [];
page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
page.on("pageerror", (e) => errors.push(e.message));

// "load", not "networkidle": a missing backend must not hang the check, it shows as console errors
await page.goto(BASE + PATH, { waitUntil: "load" });
await page.waitForTimeout(8000);

// Count the colours in a picture of the map canvas (4 bits per channel). The search form,
// legend and markers float over the map, so hide everything but the canvas first.
await page.addStyleTag({ content: "body * { visibility: hidden !important; } .maplibregl-canvas { visibility: visible !important; }" });
const png = await page.locator(".maplibregl-canvas").first().screenshot();
const colours = await page.evaluate(async (b64) => {
  const img = new Image();
  img.src = "data:image/png;base64," + b64;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.width;
  c.height = img.height;
  const ctx = c.getContext("2d");
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set();
  for (let i = 0; i < d.length; i += 4) seen.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
  return seen.size;
}, png.toString("base64"));
await browser.close();

let failed = false;
if (colours < MIN_COLOURS) {
  console.error(`FAIL: the map canvas looks empty (${colours} colours)`);
  failed = true;
} else {
  console.log(`ok: the map canvas shows ${colours} colours`);
}
if (errors.length) {
  console.error(`FAIL: ${errors.length} console error(s):`);
  for (const e of errors) console.error("  " + e.slice(0, 300));
  failed = true;
} else {
  console.log("ok: no console errors");
}
process.exit(failed ? 1 : 0);
