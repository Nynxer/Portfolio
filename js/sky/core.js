/* SKY, core — what every part of the canvas shares: the state, the colours, a little arithmetic, events, and `kick()`.
   The sky is one canvas drawn as dots, split by job over js/sky/*.js. Each file adds one part to NK.skyParts and says in its
   first lines which parts it uses; those always come earlier in the list below, never later:
     core · stage · fire · worlds · shadow · grid · pendulum · arrivals · intro · sky
   Only sky.js knows them all: it runs the frame and offers NK.sky to the rest of the site. */
window.NK = window.NK || {};
NK.skyParts = {};

(function () {
  "use strict";
  const D = NK.data, { $, reduced } = NK.page;
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  const uni = $("#universe"), cv = $("#sky"), bobEl = $("#bob"), colonEl = $("#colon"), pivotEl = $("#pivot");

  // ---------- colours ----------
  // RGB is what everything paints with. A look swaps its values in place, so lists that hold these arrays follow by themselves.
  const RGB = { cyan: [95, 243, 255], deep: [44, 138, 154], ice: [233, 251, 255], orange: [255, 138, 61], ember: [255, 178, 122] };
  // The rest of the canvas palette. BASE is the `universe` look; the others override any of it (the contract is in js/look/looks.js).
  const BASE = {
    cyan: RGB.cyan.slice(), deep: RGB.deep.slice(), ice: RGB.ice.slice(), orange: RGB.orange.slice(), ember: RGB.ember.slice(),
    glow: [200, 251, 255], spice: null, void: "#04060A", fill: "#04080C", hot: "#0a0604",
    flint: [[255, 200, 140], [255, 255, 240]], spark: [[255, 150, 90], [255, 230, 90]],
    color: null, dots: null, veil: null, rest: null, grid: 1.15, flat: false, lamp: true, blur: 1, fps: 0, cool: 1, trail: 0, sub: false
  };
  RGB.glow = BASE.glow.slice();
  // The third colour ("spice") is for the interface only (cursor, hover, bullets, selection); the fire and the worlds stay orange and cyan.
  // Set NK.data.accent to "magenta", "lime" or "violet"; the CSS reads the choice from <html data-accent>.
  const ACCENTS = { magenta: [255, 61, 139], lime: [200, 255, 61], violet: [157, 107, 255] };
  document.documentElement.dataset.accent = ACCENTS[D.accent] ? D.accent : "magenta";
  const accentRGB = ACCENTS[document.documentElement.dataset.accent];
  RGB.spice = accentRGB.slice();

  // ---------- state: everything that changes and that more than one part reads ----------
  const S = {
    ctx: cv.getContext("2d", { alpha: false }),     // where things are painted now (the game's still backdrop borrows it once)
    W: 0, H: 0, dpr: 1,                              // the canvas in css px, and device px per css px (at most 2)
    vh: 800,                                         // the window's height (the universe can be taller on short phones)
    cell: 10, cols: 0, rows: 0, gx0: 0, gy0: 0,      // the dot grid: px between dots, its size in dots, where the first dot sits
    stage: null,                                     // where the worlds may be (stage.js), kept so the frame loop never reads layout
    mode: "boot",                                    // boot | intro | idle | game
    t: 0,                                            // the sky's own clock, seconds
    motion: true,                                    // the visitor's Pause button
    hidden: false,                                   // the tab is in the background
    fire: 0.7,                                       // heat of trails and bursts, 0 to 1
    heat: new Float32Array(0), heatAny: false,       // fire.js: how hot each grid dot is, and whether any is
    palette: BASE, painter: null,                    // the look: its colours, and its own draw hooks if it has any
    look: 0,                                         // counts look changes: art kept from an older one is painted again
    planets: [], hover: -1, pinned: -1,              // the worlds; the one pointed at; the one the terminal is in
    marks: null, aimAt: -1,                          // worlds lit by `grep` (a Set); the one the pendulum leans to (`tour`)
    lightAt: null,                                   // Orbit Sling: the flame there is the one waiting in the sling
    intro: null, introStyle: "carve",                // the intro while it plays; "classic" is the earlier one, kept as a backup
    raf: 0, inFrame: false, onFrame: null   // the loop (sky.js)
  };
  const pivot = { x: 200, y: 400 };                  // the hub: the pendulum hangs here
  const anchor = { x: 200, y: 400 };                 // the colon in the text, where the spark starts
  const lamp = { x: 90, y: 50 };                     // the dot of the logo's i
  const pend = { L: 110, x: 0, y: 0, vx: 0, vy: 0, visible: false, scripted: true, grabbed: false, gx: 0, gy: 0, charge: 0, snapped: false };
  // a = how far the system has turned (deg); v = 0–1, eases to 0 when it should hold still; t = its own clock, which runs at speed v,
  // so the turning and each world's drift slow down and pick up together; hold = keep still until this time (set by a click)
  const orbit = { a: 0, v: 0, t: 0, hold: 0 };
  const ptr = { x: -999, y: -999, v: 0, on: false, last: 0 };   // mouse position: the grid glows under it
  const beam = { i: -1, v: 0 };                      // the torch from the flame to world i
  const rings = [], sparks = [];                     // ripples and embers (fire.js)
  const cuts = [];                                   // cut lines the bob leaves: { x, y, R, a0, a1, closed }
  const holes = [];                                  // where a disc was cut out of the grid: { x, y, R, t0, dur }
  const web = { pulse: -9 };                         // one pulse runs out along the threads when the last world settles
  const fuse = { q: 0, a: 0 };                       // the thread from the colon to the hub: q = how much is paid out (0–1), a = its visibility

  // ---------- drawing ----------
  const rgba = (c, a) => (S.palette.color ? S.palette.color(c, a) : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
  const ga = (a) => (S.palette.flat ? (a > 0.06 ? 1 : 0) : a);          // e-paper has no half-tones
  // one batch of same-looking dots, xy = [x, y, x, y, …]
  function dots(c2, xy, c, a, s) {
    if (S.palette.dots) return S.palette.dots(c2, xy, c, a, s);
    const h = s / 2;
    c2.fillStyle = rgba(c, a);
    for (let q = 0; q < xy.length; q += 2) c2.fillRect(xy[q] - h, xy[q + 1] - h, s, s);
  }
  // how a grid dot looks at brightness 0, 0.1, 0.2 … : [colour, strength, size]
  const BUCKETS = [
    [RGB.cyan, 0.06, 1.3], [RGB.cyan, 0.12, 1.5], [RGB.cyan, 0.2, 1.8], [RGB.deep, 0.6, 2],
    [RGB.cyan, 0.5, 2.2], [RGB.cyan, 0.75, 2.5], [RGB.cyan, 1, 2.7], [RGB.glow, 1, 2.9],
    [RGB.ember, 1, 3.1], [RGB.orange, 1, 3.3],
    [RGB.spice, 1, 3.3]                           // only the hottest dot or two, right at the bob (grid.js)
  ];
  const PRIM = [[255, 62, 52], [40, 232, 112], [52, 148, 255]];      // a subpixel screen's three stripes
  // a canvas to keep something painted on: w × h css px at d device px each
  function sheet(w, h, d = S.dpr) {
    const c = document.createElement("canvas"); c.width = Math.ceil(w * d); c.height = Math.ceil(h * d);
    const g = c.getContext("2d"); g.setTransform(d, 0, 0, d, 0, 0);
    return [c, g];
  }
  // lists of dots sorted by brightness, so each step is painted in one go
  const byStep = (n) => Array.from({ length: n }, () => []);

  // ---------- events and the next frame ----------
  const listeners = {};
  const on = (e, f) => (listeners[e] = listeners[e] || []).push(f);
  const emit = (e, d) => (listeners[e] || []).forEach((f) => f(d));
  // something changed: make sure a frame is coming (the loop stops by itself once nothing moves)
  function kick() {
    if (!S.raf && !S.inFrame && !S.hidden) S.raf = requestAnimationFrame(S.onFrame);
  }

  NK.skyParts.state = S;
  NK.skyParts.core = {
    D, $, TAU, reduced, clamp, lerp, easeIO, easeOut, uni, cv, bobEl, colonEl, pivotEl, RGB, BASE, accentRGB, pivot, anchor, lamp, pend, orbit, ptr, beam,
    rings, sparks, cuts, holes, web, fuse, rgba, ga, dots, BUCKETS, PRIM, sheet, byStep, on, emit, kick
  };
})();
