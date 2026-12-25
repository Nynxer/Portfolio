// node tests/photos.test.js — every dot photo (js/photos.js) unpacks to exactly its grid (js/figure/photo.js), and stays coarse.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const page = {};
page.window = page;
for (const f of ["js/figure/photo.js", "js/photos.js"]) vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", f), "utf8"), page);
const { photos, figureParts } = page.NK;
for (const [key, d] of Object.entries(photos)) {
  const bytes = figureParts.photo.unpack(d), letters = d.px.replace(/[ !]./g, "x").length;
  assert.strictEqual(letters, 3 * d.w * d.h, key + ": one letter for every colour value");
  assert.strictEqual(bytes.length, 3 * d.w * d.h, key);
  assert.ok(bytes.startsWith("\0\0\0"), key + ": the corner is empty");
  assert.ok(d.w <= 150, key + ": photos of people stay this coarse on purpose");
}
console.log(`photos: ${Object.keys(photos).length} unpack, all pass`);
