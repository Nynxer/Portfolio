/* ==========================================================================
   OFFLINE — keeps a copy of the site so it opens with no connection.
   One cache per release. Pages: the network first (3 s), then the copy, so a new
   release shows on the next online visit. Files with ?v= and the fonts: the copy first, except the
   blog notes (js/posts.js), which the blog workflow rebuilds without a new version.
   A new worker waits until every tab of the old one is closed: nothing changes mid-visit.
   ========================================================================== */
"use strict";
const VERSION = "2.2";                       // the same as every ?v= in index.html (tests/version.test.js)
const PREFIX = "nk-portfolio-", CACHE = PREFIX + VERSION;   // the prefix: other projects share this origin on GitHub Pages
const SHELL = [                              // relative to this file, so it works under any sub-path
  // what every visit starts with (the same list as in index.html)
  "css/fonts.css", "css/base.css", "css/home.css", "css/terminal.css", "css/screens.css", "js/lib/page.js", "js/lib/text.js",
  "js/look/theme.js", "js/data.js", "js/sky/core.js", "js/sky/stage.js", "js/sky/fire.js", "js/sky/worlds.js",
  "js/sky/shadow.js", "js/sky/grid.js", "js/sky/pendulum.js", "js/sky/arrivals.js", "js/sky/intro.js", "js/sky/sky.js",
  "js/terminal/files.js", "js/terminal/output.js", "js/terminal/shell.js", "js/terminal/terminal.js", "js/site/hero.js",
  "js/site/route.js", "js/site/main.js", "manifest.webmanifest",
  // what is asked for later, when it is first wanted: offline needs it now
  "js/terminal/commands.js", "js/terminal/grep.js", "js/terminal/tour.js", "js/terminal/egg.js",
  "css/simple.css", "js/site/simple.js",
  "js/figure/photo.js", "js/figure/diagram.js", "js/figure/figure.js", "js/photos.js",
  "css/looks.css", "js/look/looks.js", "css/woodblock.css", "js/look/woodblock-print.js", "js/look/woodblock-lanterns.js",
  "js/look/woodblock-land.js", "js/look/woodblock.js",
  "css/game.css", "js/game/core.js", "js/game/wild.js", "js/game/days.js", "js/game/daily.js", "js/game/draw.js",
  "js/game/saves.js", "js/game/board.js", "js/game/hud.js", "js/game/chooser.js", "js/game/result.js", "js/game/levels.js",
  "js/game/flight.js", "js/game/input.js", "js/game/game.js",
  "css/blog.css", "js/posts.js", "js/blog/markdown.js", "js/blog/blog.js"
];
const FONTS = ["fonts/jetbrains-mono-400-500.woff2", "fonts/jetbrains-mono-600-800.woff2", "fonts/space-grotesk-500.woff2"];
const PLAIN = ["img/icon.svg", ...FONTS];    // asked for without ?v=
const HOME = new URL("./", self.location).href;
const FIXED = FONTS.map((f) => HOME + f);    // never change under the same name: the copy first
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

async function copyFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && (new URL(req.url).searchParams.get("v") === VERSION || FIXED.includes(req.url))) await cache.put(req, res.clone());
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
  } else if (url.searchParams.has("v") || FIXED.includes(url.href)) e.respondWith(copyFirst(req));
  else e.respondWith(fetch(req).catch(async () => (await (await caches.open(CACHE)).match(req)) || Response.error()));
});
