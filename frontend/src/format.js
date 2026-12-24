import { LANG, LOCALE } from "./lang.js";

// 14.4 -> "14.4" or "14,4"; 7710 -> "7,710" or "7.710"
export function number(x, digits = 0) {
  return x.toLocaleString(LOCALE, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// "79 €", in English "€79"
export function euro(x, digits = 0) {
  return LOCALE === "de-DE" ? `${number(x, digits)}\u00a0€` : `€${number(x, digits)}`;
}

// Scores up to this many points apart say practically the same about two places.
export const CLOSE = 2;

// "Siegfriedstraße 11, 80803 München" -> "Siegfriedstraße 11", for headlines: the number stays with its street
export function streetOf(address) {
  return address.split(",")[0].replace(/ (?=\d)/, "\u00a0");
}

// Keep a number and the word after it on one line ("100 m", "2 min", "8 bus stops").
export function keepUnits(text) {
  return text.replace(/(\d) (?=\p{L})/gu, "$1\u00a0");
}

export function percent(x) {
  return `${number(x * 100, 1)}${LANG === "de" ? "\u00a0" : ""}%`;
}
