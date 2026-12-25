/* WOODBLOCK — the universe as one quiet woodblock print: paper lanterns for worlds, the sun or the real moon for the pendulum,
   hills and water below. This file puts the look together: photos as prints, the log fading into the sky, day turning to night,
   and the registration with NK.theme.
   Uses print, lanterns, land. Offers NK.woodblock (for the game). */
(function () {
  "use strict";
  const S = NK.woodParts.state;
  const { active, bay, clamp, hex, hourNow, night, P, ready, RGBS, root } = NK.woodParts.print;
  const { bob, glowAt, lanternAt, planet } = NK.woodParts.lanterns;
  const { background, veil, withdraw } = NK.woodParts.land;

  // ---------- dot photos as woodblock prints (js/figure/) ----------
  // Each cell is pulled towards one of ten inks; the lightest ink is the paper itself; soft edges break up in a Bayer dither.
  const INKS = ["#1c1c1a", "#2a426b", "#5b7689", "#9db2b6", "#56663f", "#b3873c", "#ac3a1f", "#7d4c36", "#bd7c58", "#e2b08c", "#efe6d2"];
  const INK3 = INKS.map(hex), PAPER = INKS.length - 1;
  const prints = new WeakMap();
  function makePrint(D, soft, N) {
    const { w, h, px } = D, src = new Array(w * h).fill(null);      // the original tones: the print does its own lifting
    for (let i = 0; i < w * h; i++) {
      const c = [px.charCodeAt(3 * i), px.charCodeAt(3 * i + 1), px.charCodeAt(3 * i + 2)];
      if (c[0] | c[1] | c[2]) src[i] = c;
    }
    // outside = empty (or nearly black) cells reachable from the border; black inside the picture is real ink
    const out = new Int16Array(w * h).fill(-1), queue = [];
    const empty = (i) => !src[i] || src[i][0] + src[i][1] + src[i][2] < 36;
    const seed = (x, y) => { const i = y * w + x; if (out[i] < 0 && empty(i)) { out[i] = 0; queue.push(i); } };
    for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
    for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
    const around = (i, f) => { const x = i % w, y = (i / w) | 0; if (x) f(i - 1, x - 1, y); if (x < w - 1) f(i + 1, x + 1, y); if (y) f(i - w, x, y - 1); if (y < h - 1) f(i + w, x, y + 1); };
    for (let n = 0; n < queue.length; n++) around(queue[n], (j, x, y) => seed(x, y));
    const dist = new Int16Array(w * h).fill(999), front = queue.slice();
    for (const i of front) dist[i] = 0;
    for (let n = 0; n < front.length; n++) around(front[n], (j) => { if (dist[j] > dist[front[n]] + 1) { dist[j] = dist[front[n]] + 1; front.push(j); } });
    const cells = new Array(w * h).fill(null), feather = w * 0.08;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (out[i] >= 0) continue;
      // the source darkens towards its rim: lift it back, then fade the rim into the paper and let it break up
      const rr = Math.hypot((x - w * 0.5) / (w * 0.5), (y - h * 0.5) / (h * 0.52));
      const raw = src[i] || [0, 0, 0];
      let keep = Math.min(1, dist[i] / feather, clamp((1.04 - rr) / 0.4));
      if (raw[0] + raw[1] + raw[2] < 110) keep = Math.min(keep, clamp((0.96 - rr) / 0.34));      // the dark surround goes first
      if (keep < 1 && keep * 1.25 <= bay(x, y)) continue;
      const wide = w > h * 1.5;                                  // the tiger: lots of white fur to keep
      const lift = soft && !wide ? 1 + clamp((rr - 0.25) / 0.6) * 1.1 : 1;       // a product shot keeps its greys
      let c = raw.map((v) => 255 * Math.pow(Math.min(1, v * lift / 255), soft ? (wide ? 0.98 : 0.76) : 1.08));
      if (!N && keep < 1) c = c.map((v, n) => v + (INK3[PAPER][n] - v) * (1 - keep) * 0.75);
      // the two nearest inks, and how far the colour sits between them
      let a = 0, b = 0, da = 1e9, db = 1e9;
      for (let k = 0; k < INK3.length; k++) {
        const t = INK3[k], mr = (c[0] + t[0]) / 2, dr = c[0] - t[0], dg = c[1] - t[1], dB = c[2] - t[2];
        const d = (2 + mr / 256) * dr * dr + 4 * dg * dg + (3 - mr / 256) * dB * dB;
        if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; }
      }
      const mixq = Math.sqrt(da) / (Math.sqrt(da) + Math.sqrt(db) || 1);
      // skin keeps its own shading (no dither across a face); elsewhere the two inks dither
      const skin = c[0] > 70 && c[0] > c[1] * 1.12 && c[1] > c[2] * 1.02 && c[0] - c[2] > 28;
      const k = !skin && mixq * (soft && (a === PAPER || b === PAPER) ? 0.45 : 0.85) > bay(x, y) ? b : a;
      const t = INK3[k], own = skin ? 0.55 : 0.32;
      if (!N && k === PAPER && !skin) continue;                            // light areas are simply the paper
      const rgbv = t.map((v, n) => v + (c[n] - v) * own);
      const fade = N ? (1 - keep) * 0.7 : 0;                              // after dark the rim sinks into the indigo
      cells[i] = "#" + rgbv.map((v, n) => Math.round(N ? (v * 0.84 + [6, 9, 16][n]) * (1 - fade) + [23, 36, 63][n] * fade : v).toString(16).padStart(2, "0")).join("");
    }
    return cells;
  }
  function print(g, D, x, y, w, rev, soft) {
    const N = night(), key = (soft ? "s" : "h") + (N ? "n" : "d");
    let per = prints.get(D);
    if (!per) prints.set(D, per = {});
    const cells = per[key] || (per[key] = makePrint(D, soft, N));
    const p = w / D.w, m = g.getTransform(), d = m.a || 1;
    const snap = (v) => Math.round(v * d) / d;                           // whole device pixels: no seams between cells
    const L = D.list;
    const shown = rev >= 1 ? null : new Map();
    if (shown) for (let q = 0; q < L.length; q += 4) shown.set(L[q + 1] * D.w + L[q], L[q + 3]);
    for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
      const c = cells[j * D.w + i];
      if (!c || (shown && (shown.get(j * D.w + i) || 0) > rev)) continue;
      const x0 = snap(x + i * p), y0 = snap(y + j * p);
      g.fillStyle = c; g.fillRect(x0, y0, snap(x + (i + 1) * p) - x0, snap(y + (j + 1) * p) - y0);
    }
  }
  const fig = () => (night()
    ? { text: "#e9e0cd", dim: "#c6c0b2", line: "rgba(180,208,234,.6)", cyan: "#b4d0ea", pinBg: "rgba(23,36,63,.9)", pinInk: "#17243f", box: "rgba(241,231,211,.26)" }
    : { text: "#2b2a26", dim: "#42413b", line: "rgba(34,69,107,.6)", cyan: "#22456b", pinBg: "rgba(239,230,210,.92)", pinInk: "#fbf4e2", box: "rgba(28,28,26,.24)" });

  // ---------- the log fades into the sky: above the prompt, and under the header ----------
  // No panel: the text itself turns transparent, so whatever colour the sky has there is what shows.
  function trim() {
    const out = document.querySelector("#term-out"), dock = document.querySelector(".term-dock"), ses = document.querySelector("#session"), top = document.querySelector(".top");
    if (!out || !dock) return;
    if (!active() || root.classList.contains("gaming")) {
      out.style.removeProperty("--cut"); ses.style.removeProperty("--top"); top.style.removeProperty("--head");
      document.querySelector("#universe").style.visibility = "";
      return;
    }
    // everything is measured first and set afterwards, or the browser lays the page out twice for every scroll
    const universe = document.querySelector("#universe"), o = out.getBoundingClientRect(), under = universe.getBoundingClientRect().bottom;
    const head = Math.round(top.getBoundingClientRect().bottom - 8 - ses.getBoundingClientRect().top) + "px";
    let limit = dock.getBoundingClientRect().top - 8;
    if (out.childElementCount && o.bottom - 18 > limit) {
      // stop between lines: pull the limit up to the top of any line it would slice
      // (only the blocks near the prompt are looked at: a long log would make every scroll slow)
      const near = [...out.children].filter((c) => { const r = c.getBoundingClientRect(); return r.bottom > limit - 240 && r.top < limit; });
      const lines = [], range = document.createRange(), canvases = near.flatMap((c) => [...c.querySelectorAll("canvas")]);
      for (const block of near) {
        const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) { range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.bottom > limit - 240 && r.top < limit) lines.push(r); }
      }
      lines.sort((a, b) => b.bottom - a.bottom);
      for (const r of lines) if (r.top < limit && r.bottom > limit) limit = r.top - 3;
      for (const c of canvases) { const r = c.getBoundingClientRect(); if (r.top < limit && r.top > limit - 90 && r.bottom > limit) limit = r.top; }   // no crumbs of a picture
      const picture = canvases.some((c) => { const r = c.getBoundingClientRect(); return r.top < limit - 16 && r.bottom > limit; });
      out.style.setProperty("--cut", Math.round(limit - o.top) + "px");
      // the fade may only use the gap under the last whole line, or it takes that line's lower half with it
      const kept = Math.max(limit - 16, ...lines.filter((r) => r.bottom <= limit).map((r) => r.bottom));
      out.style.setProperty("--ramp", picture ? "64px" : Math.max(1, Math.floor(limit - kept)) + "px");
    } else out.style.removeProperty("--cut");
    ses.style.setProperty("--top", head);
    // phones: the header fade is the sky's top colour while the sky is under it, the page's paper after
    top.style.setProperty("--head", under > 160 ? P().sky[0] : "var(--paper)");
    universe.style.visibility = S.G && S.G.tall && under < 160 ? "hidden" : "";
  }
  ready(() => {
    const out = document.querySelector("#term-out");
    if (!out) return;
    const later = () => { trim(); if (NK.sky && S.G) withdraw(); };
    addEventListener("scroll", later, { passive: true });
    addEventListener("resize", later);
    // and once more when things have stopped moving: the scroll, the fade-in, a photo that has just been drawn
    let settle = 0;
    const settled = () => { clearTimeout(settle); settle = setTimeout(later, 260); };
    addEventListener("scroll", settled, { passive: true });
    addEventListener("resize", settled);
    addEventListener("scrollend", later);
    out.addEventListener("animationend", later);
    new MutationObserver(settled).observe(out, { childList: true, subtree: true, attributes: true });
    NK.theme.on(() => { S.key = ""; later(); });
    new MutationObserver(later).observe(out, { childList: true, subtree: true });
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (window.ResizeObserver) new ResizeObserver(later).observe(out);
  });

  const INKSWATCH = () => [P().sky[1], "#2a426b", "#5b7689", "#ac3a1f", "#b3873c"];
  // the colours the sky draws what is left to it: the colon's thread, cut lines, darts and sparks
  const palette = () => {
    const c = RGBS[night() ? "night" : "day"];
    return Object.assign({}, c, { glow: c.ice, void: P().sky[0], flint: [c.orange, c.ember], spark: [c.orange, c.ember], lamp: false, blur: 0, cool: 1 });
  };
  const figure = () => {
    const f = fig();
    return {
      C: { text: f.text, dim: f.dim, line: f.line, cyan: f.cyan, frame: f.box },
      accent: night() ? "#ff9a7c" : "#97240e", paper: night() ? "#17243f" : "#efe6d2",
      // the block's own inks; the drawn screen is a sheet of its paper
      ink: { title: night() ? "#f7eedc" : "#1c1c1a", note: f.dim, wire: f.cyan, bright: f.cyan, face: night() ? "#ffb8a1" : "#7a1d0a", screen: night() ? { bg: "#e9e0cd", ink: "#1c1c1a", edge: "#e9e0cd" } : { bg: "#fbf6ea", ink: "#1c1c1a", edge: "#5b7689" } },
      dots(g, D, x, y, w, rev) { print(g, D, x, y, w, rev, !/inkiniki/.test(D.key)); }   // portraits print soft
    };
  };
  const renderer = {
    rise: true,                                        // the intro floats the lanterns up one by one
    // what the sky leaves out for this theme: its flame, the hub threads, the string, the mark rings
    flame: false, threads: false, string: false, marks: false, ownBurst: true, shadow: false,
    veil,
    background(ctx, W, H, t) { background(ctx, W, H, t, NK.sky.motion); },
    planet(ctx, p, t) {
      const lit = p.lit;
      p.lit = Math.max(lit, p.mk || 0);
      planet(ctx, p, t);
      p.lit = lit;
    },
    bob(ctx, x, y) { bob(ctx, x, y); }
  };
  root.dataset.wood = hourNow();
  NK.woodblock = { active, lantern: lanternAt, glow: glowAt, night };
  NK.theme.register({
    name: "woodblock", desc: "sky lanterns, day and night", renderer,
    get swatch() { return INKSWATCH(); }, get ground() { return P().sky[0]; }, get palette() { return palette(); }, get figure() { return figure(); }
  });

  const meta = () => { const m = document.querySelector('meta[name="theme-color"]'); if (m && active()) m.content = P().sky[0]; };
  ready(() => {
    // the phone layout settles after the first frames (prompt bar, fonts): paint the land again then
    window.addEventListener("load", () => { S.key = ""; if (NK.sky) NK.sky.kick(); });
  });
  function turn(h) {                                              // day turns to night (or back)
    if (h === root.dataset.wood) return;
    root.dataset.wood = h; meta();
    if (active()) NK.theme.refresh();                             // palette and printed photos follow
    if (NK.sky) NK.sky.kick();
  }
  NK.woodblock.turn = turn;
  setInterval(() => turn(hourNow()), 30000);

})();
