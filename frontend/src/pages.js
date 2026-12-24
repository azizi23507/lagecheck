// The long texts of How it works, Pricing, About and the legal page. In their own files, so that
// they load only with these pages. English: pages.en.js, German: pages.de.js, same keys.
import { LANG } from "./lang.js";
import en from "./pages.en.js";
import de from "./pages.de.js";

export default LANG === "de" ? de : en;
