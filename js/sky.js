/* ==========================================================================
   SKY — the dot-matrix universe: grid, fire, planets, pendulum, intro.
   One canvas, one rAF loop, throttled to 30fps when idle, stopped when
   paused/hidden. Everything is drawn as dots (batched rect paths).
   ========================================================================== */
window.NK = window.NK || {};

NK.sky = (function () {
  "use strict";
  const D = NK.data;
  const $ = (s) => document.querySelector(s);
  const TAU = Math.PI * 2;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  const uni = $("#universe"), cv = $("#sky");
  let ctx = cv.getContext("2d", { alpha: false });     // (the game borrows it once to paint its still backdrop)
  const bobEl = $("#bob"), colonEl = $("#colon"), pivotEl = $("#pivot");

  const RGB = { cyan: [95, 243, 255], deep: [44, 138, 154], ice: [233, 251, 255], orange: [255, 138, 61], ember: [255, 178, 122] };
  // The canvas palette. BASE is the `universe` look; js/theme.js swaps any of it at runtime (see the contract there).
  const BASE = {
    cyan: RGB.cyan.slice(), deep: RGB.deep.slice(), ice: RGB.ice.slice(), orange: RGB.orange.slice(), ember: RGB.ember.slice(),
    glow: [200, 251, 255], spice: null, void: "#04060A", fill: "#04080C", hot: "#0a0604",
    flint: [[255, 200, 140], [255, 255, 240]], spark: [[255, 150, 90], [255, 230, 90]],
    color: null, dots: null, veil: null, rest: null, grid: 1.15, flat: false, lamp: true, blur: 1, fps: 0, cool: 1, trail: 0, sub: false
  };
  RGB.glow = BASE.glow.slice();
  let P = BASE, R3 = null;                      // R3 = the active theme's draw hooks, if it has any
  let look = 0;                                 // counts theme changes: cached art of an older look is repainted
  const rgba = (c, a) => (P.color ? P.color(c, a) : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
  const ga = (a) => (P.flat ? (a > 0.06 ? 1 : 0) : a);          // e-paper has no half-tones
  // one batch of same-looking dots, xy = [x, y, x, y, …]
  function dots(c2, xy, c, a, s) {
    if (P.dots) return P.dots(c2, xy, c, a, s);
    const h = s / 2;
    c2.fillStyle = rgba(c, a);
    for (let q = 0; q < xy.length; q += 2) c2.fillRect(xy[q] - h, xy[q + 1] - h, s, s);
  }
  // The third colour ("spice") is for the interface only (cursor, hover, bullets, selection); the fire and the worlds stay orange and cyan.
  // Set NK.data.accent to "magenta", "lime" or "violet"; the CSS reads the choice from <html data-accent>.
  const ACCENTS = { magenta: [255, 61, 139], lime: [200, 255, 61], violet: [157, 107, 255] };
  document.documentElement.dataset.accent = ACCENTS[D.accent] ? D.accent : "magenta";
  const accentRGB = ACCENTS[document.documentElement.dataset.accent];
  RGB.spice = accentRGB.slice();

  // ---------- state ----------
  let W = 0, H = 0, dpr = 1, cell = 10, cols = 0, rows = 0, gx0 = 0, gy0 = 0;
  let heat = new Float32Array(0), heat2 = new Float32Array(0);
  let baseCache = null;
  let t = 0, last = 0, lastDraw = 0, raf = 0, running = false;
  let motion = true;               // user "Pause" toggles this
  let hidden = false;
  let mode = "boot";              // boot | intro | idle | game
  let fire = 0.7;                  // heat intensity of trails/bursts (spec "fire" tweak)
  const mobile = () => W <= 760;
  const tall = () => W <= 760 || vh > W * 1.1;
  const low = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.connection && navigator.connection.saveData);

  const pivot = { x: 200, y: 400 }, lamp = { x: 90, y: 50 };
  const pend = { L: 110, x: 0, y: 0, vx: 0, vy: 0, visible: false, scripted: true, grabbed: false, gx: 0, gy: 0, charge: 0, snapped: false };
  let planets = [];
  let hover = -1;                  // planet index under pointer/focus (drives cone + bat signal)
  let pinned = -1;                 // planet "cd"-ed into from terminal
  let marks = null;                // planet indexes lit by `grep`; the others step back
  let aimAt = -1;                  // planet the pendulum leans towards (`tour`)
  const rings = [], sparks = [], twinkles = [];
  // Intro styles. "carve" (default): the bob cuts each world out of the dot grid, the disc falls, and a thread from
  // the colon slings it to its slot. "classic": the earlier birth (a ring at the bob that wanders out), kept as a backup.
  // Chosen by NK.data.intro, or per replay with `replay classic` / `replay carve`.
  let introStyle = "carve";
  const cuts = [];                 // cut lines the bob leaves: { x, y, R, a0, a1, closed }
  const holes = [];                // where a disc was cut out of the grid: { x, y, R, t0, dur }
  const web = { pulse: -9 };       // one pulse runs out along the threads when the last world settles
  const fuse = { q: 0, a: 0 };     // the thread from the colon to the hub: q = how much is paid out (0–1), a = its visibility
  const ptr = { x: -999, y: -999, v: 0, on: false, last: 0 };   // mouse position: the grid glows under it
  const listeners = {};
  const emit = (e, d) => (listeners[e] || []).forEach((f) => f(d));

  // ---------- layout ----------
  // The colon in the text is the anchor (where the spark starts). The pendulum hangs from the hub: the centre of the
  // worlds' area on wide screens, the centre line under the hero on tall ones. `pivot` is the hub.
  const anchor = { x: 200, y: 400 };
  let vh = 800;                                 // viewport height (the universe can be taller than it on short phones)
  // wide: worlds in a ring round the hub — [angle from straight up (deg, clockwise), distance (0–1 of the room), size]
  // the sector below the hub stays free for the pendulum
  const RING_STILL = [[-58, 0.92, 1.0], [65, 0.9, 0.76], [128, 0.9, 0.8], [-125, 0.9, 0.8], [5, 0.94, 0.62]];   // short windows: no orbit, sector below the hub kept free
  // The orbit: uneven spacing (never a neat pentagon), each world on its own distance.
  const RING = [[-52, 0.96, 1.0], [28, 0.86, 0.72], [95, 0.98, 0.8], [161, 0.88, 0.76], [228, 0.97, 0.62]];
  // a = how far the system has turned (deg); v = 0–1, eases to 0 when it should hold still; t = its own clock, which runs at speed v,
  // so the turning and each world's drift slow down and pick up together; hold = keep still until this time (set by a click)
  const orbit = { a: 0, v: 0, t: 0, hold: 0 };
  const orbiting = () => !tall() && H >= 560;
  let stageC = null;                            // the stage, cached by measure() so the frame loop never reads layout
  // Where world i is right now: its place on the orbit, a little wander of its own, slightly bigger and brighter at the front.
  function orbitPos(i, s) {
    const g = RING[i % RING.length], hw = (s.x1 - s.x0) / 2, hh = (s.y1 - s.y0) / 2;
    const R0 = Math.max(44, Math.min(hw * 0.27, hh * 0.3, 104) * g[2]), ph = i * 2.4;
    const a = (g[0] - orbit.a) * Math.PI / 180 + 0.085 * Math.sin(orbit.t * 0.21 + ph);          // ± 5° ahead and behind
    const d = Math.min(1.02, g[1] * (1 + 0.03 * Math.sin(orbit.t * 0.33 + ph * 1.7)));   // a little in and out
    const z = -Math.cos(a);                                                                 // +1 at the front (bottom), −1 at the back (top)
    let x = s.hx + Math.sin(a) * d * (hw - R0 * 1.06 - 6), y = s.hy - Math.cos(a) * d * (hh - R0 * 1.06 - 6);
    if (ptr.v > 0.01) { const k = (0.6 + 0.4 * z) * ptr.v; x += clamp((s.hx - ptr.x) * 0.012, -5, 5) * k; y += clamp((s.hy - ptr.y) * 0.012, -5, 5) * k; }   // parallax against the mouse
    return { x, y, R: R0 * (1 + 0.06 * z), z };
  }
  function stage() {
    const hero = $(".hero").getBoundingClientRect(), u = uni.getBoundingClientRect();
    if (!tall()) {
      const x0 = Math.max(W * 0.54, hero.right - u.left + 40), x1 = W - Math.max(40, W * 0.045);
      let y0 = 96, y1 = H - 64;
      if (H < 560) { y0 = 60; y1 = H - 14; }
      return { x0, x1, y0, y1, hx: (x0 + x1) / 2, hy: y0 + (y1 - y0) * (H < 560 ? 0.44 : 0.5) };
    }
    if (mobile()) return phoneStage(hero, u);
    const x0 = W * 0.12, y0 = hero.bottom - u.top + 44;
    return { x0, x1: W - x0, y0, y1: H, hx: W / 2, hy: y0 };
  }
  // Phones: the worlds float in an uneven ring round the pendulum, between the swing line and the chips, names underneath.
  // Order: upper left, upper right, lower right, bottom, lower left. The bottom one hangs under the free middle,
  // so the string is cut to clear it: at least 16px between the bob's glow at its lowest point and any world.
  const PHONE_SIZE = [1, 0.86, 0.94, 0.9, 0.82];
  const LBL = 22;                               // a one-line name under its circle
  const DRIFT = 4;                              // how far a resting world bobs up and down (drawPlanet)
  const GLOW = 11;                              // radius of the bob's halo
  function phoneStage(hero, u) {
    const dock = $(".term-dock");
    let top = hero.bottom - u.top + 12, bot = vh - (dock ? dock.offsetHeight : 72);
    if (bot - top < 180) { top = vh; bot = vh + 300; }            // too short for the ring: all of it waits below the fold
    const h = bot - top, R = clamp(Math.min(W * 0.105, (h - 66) / 3.7), 27, 46);
    const r = PHONE_SIZE.map((k) => R * k);
    // half the width a world needs (circle or name), plus 13px so it never comes nearer than 12px to the edge
    const half = r.map((x, i) => Math.max(x, (planets[i] ? planets[i].el.querySelector(".name").offsetWidth : 96) / 2) + 13);
    const hi = top + DRIFT, lo = bot - DRIFT - LBL;               // highest circle edge, lowest circle edge
    const spare = (a, b) => Math.max(0, lo - hi - 2 * (r[a] + r[b]) - LBL - 2 * DRIFT - 8);
    const left = spare(0, 4), right = spare(1, 2);
    const slots = [
      { x: half[0], y: hi + left * 0.3 + r[0] },
      { x: W - half[1] - W * 0.04, y: hi + r[1] },
      { x: W - half[2], y: lo - right * 0.45 - r[2] },
      { x: W / 2 + 8, y: lo - r[3] },
      { x: half[4] + W * 0.02, y: lo - left * 0.2 - r[4] }
    ].map((s, i) => ({ ...s, R: r[i % r.length] }));
    const floor = slots[3].y - r[3] - DRIFT - 16 - GLOW;           // the lowest the bob may hang
    const L = clamp((floor - top) * 0.45, 28, W < 340 ? 34 : 60);    // a shorter swing where the sides are close
    const hy = top + Math.max(8, (floor - top - L) * 0.6);
    return { x0: 16, x1: W - 16, y0: top, y1: H, hx: W / 2, hy, L: Math.max(20, Math.min(L, floor - hy)), slots };
  }
  function measure() {
    const u = uni.getBoundingClientRect();
    const r = pivotEl.getBoundingClientRect();
    if (r.width) { anchor.x = r.left - u.left + r.width / 2; anchor.y = r.top - u.top + r.height / 2; }
    const li = document.querySelector(".logo-lamp") || document.querySelector(".logo-i");   // the dot of the i is the lamp
    if (li) { const lr = li.getBoundingClientRect(); lamp.x = lr.left - u.left + lr.width / 2; lamp.y = lr.top - u.top + lr.height / 2; }
    const s = stageC = stage(); pivot.x = s.hx; pivot.y = s.hy;
    pend.L = s.L || (tall() ? 60 : clamp(H * 0.1, 56, 90));
    return u;
  }

  const CAP = 40;                               // tall layouts: room under each circle for its name
  function slotFor(i) {
    const s = stage();
    if (orbiting()) return orbitPos(i, s);
    if (!tall()) {
      const hw = (s.x1 - s.x0) / 2, up = s.hy - s.y0, dn = s.y1 - s.hy;
      const base = Math.min(hw * 0.3, (s.y1 - s.y0) * 0.17, 112), g = RING_STILL[i % RING_STILL.length];
      const R = Math.max(H < 560 ? 36 : 46, base * g[2]), a = g[0] * Math.PI / 180, cx = Math.sin(a), cy = -Math.cos(a);
      return { x: s.hx + cx * g[1] * (hw - R), y: s.hy + cy * g[1] * ((cy < 0 ? up : dn) - R), R };
    }
    if (mobile()) return s.slots[i % s.slots.length];
    // tall: a honeycomb under the pendulum (3 + 2 for five worlds), symmetric about the centre line
    const n = planets.length || D.worlds.length, top = Math.ceil(n / 2), gap = 30;
    const R = Math.min((s.x1 - s.x0 - (top - 1) * gap) / (2 * top), 78);
    const row = i < top ? 0 : 1, cnt = row ? n - top : top, k = row ? i - top : i;
    return { x: s.hx + (k - (cnt - 1) / 2) * (2 * R + gap), y: s.hy + pend.L + 30 + R + row * (2 * R + CAP + 6), R };
  }

  // ---------- what a world is made of ----------
  // Loose rim dots, for when it bursts.
  function planetDots(p) {
    const R = p.R, st = R > 70 ? 7 : 6, out = [];
    for (let y = -R; y <= R; y += st) for (let x = -R; x <= R; x += st) {
      const d = Math.hypot(x, y) / R; if (d > 1) continue;
      const rim = clamp((d - 0.45) / 0.5, 0, 1);
      const hl = Math.max(0, 1 - Math.hypot(x + 0.35 * R, y + 0.4 * R) / (0.34 * R)) * 0.8;
      const wt = Math.min(1, rim * rim + hl);
      if (wt > 0.05) out.push(x / R, y / R, wt, Math.random() * 6.28);
    }
    p.dots = out;
  }
  let lightAt = null;                           // Orbit Sling: the flame there is the one waiting in the sling
  // Where the light comes from: the flame hanging at rest (the logo's lamp while the pendulum is put away).
  const flameHome = () => (mode === "game" && lightAt ? lightAt : pend.visible || mode !== "idle" ? { x: pivot.x, y: pivot.y + pend.L } : lamp);
  // A world's own unit vector towards it. It turns in steps, so a swinging pendulum or a slow orbit never makes it shiver.
  function lightOn(p) {
    const f = flameHome(), a = p.fly ? Math.atan2(f.y - p.sy, f.x - p.sx) : Math.atan2(f.y - p.y, f.x - p.x);     // flying in: lit as where it will land
    if (p.la == null || Math.abs(Math.atan2(Math.sin(a - p.la), Math.cos(a - p.la))) > 0.14) {
      p.la = a;
    }
    const deg = Math.round(a * 60 / Math.PI) * 3;                                              // the name's gradient follows in small steps
    if (deg !== p.lb) { p.lb = deg; p.el.style.setProperty("--la", (deg + 270) % 360 + "deg"); }
    return { x: Math.cos(p.la), y: Math.sin(p.la) };
  }
  // Half the width and height of whatever sits inside the circle (the name; on tall layouts the symbol): the dots make room.
  const NONE = { w: 0, h: 0 };
  function room(p) {
    if (mode === "game") return NONE;       // on the board the name is written under the world
    const key = [Math.round(p.R / 4), W, document.fonts ? document.fonts.status : ""].join();
    if (p.room && p.room.key === key) return p.room;
    const box = p.el.getBoundingClientRect(); if (!box.width) return NONE;
    const k = (p.R * 2) / box.width, range = document.createRange(), out = { key, w: 0, h: 0 };
    for (const el of p.el.querySelectorAll(".name, .gl")) {
      range.selectNodeContents(el);
      for (const r of range.getClientRects()) {
        const x = (r.left + r.width / 2 - box.left) * k - p.R, y = (r.top + r.height / 2 - box.top) * k - p.R;
        if (Math.abs(y) > p.R * 0.8) continue;                  // hangs under the circle
        out.w = Math.max(out.w, Math.abs(x) + r.width * k / 2); out.h = Math.max(out.h, Math.abs(y) + r.height * k * 0.36);
      }
    }
    return (p.room = out);
  }
  // The world's symbol: real letters with smooth edges, one size rule everywhere.
  const symSize = (g, R) => R * (g.length > 2 ? 0.7 : g.length > 1 ? 0.86 : 1.1);
  function symbol(c, p, X, Y, size, colour, weight) {
    const g = p.w.glyph;
    c.fillStyle = colour; c.textAlign = "center"; c.textBaseline = "alphabetic";
    c.font = `800 ${size}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
    const m = c.measureText(g);
    const y = Y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    c.fillText(g, X, y);
    if (weight) { c.strokeStyle = colour; c.lineWidth = weight; c.lineJoin = "round"; c.strokeText(g, X, y); }
  }
  function sheet(w, h, d = dpr) {
    const c = document.createElement("canvas"); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
    const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
    return [c, g];
  }
  // lists of dots sorted by brightness, so each step is painted in one go
  const byStep = (n) => Array.from({ length: n }, () => []);

  // ----- a world's art, painted once and kept until its size or its light changes -----
  // Two layers of resting dots (one of them breathes: the slow shimmer), and the lit disc.
  function artOf(p) {
    const L = lightOn(p), b = room(p), a = p.art;
    if (a && a.look === look && a.la === p.la && a.room === b && Math.abs(p.R - a.R) < 2) return a;
    // new light or size: the new painting fades in over the old one, so nothing ticks
    p.was = a && a.look === look && p.born && !p.fly && motion ? a : null; p.since = t;
    const fineD = dpr < 1.5 ? dpr * 2 : dpr;       // painted finer than the screen: it glides between pixels and stays crisp
    const R = p.R, size = Math.ceil((R * 2 + 6) * dpr) / dpr, c = size / 2, col = p.w.color === "orange" ? RGB.orange : RGB.cyan;
    const ring = (g, lit) => {
      const gr = g.createLinearGradient(c + L.x * R, c + L.y * R, c - L.x * R, c - L.y * R);
      gr.addColorStop(0, rgba(lit ? RGB.glow : col, 0.95)); gr.addColorStop(0.5, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0.2));
      g.strokeStyle = gr; g.lineWidth = lit ? 1.6 : 1.1; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke();
    };
    const paint = (g, steps) => steps.forEach((xy, k) => { const v = k / (steps.length - 1); if (xy.length) dots(g, xy, col, v, 1.3 + 1.1 * v); });
    const layers = [sheet(size, size, fineD), sheet(size, size, fineD)], rest = [byStep(13), byStep(13)], st = R > 60 ? 6 : 5.4, n = Math.floor(R / st);
    for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
      const x = i * st, y = j * st, d = Math.hypot(x, y) / R; if (d > 0.96) continue;
      const side = (x * L.x + y * L.y) / R, rim = Math.pow(clamp((d - 0.4) / 0.56, 0, 1), 1.7);
      const clear = clamp((Math.hypot(Math.max(0, Math.abs(x) - b.w), Math.max(0, Math.abs(y) - b.h)) - 4) / 10, 0, 1);
      const v = Math.min(1, rim * clear * clamp(0.62 + 0.62 * side, 0.1, 1.2));
      if (v >= 0.05) rest[Math.abs(Math.sin(i * 12.9 + j * 78.2) * 43758) & 1][Math.round(v * 12)].push(c + x, c + y);
    }
    paint(layers[0][1], rest[0]); paint(layers[1][1], rest[1]); ring(layers[1][1], false);
    return (p.art = { look, la: p.la, room: b, R, size, rest: layers[1][0], breath: layers[0][0], lit: null, paintLit() {
      const [cv2, g] = sheet(size, size, fineD), steps = byStep(8), q = 4, m = Math.floor(R / q);
      for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
        const x = i * q, y = j * q, d = Math.hypot(x, y) / R; if (d > 0.95) continue;
        steps[Math.round(clamp(0.72 + 0.34 * (x * L.x + y * L.y) / R - 0.1 * d, 0.22, 1) * 7)].push(c + x, c + y);
      }
      // plain squares in every look: the one-hue monitors' extra halo starts at a set brightness and would draw a line across the disc
      steps.forEach((xy, k) => { const v = k / 7, h = 0.85 + v / 2; g.fillStyle = rgba(col, v); for (let q = 0; q < xy.length; q += 2) g.fillRect(xy[q] - h, xy[q + 1] - h, h * 2, h * 2); });
      symbol(g, p, c, c, symSize(p.w.glyph, R), P.void);
      ring(g, true);
      return cv2;
    } });
  }

  // ----- the shadow: the lit world's symbol, thrown on the background behind it -----
  const SHADE = 1.3;                              // a little bigger than inside the world
  // Where it lands: straight behind the world seen from the flame, turned aside only as far as needed to stay on
  // screen and off the header, the text and the other worlds. No room at all: no shadow.
  function spotPlace(p, was) {
    const g = p.w.glyph, R = p.R, size = symSize(g, R) * SHADE, hw = size * 0.3 * g.length, hh = size * 0.4;
    const f = flameHome(), a0 = Math.atan2(p.y - f.y, p.x - f.x), text = textBox(), u = uni.getBoundingClientRect();
    const col = tall() ? 8 : Math.max(text.r, $("#term-out").childElementCount ? $(".session").getBoundingClientRect().right - u.left : 0) + 16;
    const top = tall() ? Math.max(70, text.b + 8) : 70, dock = tall() ? $(".term-dock") : null, bot = Math.min(H, dock ? vh - dock.offsetHeight : H) - 8;
    // tall layouts hang the names under the circles: those are text too
    const names = tall() ? planets.map((o) => o.el.querySelector(".name").getBoundingClientRect()).map((r) => ({ l: r.left - u.left, r: r.right - u.left, t: r.top - u.top, b: r.bottom - u.top })) : [];
    const gap = (x, y, X, Y) => Math.hypot(Math.max(0, Math.abs(x - X) - hw), Math.max(0, Math.abs(y - Y) - hh));   // from a point to the symbol's box
    const at = (turn) => {
      const c = Math.cos(a0 + turn), q = Math.sin(a0 + turn); let far = R;
      while (gap(p.x, p.y, p.x + c * far, p.y + q * far) < R + 10) far += 3;
      const x = p.x + c * far, y = p.y + q * far;
      if (x - hw < col || x + hw > W - 8 || y - hh < top || y + hh > bot) return null;
      for (const o of planets) if (o !== p && gap(o.x, o.y, x, y) < o.R + 8) return null;
      for (const n of names) if (x + hw > n.l - 4 && x - hw < n.r + 4 && y + hh > n.t - 4 && y - hh < n.b + 4) return null;
      return { x, y, turn };
    };
    let s = was != null && (!mobile() || Math.abs(was) < 0.62) ? at(was) : null;
    for (let k = 0; k <= (mobile() ? 7 : 18) && !s; k++) s = at(k * 0.087) || (k ? at(-k * 0.087) : null);     // on a phone, only nearly straight behind
    return s && { x: s.x, y: s.y, turn: s.turn, hw, hh, size, col };
  }
  // 1 on the symbol, easing to nothing well beyond it: an oval with no corners, no flat middle to read as a disc, no edge
  const SPREAD = 76;
  function spotNear(s, x, y) {
    const dx = (x - s.x) / (s.hw + SPREAD), dy = (y - s.y) / (s.hh + SPREAD), q = Math.max(0, 1 - dx * dx - dy * dy);
    return q * q;
  }
  // The torch light round the symbol, in dots finer than the grid's so the letters keep their shape; painted once.
  function spotArt(p, s) {
    const c = P.sub ? cell / 2 : 4, ex = s.hw + SPREAD, ey = s.hh + SPREAD;
    const x0 = gx0 + Math.floor((s.x - ex - gx0) / c) * c, y0 = gy0 + Math.floor((s.y - ey - gy0) / c) * c;
    const [art, g] = sheet(ex * 2 + 2 * c, ey * 2 + 2 * c), own = R3 && R3.shadow;
    s.art = art; s.ox = x0 - c / 2; s.oy = y0 - c / 2;
    g.translate(-s.ox, -s.oy);
    if (own) return own(g, p, s.x, s.y, s.size, env());
    const f = flameHome(), bd = Math.hypot(p.x - f.x, p.y - f.y) || 1, ux = (p.x - f.x) / bd, uy = (p.y - f.y) / bd, steps = byStep(50);
    for (let y = y0; y <= s.y + ey; y += c) for (let x = x0; x <= s.x + ex; x += c) {
      const n = spotNear(s, x, y); if (n < 0.02) continue;
      const ax = x - f.x, ay = y - f.y, al = ax * ux + ay * uy, pp = ax * uy - ay * ux, wd = 24 + p.R * 1.9 * al / bd;
      const v = n * Math.round(Math.exp(-(pp * pp) / (wd * wd)) * 6) / 6 * (P.sub ? 0.4 : 0.36) * (tall() ? 1 : clamp((x - s.col) / 60, 0, 1));
      if (v >= 0.01) steps[Math.min(49, Math.round(v * 100))].push(x, y);
    }
    steps.forEach((xy, k) => {
      if (!k || !xy.length) return;
      const v = k / 100;
      if (!P.sub) return dots(g, xy, RGB.cyan, v, 2);
      const sw = c / 3, weight = [0.3, 0.95, 1];
      for (let ch = 0; ch < 3; ch++) { g.fillStyle = `rgba(${PRIM[ch]},${v * weight[ch]})`; for (let q = 0; q < xy.length; q += 2) g.fillRect(xy[q] + (ch - 1.4) * sw, xy[q + 1] - c * 0.4, sw * 0.8, c * 0.8); }
    });
    symbol(g, p, s.x, s.y, s.size, P.void, 1.6);      // a touch heavier than inside: it reads by its dark, not by more light
  }
  // A shadow settles when its world is pointed at (the orbit holds still then) and again only if something moved.
  function spotOf(p) {
    if (R3 && R3.shadow === false) return null;
    if (target(p)) {
      const key = [look, W, H, Math.round(p.x / 6), Math.round(p.y / 6), Math.round(p.R / 3), p.la, pend.visible, document.fonts ? document.fonts.status : ""].join();
      if (key !== p.spotKey) {
        const s = spotPlace(p, p.spot ? p.spot.turn : null);
        p.spotKey = key; p.spot = s; if (s) spotArt(p, s);
      }
    }
    return p.spot;
  }
  function drawShadows() {
    if (mode === "game") return;
    for (const p of planets) {
      if (p.lit < 0.02 || p.fly || !p.born) continue;
      const s = spotOf(p); if (!s) continue;
      ctx.globalAlpha = p.lit * (p.gone ? p.scale : 1);
      ctx.drawImage(s.art, Math.round(s.ox * dpr) / dpr, Math.round(s.oy * dpr) / dpr, s.art.width / dpr, s.art.height / dpr);
    }
    ctx.globalAlpha = 1;
  }

  function buildPlanets() {
    const ul = $("#worlds");
    ul.innerHTML = "";
    planets = D.worlds.map((w, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "planet" + (w.color === "orange" ? " hot" : "");
      const n = w.projects.length;
      b.setAttribute("aria-label", `${w.name} — ${n} project${n === 1 ? "" : "s"}. ${w.tagline}`);
      b.innerHTML = `<span class="ring" aria-hidden="true"></span><span class="gl" aria-hidden="true">${w.glyph.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</span><span class="lbl" aria-hidden="true"><span class="name">${w.name.replace(" & ", " &amp; ")}</span></span>`;
      li.appendChild(b); ul.appendChild(li);
      const p = { w, i, el: b, x: 0, y: 0, R: 60, sx: 0, sy: 0, sR: 60, tx: null, ty: null, tR: null, scale: 0, born: false, lit: 0, gone: false, fly: null, dots: [], phase: i * 1.7 };
      b.addEventListener("pointerenter", () => setHover(i));
      b.addEventListener("pointerleave", () => setHover(-1));
      b.addEventListener("focus", () => { if (b.matches(":focus-visible")) setHover(i); });      // keyboard focus lights a world; a mouse click's focus doesn't hold it lit
      b.addEventListener("blur", () => setHover(-1));
      b.addEventListener("click", () => emit("open", w));
      return p;
    });
  }

  function layout() {
    vh = window.innerHeight;
    let r = uni.getBoundingClientRect();
    if (!r.width || !r.height) return;              // hidden (printing): keep the last size, a canvas of nothing can't be drawn
    W = Math.round(r.width); H = Math.round(r.height);
    fitUniverse();
    r = uni.getBoundingClientRect(); H = Math.round(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cell = mobile() ? 11 : low ? 12 : 10;
    cols = Math.ceil(W / cell) + 1; rows = Math.ceil(H / cell) + 1;
    gx0 = ((W % cell) / 2) | 0; gy0 = ((H % cell) / 2) | 0;
    heat = new Float32Array(cols * rows); heat2 = new Float32Array(cols * rows);
    measure();
    light = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) light[j * cols + i] = 0.3 + 1.5 * Math.exp(-Math.hypot(gx0 + i * cell - lamp.x, gy0 + j * cell - lamp.y) / 460);
    planets.forEach((p, i) => {
      const s = slotFor(i);
      p.sx = s.x; p.sy = s.y; p.sR = s.R;
      if (!p.fly) { p.x = s.x; p.y = s.y; }
      p.R = s.R; planetDots(p); p.art = p.room = p.spot = null; p.spotKey = "";
      p.el.style.width = p.el.style.height = s.R * 2 + "px";
    });
    if (!pend.grabbed && !pend.scripted) { pend.x = pivot.x; pend.y = pivot.y + pend.L; }
    buildBase();
    kick();
  }

  // Tall screens: the first "screen" is as tall as the hero plus the worlds, so nothing ever sits on top of a world;
  // short phones scroll instead of squeezing. Also tells the log where to start (just under the lowest world).
  const screenEl = document.querySelector(".screen");
  function fitUniverse() {
    if (!tall() || document.documentElement.classList.contains("gaming")) { uni.style.height = ""; if (screenEl) screenEl.style.minHeight = ""; return; }
    measure();
    let bottom = 0;
    for (let i = 0; i < planets.length; i++) { const s = slotFor(i); bottom = Math.max(bottom, s.y + s.R + (mobile() ? LBL : CAP)); }
    bottom = Math.ceil(bottom + 14);
    uni.style.height = bottom > vh ? bottom + "px" : "";
    if (screenEl) { const u = uni.getBoundingClientRect(), sr = screenEl.getBoundingClientRect(); screenEl.style.minHeight = Math.max(0, bottom - (sr.top - u.top)) + "px"; }
  }

  // A theme's `rest(x, y, i, j, area)` scales the resting dots (not the flame, ripples or beam): 1 = as in universe.
  let area = null, restMap = new Float32Array(0), waveX = new Float32Array(0), waveY = new Float32Array(0);
  function mapRest() {
    if (!P.rest) return;
    const u = uni.getBoundingClientRect(), hero = $(".hero").getBoundingClientRect(), col = $(".session").getBoundingClientRect();
    area = { W, H, tall: tall(), col: col.right - u.left, heroBottom: hero.bottom - u.top, lamp };
    restMap = new Float32Array(cols * rows);
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) restMap[j * cols + i] = P.rest(gx0 + i * cell, gy0 + j * cell, i, j, area);
  }

  // Static dim grid drawn once → cheap per-frame blit.
  function buildBase() {
    baseCache = document.createElement("canvas");
    baseCache.width = cv.width; baseCache.height = cv.height;
    const b = baseCache.getContext("2d");
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    b.fillStyle = P.void; b.fillRect(0, 0, W, H);
    const s = P.grid;
    mapRest();
    if (P.dots) {                                  // a theme with its own dot shape
      const by = new Map();                        // grouped by how strong the theme wants each dot
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const f = P.rest ? Math.round(restMap[j * cols + i] * 25) / 25 : 1;
        if (!by.has(f)) by.set(f, []);
        by.get(f).push(gx0 + i * cell, gy0 + j * cell);
      }
      by.forEach((xy, f) => f && P.dots(b, xy, RGB.deep, (P.sub ? 0.2 : 0.09) * f, s));
      return;
    }
    b.fillStyle = rgba(RGB.deep, 0.09);
    b.beginPath();
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (!P.rest || restMap[j * cols + i]) b.rect(gx0 + i * cell - s / 2, gy0 + j * cell - s / 2, s, s);
    b.fill();
  }

  // ---------- hover / cone ----------
  function setHover(i) {
    if (mode === "game") return;
    hover = i;
    emit("hover", i >= 0 ? planets[i].w : null);
    kick();
  }

  // ---------- effects ----------
  function addHeat(x, y, amt, rad) {
    const ci = Math.round((x - gx0) / cell), cj = Math.round((y - gy0) / cell), r = rad || 1;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 1 || j < 1 || i >= cols - 1 || j >= rows - 1) continue;
      const k = j * cols + i;
      heat[k] = Math.min(1.2, heat[k] + amt * (1 - (Math.abs(i - ci) + Math.abs(j - cj)) / (2 * r + 1)));
    }
    heatAny = true;
  }
  function ring(x, y, speed, width, amp, life, ignite, lag) {
    const b = mode === "intro" && intro && intro.box;
    if (b) {
      const room = Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) - 2 * width;
      if (room < 16) return;
      life = Math.min(life, (room + (lag || 0)) / speed);
    }
    rings.push({ x, y, t0: t, speed, width, amp, life, ignite: !!ignite, lag: lag || 0 }); kick();
  }
  function spark(x, y, n, spd, col, flint) {
    const b = mode === "intro" && intro && intro.box;       // nor do embers fly into it
    if (b) spd = Math.min(spd, Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) * 0.8);
    for (let k = 0; k < n; k++) {
      const a = flint ? -Math.PI / 2 + (Math.random() - 0.5) * 2.6 : Math.random() * TAU, v = spd * (0.4 + Math.random() * 0.9);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: flint ? 0.3 + Math.random() * 0.3 : 0.8, flint: !!flint, col: col || RGB.ember });
    }
    if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
    kick();
  }
  function burst(i) {
    const p = planets[i];
    if (!p || p.gone) return;
    p.gone = true; p.el.classList.add("gone");
    p.burst = { t0: t, x: p.x, y: p.y + (p.dy || 0), R: p.R * p.scale };
    kick();
  }
  // Clicking a world: an ember runs from the flame to it, then it bursts. Quick, so navigation never waits on it.
  const darts = [];
  function ignite(i) {
    const p = planets[i];
    if (!p || p.gone) return;
    // Keep the orbit still from the click until the world has burst (after that it stays still because a world is open).
    orbit.hold = t + 0.6;
    if (!pend.visible || mode !== "idle" || matchMedia("(prefers-reduced-motion: reduce)").matches) return burst(i);
    darts.push({ i, t0: t, dur: 0.2 }); kick();
  }
  function drawDarts() {
    for (const d of darts) {
      const p = planets[d.i], q = clamp((t - d.t0) / d.dur, 0, 1), e = q * q;
      const tx = p.x, ty = p.y + (p.dy || 0);
      for (let k = 0; k < 6; k++) {
        const u = Math.max(0, e - k * 0.045), x = lerp(pend.x, tx, u), y = lerp(pend.y, ty, u), s = 4.2 - k * 0.5;
        ctx.fillStyle = k === 0 ? rgba(RGB.ember, 1) : rgba(RGB.orange, 0.8 - k * 0.12);
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
        if (k === 0) addHeat(x, y, 0.5 * Math.max(fire, 0.5), 0);
      }
    }
  }
  function burstPt(p, q, u) {
    const b = p.burst, d = p.dots, eo = 1 - Math.pow(1 - u, 3), ph = d[q + 3];
    const sp = 1 + 2.4 * eo * (0.6 + 0.4 * Math.sin(ph * 3));
    return [b.x + d[q] * b.R * sp + Math.sin(ph + u * 4) * 10 * u, b.y + d[q + 1] * b.R * sp - 80 * u * u];
  }
  function regrow(i) {
    const list = i == null ? planets : [planets[i]];
    list.forEach((p) => { if (p && p.gone) { p.gone = false; p.burst = null; p.el.classList.remove("gone"); p.scale = 0.4; } });
    kick();
  }

  // ---------- pendulum (2-D point on an elastic string: swings, loops, snaps) ----------
  function pendStep(dt) {
    if (pend.scripted || pend.grabbed) return;
    const g = pend.L * 8.2;                       // ≈2.2 s period
    const n = P.fps ? 10 : 4, h = dt / n;
    const to = planets[aimAt];
    if (to) {                                     // `tour`: swing over to a world and stay there
      const ax = to.x - pivot.x, ay = to.y - pivot.y, k = pend.L / (Math.hypot(ax, ay) || 1);
      for (let s = 0; s < n; s++) {
        pend.vx += ((pivot.x + ax * k - pend.x) * 38 - pend.vx * 8) * h; pend.vy += ((pivot.y + ay * k - pend.y) * 38 - pend.vy * 8) * h;
        pend.x += pend.vx * h; pend.y += pend.vy * h;
      }
      return;
    }
    for (let s = 0; s < n; s++) {
      let dx = pend.x - pivot.x, dy = pend.y - pivot.y;
      let d = Math.hypot(dx, dy) || 1;
      let ax = 0, ay = g;
      if (d > pend.L) { const k = 520, f = k * (d - pend.L); ax -= (dx / d) * f; ay -= (dy / d) * f; }
      // radial damping (kills bounce) + gentle tangential drive/damp toward a calm idle amplitude
      const ux = dx / d, uy = dy / d;
      const vr = pend.vx * ux + pend.vy * uy;
      ax -= ux * vr * 6; ay -= uy * vr * 6;
      const vt = -pend.vx * uy + pend.vy * ux;
      const th = Math.atan2(dx, dy);
      const E = 0.5 * (vt / pend.L) ** 2 + 8.2 * (1 - Math.cos(th));
      const E0 = motion && mode !== "game" ? 8.2 * (1 - Math.cos(0.2)) : 0;
      const c = clamp(0.9 * (E - E0) / Math.max(E0, 0.02), -0.25, 1.4);
      ax -= -uy * vt * c; ay -= ux * vt * c;
      pend.vx += ax * h; pend.vy += ay * h;
      pend.x += pend.vx * h; pend.y += pend.vy * h;
    }
    const sp = Math.hypot(pend.vx, pend.vy);
    if (sp > 520 && fire > 0) addHeat(pend.x, pend.y, Math.min(0.35, sp / 5000) * fire, 0);
  }

  // Shake / yank detection (pointer and keyboard). The pendulum is how the game is found.
  const shake = { lastSign: 0, acc: 0, rev: [] };
  function feedShake(dx) {
    const now = performance.now();
    shake.acc += dx;
    if (Math.abs(shake.acc) > 14) {
      const sgn = Math.sign(shake.acc);
      if (shake.lastSign && sgn !== shake.lastSign) shake.rev.push(now);
      shake.lastSign = sgn; shake.acc = 0;
    }
    shake.rev = shake.rev.filter((x) => now - x < 1500);
    const n = shake.rev.length;
    pend.charge = clamp(n / 6, 0, 1);
    if (n >= 3) emit("charge", pend.charge);
    if (n >= 6) { shake.rev = []; snap("shake"); }
  }
  function snap(how) {
    if (mode !== "idle") return;
    pend.charge = 0; pend.grabbed = false; pend.snapped = true;
    uni.classList.remove("grabbing");
    spark(pend.x, pend.y, 30, 220, RGB.orange);
    ring(pend.x, pend.y, 420, 16, 0.5, 0.9);
    emit("snap", how);
  }

  function bindBob() {
    let lastX = 0, lastY = 0, lastT = 0;
    bobEl.addEventListener("pointerdown", (e) => {
      if (mode !== "idle") return;
      e.preventDefault();
      bobEl.setPointerCapture(e.pointerId);
      pend.grabbed = true; uni.classList.add("grabbing");
      shake.rev = []; shake.acc = 0; shake.lastSign = 0;
      lastX = e.clientX; lastY = e.clientY; lastT = performance.now();
      emit("grab", true); kick();
    });
    bobEl.addEventListener("pointermove", (e) => {
      if (!pend.grabbed) return;
      const u = uni.getBoundingClientRect();
      const now = performance.now(), dtm = Math.max(8, now - lastT);
      let x = e.clientX - u.left, y = e.clientY - u.top;
      const dx = x - pivot.x, dy = y - pivot.y, d = Math.hypot(dx, dy);
      if (d > pend.L * 3.4) { snap("yank"); return; }  // pulled too far → the string snaps
      pend.vx = ((e.clientX - lastX) / dtm) * 1000; pend.vy = ((e.clientY - lastY) / dtm) * 1000;
      feedShake(e.clientX - lastX);
      pend.x = x; pend.y = y;
      lastX = e.clientX; lastY = e.clientY; lastT = now;
      const sp = Math.hypot(pend.vx, pend.vy);
      if (sp > 700) addHeat(x, y, Math.min(0.4, sp / 4000) * Math.max(fire, 0.4), 0);
      kick();
    });
    const up = () => { if (!pend.grabbed) return; pend.grabbed = false; uni.classList.remove("grabbing"); pend.charge = 0; emit("grab", false); kick(); };
    bobEl.addEventListener("pointerup", up);
    bobEl.addEventListener("pointercancel", up);
    bobEl.addEventListener("lostpointercapture", up);
    bobEl.addEventListener("keydown", (e) => {
      if (mode !== "idle") return;
      const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (dir) {
        e.preventDefault();
        pend.vx += dir * pend.L * 2.6;
        feedShake(dir * 40);
        kick();
      }
    });
  }

  // ---------- intro ----------
  const typedEls = () => [$("#ty-cmd"), $("#ty-0"), $("#ty-1"), $("#ty-2")];
  const caret = $("#caret");
  let intro = null;

  function placeCaret(el) {
    const u = caret.parentElement.getBoundingClientRect();
    let x, y, h;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const tn = el.firstChild;
    if (tn && tn.length) {
      const r = document.createRange(); r.setStart(tn, tn.length); r.setEnd(tn, tn.length);
      const rr = r.getClientRects(); const b = rr[rr.length - 1] || r.getBoundingClientRect();
      x = b.right; y = b.top + b.height / 2;
    } else { const b = el.getBoundingClientRect(); x = b.left; y = b.top + b.height / 2; }
    h = fs * 0.82;
    caret.style.height = h + "px"; const cp = Math.max(4.5, fs * 0.058), cd = Math.max(3, cp * 0.62);   // a thin column of dots at the dot-matrix pitch (two columns beside the big headline)
    caret.style.setProperty("--cp", cp.toFixed(2) + "px"); caret.style.setProperty("--cd", cd.toFixed(2) + "px");
    caret.style.width = (fs > 28 ? cp + cd : cd).toFixed(2) + "px";
    caret.style.transform = `translate(${x - u.left + Math.max(3, fs * 0.08)}px, ${y - u.top - h / 2}px)`;
  }

  // The intro is a queue of beats with one voice at a time: while there are words to read everything else holds still,
  // and when there is nothing to read the motion may run fast. A beat starts only when the one before it has finished,
  // on a clock that advances with the frames, so a slow device or a hidden tab never piles them on top of each other.
  const NAME_GAP = 350, NAME_AFTER = 0.65, AHEAD = 2.5;
  // how long a line needs: about 170 ms a word and a little to find it
  const readMs = (s) => 250 + 170 * String(s).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const wait = (ms, go) => ({ go, tick: (e) => e >= ms });
  const say = (ms, go) => Object.assign(wait(ms, go), { says: true });   // a beat that puts new words on screen
  const APART = 320;                          // real time between two of those, however the frames fall
  function typeBeat(el, txt, per) {
    let n = 0;
    return {
      says: true,
      go: () => { caret.classList.add("on"); caret.classList.remove("idle"); placeCaret(el); },
      tick: (e) => {
        const k = Math.min(txt.length, 1 + Math.floor(e / per));
        if (k !== n) { n = k; el.textContent = txt.slice(0, k); placeCaret(el); }
        return e >= txt.length * per;
      }
    };
  }
  function buildBeats() {
    const P = D.person, els = typedEls(), beats = [wait(60)];
    if (els[0].offsetParent) beats.push(typeBeat(els[0], "./hello", 24), wait(210));      // phones leave ./hello out
    beats.push(typeBeat(els[1], P.intro[0], 22), wait(200, () => caret.classList.add("idle")),
      typeBeat(els[2], P.intro[1], 52), wait(150, () => caret.classList.add("idle")));    // slower: the name is the point
    // the facts fade in one right after the other, then a breath to take them in (on phones "Open to" is one of them)
    const facts = [...document.querySelectorAll(".bio-l")].filter((l) => l.offsetParent);
    facts.forEach((line, k) => beats.push(say(k < facts.length - 1 ? 350 : 900, () => { caret.classList.remove("on", "idle"); line.classList.add("up"); })));
    beats.push(typeBeat(els[3], P.sparkLine, 22));                                        // hands the eye from left to right
    beats[beats.length - 1].first = () => document.body.classList.add("facts-up");
    beats.push(wait(200, () => { colonEl.classList.add("on"); measure(); caret.classList.add("idle"); }));
    beats.push(sparkBeat(), dropBeat(), worldsBeat());
    beats.push(wait(150, () => { web.pulse = t; ring(pivot.x, pivot.y, 620, 14, 0.2, 1.0); }));
    beats.push(say(480, () => document.body.classList.remove("intro")));                 // the prompt
    const status = document.querySelector(".term-status");
    if (status && status.offsetParent !== null) beats.push(say(250, () => document.body.classList.add("invite")));   // "Open to", last and alone
    return beats;
  }
  // the colon catches and its lower dot swings across to the hub, paying out a thread
  function sparkBeat() {
    const DUR = 420;
    return {
      go: () => {
        caret.classList.remove("on", "idle");           // "idle" too: its blink kept the caret showing over the colon
        colonEl.classList.add("swinging");
        pend.visible = true; pend.leaping = true; pend.x = anchor.x; pend.y = anchor.y;
      },
      tick: (e) => {
        fuse.q = easeIO(clamp(e / DUR, 0, 1));
        const [x, y] = fusePt(fuse.q);
        pend.x = x; pend.y = y;
        return e >= DUR;
      }
    };
  }
  function dropBeat() {
    return {
      go: () => { pend.leaping = false; fuse.q = 1; ring(pivot.x, pivot.y, 700, 12, 0.55, 1.1, true); spark(pivot.x, pivot.y, 12, 140, RGB.ember); },
      tick: (e) => { pend.x = pivot.x; pend.y = pivot.y + pend.L * easeOut(clamp(e / 180, 0, 1)); return e >= 180; }
    };
  }
  // The worlds: cut loose (or born, or risen) quicker and quicker, then named one by one in the same order, never two at once.
  function worldsBeat() {
    let motionTick, order, named = 0, lastName = -NAME_GAP, saidAt = 0, after = NAME_AFTER;
    return {
      go: () => {
        if (R3 && R3.rise) { const r = planRise(); order = r.order; motionTick = r.tick; after = 0.6; }
        else if (introStyle === "carve") { const r = planCarve(); order = r.order; motionTick = r.tick; }
        else { const r = planClassic(); order = r.order; motionTick = r.tick; }
      },
      tick: (e) => {
        motionTick(e);
        const p = planets[order[named]];
        if (p && p.born && (t - p.bornAt >= after || !p.fly) && e - lastName >= NAME_GAP && performance.now() - saidAt >= APART / intro.rate) {
          p.el.classList.add("named"); lastName = e; saidAt = performance.now(); named++;
        }
        return named >= order.length && e - lastName >= 200;                 // the last discs finish settling on their own
      }
    };
  }
  // while the intro plays, no ripple reaches the column of text: it dies out before it gets there
  function textBox() {
    const u = uni.getBoundingClientRect(), range = document.createRange(), box = { l: 1e9, t: 1e9, r: -1e9, b: -1e9 };
    for (const el of document.querySelectorAll(".hero .prompt, #ty-0, #ty-1, .bio-l, .spark, .term-status, .term-ps")) {
      if (!el.offsetParent) continue;
      range.selectNodeContents(el);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      box.l = Math.min(box.l, r.left - u.left); box.r = Math.max(box.r, r.right - u.left);
      // where the worlds sit beside the text, the prompt and "Open to" are part of the column too
      if (tall() && (el.classList.contains("term-status") || el.classList.contains("term-ps"))) continue;
      box.t = Math.min(box.t, r.top - u.top); box.b = Math.max(box.b, r.bottom - u.top);
    }
    return box;
  }

  function startIntro(style) {
    introStyle = style === "classic" || style === "carve" ? style : D.intro === "classic" ? "classic" : "carve";
    mode = "intro";
    document.body.classList.add("intro"); document.body.classList.remove("bio-on", "facts-up", "invite", "playing");
    intro = { beats: null, n: 0, e: 0, rate: 1, box: null, said: -APART };
    cuts.length = 0; holes.length = 0; web.pulse = -9; pend.spinning = false; pend.leaping = false; fuse.q = 0;
    typedEls().forEach((e) => (e.textContent = ""));
    document.querySelectorAll(".bio-l").forEach((l) => l.classList.remove("up"));
    colonEl.classList.remove("on", "swinging");
    planets.forEach((p) => { p.born = false; p.scale = 0; p.fly = null; p.gone = false; p.thr = 0; p.hot = 0; p.form = 1; p.el.classList.remove("born", "gone", "named"); });
    pend.visible = false; pend.scripted = true; bobEl.classList.remove("on");
    caret.classList.add("on"); caret.classList.remove("idle");
    heat.fill(0); douse(); rings.length = 0; sparks.length = 0;
    placeCaret(typedEls().find((e) => e.offsetParent) || typedEls()[0]);
    kick();
  }

  function introTick(ms) {
    document.body.classList.add("playing");             // only an intro that is really playing offers to be skipped
    if (!intro.beats) intro.beats = buildBeats();
    if (intro.said === 0) intro.said = performance.now();   // timed from the frame after, when the words are on screen
    const b = intro.beats[intro.n];
    if (!b.on) {
      if (b.says) {                             // after a stall the clock jumps: the words still come one by one
        if (performance.now() - intro.said < APART / intro.rate) return;
        intro.said = 0;
      }
      b.on = true; if (b.first) b.first(); if (b.go) b.go(); intro.box = textBox();
    }
    intro.e += ms;
    if (!b.tick(intro.e)) return;
    intro.n++; intro.e = 0;
    if (intro.n >= intro.beats.length) finishIntro(false);
  }
  // The visitor is ahead of us (over the worlds, scrolling, tabbing on): play the rest faster and hand over the prompt.
  function hurry() {
    if (mode !== "intro" || !intro || intro.rate > 1 || !intro.beats) return;
    intro.rate = AHEAD;
    document.body.classList.remove("intro");
  }

  // The thread from the colon to the hub hangs in a shallow curve; the spark travels along it.
  function fusePt(q) {
    const dx = pivot.x - anchor.x, dy = pivot.y - anchor.y, sag = Math.min(90, Math.hypot(dx, dy) * 0.14);
    const cx = anchor.x + dx / 2, cy = anchor.y + dy / 2 + sag * 2, k = 1 - q;
    return [k * k * anchor.x + 2 * k * q * cx + q * q * pivot.x, k * k * anchor.y + 2 * k * q * cy + q * q * pivot.y];
  }
  function drawFuse() {
    if (fuse.a < 0.02 || fuse.q < 0.01) return;
    const n = Math.max(2, (Math.hypot(pivot.x - anchor.x, pivot.y - anchor.y) / 9) | 0), live = pend.leaping;
    for (let k = 1; k <= n; k++) {
      const q = k / n; if (q > fuse.q) break;
      const [x, y] = fusePt(q), head = live ? Math.max(0, 1 - (fuse.q - q) / 0.12) : 0;
      ctx.fillStyle = head > 0.05 ? rgba(RGB.ember, fuse.a * (0.5 + 0.5 * head)) : rgba(live ? RGB.cyan : RGB.deep, fuse.a * (live ? 0.55 : 0.34));
      const s = 1.4 + head * 1.4; ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }

  // ----- carve intro -----
  // One segment per world: reel the string to that loop's radius (the wind-up), then one full loop around the colon.
  // Each loop is quicker than the one before: nothing to read here.
  function planCarve() {
    const n = planets.length, A = 0.34;
    let order = planets.map((p, i) => i), radii;
    if (!tall()) order.sort((a, b) => RING[b % RING.length][2] - RING[a % RING.length][2]);     // biggest world first
    const PAT = [1, 0.82, 0.66, 0.52, 0.4];                   // clearly different sizes, so the cut rings read as concentric circles
    radii = order.map((i, k) => PAT[Math.min(k, PAT.length - 1)]);
    if (D.introOrder === "up") { radii.reverse(); if (!tall()) order.reverse(); }
    let at = 0;
    const segs = order.map((pi, k) => {
      const wind = k ? 70 : 150, spin = (k ? 1 : 1.2) * 360 * (0.5 + 0.5 * radii[k]) * Math.pow(0.9, k);
      const s = { pi, k: radii[k], t0: at, wind, spin };
      at += wind + spin + 30;
      return s;
    });
    const tick = (e) => {
      if (e < at) {
        let k = segs.length - 1;
        while (k > 0 && e < segs[k].t0) k--;
        for (let j = 0; j < k; j++) if (!segs[j].done) closeCut(segs[j]);          // a dropped frame never loses a world
        const s = segs[k], u = e - s.t0, R = s.k * pend.L, prevR = k ? segs[k - 1].k * pend.L : pend.L;
        let th, len = R;
        if (u < s.wind) {                                    // anticipation: pull back, reel the string, flare the flame
          const q = easeOut(u / s.wind); th = -A * q; len = lerp(prevR, R, q);
          if (!s.flared) { s.flared = true; addHeat(pend.x, pend.y, 0.9 * Math.max(fire, 0.6), 1); }
        } else if (u < s.wind + s.spin) {                    // the cut
          th = -A + (TAU + A) * easeIO((u - s.wind) / s.spin);
          if (!s.cut) { s.cut = { x: pivot.x, y: pivot.y, R, a0: -A, a1: -A, closed: 0 }; cuts.push(s.cut); }
          s.cut.a1 = th; s.cut.x = pivot.x; s.cut.y = pivot.y; s.cut.R = R;
        } else {                                             // tiny settle at the bottom
          const v = u - s.wind - s.spin; th = 0.08 * Math.exp(-v / 160) * Math.sin(v / 90);
          if (!s.done) closeCut(s);
        }
        pend.x = pivot.x + Math.sin(th) * len; pend.y = pivot.y + Math.cos(th) * len;
      } else {
        for (const s of segs) if (!s.done) closeCut(s);
        letGo();                                             // the string pays back out
      }
    };
    return { order, tick };
  }
  function letGo() { if (pend.scripted) { pend.scripted = false; pend.spinning = false; pend.vx = pend.L * 1.4; pend.vy = 0; } }
  function closeCut(s) {
    s.done = true;
    const R = s.k * pend.L;
    if (s.cut) { s.cut.a1 = s.cut.a0 + TAU; s.cut.closed = t; }
    birthCarve(planets[s.pi], R);
  }
  // The disc inside the loop comes loose: it is the grid's own dots (the "slab"), and it leaves a hole behind.
  function birthCarve(p, R) {
    const slab = [];
    const i0 = Math.floor((pivot.x - R - gx0) / cell), i1 = Math.ceil((pivot.x + R - gx0) / cell);
    const j0 = Math.floor((pivot.y - R - gy0) / cell), j1 = Math.ceil((pivot.y + R - gy0) / cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = gx0 + i * cell - pivot.x, dy = gy0 + j * cell - pivot.y, d = Math.hypot(dx, dy);
      if (d < R) slab.push(dx / R, dy / R, cutGlow(d / R));
    }
    p.born = true; p.bornAt = t; p.el.classList.add("born", "forming");
    p.x = pivot.x; p.y = pivot.y; p.scale = R / p.R; p.form = 0; p.hot = 0; p.thr = 0;
    p.fly = { carve: true, phase: orbiting() ? "spiral" : "fall", t0: t, t1: 0, vx: 0, vy: 0, R0: R, slab };
    if (orbiting()) p.hot = 1;
    holes.push({ x: pivot.x, y: pivot.y, R, t0: t, dur: 0.6 });
    ring(pivot.x, pivot.y, 520, 10, 0.24, 0.7);
    spark(pivot.x, pivot.y + R, 12, 130, RGB.ember);
  }
  const cutGlow = (q) => 0.28 + 0.34 * q * q;     // brightness of grid dots inside the loop (rim-weighted, like a planet)
  // Fall under gravity, then one spring pulls the disc to its slot: it keeps the speed of the fall, overshoots once, settles.
  function flyCarve(p, dt) {
    const f = p.fly;
    let R = f.R0;
    if (f.phase === "spiral") {
      // Wide screens: the disc keeps the spin of the cut. It winds outward round the hub the way the bob was turning,
      // overshoots its orbit once and settles into it, already moving. No falling.
      const el = t - f.t0, w = 5.0, zt = 0.5, wd = w * Math.sqrt(1 - zt * zt);
      const k = 1 - Math.exp(-zt * w * el) * (Math.cos(wd * el) + (zt * w / wd) * Math.sin(wd * el));
      const lag = 2.6 * Math.exp(-el / 0.42), c = Math.cos(lag), sn = Math.sin(lag), dx = p.sx - pivot.x, dy = p.sy - pivot.y;
      p.x = pivot.x + (dx * c - dy * sn) * k; p.y = pivot.y + (dx * sn + dy * c) * k;
      p.form = easeOut(clamp(el / 0.5, 0, 1));
      R = lerp(f.R0, p.sR, easeOut(clamp(el / 0.95, 0, 1)));
      if (el > 1.9) { p.fly = null; p.x = p.sx; p.y = p.sy; p.R = p.sR; p.scale = 1; p.form = 1; return; }
    } else if (f.phase === "fall") {
      f.vy += 2300 * dt; p.y += f.vy * dt;
      if (t - f.t0 >= 0.24) { f.phase = "sling"; f.t1 = t; p.hot = 1; spark(pivot.x, pivot.y, 5, 90, RGB.ember, true); }   // the thread goes taut
    } else {
      const w = 5.6, z = 0.62, n = 3, h = dt / n;
      for (let s = 0; s < n; s++) {
        f.vx += (w * w * (p.sx - p.x) - 2 * z * w * f.vx) * h; f.vy += (w * w * (p.sy - p.y) - 2 * z * w * f.vy) * h;
        p.x += f.vx * h; p.y += f.vy * h;
      }
      const el = t - f.t1;
      p.form = easeOut(clamp(el / 0.5, 0, 1));                       // grid dots cross-fade into the planet's own
      R = lerp(f.R0, p.R, easeOut(clamp(el / 0.95, 0, 1)));
      if ((Math.hypot(p.sx - p.x, p.sy - p.y) < 0.7 && Math.hypot(f.vx, f.vy) < 10) || el > 2.4) { p.fly = null; p.x = p.sx; p.y = p.sy; p.scale = 1; p.form = 1; return; }
    }
    p.scale = R / p.R;
  }

  // ----- classic intro (backup) -----
  // A world is born as a dotted ring at the bob, wanders out and settles into its slot.
  const FORM = 2.1;
  function birth(p) {
    p.born = true; p.bornAt = t; p.el.classList.add("born");
    p.fly = { x0: pend.x, y0: pend.y, t0: t, dur: FORM };
    p.trail = [];
    p.x = pend.x; p.y = pend.y; p.scale = 1; p.form = 0;
    spark(pend.x, pend.y, 18, 140, RGB.ember);
  }
  function planClassic() {
    const durs = planets.map((p, i) => Math.max(320, 600 - 70 * i));
    const tick = (e) => {
      let li = 0, u = e;
      while (li < durs.length && u >= durs[li]) u -= durs[li++];
      for (let j = 0; j < li; j++) if (!planets[j].born) birth(planets[j]);
      if (li >= durs.length) { letGo(); return; }
      const spin = durs[li] - 90, th = u < spin ? TAU * easeIO(u / spin) : 0.1 * Math.exp(-(u - spin) / 200) * Math.sin((u - spin) / 100);
      pend.th = u < spin ? th : 0; pend.spinning = u < spin;
      pend.x = pivot.x + Math.sin(th) * pend.L; pend.y = pivot.y + Math.cos(th) * pend.L;
      if (!planets[li].born && u >= spin) birth(planets[li]);
    };
    return { order: planets.map((p, i) => i), tick };
  }
  // A look with `rise` (the sky lanterns) has no dot grid to cut: its worlds float up into place one by one.
  function planRise() {
    const order = planets.map((p, i) => i);
    if (!tall()) order.sort((a, b) => RING[b % RING.length][2] - RING[a % RING.length][2]);
    const tick = (e) => {
      letGo();
      order.forEach((i, k) => {
        const p = planets[i];
        if (p.born || e < k * NAME_GAP) return;
        p.born = true; p.bornAt = t; p.el.classList.add("born", "forming");
        p.fly = { rise: true, t0: t, dur: 1.1 }; p.x = p.sx; p.y = p.sy + (mobile() ? 50 : 130); p.R = p.sR; p.scale = 1; p.form = 0;
      });
    };
    return { order, tick };
  }

  function finishIntro(skipped) {
    const P = D.person, els = typedEls();
    els[0].textContent = "./hello"; els[1].textContent = P.intro[0]; els[2].textContent = P.intro[1]; els[3].textContent = P.sparkLine;
    colonEl.classList.add("on", "swinging");
    caret.classList.remove("on", "idle");
    measure();
    planets.forEach((p) => {
      if (!p.born) { p.born = true; p.el.classList.add("born"); }
      if (skipped) { p.fly = null; p.x = p.sx; p.y = p.sy; p.scale = 1; p.form = 1; p.hot = 0; }
    });
    if (skipped) { cuts.length = 0; holes.length = 0; web.pulse = -9; }
    pend.spinning = false; pend.leaping = false; fuse.q = 1;
    // always leave the bob moving: with motion paused (or reduced motion) the loop sleeps as soon as the bob is
    // still, which froze it mid-air; a push lets it swing and settle naturally (motion off damps it to rest)
    if (pend.scripted || skipped) { pend.scripted = false; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * (motion ? 1.2 : 1.6); pend.vy = 0; }
    pend.visible = true; bobEl.classList.add("on");
    intro = null; mode = "idle";
    document.body.classList.remove("intro", "playing", "facts-up", "invite");
    document.body.classList.add("bio-on");
    try { localStorage.setItem("nk.seen", "1"); } catch (_) {}
    emit("ready", skipped);
    kick();
  }

  // ---------- drawing ----------
  const BUCKETS = [          // the arrays are shared with RGB, so a theme recolours them in place
    [RGB.cyan, 0.06, 1.3], [RGB.cyan, 0.12, 1.5], [RGB.cyan, 0.2, 1.8], [RGB.deep, 0.6, 2],
    [RGB.cyan, 0.5, 2.2], [RGB.cyan, 0.75, 2.5], [RGB.cyan, 1, 2.7], [RGB.glow, 1, 2.9],
    [RGB.ember, 1, 3.1], [RGB.orange, 1, 3.3],
    [RGB.spice, 1, 3.3]                           // only the hottest dot or two, right at the bob (see drawGrid)
  ];
  const paths = BUCKETS.map(() => []);

  // e.g. subpixel: every grid dot is three stripes, and each stripe samples the light at its own x
  const PRIM = [[255, 62, 52], [40, 232, 112], [52, 148, 255]];
  const subPaths = [0, 1, 2].map(() => Array.from({ length: 64 }, () => []));
  function flushSub() {
    const sw = 2.5, h = 7.5;
    for (let ch = 0; ch < 3; ch++) for (let l = 0; l < 64; l++) {
      const arr = subPaths[ch][l]; if (!arr.length) continue;
      ctx.fillStyle = `rgba(${PRIM[ch]},${(l + 1) / 64})`;
      for (let q = 0; q < arr.length; q += 2) ctx.fillRect(arr[q] - sw * 0.38, arr[q + 1] - h / 2, sw * 0.76, h);
      arr.length = 0;
    }
  }

  // Behind the game's board the grid holds still: it is painted once and stamped each frame, and only the cells the
  // comet has warmed are painted over it.
  let still2 = null, stilling = false;
  function stillGrid() {
    if (!still2 || still2.base !== baseCache || still2.look !== look) {
      const [art, g] = sheet(W, H), screen = ctx, warm = heat;
      ctx = g; heat = new Float32Array(warm.length); stilling = true;
      drawGrid();
      ctx = screen; heat = warm; stilling = false;
      still2 = { art, base: baseCache, look };
    }
    ctx.drawImage(still2.art, 0, 0, W, H);
    for (let k = 0; k < heat.length; k++) if (heat[k] >= 0.05) paths[Math.min(9, (heat[k] * 10) | 0)].push(gx0 + (k % cols) * cell, gy0 + ((k / cols) | 0) * cell);
    flush();
  }
  function drawGrid() {
    if (R3 && R3.background) {
      R3.background(ctx, W, H, t, env());
      if (R3.flame !== false) for (let k = 0; k < heat.length; k++) if (heat[k] >= 0.25) paths[Math.min(9, (heat[k] * 10) | 0)].push(gx0 + (k % cols) * cell, gy0 + ((k / cols) | 0) * cell);
      flush();
      return;
    }
    if (mode === "game" && !stilling && !holes.length && !rings.length) return stillGrid();
    ctx.drawImage(baseCache, 0, 0, W, H);
    for (const p of paths) p.length = 0;
    // holes: the inside refills from the edge inward; a dark disc hides the dim base dots meanwhile
    for (let k = holes.length - 1; k >= 0; k--) {
      const h = holes[k], q = (t - h.t0) / h.dur;
      if (q >= 1) { holes.splice(k, 1); continue; }
      h.front = h.R * (1 - q * q); h.glow = 1 - q;
      ctx.fillStyle = P.void; ctx.beginPath(); ctx.arc(h.x, h.y, h.front, 0, TAU); ctx.fill();
    }
    const oc = cuts.length && !cuts[cuts.length - 1].closed ? cuts[cuts.length - 1] : null;   // the loop being cut right now
    const pv = mode !== "game" ? ptr.v : 0;
    const bp = beam.i >= 0 && planets[beam.i] && beam.v > 0.01 && mode !== "game" ? planets[beam.i] : null;
    let ux = 0, uy = 0, bd = 0, bR = 0;
    const src = pend.visible ? pend : lamp;        // the beam comes from the pendulum's flame (the logo's lamp only glows along)
    if (bp) { ux = bp.x - src.x; uy = bp.y + (bp.dy || 0) - src.y; bd = Math.hypot(ux, uy) || 1; ux /= bd; uy /= bd; bR = bp.R * bp.scale; }
    // the torch goes on past the world and fades out softly; it never reaches the column of text
    const shade = bp && beam.v > 0.05 ? spotOf(bp) : null, flat = P.flat;
    const edge = stageC ? (tall() ? stageC.y0 - 12 : stageC.x0 - 40) : 0, across = !tall();
    const reach = flat ? 0.26 : P.sub ? 0.34 : 0.5;
    const tt = motion ? t : 0;
    const liveRings = rings.filter((r) => t - r.t0 < r.life);
    // the resting grid's slow breathing is one wave across times one wave down: work each out once per column and row
    if (waveX.length !== cols || waveY.length !== rows) { waveX = new Float32Array(cols); waveY = new Float32Array(rows); }
    for (let i = 0; i < cols; i++) waveX[i] = motion ? 0.035 * Math.sin(i * 0.21 + tt * 1.1) : 0;
    for (let j = 0; j < rows; j++) waveY[j] = Math.sin(j * 0.17 - tt * 0.7);
    // how bright the screen is at (x, y): flame + beam + ambient + ripples + pointer + cuts
    const at = (x, y, i, j, k, hv, ign) => {
        let v = hv;
        if (bp) {
          const ax = x - src.x, ay = y - src.y, al = ax * ux + ay * uy;
          if (al > 0 && (!flat || al < bd + bR)) {
            const pp = ax * uy - ay * ux, wd = 12 + bR * 1.75 * al / bd;       // wide + soft = diffused
            let w = pp * pp > 7 * wd * wd ? 0 : reach * Math.exp(-(pp * pp) / (wd * wd)) * (0.55 + 0.45 * Math.min(1, al / bd)) * clamp(al / 40, 0, 1);
            if (al > bd) w *= Math.exp(-(al - bd) * (al - bd) / (8 * bR * bR));
            w *= clamp(((across ? x : y) - edge) / (across ? 140 : 60), 0, 1);
            if (shade && w > 0.01) w *= 1 - spotNear(shade, x, y);           // the finer dots take over round the shadow
            v += beam.v * w;
          }
        }
        const amb = (0.07 + waveX[i] * waveY[j]) * light[k];
        v += amb;
        for (const r of liveRings) {
          const age = t - r.t0, rr = age * r.speed - r.lag, d = Math.hypot(x - r.x, y - r.y), z = (d - rr) / r.width;
          if (z > -3 && z < 3) {
            const bb = r.amp * Math.exp(-z * z) * (1 - age / r.life);
            v += bb;
            if (ign && r.ignite && age < 1.1 && z > -1 && z < 1 && Math.random() < 0.22) heat[k] = Math.max(heat[k], 0.75 * (1 - age / 1.1) * Math.max(fire, 0.6));
          }
        }
        if (pv > 0.01) { const dx = x - ptr.x, dy = y - ptr.y, d2 = dx * dx + dy * dy; if (d2 < 22500) v += pv * 0.24 * Math.exp(-d2 / 2600); }
        if (oc) {                                          // dots the bob has already swept light up: this is the disc that will come loose
          const dx = x - oc.x, dy = y - oc.y, d = Math.hypot(dx, dy);
          if (d < oc.R) { let da = (Math.atan2(dx, dy) - oc.a0) % TAU; if (da < 0) da += TAU; if (da <= oc.a1 - oc.a0) v += cutGlow(d / oc.R); }
        }
        for (const h of holes) {
          const d = Math.hypot(x - h.x, y - h.y);
          if (d < h.R + 10) { if (d < h.front) v = 0; const z = (d - h.front) / 7; if (z > -1.5 && z < 1.5) v += 0.5 * h.glow * Math.exp(-z * z); }
        }
        return P.rest ? v - amb * (1 - restMap[k]) : v;      // only the resting part is dimmed
    };
    for (let j = 0; j < rows; j++) {
      const y = gy0 + j * cell;
      for (let i = 0; i < cols; i++) {
        const x = gx0 + i * cell, k = j * cols + i;
        if (P.sub) {
          for (let ch = 0; ch < 3; ch++) {
            const o = ch - 1;                       // stripe offset, in thirds of a cell
            const hv = o && i + o >= 0 && i + o < cols ? heat[k] * (2 / 3) + heat[k + o] / 3 : heat[k];
            const v = at(x + o * cell / 3, y, i, j, k, hv, !o);
            if (v < 0.008) continue;
            // below the first bucket a stripe fades in proportion, so a dimmed resting grid stays faint
            const b = BUCKETS[Math.min(9, (v * 10) | 0)], lv = Math.min(1, (b[0][ch] / 255) * b[1] * (0.75 + b[2] * 0.2)) * Math.min(1, v / 0.1);
            if (lv > 0.008) subPaths[ch][(lv * 63.99) | 0].push(x + o * 2.5, y);
          }
          continue;
        }
        const v = at(x, y, i, j, k, heat[k], true);
        if (v >= 0.05) paths[heat[k] >= 0.9 && Math.abs(x - pend.x) < cell * 1.5 && Math.abs(y - pend.y) < cell * 3.5 ? 10 : Math.min(9, (v * 10) | 0)].push(x, y);
      }
    }
    if (P.sub) flushSub();
    flush();
    // soft lamp glow (the dot of the i is the light source)
    if (!P.lamp) return;
    const g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, 340);
    g.addColorStop(0, rgba(RGB.glow, (0.08 + 0.08 * beam.v) * P.lamp)); g.addColorStop(1, rgba(RGB.cyan, 0));
    ctx.fillStyle = g; ctx.fillRect(Math.max(0, lamp.x - 340), Math.max(0, lamp.y - 340), 680, 680);
  }
  function flush() {
    for (let b = 0; b < BUCKETS.length; b++) {
      const arr = paths[b];
      if (!arr.length) continue;
      dots(ctx, arr, BUCKETS[b][0], BUCKETS[b][1], BUCKETS[b][2]);
      arr.length = 0;
    }
  }

  // ---------- the flame ----------
  // The rule from mockup 2a (each cell takes the heat of the cell below, nudged -1/0/+1 columns and cooled by a random
  // amount), on a grid twice as fine as the background's, in a small window that travels with the bob.
  const FW = 26, FH = 34, FB = FH - 4;          // the bob sits in column FW/2 of row FB
  let fine = new Float32Array(FW * FH), spare = new Float32Array(FW * FH), fineAt = null, still = false;
  const flameOn = () => pend.visible && !pend.leaping && mode !== "game" && fire > 0 && !(R3 && R3.flame === false);
  const douse = () => { fine.fill(0); still = false; };
  const bobCell = () => [Math.round((pend.x - gx0) / (cell / 2)), Math.round((pend.y - gy0) / (cell / 2))];
  function fineStep(rnd) {
    const now = bobCell();
    if (fineAt && (now[0] !== fineAt[0] || now[1] !== fineAt[1])) {        // what has already risen stays where it is
      const mx = now[0] - fineAt[0], my = now[1] - fineAt[1];
      spare.fill(0);
      for (let j = Math.max(0, -my); j < Math.min(FH, FH - my); j++) for (let i = Math.max(0, -mx); i < Math.min(FW, FW - mx); i++) spare[j * FW + i] = fine[(j + my) * FW + i + mx];
      [fine, spare] = [spare, fine];
    }
    fineAt = now;
    for (let dx = -2; dx <= 2; dx++) for (let dy = 0; dy <= 1; dy++) { const k = (FB + dy) * FW + FW / 2 + dx; fine[k] = Math.max(fine[k], 1 - Math.abs(dx) * 0.12); }
    // shorter on phones (it stays below the text) and lower while the intro has words to read
    const cool = P.cool * (mobile() ? 1.8 : 1) * (mode === "intro" && !pend.scripted ? 1.7 : 1);
    for (let j = 0; j < FH - 1; j++) for (let i = 0; i < FW; i++) {
      const q = rnd(), h = fine[(j + 1) * FW + i], x = clamp(i - ((q * 3) | 0) + 1, 0, FW - 1);
      fine[j * FW + x] = Math.max(0, h - (q * 0.1 + (rnd() < 0.028 ? 0.3 : 0)) * cool);
    }
    for (let i = 0; i < FW; i++) fine[(FH - 1) * FW + i] *= 0.4;
  }
  // warm at the bottom, cooling to cyan sparks; [from this heat, colour, strength, dot size, stripe weights on a subpixel screen]
  const FLAME = [
    [0.9, RGB.ember, 1, 2.7, [1, 0.72, 0.04]], [0.62, RGB.orange, 1, 2.6, [1, 0.62, 0]], [0.5, RGB.ember, 0.9, 2.3, [1, 0.74, 0.1]],
    [0.4, RGB.glow, 0.85, 2.1, [0.8, 0.66, 0.4]], [0.25, RGB.cyan, 0.7, 1.9, [0.05, 0.5, 0.6]], [0.16, RGB.cyan, 0.35, 1.6, [0, 0.25, 0.32]]
  ];
  const flames = FLAME.map(() => []);
  function drawFlame() {
    if (!flameOn()) return;
    if (!motion) {                              // paused: one still flame, the same every time
      if (!still) { let n = 7; fine.fill(0); fineAt = null; for (let k = 0; k < 40; k++) fineStep(() => (n = (n * 16807) % 2147483647) / 2147483647); still = true; }
      fineAt = bobCell();
    } else still = false;
    if (!fineAt) return;
    const c = cell / 2;
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const v = fine[j * FW + i]; if (v < 0.16) continue;
      const x = gx0 + (fineAt[0] + i - FW / 2) * c, y = gy0 + (fineAt[1] + j - FB) * c, dy = y - pend.y;
      if (dy > 7 || Math.hypot(x - pend.x, dy * (dy < 0 ? 0.55 : 1)) < 9.5) continue;       // the bob itself stays clear
      let k = 0; while (v < FLAME[k][0]) k++;
      flames[k].push(x, y);
    }
    flames.forEach((xy, k) => {
      if (!xy.length) return;
      const [, col, a, s, w] = FLAME[k];
      if (P.sub) {
        const sw = c / 3;
        if (k < 3) {                              // red and green stripes alone read red: an orange bed under them
          ctx.fillStyle = rgba(RGB.orange, 0.5);
          for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - c * 0.42, xy[q + 1] - c * 0.41, c * 0.86, c * 0.82);
        }
        for (let ch = 0; ch < 3; ch++) if (w[ch] > 0.03) { ctx.fillStyle = `rgba(${PRIM[ch]},${w[ch]})`; for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] + (ch - 1.42) * sw, xy[q + 1] - c * 0.41, sw * 0.86, c * 0.82); }
      } else dots(ctx, xy, col, P.flat ? (k < 2 ? 1 : k < 4 ? 0.5 : 0.2) : a, s);      // paper: ink, then two greys
      xy.length = 0;
    });
  }

  // Sparks of heat left on the background grid (bursts, ripples, a yanked bob) rise by the same rule.
  function stepHeat(dt) {
    fireAcc += dt;
    if (fireAcc < 1 / 30) return;
    fireAcc = 0;
    if (motion && flameOn()) fineStep(Math.random);
    for (const p of planets) if (p.burst) {
      const u = (t - p.burst.t0) / 0.9; if (u >= 1) continue;
      for (let q = 0; q < p.dots.length; q += 28) { const [x, y] = burstPt(p, q, u); addHeat(x, y, 0.6 * Math.max(fire, 0.6) * (1 - u), 0); }
    }
    if (!heatAny) return;
    let any = 0;
    const cool = (mobile() ? 0.34 : 0.13) * P.cool;           // flame height: stays below the text
    for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols; i++) {
      const r = Math.random(), h = heat[(j + 1) * cols + i];
      const x = clamp(i - ((r * 3) | 0) + 1, 0, cols - 1);
      const v = Math.max(0, h - r * cool);
      heat[j * cols + x] = v; any += v;
    }
    for (let i = 0; i < cols; i++) heat[(rows - 1) * cols + i] *= 0.5;
    heatAny = any > 0.01;
  }
  let heatAny = false, fireAcc = 0;
  const beam = { i: -1, v: 0 };
  let light = new Float32Array(0);

  const PB = 12, planetPaths = Array.from({ length: PB }, () => []);   // brightness steps for planet dots (5 made the shimmer pop)
  function drawPlanet(p) {
    if (!p.born && mode !== "game") return;
    const col0 = p.w.color === "orange" ? RGB.orange : RGB.cyan;
    if (p.burst && R3 && R3.ownBurst) { p.dy = 0; R3.planet(ctx, p, t, env()); ctx.globalAlpha = 1; return; }
    if (p.burst) {                               // dots fly apart, rise and turn orange
      const u = (t - p.burst.t0) / 0.9;
      if (u < 1) {
        const f = Math.min(1, u * 1.6), c = [0, 1, 2].map((n) => col0[n] + (RGB.orange[n] - col0[n]) * f | 0);
        ctx.fillStyle = rgba(c, 1);
        for (let q = 0; q < p.dots.length; q += 4) { const [x, y] = burstPt(p, q, u); ctx.globalAlpha = ga(p.dots[q + 2] * (1 - u) * 0.9); ctx.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); }
        ctx.globalAlpha = 1;
      }
      return;
    }
    if (p.fly && p.trail && p.trail.length > 4) {  // fading trail while it wanders
      ctx.fillStyle = rgba(col0, 1);
      for (let j = 0; j < p.trail.length - 2; j += 4) { ctx.globalAlpha = ga((j / p.trail.length) * 0.45 * (1 - (p.flyQ || 0))); ctx.fillRect(p.trail[j] - 1.5, p.trail[j + 1] - 1.5, 3, 3); }
      ctx.globalAlpha = 1;
    }
    const sc = p.scale; if (sc < 0.02) return;
    const form = p.form == null ? 1 : p.form, carve = !!(p.fly && p.fly.carve);
    ctx.globalAlpha = carve ? 1 : ga(form);      // a carved disc is a solid piece of the screen from the start
    const R = p.R * sc, col = p.w.color === "orange" ? RGB.orange : RGB.cyan;
    const bob = motion && mode !== "game" && !p.fly ? Math.sin(t * 0.45 + p.phase) * 4 : 0;
    const X = p.x, Y = p.y + bob, lit = p.lit;
    p.dy = bob;
    if (R3 && R3.planet) { R3.planet(ctx, p, t, env()); ctx.globalAlpha = 1; return; }
    ctx.fillStyle = p.w.color === "orange" ? P.hot : P.fill;
    ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.fill();
    // at rest: dots that make room for the name, brighter on the flame's side; pointed at: the lit disc fades in over them
    const a = artOf(p), whole = ctx.globalAlpha, grown = carve ? form : 1, front = orbiting() && p.z != null ? 0.93 + 0.07 * p.z : 1;
    const breath = motion && mode !== "game" ? 0.86 + 0.14 * Math.sin(t * 1.4 + p.phase * 2) : 1;
    const show = (art, k) => {                     // at its true place, not on whole pixels: a slow drift must not hop
      const s = art.size * R / art.R, x = X - s / 2, y = Y - s / 2;
      if (lit < 0.99 && grown > 0.02) {
        ctx.globalAlpha = whole * grown * (1 - lit) * front * k; ctx.drawImage(art.rest, x, y, s, s);
        ctx.globalAlpha *= breath; ctx.drawImage(art.breath, x, y, s, s);
      }
      if (lit > 0.01) { ctx.globalAlpha = whole * lit * k; ctx.drawImage(art.lit || (art.lit = art.paintLit()), x, y, s, s); }
    };
    const k = p.was ? clamp((t - p.since) / 0.7, 0, 1) : 1;
    if (k < 1) show(p.was, 1 - k); else p.was = null;
    show(a, k);
    ctx.globalAlpha = whole;
    if (carve && form < 1) {                     // the grid dots it was cut from, fading as the planet's own dots take over
      const sl = p.fly.slab, k = 1 - form;
      for (let q = 0; q < sl.length; q += 3) {
        const [c, al, sz] = BUCKETS[Math.min(9, (sl[q + 2] * 10) | 0)];
        ctx.fillStyle = rgba(c, al * k); ctx.fillRect(X + sl[q] * R - sz / 2, Y + sl[q + 1] * R - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
    if (form < 1 && !carve) {                     // classic: the ring it was born as, fading out
      const n = Math.floor(TAU * R / 9); ctx.fillStyle = rgba(col, 1 - form);
      for (let j = 0; j < n; j++) { const a = j / n * TAU; ctx.fillRect(X + R * Math.sin(a) - 1.5, Y + R * Math.cos(a) - 1.5, 3, 3); }
    }
  }

  function dottedLine(x0, y0, x1, y1, gap, col, a, s) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, (L / gap) | 0);
    ctx.fillStyle = rgba(col, a);
    for (let k = 0; k <= n; k++) { const q = k / n; ctx.fillRect(lerp(x0, x1, q) - s / 2, lerp(y0, y1, q) - s / 2, s, s); }
  }

  // Cut lines: the arc the bob has burned so far; once closed, the ring lingers and fades (concentric with the next ones).
  function drawCuts() {
    for (let k = cuts.length - 1; k >= 0; k--) {
      const c = cuts[k], age = c.closed ? t - c.closed : 0, life = 2.4;
      if (age > life) { cuts.splice(k, 1); continue; }
      const span = Math.min(TAU, c.a1 - c.a0), n = Math.max(2, Math.floor(span * c.R / 6));
      const all = c.closed ? 1 - age / life : 1, flash = c.closed ? Math.max(0, 1 - age / 0.3) : 0;
      for (let j = 0; j <= n; j++) {
        const q = j / n, a = c.a1 - span * (1 - q), x = c.x + c.R * Math.sin(a), y = c.y + c.R * Math.cos(a);
        const head = c.closed ? flash : Math.max(0, (q - 0.82) / 0.18);          // white-hot at the bob, and all round as it closes
        ctx.fillStyle = head > 0.05 ? rgba([0, 1, 2].map((n) => RGB.cyan[n] + (RGB.ice[n] - RGB.cyan[n]) * head | 0), all * (c.closed ? 0.8 : 0.3 + 0.7 * q)) : rgba(RGB.cyan, all * (c.closed ? 0.8 : 0.3 + 0.7 * q));
        const s = 2.6 + head * 1.2; ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }
  // The web: a dotted thread from the colon to each world. Bright while it slings a world out, faint at rest.
  function drawWeb() {
    if (R3 && R3.threads === false) return;
    const pu = t - web.pulse, qp = pu >= 0 && pu < 0.6 ? pu / 0.6 : -1;
    for (const p of planets) {
      const a0 = p.thr || 0;
      if (a0 < 0.02 || p.scale < 0.05 || p.gone) continue;
      const px = p.x, py = p.y + (p.fly ? 0 : p.dy || 0), dx = px - pivot.x, dy = py - pivot.y, L = Math.hypot(dx, dy) || 1;
      const len = L - p.R * p.scale - 16;
      if (len < 10) continue;
      const ux = dx / L, uy = dy / L, n = Math.max(1, (len / 9) | 0), lit = p.lit, hot = p.hot || 0, flying = !!p.fly;
      for (let k = 0; k <= n; k++) {
        const q = k / n, x = pivot.x + ux * (8 + len * q), y = pivot.y + uy * (8 + len * q);
        const soft = flying ? 1 : Math.min(1, 0.45 + q / 0.3);                  // at rest the thread emerges softly from the hub
        const wt = Math.max(hot, qp >= 0 ? Math.exp(-(((q - qp) / 0.09) ** 2)) : 0);
        const a = a0 * soft * (flying ? 0.7 : 0.4 + 0.45 * lit);
        ctx.fillStyle = wt > 0.05 ? rgba(RGB.ice, Math.min(1, a + wt * 0.8 * a0)) : rgba(lit > 0.3 || flying ? RGB.cyan : RGB.deep, a);
        const s = 1.4 + wt * 1.2; ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }

  // Classic backup: a dotted chain from world to world.
  function drawConstellation() {
    const ps = planets.filter((p) => p.born && !p.fly && !p.gone && p.scale > 0.9);
    for (let k = 0; k < ps.length - 1; k++) {
      const a = ps[k], b = ps[k + 1];
      const dx = b.x - a.x, dy = (b.y + (b.dy || 0)) - (a.y + (a.dy || 0)), L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      dottedLine(a.x + ux * (a.R + 8), a.y + (a.dy || 0) + uy * (a.R + 8), b.x - ux * (b.R + 8), b.y + (b.dy || 0) - uy * (b.R + 8), 9, RGB.deep, 0.35, 1.4);
    }
  }

  function drawPendulum() {
    if (!pend.visible || mode === "game") return;
    if (pend.spinning && pend.th > 0) {
      const n = Math.max(2, Math.floor(pend.th * pend.L / 9));
      ctx.fillStyle = rgba(RGB.cyan, 1);
      for (let j = 0; j <= n; j++) { const a = pend.th * j / n; ctx.globalAlpha = ga(0.3 + 0.7 * j / n); ctx.fillRect(pivot.x + pend.L * Math.sin(a) - 1.5, pivot.y + pend.L * Math.cos(a) - 1.5, 3, 3); }
      ctx.globalAlpha = 1;
    }
    if (!pend.leaping && !(R3 && R3.string === false)) {
      dottedLine(pivot.x, pivot.y, pend.x, pend.y, 9, RGB.orange, 0.55, 2);
      ctx.fillStyle = rgba(RGB.spice, 1); ctx.shadowColor = rgba(RGB.spice, 1); ctx.shadowBlur = 8 * P.blur;
      ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 2.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;   // the hub pin: the same accent as the colon it came from
    }
    const ch = pend.charge, r = 4.2 + ch * 3;
    if (P.trail) drawAfterglow(r);
    drawFlame();
    if (R3 && R3.bob) return R3.bob(ctx, pend.x, pend.y, t, env());
    // bob: a small dot cluster + faint halo
    ctx.fillStyle = rgba(RGB.orange, 0.14 + ch * 0.2);
    ctx.beginPath(); ctx.arc(pend.x, pend.y, r + 7 + ch * 8, 0, TAU); ctx.fill();
    const k = pend.leaping ? clamp(fuse.q * 1.4, 0, 1) : 1, S = RGB.spice, O = RGB.orange;
    const bc = `rgb(${S[0] + (O[0] - S[0]) * k | 0},${S[1] + (O[1] - S[1]) * k | 0},${S[2] + (O[2] - S[2]) * k | 0})`;
    ctx.fillStyle = bc; ctx.shadowColor = bc; ctx.shadowBlur = 16 * P.blur;
    ctx.beginPath(); ctx.arc(pend.x, pend.y, r + 0.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  }

  // slow phosphor: where the bob has just been keeps glowing for a moment
  const glowTrail = [];
  function drawAfterglow(r) {
    if (motion) glowTrail.push(pend.x, pend.y, t);
    while (glowTrail.length && (t - glowTrail[2] > P.trail || glowTrail.length > 600)) glowTrail.splice(0, 3);
    for (let q = 0; q < glowTrail.length - 3; q += 3) {
      const k = 1 - (t - glowTrail[q + 2]) / P.trail;
      ctx.fillStyle = rgba(RGB.orange, 0.16 * k * k);
      ctx.beginPath(); ctx.arc(glowTrail[q], glowTrail[q + 1], r * (0.45 + 0.55 * k), 0, TAU); ctx.fill();
    }
  }

  function drawSparks(dt) {
    if (!sparks.length) return;
    for (let k = sparks.length - 1; k >= 0; k--) {
      const s = sparks[k];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.flint ? 520 : 120) * dt; s.life -= dt * (s.flint ? 1.6 : 1.4);
      if (s.life <= 0) { sparks.splice(k, 1); continue; }
      const l = s.life;
      if (s.flint) {
        const [a, b] = P.flint;
        ctx.strokeStyle = rgba([0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * l | 0), Math.min(1, l * 2)); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); ctx.stroke();
      } else { const [a, b] = P.spark; ctx.fillStyle = rgba([0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * l | 0), l); ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); }
    }
  }

  // ---------- main loop ----------
  function busy() {
    return mode === "intro" || mode === "game" || aimAt >= 0 || (motion && flameOn()) || planets.some((p) => Math.abs((p.dim || 0) - dimWant(p)) > 0.01 || Math.abs((p.mk || 0) - markWant(p)) > 0.01) || Math.abs(beam.v - (hover >= 0 || pinned >= 0 ? 1 : 0)) > 0.01 || pend.grabbed || sparks.length || heatAny || rings.some((r) => t - r.t0 < r.life) ||
      planets.some((p) => p.fly || p.burst || Math.abs(p.lit - target(p)) > 0.01 || (p.born && !p.gone && p.scale < 0.999) || (p.gone && p.scale > 0.01) || p.tx != null) ||
      (!pend.scripted && Math.hypot(pend.vx, pend.vy) > 3) ||
      cuts.length > 0 || holes.length > 0 || darts.length > 0 || Math.abs(orbit.v - (orbiting() && motion && mode === "idle" && hover < 0 && pinned < 0 && !marks && t >= orbit.hold && !planets.some((p) => p.gone) ? 1 : 0)) > 0.02 || Math.abs(fuse.a - (fuse.t || 0)) > 0.01 || t - web.pulse < 0.7 || planets.some((p) => p.hot > 0.01 || Math.abs((p.thr || 0) - (p.thrT || 0)) > 0.01) ||
      Math.abs(ptr.v - (ptr.on ? 1 : 0)) > 0.01 || (ptr.on && performance.now() - ptr.last < 400);   // full frame rate while the mouse moves
  }
  const target = (p) => (mode === "game" ? 0 : hover === p.i || pinned === p.i ? 1 : 0);

  const dimWant = (p) => (mode !== "game" && marks && !marks.has(p.i) ? 1 : 0);
  const markWant = (p) => (mode !== "game" && marks && marks.has(p.i) ? 1 : 0);
  // over a drawn world: a veil for the ones that step back (to about 35%), a ring and halo for the marked ones (names stay readable)
  function drawMarks(p) {
    if (R3 && R3.marks === false) return;          // the theme shows marks in its own painter
    const R = p.R * p.scale, X = p.x, Y = p.y + (p.dy || 0);
    if (R < 1 || p.gone) return;
    if (p.dim > 0.01) {                            // the veil is the theme's own ground (or its own pattern)
      ctx.fillStyle = P.veil ? P.veil(ctx, p.dim) : `rgba(${[1, 3, 5].map((i) => parseInt(P.void.slice(i, i + 2), 16))},${0.65 * p.dim})`;
      ctx.beginPath(); ctx.arc(X, Y, R + 2, 0, TAU); ctx.fill();
    }
    if (p.mk > 0.01) {
      const c = p.w.color === "orange" ? RGB.orange : RGB.cyan;
      if (!P.flat) { ctx.fillStyle = rgba(c, 0.13 * p.mk); ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.fill(); }   // no half-tone wash on paper
      ctx.strokeStyle = rgba(c, p.mk); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba(RGB.ice, 0.6 * p.mk); ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.arc(X, Y, R + 8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  let inFrame = false;
  let lampLit = false;
  const logoEl = document.querySelector(".logo");
  function frame(now) {
    inFrame = true;
    try { frameBody(now); } finally { inFrame = false; }
  }
  function frameBody(now) {
    raf = 0;
    if (hidden) { running = false; return; }
    const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now;
    const hot = busy();
    if (!motion && !hot) { draw(0); running = false; return; }   // paused & settled → stop
    // idle ambient: 30fps is plenty
    if (!hot && now - lastDraw < 31) { raf = requestAnimationFrame(frame); return; }
    if (P.fps && mode !== "game" && !pend.grabbed && now - lastDraw < 1000 / P.fps - 2) { raf = requestAnimationFrame(frame); return; }   // e-paper's calm rate
    const playing = mode === "intro" && intro;
    const since = (now - (lastDraw || now)) / 1000; lastDraw = now;
    const real = Math.min(P.fps || playing ? 0.1 : 0.05, since);
    const fdt = real * (playing ? intro.rate : 1);
    if (motion || hot) t += fdt;
    if (playing) introTick(Math.min(0.25, since) * intro.rate * 1000);      // keeps time on a slow device; one beat a frame at most
    update(fdt);
    draw(fdt);
    raf = requestAnimationFrame(frame);
  }

  function update(dt) {
    if (mode === "game" && NK.game) NK.game.tick(dt);       // before the worlds move: the game places them
    pendStep(dt);
    stepHeat(dt);
    const want = hover >= 0 ? hover : pinned;
    if (want >= 0) beam.i = want;
    const lit = want >= 0 && mode !== "game";              // the i's dot lights up only while a world is lit
    if (lit !== lampLit && logoEl) { lampLit = lit; logoEl.classList.toggle("lit", lit); }
    beam.v += ((want >= 0 ? 1 : 0) - beam.v) * Math.min(1, dt * 9);
    ptr.v += ((ptr.on ? 1 : 0) - ptr.v) * Math.min(1, dt * (ptr.on ? 12 : 5));
    // the orbit holds still while you aim at a world, while one is open (burst and not yet regrown), during the game and when motion is paused
    const live = orbiting() && !!stageC, open = planets.some((p) => p.gone);
    const go = live && motion && (mode === "idle" || mode === "intro") && hover < 0 && pinned < 0 && !marks && !open && !pend.grabbed && t >= orbit.hold ? 1 : 0;
    orbit.v += (go - orbit.v) * Math.min(1, dt * (go ? 2 : 6));       // brakes in about half a second, picks up again over a second and a half
    if (live) {
      orbit.a = (orbit.a + orbit.v * 1.5 * dt) % 360;                 // one turn in about four minutes
      orbit.t += orbit.v * dt;
      for (const p of planets) { const o = orbitPos(p.i, stageC); p.sx = o.x; p.sy = o.y; p.sR = o.R; p.z = o.z; }
    }
    for (let k = darts.length - 1; k >= 0; k--) if (t - darts[k].t0 >= darts[k].dur) { burst(darts[k].i); darts.splice(k, 1); }
    fuse.t = mode !== "game" && pend.visible && anchor.y > 70 && anchor.y < H ? 1 : 0;      // hidden once the colon has scrolled away
    fuse.a += (fuse.t - fuse.a) * Math.min(1, dt * 6);
    for (let k = rings.length - 1; k >= 0; k--) if (t - rings[k].t0 > rings[k].life) rings.splice(k, 1);
    planets.forEach((p) => {
      p.lit += (target(p) - p.lit) * Math.min(1, dt * 9);
      p.el.classList.toggle("lit", p.lit > 0.5 || (!!R3 && R3.marks === false && p.mk > 0.5));
      p.dim = (p.dim || 0) + (dimWant(p) - (p.dim || 0)) * Math.min(1, dt * 7);
      p.mk = (p.mk || 0) + (markWant(p) - (p.mk || 0)) * Math.min(1, dt * 7);
      p.el.classList.toggle("dimmed", p.dim > 0.5);
      p.el.classList.toggle("forming", !!p.fly);
      // thread: on while it slings the world out; at rest a faint web wherever the worlds ring the hub (wide screens and phones)
      const flying = p.fly && p.fly.carve;
      const thrT = flying ? (p.fly.phase !== "fall" ? 1 : 0) : introStyle === "carve" && (!tall() || mobile()) && pend.visible && mode !== "game" && p.born && !p.gone ? 1 : 0;
      p.thrT = thrT; p.thr = (p.thr || 0) + (thrT - (p.thr || 0)) * Math.min(1, dt * (thrT ? 14 : 2.5));
      if (p.hot) p.hot = Math.max(0, p.hot - dt * 2.4);
      if (flying) flyCarve(p, dt);
      else if (p.fly && p.fly.rise) {                // a lantern floating up to its place
        const q = clamp((t - p.fly.t0) / p.fly.dur, 0, 1);
        p.x = p.sx; p.y = p.sy + (mobile() ? 50 : 130) * (1 - easeOut(q)); p.R = p.sR; p.form = easeOut(q); p.scale = 1;
        if (q >= 1) { p.fly = null; p.y = p.sy; p.form = 1; }
      }
      else if (p.fly) {                              // classic wander
        const el = t - p.fly.t0, q = clamp(el / p.fly.dur, 0, 1), e = easeIO(q), mo = easeIO(Math.min(1, el / 0.7));
        const A = Math.min(230, W * 0.16), ph = p.i * 1.9 + el * 1.15, amp = A * Math.sin(Math.PI * q) * (1 - 0.35 * q);
        p.x = p.fly.x0 + (p.sx - p.fly.x0) * e + (0.5 + 0.5 * Math.cos(ph)) * amp * 1.1;
        p.y = p.fly.y0 + (p.sy - p.fly.y0) * e + Math.sin(ph * 1.3 + p.i) * amp * 0.75;
        const ringR = Math.min(pend.L, 110);
        p.scale = (ringR + (p.R - ringR) * mo) / p.R; p.form = mo; p.flyQ = q;
        p.trail.push(p.x, p.y); if (p.trail.length > 56) p.trail.splice(0, 2);
        if (q >= 1) { p.fly = null; p.scale = 1; p.form = 1; p.trail = []; }
      } else if (p.tx != null) {
        const k = Math.min(1, dt * 5);
        p.x = lerp(p.x, p.tx, k); p.y = lerp(p.y, p.ty, k); p.R = lerp(p.R, p.tR, k);
        if (Math.abs(p.x - p.tx) + Math.abs(p.y - p.ty) + Math.abs(p.R - p.tR) < 0.5) { p.x = p.tx; p.y = p.ty; p.R = p.tR; if (p.release) { p.tx = p.ty = p.tR = null; p.release = false; } }
      }
      if (live && !p.fly && mode !== "game") {
        if (p.tx == null) { p.x = p.sx; p.y = p.sy; p.R = p.sR; }
        else if (p.release) { p.tx = p.sx; p.ty = p.sy; p.tR = p.sR; }           // gliding home (after the game): aim at where the slot is now
      }
      if (!p.fly) {
        if (p.gone) { p.scale = Math.max(0, p.scale - dt * 3.2); if (p.burst && t - p.burst.t0 > 0.9) p.burst = null; }
        else if ((p.born || mode === "game") && p.scale < 1) p.scale = Math.min(1, p.scale + (1 - p.scale) * Math.min(1, dt * 6) + dt * 0.3);   // regrow ≈0.5 s, easing out
      }
    });
  }

  function draw(dt) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawGrid();
    drawShadows();
    if (mode === "game" && R3 && R3.veil) R3.veil(ctx, W, H);    // the look quietens its backdrop behind the board
    if (mode !== "game") { drawFuse(); if (introStyle === "classic") { if (!tall()) drawConstellation(); } else { drawCuts(); drawWeb(); } }
    planets.forEach(drawPlanet);
    if (mode !== "game") planets.forEach(drawMarks);
    drawDarts();
    drawPendulum();
    if (mode === "game" && NK.game) NK.game.draw(ctx);
    drawSparks(dt);
    // sync DOM hit-targets
    planets.forEach((p) => {
      const tr = `translate(${(p.x - p.R).toFixed(1)}px,${(p.y + (p.dy || 0) - p.R).toFixed(1)}px) scale(${p.scale.toFixed(3)})`;
      if (p._tr !== tr) { p.el.style.transform = tr; p._tr = tr; }
      const sz = (p.R * 2).toFixed(1) + "px";
      if (p._sz !== sz) { p.el.style.width = p.el.style.height = sz; p.el.style.setProperty("--d", sz); p._sz = sz; }
    });
    if (pend.visible) bobEl.style.transform = `translate(${pend.x.toFixed(1)}px,${pend.y.toFixed(1)}px)`;
  }

  function kick() {
    if (!raf && !inFrame && !hidden) { running = true; last = performance.now(); raf = requestAnimationFrame(frame); }
  }

  // ---------- theme ----------
  const env = () => ({ cell, gx0, gy0, dpr, P: Object.assign({}, P, { cyan: RGB.cyan, orange: RGB.orange }), light: lightOn, room, symbol, symSize });
  // ---------- for the game: paint in the current look's own language ----------
  // A colour by role (cyan, deep, ice, orange, ember, spice, glow), a batch of dots in the look's own dot shape,
  // and one world as the look draws it, onto any canvas.
  const ink = (role, a) => rgba(RGB[role], a);
  const gameDots = (c2, xy, role, a, size) => dots(c2, xy, RGB[role], a, size);
  const specimens = new Map();
  function paintWorld(c2, i, x, y, R) {
    const w = D.worlds[i];
    if (R3 && R3.planet) {
      R3.planet(c2, { w, i, x, y, R, dy: 0, scale: 1, born: true, lit: 0, dim: 0, form: 1, phase: 0, el: { style: { setProperty() {} }, querySelector: () => null, getBoundingClientRect: () => ({ width: 0 }) } }, 0, env());
      c2.globalAlpha = 1;
      return;
    }
    const key = i + "|" + Math.round(R), f = flameHome();
    let p = specimens.get(key);
    if (!p) { p = { w, R: Math.round(R), x: f.x + 80, y: f.y + 100, el: { style: { setProperty() {} } } }; if (specimens.size > 40) specimens.clear(); specimens.set(key, p); }
    else { p.x = f.x + 80; p.y = f.y + 100; }              // lit from up and to the left
    const a = artOf(p), s = a.size * R / a.R;
    c2.fillStyle = w.color === "orange" ? P.hot : P.fill;
    c2.beginPath(); c2.arc(x, y, R, 0, TAU); c2.fill();
    c2.drawImage(a.rest, x - s / 2, y - s / 2, s, s); c2.drawImage(a.breath, x - s / 2, y - s / 2, s, s);
  }
  function applyTheme(th) {
    P = th.palette ? Object.assign({}, BASE, th.palette) : BASE;
    R3 = th.renderer || null;
    specimens.clear();
    ["cyan", "deep", "ice", "orange", "ember", "glow"].forEach((n) => RGB[n].splice(0, 3, ...P[n]));
    RGB.spice.splice(0, 3, ...(P.spice || accentRGB));
    glowTrail.length = 0; look++; douse();
    if (cols) { buildBase(); kick(); }
  }
  if (NK.theme) { applyTheme(NK.theme.def()); NK.theme.on(applyTheme); }

  // ---------- public ----------
  function init() {
    buildPlanets();
    bindBob();
    layout();
    // signs that the visitor is ahead of the intro
    window.addEventListener("pointermove", (e) => {
      if (mode !== "intro" || e.pointerType !== "mouse" || tall() || !stageC) return;
      const u = uni.getBoundingClientRect();
      if (e.clientX - u.left > stageC.x0) hurry();
    }, { passive: true });
    window.addEventListener("scroll", () => { if (window.scrollY > 4) hurry(); }, { passive: true });
    document.addEventListener("focusin", (e) => { if (e.target.matches("a, button")) hurry(); });
    let rt = 0;
    window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => {
      // the phone keyboard shrinks the window: don't rearrange the worlds under someone who is typing
      if (mobile() && Math.round(uni.getBoundingClientRect().width) === W && document.activeElement && document.activeElement.id === "term-input") return;
      layout(); if (NK.game && NK.game.active()) NK.game.resize(); }, 120); });
    document.addEventListener("visibilitychange", () => { hidden = document.hidden; if (!hidden) kick(); });
    // The visitor keeps their own mouse pointer; the grid glows softly under it, and a fast move leaves a brief trail.
    if (matchMedia("(pointer:fine)").matches && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      window.addEventListener("pointermove", (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        const u = uni.getBoundingClientRect(), x = e.clientX - u.left, y = e.clientY - u.top, now = performance.now();
        const sp = ptr.on ? Math.hypot(x - ptr.x, y - ptr.y) / Math.max(8, now - ptr.last) * 1000 : 0;
        ptr.x = x; ptr.y = y; ptr.last = now; ptr.on = true;
        if (sp > 900 && motion && mode !== "game") addHeat(x, y, Math.min(0.22, sp / 9000), 0);
        kick();
      }, { passive: true });
      document.documentElement.addEventListener("pointerleave", () => { ptr.on = false; kick(); });
    }
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); layout(); });
  }

  const api = {
    // everything already in its place: nothing burst, nothing mid-flight, the pendulum gently swinging
    settle() {
      planets.forEach((p) => { p.gone = false; p.burst = null; p.fly = null; p.scale = 1; p.form = 1; p.el.classList.remove("gone", "forming"); });
      rings.length = 0; sparks.length = 0; darts.length = 0; cuts.length = 0; holes.length = 0; heat.fill(0); douse();
      pend.visible = true; pend.scripted = false; pend.grabbed = false; pend.snapped = false;
      pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * (motion ? 1.2 : 0); pend.vy = 0; bobEl.classList.add("on");
      kick();
    },
    init, layout, kick, on: (e, f) => ((listeners[e] = listeners[e] || []).push(f)),
    startIntro, skipIntro: () => { if (mode === "intro") finishIntro(true); }, readMs,
    get mode() { return mode; },
    set mode(m) { mode = m; kick(); },
    ink, dots: gameDots, paintWorld, lightFrom(x, y) { lightAt = { x, y }; },
    get flat() { return !!P.flat; }, get ground() { return P.void; },
    get motion() { return motion; },
    setMotion(on) { motion = !!on; kick(); },
    setFire(f) { fire = f; },
    setHover, pin(i) { pinned = i; kick(); },
    burst, ignite, regrow, spark, ring, addHeat,
    highlight(ids) { const l = (ids || []).map((id) => D.worlds.findIndex((w) => w.id === id)).filter((i) => i >= 0); marks = l.length ? new Set(l) : null; kick(); },
    aim(i) { aimAt = i; kick(); },
    get planets() { return planets; }, get pivot() { return pivot; }, get pend() { return pend; },
    get size() { return { W, H }; }, measure,
    resetPendulum() { pend.snapped = false; pend.visible = true; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * 1.2; pend.vy = 0; bobEl.classList.add("on"); kick(); },
    hidePendulum() { bobEl.classList.remove("on"); },
    // stow: while the terminal log is on screen the pendulum is put away (no bob, no flame); unstow re-hangs it at rest
    stow(on) {
      if (mode === "intro" || mode === "game") return;
      if (on) { pend.visible = false; pend.grabbed = false; bobEl.classList.remove("on"); heat.fill(0); douse(); sparks.length = 0; }
      else if (!pend.visible) { measure(); pend.visible = true; pend.snapped = false; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * 0.5; pend.vy = 0; bobEl.classList.add("on"); }
      kick();
    },
    uni,
    _dbg: () => ({ orbit: orbit.a, orbitV: orbit.v, setOrbit(a) { orbit.a = a; }, cuts: cuts.length, holes: holes.length, style: introStyle, sparks: sparks.length, heat: heat.reduce((a, b) => a + b, 0), rings: rings.length, mode, t, rate: intro ? intro.rate : 0, ringAt: rings.map((r) => ({ x: r.x, y: r.y, r: (t - r.t0) * r.speed - r.lag, w: r.width, a: r.amp })), sparkAt: sparks.map((s) => [s.x, s.y]) })
  };
  return api;
})();
