// The language of the page, "en" or "de", chosen once when the page loads:
//   1. ?lang= in the link   2. the last choice with the DE | EN switch   3. the browser
// Every link carries lang (url.js), so a shared result opens in the same language.
const LANGS = ["de", "en"];
const KEY = "lagecheck-lang";

// the browser can block storage; then only the link and the browser language count
function lastChoice() {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function choose() {
  const wanted = [
    new URLSearchParams(window.location.search).get("lang"),
    lastChoice(),
    (navigator.language || "").slice(0, 2).toLowerCase(),
  ];
  return wanted.find((l) => LANGS.includes(l)) || "en";
}

export const LANG = choose();
export const LOCALE = LANG === "de" ? "de-DE" : "en-US";

// Loads the page again in the other language, with the same screen and inputs.
export function switchLanguage(lang) {
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // not remembered: the link still carries the language
  }
  const url = new URL(window.location.href);
  url.searchParams.set("lang", lang);
  window.location.replace(url);
}
