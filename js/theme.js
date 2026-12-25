/* ==========================================================================
   THEME — the registry of looks: `universe` (the default), woodblock, epaper, amber, phosphor, subpixel.
   The inline script in index.html sets <html data-theme> before first paint and style.css holds every look's
   colour tokens, so this file is deferred. The rest of a look (css/themes.css, the woodblock files) is fetched
   only when it is on. Colours and painters for the canvas live here and are swapped into js/sky.js.

   NK.theme.register({ name, desc, swatch, vars, palette, renderer })  plugs a theme in:
     name      id used by `theme <name>` and <html data-theme>
     desc      three to six words        swatch  five CSS colours
     vars      {"--token": value} set on <html> while active (see css/themes.css: --void, --tint ...)
     palette   overrides for sky.js: cyan deep ice orange ember spice glow ([r,g,b]), void fill hot (css),
                 grid (resting dot size) rest(x,y,i,j,area) (0..1, how strong a resting dot is; area has W H tall col
                 heroBottom lamp)
               flint spark ([[rgb],[rgb]]), color(c,a) dots(ctx,xy,rgb,a,size) veil(ctx,amount) fps lamp blur flat cool trail
     renderer  optional draw hooks, used instead of the default painting:
                 background(ctx, W, H, t, env)   the dot grid and lamp (the flame is still drawn on top)
                 planet(ctx, p, t, env)          one world: centre p.x, p.y + p.dy, radius p.R * p.scale,
                                                 p.w (data), p.lit 0..1
                 bob(ctx, x, y, t, env)          the pendulum's flame head (the string stays)
                 veil(ctx, W, H)                 during Orbit Sling: quieten the background behind the board
                 shadow(g, p, x, y, size, env)   a lit world's symbol behind it (painted once, kept); false = none
               and switches: flame threads string marks (false = sky.js leaves them out), ownBurst (planet() also paints
               a bursting world)
               env = { cell, gx0, gy0, dpr, P (the merged palette), light(p) -> {x, y} towards the flame,
                       room(p) -> {w, h} half extents of what sits inside a world,
                       symbol(g, p, x, y, size, colour), symSize(glyph, R) }
   ========================================================================== */
window.NK = window.NK || {};

