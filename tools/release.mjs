// node tools/release.mjs 2.3 — writes the version everywhere it stands: every ?v= in index.html and VERSION in sw.js.
// Without a number it says which one is there. Afterwards: node tests/version.test.js
import { readFileSync, writeFileSync } from "node:fs";

const file = (name) => new URL("../" + name, import.meta.url);
const next = process.argv[2], sw = readFileSync(file("sw.js"), "utf8"), html = readFileSync(file("index.html"), "utf8");
const VERSION = /(const VERSION = ")([^"]+)(")/, now = sw.match(VERSION)[2];
if (!next) console.log("version " + now);
else if (!/^\d+(\.\d+)+$/.test(next)) { console.error(`not a version: ${next}`); process.exit(1); }
else {
  writeFileSync(file("sw.js"), sw.replace(VERSION, `$1${next}$3`));
  writeFileSync(file("index.html"), html.replaceAll(`?v=${now}"`, `?v=${next}"`));
  console.log(`version ${now} → ${next}`);
}
