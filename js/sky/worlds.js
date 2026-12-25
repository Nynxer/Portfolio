/* SKY, worlds — the worlds themselves: their buttons in the page, the light that falls on them, and their painting. A world's
   art is painted once and kept until its size, its light or the look changes.
   Uses core, stage, fire. Offers buildPlanets(), drawPlanet(p), drawMarks(p), paintWorld() for the game, env() for a look's painters. */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const {
    $, BUCKETS, byStep, clamp, D, dots, emit, ga, kick, lamp, pend, pivot, RGB, rgba, sheet, TAU
  } = NK.skyParts.core;
  const { orbiting } = NK.skyParts.stage;
  const { BURST_S, burstPt } = NK.skyParts.fire;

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
  // Where the light comes from: the flame hanging at rest (the logo's lamp while the pendulum is put away).
  const flameHome = () => (S.mode === "game" && S.lightAt ? S.lightAt : pend.visible || S.mode !== "idle" ? { x: pivot.x, y: pivot.y + pend.L } : lamp);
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
    if (S.mode === "game") return NONE;       // on the board the name is written under the world
    const key = [Math.round(p.R / 4), S.W, document.fonts ? document.fonts.status : ""].join();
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

  // ----- a world's art, painted once and kept until its size or its light changes -----
  // Two layers of resting dots (one of them breathes: the slow shimmer), and the lit disc.
  function artOf(p) {
    const L = lightOn(p), b = room(p), a = p.art;
    if (a && a.look === S.look && a.la === p.la && a.room === b && Math.abs(p.R - a.R) < 2) return a;
    // new light or size: the new painting fades in over the old one, so nothing ticks
    p.was = a && a.look === S.look && p.born && !p.fly && S.motion ? a : null; p.since = S.t;
    const fineD = S.dpr < 1.5 ? S.dpr * 2 : S.dpr;       // painted finer than the screen: it glides between pixels and stays crisp
    const R = p.R, size = Math.ceil((R * 2 + 6) * S.dpr) / S.dpr, c = size / 2, col = p.w.color === "orange" ? RGB.orange : RGB.cyan;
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
    return (p.art = { look: S.look, la: p.la, room: b, R, size, rest: layers[1][0], breath: layers[0][0], lit: null, paintLit() {
      const [cv2, g] = sheet(size, size, fineD), steps = byStep(8), q = 4, m = Math.floor(R / q);
      for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
        const x = i * q, y = j * q, d = Math.hypot(x, y) / R; if (d > 0.95) continue;
        steps[Math.round(clamp(0.72 + 0.34 * (x * L.x + y * L.y) / R - 0.1 * d, 0.22, 1) * 7)].push(c + x, c + y);
      }
      // plain squares in every look: the one-hue monitors' extra halo starts at a set brightness and would draw a line across the disc
      steps.forEach((xy, k) => { const v = k / 7, h = 0.85 + v / 2; g.fillStyle = rgba(col, v); for (let q = 0; q < xy.length; q += 2) g.fillRect(xy[q] - h, xy[q + 1] - h, h * 2, h * 2); });
      symbol(g, p, c, c, symSize(p.w.glyph, R), S.palette.void);
      ring(g, true);
      return cv2;
    } });
  }

  function buildPlanets() {
    const ul = $("#worlds");
    ul.innerHTML = "";
    S.planets = D.worlds.map((w, i) => {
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

  // ---------- hover / cone ----------
  function setHover(i) {
    if (S.mode === "game") return;
    S.hover = i;
    emit("hover", i >= 0 ? S.planets[i].w : null);
    kick();
  }

  function drawPlanet(p) {
    const ctx = S.ctx;
    if (!p.born && S.mode !== "game") return;
    const col0 = p.w.color === "orange" ? RGB.orange : RGB.cyan;
    if (p.burst && S.painter && S.painter.ownBurst) { p.dy = 0; S.painter.planet(ctx, p, S.t, env()); ctx.globalAlpha = 1; return; }
    if (p.burst) {                               // dots fly apart, rise and turn orange
      const u = (S.t - p.burst.t0) / BURST_S;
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
    const bob = S.motion && S.mode !== "game" && !p.fly ? Math.sin(S.t * 0.45 + p.phase) * 4 : 0;
    const X = p.x, Y = p.y + bob, lit = p.lit;
    p.dy = bob;
    if (S.painter && S.painter.planet) { S.painter.planet(ctx, p, S.t, env()); ctx.globalAlpha = 1; return; }
    ctx.fillStyle = p.w.color === "orange" ? S.palette.hot : S.palette.fill;
    ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.fill();
    // at rest: dots that make room for the name, brighter on the flame's side; pointed at: the lit disc fades in over them
    const a = artOf(p), whole = ctx.globalAlpha, grown = carve ? form : 1, front = orbiting() && p.z != null ? 0.93 + 0.07 * p.z : 1;
    const breath = S.motion && S.mode !== "game" ? 0.86 + 0.14 * Math.sin(S.t * 1.4 + p.phase * 2) : 1;
    const show = (art, k) => {                     // at its true place, not on whole pixels: a slow drift must not hop
      const s = art.size * R / art.R, x = X - s / 2, y = Y - s / 2;
      if (lit < 0.99 && grown > 0.02) {
        ctx.globalAlpha = whole * grown * (1 - lit) * front * k; ctx.drawImage(art.rest, x, y, s, s);
        ctx.globalAlpha *= breath; ctx.drawImage(art.breath, x, y, s, s);
      }
      if (lit > 0.01) { ctx.globalAlpha = whole * lit * k; ctx.drawImage(art.lit || (art.lit = art.paintLit()), x, y, s, s); }
    };
    const k = p.was ? clamp((S.t - p.since) / 0.7, 0, 1) : 1;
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
  const target = (p) => (S.mode === "game" ? 0 : S.hover === p.i || S.pinned === p.i ? 1 : 0);

  const dimWant = (p) => (S.mode !== "game" && S.marks && !S.marks.has(p.i) ? 1 : 0);
  const markWant = (p) => (S.mode !== "game" && S.marks && S.marks.has(p.i) ? 1 : 0);
  // over a drawn world: a veil for the ones that step back (to about 35%), a ring and halo for the marked ones (names stay readable)
  function drawMarks(p) {
    const ctx = S.ctx;
    if (S.painter && S.painter.marks === false) return;          // the theme shows marks in its own painter
    const R = p.R * p.scale, X = p.x, Y = p.y + (p.dy || 0);
    if (R < 1 || p.gone) return;
    if (p.dim > 0.01) {                            // the veil is the theme's own ground (or its own pattern)
      ctx.fillStyle = S.palette.veil ? S.palette.veil(ctx, p.dim) : `rgba(${[1, 3, 5].map((i) => parseInt(S.palette.void.slice(i, i + 2), 16))},${0.65 * p.dim})`;
      ctx.beginPath(); ctx.arc(X, Y, R + 2, 0, TAU); ctx.fill();
    }
    if (p.mk > 0.01) {
      const c = p.w.color === "orange" ? RGB.orange : RGB.cyan;
      if (!S.palette.flat) { ctx.fillStyle = rgba(c, 0.13 * p.mk); ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.fill(); }   // no half-tone wash on paper
      ctx.strokeStyle = rgba(c, p.mk); ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(X, Y, R, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rgba(RGB.ice, 0.6 * p.mk); ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.arc(X, Y, R + 8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    }
  }

  // What a look's own painter is told about the sky. Made again only when the look or the grid has changed.
  let told = null;
  function env() {
    if (!told || told.look !== S.look || told.cell !== S.cell || told.gx0 !== S.gx0 || told.gy0 !== S.gy0 || told.dpr !== S.dpr) {
      told = { look: S.look, cell: S.cell, gx0: S.gx0, gy0: S.gy0, dpr: S.dpr, P: Object.assign({}, S.palette, { cyan: RGB.cyan, orange: RGB.orange }), light: lightOn, room, symbol, symSize };
    }
    return told;
  }
  const specimens = new Map();
  function paintWorld(c2, i, x, y, R) {
    const w = D.worlds[i];
    if (S.painter && S.painter.planet) {
      S.painter.planet(c2, { w, i, x, y, R, dy: 0, scale: 1, born: true, lit: 0, dim: 0, form: 1, phase: 0, el: { style: { setProperty() {} }, querySelector: () => null, getBoundingClientRect: () => ({ width: 0 }) } }, 0, env());
      c2.globalAlpha = 1;
      return;
    }
    const key = i + "|" + Math.round(R), f = flameHome();
    let p = specimens.get(key);
    if (!p) { p = { w, R: Math.round(R), x: f.x + 80, y: f.y + 100, el: { style: { setProperty() {} } } }; if (specimens.size > 40) specimens.clear(); specimens.set(key, p); }
    else { p.x = f.x + 80; p.y = f.y + 100; }              // lit from up and to the left
    const a = artOf(p), s = a.size * R / a.R;
    c2.fillStyle = w.color === "orange" ? S.palette.hot : S.palette.fill;
    c2.beginPath(); c2.arc(x, y, R, 0, TAU); c2.fill();
    c2.drawImage(a.rest, x - s / 2, y - s / 2, s, s); c2.drawImage(a.breath, x - s / 2, y - s / 2, s, s);
  }

  NK.skyParts.worlds = {
    flameHome, symSize, symbol, env, target, planetDots, dimWant, markWant, drawPlanet, drawMarks, specimens,
    buildPlanets, setHover, paintWorld
  };
})();
