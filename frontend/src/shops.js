// The broker's list of empty shops: kept only in this browser (localStorage).
import { USE_MOCKS } from "./api.js";
import { CITIES, DEFAULT_CITY } from "./cities.js";

const KEY = "lagecheck-shops";
export const MAX_SHOPS = 10;       // like the planned Starter plan

// before someone adds a first shop
const exampleOf = (c) => (USE_MOCKS ? [0] : [0, 1, 3]).map((i) => ({ address: c.examples[i], point: "", use: "none", city: c.id }));
export const EXAMPLES = Object.fromEntries(Object.values(CITIES).map((c) => [c.id, exampleOf(c)]));

const valid = (s) => s && typeof s.address === "string" && typeof s.use === "string";
// lists saved before Berlin was added have no city
const withCity = (s) => ({ ...s, city: CITIES[s.city] ? s.city : DEFAULT_CITY });

export function readShops() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter(valid).slice(0, MAX_SHOPS).map(withCity) : null;
  } catch {
    return null;
  }
}

// null deletes the list
export function saveShops(list) {
  try {
    if (list) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // storage is blocked: the list only lasts until the page is closed
  }
}
