// The broker's list of empty shops: kept only in this browser (localStorage).
import S from "./strings.js";
import { USE_MOCKS } from "./api.js";

const KEY = "lagecheck-shops";
export const MAX_SHOPS = 10;       // like the planned Starter plan

// before someone adds a first shop
export const EXAMPLE = (USE_MOCKS ? [0] : [0, 1, 3]).map((i) => ({ address: S.examples[i], point: "", use: "none" }));

const valid = (s) => s && typeof s.address === "string" && typeof s.use === "string";

export function readShops() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY));
    return Array.isArray(list) ? list.filter(valid).slice(0, MAX_SHOPS) : null;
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
