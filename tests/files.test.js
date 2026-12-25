// node tests/files.test.js — ls, cd and cat find what they should (js/terminal/files.js), with the real content of js/data.js.
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const page = { location: { protocol: "https:", hostname: "example.test", search: "" }, NK: {} };
page.window = page;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "data.js"), "utf8"), page);
const data = page.NK.data, notes = [{ slug: "pluto", title: "Pluto" }, { slug: "hello-world", title: "Hello world" }];
const makeFiles = require("../js/terminal/files.js"), F = makeFiles(data, () => notes), off = makeFiles(data, null);
const at = (r) => r && [r.kind, ...r.path].join(" ");

for (const p of ["", "~", "/", "..", "~/universe/..", "../../.."]) assert.strictEqual(at(F.resolve(p, [])), "home", `"${p}" is home`);
for (const w of data.worlds) {
  assert.strictEqual(at(F.resolve("~/universe/" + w.id, [])), "world universe " + w.id);
  assert.strictEqual(at(F.find(w.name.toUpperCase(), [])), "world universe " + w.id, "a world by its name, from anywhere");
  assert.strictEqual(F.childrenOf(["universe", w.id]).length, w.projects.length);
  for (const p of w.projects) {
    assert.strictEqual(F.resolve(`${p.id}.md`, ["universe", w.id]).project, p);
    assert.strictEqual(F.find(p.id, [], true).project, p, "cat finds a project by its name, from anywhere: " + p.id);
  }
}
const [one, two] = data.worlds;
assert.strictEqual(at(F.resolve("../" + two.id, ["universe", one.id])), "world universe " + two.id);
assert.strictEqual(F.resolve(`~/universe/${one.id}/${two.projects[0].id}`, []), null, "a project is only in its own world");
assert.strictEqual(F.find("printsmithz", []).kind, "world", "cd and open take the world where a name is both");
assert.strictEqual(F.resolve("contact", []).cmd, "contact");
assert.strictEqual(at(F.find("hello world", [])), "post blog hello-world.md");
assert.strictEqual(at(F.find("notes", [])), "blog blog");
assert.strictEqual(off.find("notes", []), null, "no blog, no notes");
assert.ok(!off.childrenOf([]).some((c) => c.n === "blog/"));
for (const bad of ["constructor", "__proto__", "toString", "universe/constructor", "blog/__proto__", "a/b/c/d"]) assert.strictEqual(F.find(bad, []), null, bad);

const ids = data.worlds.flatMap((w) => [w.id, ...(w.aliases || [])]), twice = ids.filter((x, i) => ids.indexOf(x) !== i);
assert.strictEqual(twice.join(), "", "no two worlds answer to the same name");
console.log(`files: ${data.worlds.length} worlds, all pass`);
