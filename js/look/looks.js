/* ==========================================================================
   LOOKS — amber, phosphor, epaper and subpixel: their canvas colours, painters and photo prints.
   Fetched by js/look/theme.js only when one of them is on; each registers over its placeholder there.

   NK.theme.register({ name, desc, swatch, vars, palette, renderer })  plugs a theme in:
     name      id used by `theme <name>` and <html data-theme>
     desc      three to six words        swatch  five CSS colours
     vars      {"--token": value} set on <html> while active (see css/looks.css: --void, --tint ...)
     palette   overrides for the sky's palette (js/sky/core.js, BASE): cyan deep ice orange ember spice glow ([r,g,b]), void fill hot (css),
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
               and switches: flame threads string marks (false = the sky leaves them out), ownBurst (planet() also paints
               a bursting world)
               env = { cell, gx0, gy0, dpr, P (the merged palette), light(p) -> {x, y} towards the flame,
                       room(p) -> {w, h} half extents of what sits inside a world,
                       symbol(g, p, x, y, size, colour), symSize(glyph, R) }
   ========================================================================== */
(function () {
  "use strict";
  const register = NK.theme.register;
  const rgb = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

  // ---------- one-hue monitors (amber, phosphor) ----------
  // Brightness does all the work. A faint square halo round the bright dots is the phosphor's glow.
  function glowDots(ctx, xy, c, a, s) {
    const h = s / 2;
    ctx.fillStyle = rgb(c, a);
    for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - h, xy[q + 1] - h, s, s);
    if (a < 0.7 || s < 2) return;
    ctx.fillStyle = rgb(c, 0.09);
    for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - s * 1.3, xy[q + 1] - s * 1.3, s * 2.6, s * 2.6);
  }
  const AMBER = {
    void: "#0B0702", fill: "#100A03", hot: "#171005",
    cyan: [214, 146, 42], deep: [154, 106, 30], ice: [255, 216, 138], orange: [255, 204, 100], ember: [255, 224, 154], glow: [255, 214, 130], spice: [255, 227, 166],
    flint: [[255, 204, 100], [255, 236, 190]], spark: [[214, 146, 42], [255, 214, 130]], dots: glowDots
  };
  const PHOSPHOR = {
    void: "#030A05", fill: "#05100A", hot: "#08170D",
    cyan: [106, 192, 126], deep: [78, 154, 98], ice: [190, 255, 205], orange: [166, 255, 184], ember: [200, 255, 212], glow: [166, 255, 184], spice: [210, 255, 220],
    flint: [[166, 255, 184], [225, 255, 232]], spark: [[106, 192, 126], [178, 255, 196]], dots: glowDots,
    cool: 0.7, trail: 1.4                      // slow phosphor: taller flame, and the bob leaves an afterglow (seconds)
  };

  // ---------- e-paper: four greys, nothing else ----------
  const PAPER = "#E8E6DF", G1 = "#B4B2AC", G2 = "#4E4D49", INK = "#1B1B19";
  const grey = (c, a) => (a < 0.04 ? "rgba(0,0,0,0)" : a < 0.3 ? G1 : a < 0.62 ? G2 : INK);
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const sprites = new Map();
  // Where the name's lines fall inside its disc (the DOM label sits on top), so the dither keeps 6px away from them.
  function nameLines(p, R) {
    const name = p.el.querySelector(".name"), box = p.el.getBoundingClientRect();
    if (!name || !box.width) return [];
    const range = document.createRange(), k = (R * 2) / box.width;
    range.selectNodeContents(name);
    return Array.from(range.getClientRects(), (r) => [(r.left - box.left) * k - 6, (r.top - box.top) * k, r.width * k + 12, r.height * k])
      .filter((r) => r[1] < R * 2);            // on phones the name hangs under the circle: nothing to clear
  }
  // An ordered-dither ink disc with a cleared centre for the name. Warm worlds get a second ring; lit ones turn solid.
  function disc(p, R, lit, env) {
    const hot = p.w.color === "orange", key = [p.w.id, R, lit, document.fonts ? document.fonts.status : ""].join("|");
    let s = sprites.get(key);
    if (s) return s;
    s = document.createElement("canvas");
    const n = Math.ceil(R * 2) + 2, k = 2;          // drawn at 2x so the dither squares stay sharp
    s.width = s.height = n * k;
    const g = s.getContext("2d");
    g.scale(k, k); g.translate(1, 1);
    g.fillStyle = PAPER; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
    if (lit) { g.fillStyle = INK; g.beginPath(); g.arc(R, R, R - 3, 0, 7); g.fill(); env.symbol(g, p, R, R, env.symSize(p.w.glyph, R), PAPER); }
    else {
      const d = 2;
      g.fillStyle = INK;
      for (let j = 0; j * d < R * 2; j++) for (let i = 0; i * d < R * 2; i++) {
        const x = i * d + d / 2 - R, y = j * d + d / 2 - R, r = Math.hypot(x, y) / R;
        if (r > 1) continue;
        const rim = Math.max(0, Math.min(1, (r - 0.55) / 0.45));
        const shade = Math.max(0, Math.min(1, 0.6 + (x + y) / (R * 2.2)));   // lit from the top left
        const v = rim * rim * (hot ? 1.25 : 0.95) * (0.35 + shade);
        if (v * 16 > BAYER[(j & 3) * 4 + (i & 3)] + 0.5) g.fillRect(i * d, j * d, d, d);
      }
      g.fillStyle = PAPER;
      for (const r of nameLines(p, R)) g.fillRect(r[0], r[1], r[2], r[3]);     // the rim line is drawn after, over this
    }
    g.strokeStyle = INK; g.lineWidth = 1.25;
    g.beginPath(); g.arc(R, R, R - 0.6, 0, 7); g.stroke();
    if (hot && !lit) { g.beginPath(); g.arc(R, R, R + 0.4, 0, 7); g.lineWidth = 2; g.stroke(); }
    if (sprites.size > 80) sprites.clear();
    sprites.set(key, s);
    return s;
  }
  const EPAPER_R = {
    planet(ctx, p, t, env) {
      const R = Math.round(p.R * p.scale);
      if (R < 4) return;
      const s = disc(p, R, p.lit > 0.5, env), w = s.width / 2, snap = (v) => Math.round(v * env.dpr) / env.dpr;
      ctx.drawImage(s, snap(p.x - R - 1), snap(p.y + p.dy - R - 1), w, w);
      if (p.lit > 0.5) { ctx.strokeStyle = INK; ctx.lineWidth = 1; ctx.setLineDash([2, 5]); ctx.beginPath(); ctx.arc(p.x, p.y + p.dy, R + 8, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
    },
    // the shadow is the symbol alone, in grey ink on the paper
    shadow(g, p, x, y, size, env) { env.symbol(g, p, x, y, size, G1); },
    bob(ctx, x, y) {
      ctx.fillStyle = PAPER; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
      ctx.fillStyle = INK; ctx.beginPath(); ctx.arc(x, y, 5.5, 0, 7); ctx.fill();
    }
  };
  const E = (c) => hex(c);
  // Clear paper behind the text column; the dots thin out into it by ordered dither, so there is no edge to see.
  function paperRest(x, y, i, j, A) {
    const k = A.tall ? (y - A.heroBottom) / 140 : (x - A.col) / 110;   // phones fade downwards, under the hero
    return k * 16 > BAYER[(j & 3) * 4 + (i & 3)] + 0.5 ? 1 : 0;
  }
  // e-paper has no see-through: worlds that step back are covered by an ordered dither of paper.
  const veils = [];
  function paperVeil(ctx, amount) {
    const n = Math.round(amount * 10);
    if (!veils[n]) {
      const c = document.createElement("canvas"); c.width = c.height = 8;
      const g = c.getContext("2d"); g.fillStyle = PAPER;
      BAYER.forEach((v, i) => { if (v < n) g.fillRect((i % 4) * 2, ((i / 4) | 0) * 2, 2, 2); });
      veils[n] = c;
    }
    return ctx.createPattern(veils[n], "repeat");
  }
  const EPAPER = {
    rest: paperRest, veil: paperVeil, grid: 0.9,                  // smaller dots read about 40% lighter and stay one of the four greys
    void: PAPER, fill: PAPER, hot: PAPER,
    cyan: E(INK), deep: E(G1), ice: E(INK), orange: E(INK), ember: E(INK), glow: E(INK), spice: E(INK),
    flint: [E(INK), E(INK)], spark: [E(INK), E(INK)], color: grey, flat: true, lamp: false, blur: 0, fps: 12
  };

  // ---------- subpixel: the screen under a magnifying glass ----------
  // A lit pixel is three upright stripes (red, green, blue) with a dark gap; their brightness makes the colour.
  const PRIM = [[255, 62, 52], [40, 232, 112], [52, 148, 255]];   // softened primaries, so cyan still reads as cyan
  function stripes(ctx, xy, c, a, s) {
    const w = 3 + s * 1.5, h = w + 0.5, sw = w / 3, x0 = -w / 2;
    for (let ch = 0; ch < 3; ch++) {
      const v = Math.min(1, (c[ch] / 255) * a * 1.25);
      if (v < 0.004) continue;
      ctx.fillStyle = rgb(PRIM[ch], v);
      for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] + x0 + ch * sw, xy[q + 1] - h / 2, sw * 0.72, h);
    }
  }
  // Pixels sit still on the grid; each stripe samples the shape at its own x, so things glide in thirds of a cell.
  function sample(ctx, env, cx, cy, R, step, density, c) {
    const sw = step / 3, i0 = Math.floor((cx - R - env.gx0) / step), i1 = Math.ceil((cx + R - env.gx0) / step);
    const j0 = Math.floor((cy - R - env.gy0) / step), j1 = Math.ceil((cy + R - env.gy0) / step);
    for (let ch = 0; ch < 3; ch++) {
      const lv = [[], [], [], [], [], [], [], []];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = env.gx0 + i * step + (ch - 1) * sw, y = env.gy0 + j * step;
        const v = density(x - cx, y - cy, i, j) * (c[ch] / 255);
        if (v > 0.03) lv[Math.min(7, (v * 8) | 0)].push(x, y);
      }
      lv.forEach((xy, k) => {
        if (!xy.length) return;
        ctx.fillStyle = rgb(PRIM[ch], (k + 0.7) / 8);
        for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - sw * 0.36, xy[q + 1] - step * 0.4, sw * 0.76, step * 0.8);
      });
    }
  }
  const SUB_R = {
    planet(ctx, p, t, env) {
      const R = p.R * p.scale, X = p.x, Y = p.y + p.dy, hot = p.w.color === "orange", lit = p.lit;
      if (R < 4) return;
      ctx.fillStyle = hot ? env.P.hot : env.P.fill; ctx.beginPath(); ctx.arc(X, Y, R, 0, 7); ctx.fill();
      const L = env.light(p), b = env.room(p), col = hot ? env.P.orange : env.P.cyan, whole = ctx.globalAlpha;
      // the coarse resting pixels cross over to the fine lit ones, so nothing jumps
      if (lit < 0.99) {
        ctx.globalAlpha = whole * (1 - lit);
        sample(ctx, env, X, Y, R, env.cell * 0.7, (dx, dy) => {
          const d = Math.hypot(dx, dy) / R;
          if (d > 1) return 0;
          const side = (dx * L.x + dy * L.y) / R, rim = Math.max(0, Math.min(1, (d - 0.42) / 0.55));
          const clear = Math.max(0, Math.min(1, (Math.hypot(Math.max(0, Math.abs(dx) - b.w), Math.max(0, Math.abs(dy) - b.h)) - 3) / 10));
          return (0.05 + rim * rim * 0.95 * Math.max(0.12, Math.min(1.2, 0.66 + 0.6 * side))) * clear;
        }, col);
      }
      if (lit > 0.01) {
        ctx.globalAlpha = whole * lit;
        sample(ctx, env, X, Y, R, env.cell * 0.5, (dx, dy) => {
          const d = Math.hypot(dx, dy) / R;
          return d > 1 ? 0 : Math.round(Math.max(0.2, Math.min(1, 0.74 + 0.34 * (dx * L.x + dy * L.y) / R - 0.1 * d)) * 7) / 7;
        }, col);
        env.symbol(ctx, p, X, Y, env.symSize(p.w.glyph, R), env.P.void);
      }
      ctx.globalAlpha = whole;
    },
    bob(ctx, x, y, t, env) {
      const R = 8.5, step = 4.5;
      ctx.fillStyle = env.P.void; ctx.beginPath(); ctx.arc(x, y, R + 2, 0, 7); ctx.fill();
      ctx.fillStyle = rgb(env.P.orange, 0.6); ctx.beginPath(); ctx.arc(x, y, R - 1.5, 0, 7); ctx.fill();
      sample(ctx, { gx0: env.gx0, gy0: y }, x, y, R, step, (dx, dy) => Math.max(0, Math.min(1, (R + 1 - Math.hypot(dx, dy)) / 3)), [255, 160, 40]);
    }
  };
  // At rest the panel is barely there: 40% on the worlds' side, almost nothing behind the text, the lamp's corner kept.
  const smooth = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
  function subRest(x, y, i, j, A) {
    const open = A.tall ? smooth(A.heroBottom - 20, A.heroBottom + 140, y) : smooth(A.W * 0.51, A.W * 0.59, x);
    const lit = Math.exp(-((Math.hypot(x - A.lamp.x, y - A.lamp.y) / 190) ** 2));
    return Math.max(0.03 + 0.37 * open, 0.5 * lit);
  }
  const SUBPIXEL = { dots: stripes, sub: true, rest: subRest, lamp: 0.5 };

  // e-paper: a positive print (dark = ink), fading to paper at the edges like the original's vignette fades to black.
  const paperFigure = {
    C: { text: INK, dim: G2, line: G2, cyan: INK, frame: G1 }, accent: INK, paper: PAPER,
    ink: { title: INK, note: G2, wire: INK, bright: INK, face: INK, screen: { bg: PAPER, ink: INK, edge: INK } },
    dots(g, D, x, y, w, rev, seed) {
      const p = w / D.w, s = D.solid || p * 0.92;
      const L = new Float32Array(D.w * D.h);
      for (let n = 0; n < L.length; n++) L[n] = (0.3 * D.px.charCodeAt(3 * n) + 0.59 * D.px.charCodeAt(3 * n + 1) + 0.11 * D.px.charCodeAt(3 * n + 2)) / 255;
      // local contrast: push each dot away from the average around it, or a face turns to mud in four greys
      const local = (i, j) => { let sum = 0, n = 0; for (let y = Math.max(0, j - 3); y <= Math.min(D.h - 1, j + 3); y++) for (let x = Math.max(0, i - 3); x <= Math.min(D.w - 1, i + 3); x++) { sum += L[y * D.w + x]; n++; } return sum / n; };
      for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
        const l = L[j * D.w + i], lum = Math.max(0, l + 0.9 * (l - local(i, j)));
        let ink;
        {
          const dx = (i + 0.5) / D.w - 0.52, dy = (j + 0.5) / D.h - 0.45;
          let k = Math.max(0, Math.min(1, 1.5 - 2.1 * Math.sqrt(dx * dx * 1.45 + dy * dy * 1.5))); k = k * k * (3 - 2 * k);
          ink = k < 0.03 ? 0 : (1 - Math.pow(Math.min(1, lum / k), 0.65)) * Math.min(1, k * 1.2);
        }
        // towards the sides of what shows, the dither thins out to bare paper: no side ends in a straight cut
        const B = D.box, side = Math.max(0, Math.min(1, Math.min(i + 0.5 - B.x, B.x + B.w - i - 0.5, j + 0.5 - B.y, B.y + B.h - j - 0.5) / (Math.min(B.w, B.h) * 0.15)));
        ink *= side * side * (3 - 2 * side);
        const level = Math.max(0, Math.min(3, Math.floor(ink * 3 + (BAYER[(j & 3) * 4 + (i & 3)] + 0.5) / 16)));
        if (!level || seed[j * D.w + i] > rev) continue;
        g.fillStyle = level === 1 ? G1 : level === 2 ? G2 : INK;
        g.fillRect(x + i * p, y + j * p, s, s);
      }
    }
  };
  // One hue has no colour to tell things apart, so each dot is also pushed away from the average around it:
  // eyes and a smile are a few dots, and would sink into the face otherwise.
  function relief(D) {
    if (D.relief) return D.relief;
    const L = new Float32Array(D.w * D.h), px = D.lit, out = new Float32Array(L.length);
    for (let n = 0; n < L.length; n++) L[n] = (0.3 * px.charCodeAt(3 * n) + 0.59 * px.charCodeAt(3 * n + 1) + 0.11 * px.charCodeAt(3 * n + 2)) / 255;
    for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
      let sum = 0, n = 0;
      for (let y = Math.max(0, j - 3); y <= Math.min(D.h - 1, j + 3); y++) for (let x = Math.max(0, i - 3); x <= Math.min(D.w - 1, i + 3); x++) { sum += L[y * D.w + x]; n++; }
      const q = j * D.w + i;
      out[q] = Math.max(0, Math.min(1, L[q] + 0.7 * (L[q] - sum / n)));
    }
    return (D.relief = out);
  }
  function monoFigure(ramp, text, dim, panel) {
    const R = ramp.map(hex);
    const tone = (v) => { const f = Math.min(0.999, v) * (R.length - 1), k = f | 0, u = f - k; return `rgb(${[0, 1, 2].map((c) => (R[k][c] + (R[k + 1][c] - R[k][c]) * u) | 0)})`; };
    // the light parts are spread further than in the colour looks
    const ink = (v) => tone(Math.pow(v, 1.5) * 1.15);
    return {
      C: { text, dim, line: rgb(R[1], 0.7), cyan: ramp[2], frame: rgb(R[1], 0.5) }, accent: ramp[2], paper: panel.ground,
      ink: { title: ramp[3], note: dim, wire: ramp[2], bright: ramp[3], face: ramp[3], screen: { bg: panel.bg, ink: ramp[3], edge: ramp[1] } },
      dots(g, D, x, y, w, rev, seed) {
        const p = w / D.w, s = D.dot || Math.max(1, p * 0.8), V = relief(D);
        NK.figure.soft(g, D, x, y, w, rev, ramp[2], (r, gr, b) => ink((0.3 * r + 0.59 * gr + 0.11 * b) / 255).match(/\d+/g).map(Number), 0.4);
        for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
          const q = j * D.w + i;
          if (V[q] <= 0 || D.fade[q] < 0.02 || seed[q] > rev) continue;
          g.globalAlpha = D.fade[q]; g.fillStyle = ink(V[q]);
          g.fillRect(x + i * p, y + j * p, s, s);
        }
        g.globalAlpha = 1;
      }
    };
  }

  register({ name: "amber", desc: "an old amber monitor", ground: "#0B0702", swatch: ["#0B0702", "#5A3E12", "#9A6A1E", "#D6922A", "#FFC861"], palette: AMBER,
    figure: monoFigure(["#3A2808", "#9A6A1E", "#D6922A", "#FFD98A"], "#EBB055", "#B8842F", { ground: "#0B0702", bg: "#1D1406" }) });
  register({ name: "phosphor", desc: "green, with a slow trail", ground: "#030A05", swatch: ["#030A05", "#24482F", "#4E9A62", "#6AC07E", "#A6FFB8"], palette: PHOSPHOR,
    figure: monoFigure(["#12301C", "#4E9A62", "#6AC07E", "#BEFFCD"], "#8BDC9E", "#66B27A", { ground: "#030A05", bg: "#0B1B10" }) });
  register({ name: "epaper", desc: "paper, ink and four greys", ground: PAPER, swatch: [PAPER, G1, G2, INK, INK], palette: EPAPER, renderer: EPAPER_R, figure: paperFigure });
  register({ name: "subpixel", desc: "the screen under a magnifier", ground: "#04060A", swatch: ["#04060A", "#FF2E28", "#1EFF46", "#2E5CFF", "#E9FBFF"], palette: SUBPIXEL, renderer: SUB_R });
})();
