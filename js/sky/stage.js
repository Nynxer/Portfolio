/* SKY, stage — where everything is. The colon in the text is the anchor (where the spark starts). The pendulum hangs from the
   hub (`pivot`): the centre of the worlds' area on wide screens, the centre line under the hero on tall ones.
   Uses core. Offers measure() (reads the page, never inside a frame), slotFor(i) and orbitPos(i) (a world's place), fitUniverse(), textBox(). */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const { $, anchor, clamp, D, lamp, orbit, pend, pivot, pivotEl, ptr, uni } = NK.skyParts.core;

  const mobile = () => S.W <= 760;
  const tall = () => S.W <= 760 || S.vh > S.W * 1.1;
  const low = (navigator.hardwareConcurrency || 8) <= 4 || (navigator.connection && navigator.connection.saveData);
  // wide: worlds in a ring round the hub — [angle from straight up (deg, clockwise), distance (0–1 of the room), size]
  // the sector below the hub stays free for the pendulum
  const RING_STILL = [[-58, 0.92, 1.0], [65, 0.9, 0.76], [128, 0.9, 0.8], [-125, 0.9, 0.8], [5, 0.94, 0.62]];   // short windows: no orbit, sector below the hub kept free
  // The orbit: uneven spacing (never a neat pentagon), each world on its own distance.
  const RING = [[-52, 0.96, 1.0], [28, 0.86, 0.72], [95, 0.98, 0.8], [161, 0.88, 0.76], [228, 0.97, 0.62]];
  const orbiting = () => !tall() && S.H >= 560;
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
      const x0 = Math.max(S.W * 0.54, hero.right - u.left + 40), x1 = S.W - Math.max(40, S.W * 0.045);
      let y0 = 96, y1 = S.H - 64;
      if (S.H < 560) { y0 = 60; y1 = S.H - 14; }
      return { x0, x1, y0, y1, hx: (x0 + x1) / 2, hy: y0 + (y1 - y0) * (S.H < 560 ? 0.44 : 0.5) };
    }
    if (mobile()) return phoneStage(hero, u);
    const x0 = S.W * 0.12, y0 = hero.bottom - u.top + 44;
    return { x0, x1: S.W - x0, y0, y1: S.H, hx: S.W / 2, hy: y0 };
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
    let top = hero.bottom - u.top + 12, bot = S.vh - (dock ? dock.offsetHeight : 72);
    if (bot - top < 180) { top = S.vh; bot = S.vh + 300; }            // too short for the ring: all of it waits below the fold
    const h = bot - top, R = clamp(Math.min(S.W * 0.105, (h - 66) / 3.7), 27, 46);
    const r = PHONE_SIZE.map((k) => R * k);
    // half the width a world needs (circle or name), plus 13px so it never comes nearer than 12px to the edge
    const half = r.map((x, i) => Math.max(x, (S.planets[i] ? S.planets[i].el.querySelector(".name").offsetWidth : 96) / 2) + 13);
    const hi = top + DRIFT, lo = bot - DRIFT - LBL;               // highest circle edge, lowest circle edge
    const spare = (a, b) => Math.max(0, lo - hi - 2 * (r[a] + r[b]) - LBL - 2 * DRIFT - 8);
    const left = spare(0, 4), right = spare(1, 2);
    const slots = [
      { x: half[0], y: hi + left * 0.3 + r[0] },
      { x: S.W - half[1] - S.W * 0.04, y: hi + r[1] },
      { x: S.W - half[2], y: lo - right * 0.45 - r[2] },
      { x: S.W / 2 + 8, y: lo - r[3] },
      { x: half[4] + S.W * 0.02, y: lo - left * 0.2 - r[4] }
    ].map((s, i) => ({ ...s, R: r[i % r.length] }));
    const floor = slots[3].y - r[3] - DRIFT - 16 - GLOW;           // the lowest the bob may hang
    const L = clamp((floor - top) * 0.45, 28, S.W < 340 ? 34 : 60);    // a shorter swing where the sides are close
    const hy = top + Math.max(8, (floor - top - L) * 0.6);
    return { x0: 16, x1: S.W - 16, y0: top, y1: S.H, hx: S.W / 2, hy, L: Math.max(20, Math.min(L, floor - hy)), slots };
  }
  function measure() {
    const u = uni.getBoundingClientRect();
    const r = pivotEl.getBoundingClientRect();
    if (r.width) { anchor.x = r.left - u.left + r.width / 2; anchor.y = r.top - u.top + r.height / 2; }
    const li = document.querySelector(".logo-lamp") || document.querySelector(".logo-i");   // the dot of the i is the lamp
    if (li) { const lr = li.getBoundingClientRect(); lamp.x = lr.left - u.left + lr.width / 2; lamp.y = lr.top - u.top + lr.height / 2; }
    const s = S.stage = stage(); pivot.x = s.hx; pivot.y = s.hy;
    pend.L = s.L || (tall() ? 60 : clamp(S.H * 0.1, 56, 90));
    return u;
  }

  const CAP = 40;                               // tall layouts: room under each circle for its name
  function slotFor(i) {
    const s = stage();
    if (orbiting()) return orbitPos(i, s);
    if (!tall()) {
      const hw = (s.x1 - s.x0) / 2, up = s.hy - s.y0, dn = s.y1 - s.hy;
      const base = Math.min(hw * 0.3, (s.y1 - s.y0) * 0.17, 112), g = RING_STILL[i % RING_STILL.length];
      const R = Math.max(S.H < 560 ? 36 : 46, base * g[2]), a = g[0] * Math.PI / 180, cx = Math.sin(a), cy = -Math.cos(a);
      return { x: s.hx + cx * g[1] * (hw - R), y: s.hy + cy * g[1] * ((cy < 0 ? up : dn) - R), R };
    }
    if (mobile()) return s.slots[i % s.slots.length];
    // tall: a honeycomb under the pendulum (3 + 2 for five worlds), symmetric about the centre line
    const n = S.planets.length || D.worlds.length, top = Math.ceil(n / 2), gap = 30;
    const R = Math.min((s.x1 - s.x0 - (top - 1) * gap) / (2 * top), 78);
    const row = i < top ? 0 : 1, cnt = row ? n - top : top, k = row ? i - top : i;
    return { x: s.hx + (k - (cnt - 1) / 2) * (2 * R + gap), y: s.hy + pend.L + 30 + R + row * (2 * R + CAP + 6), R };
  }

  // Tall screens: the first "screen" is as tall as the hero plus the worlds, so nothing ever sits on top of a world;
  // short phones scroll instead of squeezing. Also tells the log where to start (just under the lowest world).
  const screenEl = document.querySelector(".screen");
  function fitUniverse() {
    if (!tall() || document.documentElement.classList.contains("gaming")) { uni.style.height = ""; if (screenEl) screenEl.style.minHeight = ""; return; }
    measure();
    let bottom = 0;
    for (let i = 0; i < S.planets.length; i++) { const s = slotFor(i); bottom = Math.max(bottom, s.y + s.R + (mobile() ? LBL : CAP)); }
    bottom = Math.ceil(bottom + 14);
    uni.style.height = bottom > S.vh ? bottom + "px" : "";
    if (screenEl) { const u = uni.getBoundingClientRect(), sr = screenEl.getBoundingClientRect(); screenEl.style.minHeight = Math.max(0, bottom - (sr.top - u.top)) + "px"; }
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

  NK.skyParts.stage = { mobile, orbiting, tall, textBox, RING, measure, orbitPos, low, slotFor, fitUniverse };
})();
