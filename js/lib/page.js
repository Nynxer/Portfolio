/* PAGE — what every part asks of the browser: finding an element, the visitor's wishes, what is remembered, and fetching the parts
   of the site that the first screen doesn't need, the first time they are wanted.
   Uses nothing. Offers NK.page: $(selector), reduced (asked for less motion), touch() (no mouse), store.get/set (localStorage, or
   nothing where it is blocked), firstSign(f) (f runs once, as soon as the visitor does anything) — and NK.load([paths]). */
window.NK = window.NK || {};

NK.page = {
  $: (s) => document.querySelector(s),
  reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
  touch: () => matchMedia("(pointer:coarse)").matches,
  store: {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  },
  firstSign(f) {
    const signs = ["keydown", "pointerdown", "pointerover"], how = { capture: true, passive: true };
    const go = () => { signs.forEach((s) => document.removeEventListener(s, go, how)); f(); };
    signs.forEach((s) => document.addEventListener(s, go, how));
  }
};

// Scripts run in the order given, style sheets are added after the ones there are, each file is fetched once, and the promise holds
// when all are in. If one fails, the whole list is tried again next time.
NK.load = (function () {
  "use strict";
  const V = new URL(document.currentScript.src).search;         // "?v=…": everything belongs to the release this page came from
  const asked = new Map();                                      // path → promise
  function add(path) {
    const css = path.endsWith(".css"), el = document.createElement(css ? "link" : "script");
    const done = new Promise((ok, no) => { el.onload = ok; el.onerror = () => { el.remove(); no(new Error("could not load " + path)); }; });
    if (css) { el.rel = "stylesheet"; el.href = path + V; }
    else { el.async = false; el.src = path + V; }               // fetched side by side, run in order
    document.head.appendChild(el);
    return done;
  }
  return (paths) => Promise.all(paths.map((p) => {
    if (!asked.has(p)) asked.set(p, add(p));
    return asked.get(p);
  })).catch((e) => { paths.forEach((p) => asked.delete(p)); throw e; });
})();
