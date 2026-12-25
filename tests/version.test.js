// node tests/version.test.js — sw.js and index.html agree on the release, and everything the page needs is precached.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), read = (f) => fs.readFileSync(path.join(root, f), "utf8");
const sw = read("sw.js"), html = read("index.html"), fails = [];
const version = (sw.match(/const VERSION = "([^"]+)"/) || [])[1];
const list = (name) => [...((sw.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`)) || [])[1] || "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
const shell = list("SHELL"), fonts = list("FONTS"), all = shell.concat(list("PLAIN"), fonts);
if (!version) fails.push("no VERSION in sw.js");

// every local file index.html asks for carries this version and is in the list
const local = [...html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|#)/.test(u));
for (const u of local) {
  const [file, query] = u.split("?");
  if (fonts.includes(file)) continue;                                      // fonts carry no version: a new font is a new name
  if (query !== "v=" + version) fails.push(`index.html: ${u} should end ?v=${version}`);
  if (!shell.includes(file)) fails.push(`index.html: ${file} is not in SHELL`);
}
// the fonts the CSS asks for
for (const [, f] of read("css/fonts.css").matchAll(/url\("\.\.\/([^"]+)"\)/g)) if (!fonts.includes(f)) fails.push(`css/fonts.css: ${f} is not in FONTS`);
// the one inline script must match the hash the Content-Security-Policy allows
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
if (inline.length !== 1) fails.push(`expected one inline script, found ${inline.length}`);
for (const code of inline) {
  const hash = "'sha256-" + require("crypto").createHash("sha256").update(code).digest("base64") + "'";
  if (!html.includes("script-src 'self' " + hash)) fails.push("CSP hash does not match the inline script; it should be " + hash);
}
// files fetched later by the scripts, and the manifest's icons
const files = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(`${dir}/${f.name}`) : [`${dir}/${f.name}`]));
for (const f of files("js")) {
  for (const m of read(f).matchAll(/"(js\/[\w./-]+\.js|css\/[\w./-]+\.css|img\/[\w.-]+)(\?v=[^"]*)?"/g)) {
    if (m[2]) fails.push(`${f}: ${m[1]} has a version written in; pass on the one from the page`);
    if (!all.includes(m[1])) fails.push(`${f}: ${m[1]} is not precached`);
  }
}
for (const i of JSON.parse(read("manifest.webmanifest")).icons) if (!all.includes(i.src)) fails.push("manifest icon not precached: " + i.src);
for (const f of all) if (!fs.existsSync(path.join(root, f))) fails.push("precached but missing: " + f);
// and nothing in js/ or css/ was forgotten
for (const f of [...files("js"), ...files("css")]) if (!shell.includes(f)) fails.push(`${f} is not in SHELL`);

console.log(fails.length ? "FAILED\n" + fails.join("\n") : `version ${version}: ${all.length} files precached, all agree`);
process.exit(fails.length ? 1 : 0);
