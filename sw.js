/* ==========================================================================
   OFFLINE — keeps a copy of the site so it opens with no connection.
   One cache per release. Pages: the network first (3 s), then the copy, so a new
   release shows on the next online visit. Files with ?v=: the copy first, except the
   blog notes (js/posts.js), which the blog workflow rebuilds without a new version.
   A new worker waits until every tab of the old one is closed: nothing changes mid-visit.
   ========================================================================== */
"use strict";
const VERSION = "2.1";                       // the same as every ?v= in index.html (tests/version.test.js)
const PREFIX = "nk-portfolio-", CACHE = PREFIX + VERSION;   // the prefix: other projects share this origin on GitHub Pages
const SHELL = [                              // relative to this file, so it works under any sub-path
  "css/fonts.css", "css/style.css", "css/themes.css", "css/theme-woodblock.css",
  "js/theme.js", "js/theme-looks.js", "js/theme-woodblock.js", "js/data.js", "js/posts.js", "js/markdown.js", "js/sky.js", "js/sling-core.js", "js/sling-wild.js", "js/sling-daily.js",
  "js/sling-draw.js", "js/game.js", "js/terminal.js", "js/blog.js", "js/main.js",
  "js/figure.js", "js/photos.js",            // the dot photos: the page asks for them later, offline needs them now
  "manifest.webmanifest"
];
const PLAIN = ["img/icon.svg"];              // asked for without ?v=
const HOME = new URL("./", self.location).href;
const FRESH = [HOME + "js/posts.js"];        // content that changes between releases: network first, like the page

self.addEventListener("install", (e) => {
  // registered after the page has loaded, so this never competes with the first paint; "reload" skips the HTTP cache
  const urls = ["./", ...SHELL.map((f) => f + "?v=" + VERSION), ...PLAIN];
  // All or nothing: if one file is missing (a deploy halfway through), nothing is installed, the page carries on
  // from the network as if there were no worker, and the browser tries again on the next visit.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(urls.map((u) => new Request(u, { cache: "reload" })))));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))));
});

// The network first; after 3 s, or on an error, the copy under `key` (if there is one). `keep` says what to store.
async function networkFirst(req, key, keep) {
  const cache = await caches.open(CACHE);
  const net = fetch(req.url, { cache: "no-cache" }).then(async (res) => {
    if (key && res.ok && (await keep(res.clone()))) await cache.put(key, res.clone());
    return res;
  });
  const slow = new Promise((ok) => setTimeout(ok, 3000));
  let res;
  try {
    res = await Promise.race([net, slow]);
    if (res && res.ok) return res;
  } catch (_) {}
  const copy = key && (await cache.match(key));
  return copy || res || net;
}

// keep a newer home page only if it is this release's: a later one refers to files this cache doesn't hold
const thisRelease = async (res) => (await res.text()).includes("?v=" + VERSION + '"');

async function versioned(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && new URL(req.url).searchParams.get("v") === VERSION) await cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || !url.href.startsWith(HOME)) return;          // other sites and other projects: left alone
  if (req.mode === "navigate") {
    const path = url.origin + url.pathname;                                // ?theme=, ?dev and #/… are all the home page
    const home = path === HOME || path === HOME + "index.html";
    e.respondWith(networkFirst(req, home ? HOME : null, thisRelease));
  } else if (FRESH.includes(url.origin + url.pathname)) {
    e.respondWith(networkFirst(req, url.searchParams.get("v") === VERSION ? req.url : null, () => true));
  } else if (url.searchParams.has("v")) e.respondWith(versioned(req));
  else e.respondWith(fetch(req).catch(async () => (await (await caches.open(CACHE)).match(req)) || Response.error()));
});
