// Talks to the Lagecheck backend. With VITE_USE_MOCKS=true every request is answered
// with the example files in public/mock/ (only those examples exist).

import { LANG } from "./lang.js";

const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

const MOCK_FILES = {
  "/score": "score_example.json",
  "/heatmap": "heatmap_example.json",
  "/compare": "compare_example.json",
  "/match": "match_example.json",
  "/business-types": "business_types_example.json",
  "/city": "city_example.json",
  "/previous-uses": "previous_uses_example.json",
  "/suggest": "suggest_example.json",
};
// endpoints whose answers contain texts: they get lang, and have a German mock (..._example.de.json)
const WITH_TEXTS = ["/score", "/compare", "/match", "/business-types", "/previous-uses"];

// kind: "notFound" | "outside" | "differentCities" | "unavailable" | "invalid" | "network" | "server" | "mockOnly"
export class ApiError extends Error {
  constructor(kind, status, message, address) {
    super(message || kind);
    this.kind = kind;
    this.status = status;
    this.address = address;       // the address that failed (404), so Compare can name it
  }
}

// The backend's fixed error codes -> what the UI shows.
const KINDS = {
  too_many_ratings: "tooMany", not_found: "notFound", outside: "outside", different_cities: "differentCities", model_not_built: "unavailable",
  unknown_type: "invalid", unknown_previous_use: "invalid",
};

// "Leopoldstraße 50, München" and "Leopoldstraße 50, 80802 München" are the same example.
function sameAddress(a, b) {
  const street = (s) => s.split(",")[0].trim().toLowerCase();
  return street(a) === street(b);
}

// A mock file only answers the request it was saved for.
function mockFits(data, params = {}, body) {
  if (params.address && data.address && !sameAddress(params.address, data.address)) return false;
  if (params.type && data.type && params.type !== data.type) return false;
  if (params.city && data.city && params.city !== data.city) return false;
  if (params.previous_use && data.previous_use && params.previous_use !== data.previous_use) return false;
  if (body) {
    if (body.type !== data.type) return false;
    return body.addresses.every((a) => data.results.some((r) => sameAddress(a.address || a, r.address)));
  }
  return true;
}

async function request(path, { params, body, signal } = {}) {
  if (USE_MOCKS) {
    if (path === "/rating") return { status: "ok" };
    const german = LANG === "de" && WITH_TEXTS.includes(path);
    const file = german ? MOCK_FILES[path].replace(".json", ".de.json") : MOCK_FILES[path];
    const res = await fetch(`/mock/${file}`, { signal });
    await new Promise((r) => setTimeout(r, 300));     // so loading states are visible
    const data = await res.json();
    if (path === "/suggest") {
      const q = params.q.toLowerCase();
      return data.filter((s) => s.label.toLowerCase().includes(q));
    }
    if (!mockFits(data, params, body)) throw new ApiError("mockOnly");
    return data;
  }

  const all = WITH_TEXTS.includes(path) ? { ...params, lang: LANG } : params;
  const query = all ? "?" + new URLSearchParams(all) : "";
  let res;
  try {
    res = await fetch(BASE + path + query, body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal }
      : { signal });
  } catch (e) {
    if (e.name === "AbortError") throw e;          // a newer request replaced this one
    throw new ApiError("network");
  }
  if (res.ok) return res.json();

  // Our errors: {"detail": {"code", "message", "address"?}}. FastAPI's own 422 has a list instead.
  let detail = {};
  try {
    const body = await res.json();
    if (body.detail && typeof body.detail === "object" && !Array.isArray(body.detail)) detail = body.detail;
  } catch {
    // no JSON body
  }
  if (detail.code === "model_not_built") {
    console.error(`Lagecheck backend: ${path} returned 503 (${detail.code}). The service 2 model is missing: run backend/scripts/train_landlord.py.`);
  }
  const kind = KINDS[detail.code] || (res.status === 422 ? "invalid" : res.status === 503 ? "unavailable" : "server");
  throw new ApiError(kind, res.status, detail.message, detail.address);
}

// point: {lat, lon} of a picked suggestion, or null (then the backend looks the address up)
const at = (point) => (point ? { lat: point.lat, lon: point.lon } : {});

// city: "munich" or "berlin", where an address without a town is looked up
export const api = {
  suggest: (q, city, signal) => request("/suggest", { params: { q, city }, signal }),
  score: (address, type, city, point) => request("/score", { params: { address, type, city, ...at(point) } }),
  heatmap: (address, type, city, point) => request("/heatmap", { params: { address, type, city, ...at(point) } }),
  // items: [{address, point}]
  compare: (items, type, city) => request("/compare", {
    body: { addresses: items.map(({ address, point }) => (point ? { address, ...at(point) } : address)), type, city },
  }),
  match: (address, previousUse, city, point) =>
    request("/match", { params: { address, previous_use: previousUse, city, ...at(point) } }),
  rate: (answer) => request("/rating", { body: answer }),
  businessTypes: () => request("/business-types"),
  city: (type, city) => request("/city", { params: { type, city } }),
  // the same list for every city
  previousUses: () => request("/previous-uses"),
};
