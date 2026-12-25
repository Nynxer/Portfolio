// node tests/sw.test.js — how sw.js answers: blog notes stay fresh, releases' files come from the cache,
// a slow or broken network falls back after 3 s, and a half-finished deploy installs nothing.
const fs = require("fs"), path = require("path"), vm = require("vm"), assert = require("assert");
const code = fs.readFileSync(path.join(__dirname, "..", "sw.js"), "utf8");
const HOME = "https://example.test/Portfolio/", V = code.match(/const VERSION = "([^"]+)"/)[1];

function worker() {
  const store = new Map(), handlers = {}, net = { mode: "up", body: "new", missing: null };
  const key = (r) => new URL(typeof r === "string" ? r : r.url, HOME).href;
  const res = (body, status = 200) => ({ ok: status < 300, status, body, text: async () => body, clone() { return res(body, status); } });
  const fetch = async (r) => {
    if (net.mode === "down") throw new TypeError("offline");
    if (net.mode === "slow") return new Promise(() => {});
    if (net.missing && key(r).includes(net.missing)) return res("not found", 404);
    return res(net.body, net.mode === "broken" ? 503 : 200);
  };
  const cache = {
    match: async (r) => store.get(key(r)), put: async (r, v) => void store.set(key(r), v),
    addAll: async (list) => {
      const got = await Promise.all(list.map(fetch));
      if (got.some((g) => !g.ok)) throw new TypeError("addAll failed");      // as the real one: all or nothing
      got.forEach((g, i) => store.set(key(list[i]), g));
    }
  };
  const self = { location: HOME + "sw.js", addEventListener: (k, f) => (handlers[k] = f) };
  vm.runInNewContext(code, {
    self, fetch, URL, Response: { error: () => res("", 0) }, Request: function (u) { this.url = new URL(u, HOME).href; },
    caches: { open: async () => cache, keys: async () => [], delete: async () => true },
    setTimeout: (f, ms) => { assert.strictEqual(ms, 3000); return setTimeout(f, 20); }          // the 3 s rule, sped up
  });
  const get = async (url, mode) => {
    let out;
    handlers.fetch({ request: { url: HOME + url, method: "GET", mode: mode || "no-cors" }, respondWith: (p) => (out = p) });
    return (await out).body;
  };
  const install = () => { let p; handlers.install({ waitUntil: (x) => (p = x) }); return p; };
  return { net, store, get, install };
}

(async () => {
  const posts = "js/posts.js?v=" + V, sky = "js/sky/sky.js?v=" + V;
  let w = worker();
  w.net.body = "old"; await w.install();
  w.net.body = "new";
  assert.strictEqual(await w.get(posts), "new", "posts: network first");
  assert.strictEqual(await w.get(sky), "old", "other release files: cache first");
  assert.strictEqual(await w.get("fonts/space-grotesk-500.woff2"), "old", "fonts: cache first");
  for (const mode of ["down", "slow", "broken"]) { w.net.mode = mode; assert.strictEqual(await w.get(posts), "new", "posts fall back when the network is " + mode); }
  w.net.mode = "up"; w.net.missing = "posts.js";
  assert.strictEqual(await w.get(posts), "new", "posts fall back on a 404");

  w = worker();
  w.net.body = `<a href="?v=${V}">first</a>`; await w.install();
  w.net.mode = "slow";
  assert.ok((await w.get("", "navigate")).includes("first"), "page: the copy after 3 s");

  w = worker();
  w.net.missing = "sky.js";
  await assert.rejects(w.install(), "a missing file fails the install");
  assert.strictEqual(w.store.size, 0, "and leaves nothing half-cached");
  w.net.missing = null;
  await w.install();
  assert.ok(w.store.size > 10, "the next try succeeds");
  console.log("sw.js: all pass");
})().catch((e) => { console.error(e.message); process.exit(1); });
