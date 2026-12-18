// Talks to the Lagecheck backend. With VITE_USE_MOCKS=true every request is answered
// with the example files in public/mock/ (only those examples exist).

const BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS === "true";

const MOCK_FILES = {
  "/score": "score_example.json",
  "/heatmap": "heatmap_example.json",
  "/compare": "compare_example.json",
  "/match": "match_example.json",
  "/business-types": "business_types_example.json",
  "/previous-uses": "previous_uses_example.json",
};

// kind: "notFound" | "outside" | "unavailable" | "invalid" | "network" | "server" | "mockOnly"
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
  not_found: "notFound", outside: "outside", model_not_built: "unavailable",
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
  if (params.previous_use && data.previous_use && params.previous_use !== data.previous_use) return false;
  if (body) {
    if (body.type !== data.type) return false;
    return body.addresses.every((a) => data.results.some((r) => sameAddress(a, r.address)));
  }
  return true;
}

async function request(path, { params, body } = {}) {
  if (USE_MOCKS) {
    const res = await fetch(`/mock/${MOCK_FILES[path]}`);
    await new Promise((r) => setTimeout(r, 300));     // so loading states are visible
    const data = await res.json();
    if (!mockFits(data, params, body)) throw new ApiError("mockOnly");
    return data;
  }

  const query = params ? "?" + new URLSearchParams(params) : "";
  let res;
  try {
    res = await fetch(BASE + path + query, body
      ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : undefined);
  } catch {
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
  if (res.status === 503) {
    console.error(`Lagecheck backend: ${path} returned 503 (${detail.code}). The service 2 model is missing: run backend/scripts/train_landlord.py.`);
  }
  const kind = KINDS[detail.code] || (res.status === 422 ? "invalid" : res.status === 503 ? "unavailable" : "server");
  throw new ApiError(kind, res.status, detail.message, detail.address);
}

export const api = {
  score: (address, type) => request("/score", { params: { address, type } }),
  heatmap: (address, type) => request("/heatmap", { params: { address, type } }),
  compare: (addresses, type) => request("/compare", { body: { addresses, type } }),
  match: (address, previousUse) => request("/match", { params: { address, previous_use: previousUse } }),
  businessTypes: () => request("/business-types"),
  previousUses: () => request("/previous-uses"),
};
