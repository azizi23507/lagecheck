// Fails if strings.en.js and strings.de.js (and pages.en.js, pages.de.js) do not have the same texts: same keys, same kind of
// value (text, list or function).   npm run check:strings
import en, { PLURALS as pluralsEn } from "../src/strings.en.js";
import de, { PLURALS as pluralsDe } from "../src/strings.de.js";
import pagesEn from "../src/pages.en.js";
import pagesDe from "../src/pages.de.js";

// only one language needs these: English shows the OpenStreetMap value itself, and only the German
// sentence on the home page goes on after the city ("... in München eröffnen.")
const ONE_SIDED = new Set(["otherPlaceTypes", "after"]);

function shape(value, path = "", out = new Map()) {
  for (const [key, v] of Object.entries(value)) {
    if (ONE_SIDED.has(key)) continue;
    const name = path + key;
    if (v && typeof v === "object" && !Array.isArray(v)) shape(v, `${name} > `, out);
    else out.set(name, Array.isArray(v) ? `list of ${v.length}` : typeof v === "function" ? "function" : v ? typeof v : "empty");
  }
  return out;
}

const a = shape({ ...en, PLURALS: pluralsEn, pages: pagesEn });
const b = shape({ ...de, PLURALS: pluralsDe, pages: pagesDe });
const problems = [];
for (const key of new Set([...a.keys(), ...b.keys()])) {
  if (!b.has(key)) problems.push(`missing in German: ${key}`);
  else if (!a.has(key)) problems.push(`missing in English: ${key}`);
  else if (a.get(key) !== b.get(key)) problems.push(`different: ${key} (${a.get(key)} / ${b.get(key)})`);
  else if (a.get(key) === "empty") problems.push(`empty: ${key}`);
}
if (problems.length) {
  console.error(problems.join("\n"));
  process.exit(1);
}
console.log(`${a.size} texts in English and German`);
