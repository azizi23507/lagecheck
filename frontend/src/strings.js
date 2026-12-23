// The texts in the language of the page. English: strings.en.js, German: strings.de.js.
// Both must have the same keys (npm run check:strings, also in the CI).
import { LANG } from "./lang.js";
import en, { PLURALS as pluralsEn } from "./strings.en.js";
import de, { PLURALS as pluralsDe } from "./strings.de.js";

export const PLURALS = LANG === "de" ? pluralsDe : pluralsEn;
export default LANG === "de" ? de : en;