NK.theme = (function () {
  "use strict";
  const DEFAULT = "universe", KEY = "nk.theme";
  const V = (document.currentScript && new URL(document.currentScript.src).search) || "";   // "?v=…", passed on
  const root = document.documentElement;
  const themes = [], listeners = [];
  let current = DEFAULT, applied = [];

  // ---------- loading a look's files ----------
  const fetched = new Set(), waiting = [];
  let pending = 0;
  const arrived = () => { if (!--pending) waiting.splice(0).forEach((f) => f()); };
  // run f once the current look's files are in (at once for the default look), and never later than 1.5 s
  function settled(f) {
    if (!pending) return f();
    let done = false;
    const once = () => { if (!done) { done = true; f(); } };
    waiting.push(once); setTimeout(once, 1500);
  }
  function add(tag, path) {
    if (fetched.has(path)) return;
    fetched.add(path);
    const el = document.createElement(tag);
    if (tag === "link") {
      el.rel = "stylesheet"; el.href = path + V;
      el.onload = () => { apply(current); window.dispatchEvent(new Event("resize")); arrived(); };     // sizes may have changed
    } else { el.src = path + V; el.onload = arrived; }
    el.onerror = () => { fetched.delete(path); arrived(); };    // try again next time
    pending++;
    document.head.appendChild(el);
  }
  // Woodblock is big, so until it is wanted only its name is here. While it loads the canvas shows its bare ground.
  const PAPERS = () => (root.dataset.wood === "night" ? "#0e1629" : "#eae3cf");
  const blank = { flame: false, threads: false, string: false, marks: false, planet() {}, bob() {},
    background(ctx, W, H) { ctx.fillStyle = PAPERS(); ctx.fillRect(0, 0, W, H); } };

  // ---------- registry ----------
  function register(th) {
    const i = themes.findIndex((x) => x.name === th.name);
    if (i < 0) themes.push(th); else themes[i] = th;
    if ((i >= 0 && current === th.name) || (th.name === wanted && current !== th.name)) apply(th.name);
  }
  const get = () => current;
  const ORDER = ["universe", "woodblock", "epaper", "amber", "phosphor", "subpixel"];
  const rank = (t) => (ORDER.indexOf(t.name) + 1 || ORDER.length + 1);
  const def = () => themes.find((x) => x.name === current) || themes[0];
  function meta() {
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.content = def().ground || (def().vars || {})["--void"] || "#04060A";
  }
  function apply(name) {
    applied.forEach((k) => root.style.removeProperty(k)); applied = [];
    current = name;
    root.dataset.theme = name;
    const v = def().vars || {};
    for (const k in v) { root.style.setProperty(k, v[k]); applied.push(k); }
    meta();
    if (name !== DEFAULT) add("link", "css/themes.css");       // first, so a theme's own file wins the ties
    if (def().load) def().load();
    listeners.forEach((f) => f(def()));
  }
  // one black/white refresh, like a real panel turning its page
  function refresh() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !document.body) return;
    const d = document.createElement("div");
    d.className = "eink-refresh"; d.setAttribute("aria-hidden", "true");
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 250);
  }
  function set(name) {
    if (!themes.some((x) => x.name === name)) return false;
    const changed = name !== current;
    wanted = name;
    try { localStorage.setItem(KEY, name); } catch (_) {}
    try { const u = new URL(location.href); if (u.searchParams.has("theme")) { u.searchParams.delete("theme"); history.replaceState(history.state, "", u); } } catch (_) {}
    apply(name);
    if (changed && name === "epaper") refresh();
    return true;
  }

  // Dot photos in a theme's own greys (js/figure.js). null = leave them as they are.
  function figure() {
    const th = def();
    if (!th.figure) return null;
    return th.figure;
  }
  // ---------- boot ----------
  let wanted = null;
  try { wanted = new URLSearchParams(location.search).get("theme"); } catch (_) {}
  if (!wanted) { try { wanted = localStorage.getItem(KEY); } catch (_) {} }

  register({ name: DEFAULT, desc: "cyan and fire, the original", ground: "#04060A", swatch: ["#04060A", "#2C8A9A", "#5FF3FF", "#E9FBFF", "#FF8A3D"] });
  register({ name: "woodblock", desc: "sky lanterns, day and night", swatch: ["#eae3cf", "#2a426b", "#5b7689", "#ac3a1f", "#b3873c"],
    get ground() { return PAPERS(); }, get palette() { return { void: PAPERS() }; }, renderer: blank,
    load() { add("link", "css/theme-woodblock.css"); add("script", "js/theme-woodblock.js"); } });      // it registers over this
  // The other four looks: name and ground here, the painters in js/theme-looks.js (which registers over these).
  const stub = (name, desc, ground, swatch) => register({ name, desc, swatch, ground, palette: { void: ground },
    renderer: Object.assign({}, blank, { background(ctx, W, H) { ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H); } }),
    load() { add("script", "js/theme-looks.js"); } });
  stub("amber", "an old amber monitor", "#0B0702", ["#0B0702", "#5A3E12", "#9A6A1E", "#D6922A", "#FFC861"]);
  stub("phosphor", "green, with a slow trail", "#030A05", ["#030A05", "#24482F", "#4E9A62", "#6AC07E", "#A6FFB8"]);
  stub("epaper", "paper, ink and four greys", "#E8E6DF", ["#E8E6DF", "#B4B2AC", "#4E4D49", "#1B1B19", "#1B1B19"]);
  stub("subpixel", "the screen under a magnifier", "#04060A", ["#04060A", "#FF2E28", "#1EFF46", "#2E5CFF", "#E9FBFF"]);
  apply(wanted && themes.some((x) => x.name === wanted) ? wanted : DEFAULT);

  return { settled, list: () => themes.slice().sort((a, b) => rank(a) - rank(b)), refresh: () => apply(current), get, set, register, on: (f) => listeners.push(f), def, figure };
})();
