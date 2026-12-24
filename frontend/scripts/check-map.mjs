// Checks the built app in a real browser, for example the Docker app (nginx):
// the map must draw something, the 3D city on the home page must appear and the console must stay
// free of errors, in English and German. Fails (exit code 1) if not.
//   npm run check:map                   BASE_URL=http://localhost:5173 by default
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:5173";
const MIN_COLORS = 20;          // an empty map is one plain color; a drawn map has many
const WAIT_MS = 20000;           // longest wait for the result and for the map to finish loading

async function check(browser, lang) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));

  // "load", not "networkidle": a missing backend must not hang the check, it shows as console errors
  await page.goto(`${BASE}/check?` + new URLSearchParams({ address: "Leopoldstraße 50, München", type: "cafe", lang }), { waitUntil: "load" });
  // First the result (the map then moves to the address), then the map: MapLibre is idle and
  // all tiles are loaded (MapView sets data-map-idle="yes"; any move or new data resets it).
  await page.locator(".score-number").first().waitFor({ timeout: WAIT_MS })
    .catch(() => console.log("note: no score shown (is the backend running?)"));
  const loaded = await page.locator('.map[data-map-idle="yes"]').first().waitFor({ timeout: WAIT_MS })
    .then(() => true, () => false);

  // Count the colors in a picture of the map canvas (4 bits per channel). The search form,
  // legend and markers float over the map, so hide everything but the canvas first.
  // Without a canvas (the map code did not arrive) there are 0 colors.
  let colors = 0;
  const canvas = page.locator(".maplibregl-canvas").first();
  if (await canvas.count()) {
    await page.addStyleTag({ content: "body * { visibility: hidden !important; } .maplibregl-canvas { visibility: visible !important; }" });
    const png = await canvas.screenshot();
    colors = await page.evaluate(async (b64) => {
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
  }
  await page.close();

  let failed = false;
  if (!loaded) {
    console.error(`FAIL (${lang}): the map did not finish loading within ${WAIT_MS / 1000} s`);
    failed = true;
  }
  if (colors < MIN_COLORS) {
    console.error(`FAIL (${lang}): the map canvas looks empty (${colors} colors)`);
    failed = true;
  } else {
    console.log(`ok (${lang}): the map canvas shows ${colors} colors`);
  }
  if (errors.length) {
    console.error(`FAIL (${lang}): ${errors.length} console error(s):`);
    for (const e of errors) console.error("  " + e.slice(0, 300));
    failed = true;
  } else {
    console.log(`ok (${lang}): no console errors`);
  }
  return !failed;
}

// The home page: the city canvas sets data-drawn to the city once WebGL and the scores of /city are there.
// Another city must take its place.
async function checkHome(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(`${BASE}/?lang=en`, { waitUntil: "load" });
  const stands = (city) => page.locator(`.city-view canvas[data-drawn="${city}"]`).waitFor({ timeout: WAIT_MS }).then(() => true, () => false);
  let drawn = await stands("munich");
  if (drawn) {
    await page.selectOption("#city", "berlin");
    drawn = await stands("berlin");
  }
  await page.close();
  if (!drawn) console.error("FAIL (home): a city did not appear");
  for (const e of errors) console.error("FAIL (home): console error: " + e.slice(0, 300));
  if (drawn && !errors.length) console.log("ok (home): both cities appear, no console errors");
  return drawn && !errors.length;
}

// On Windows the headless browser draws WebGL through the GPU (as in screenshots.mjs).
const browser = await chromium.launch({ args: process.platform === "win32" ? ["--enable-gpu", "--use-angle=d3d11"] : [] });
const results = [await check(browser, "en"), await check(browser, "de"), await checkHome(browser)];
await browser.close();
process.exit(results.every(Boolean) ? 0 : 1);
