/* SKY, grid — the background: a grid of dots, each as bright as what reaches it (heat, torch beam, ripples, the pointer, the
   intro's cuts), and the soft glow of the logo's lamp. From one frame to the next only a few dots change, so the grid is kept as a
   picture and only those are painted again.
   Uses core, stage, worlds, shadow. Offers buildBase() (after a resize or a new look), drawGrid(). */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const {
    $, beam, BUCKETS, clamp, cuts, cv, dots, holes, lamp, pend, PRIM, ptr, RGB, rgba, rings, sheet, TAU, uni
  } = NK.skyParts.core;
  const { tall } = NK.skyParts.stage;
  const { env } = NK.skyParts.worlds;
  const { spotNear, spotOf } = NK.skyParts.shadow;

  let baseCache = null, light = new Float32Array(0);         // the dim grid behind everything; how much of the lamp reaches each dot

  // A theme's `rest(x, y, i, j, area)` scales the resting dots (not the flame, ripples or beam): 1 = as in universe.
  let area = null, restMap = new Float32Array(0), waveX = new Float32Array(0), waveY = new Float32Array(0);
  function mapRest() {
    if (!S.palette.rest) return;
    const u = uni.getBoundingClientRect(), hero = $(".hero").getBoundingClientRect(), col = $(".session").getBoundingClientRect();
    area = { W: S.W, H: S.H, tall: tall(), col: col.right - u.left, heroBottom: hero.bottom - u.top, lamp };
    restMap = new Float32Array(S.cols * S.rows);
    for (let j = 0; j < S.rows; j++) for (let i = 0; i < S.cols; i++) restMap[j * S.cols + i] = S.palette.rest(S.gx0 + i * S.cell, S.gy0 + j * S.cell, i, j, area);
  }

  // How much of the logo's lamp reaches each resting dot.
  function buildLight() {
    light = new Float32Array(S.cols * S.rows);
    for (let j = 0; j < S.rows; j++) for (let i = 0; i < S.cols; i++) light[j * S.cols + i] = 0.3 + 1.5 * Math.exp(-Math.hypot(S.gx0 + i * S.cell - lamp.x, S.gy0 + j * S.cell - lamp.y) / 460);
  }

  // Static dim grid drawn once → cheap per-frame blit.
  function buildBase() {
    baseCache = document.createElement("canvas");
    baseCache.width = cv.width; baseCache.height = cv.height;
    const b = baseCache.getContext("2d");
    b.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    b.fillStyle = S.palette.void; b.fillRect(0, 0, S.W, S.H);
    const s = S.palette.grid;
    mapRest();
    if (S.palette.dots) {                                  // a theme with its own dot shape
      const by = new Map();                        // grouped by how strong the theme wants each dot
      for (let j = 0; j < S.rows; j++) for (let i = 0; i < S.cols; i++) {
        const f = S.palette.rest ? Math.round(restMap[j * S.cols + i] * 25) / 25 : 1;
        if (!by.has(f)) by.set(f, []);
        by.get(f).push(S.gx0 + i * S.cell, S.gy0 + j * S.cell);
      }
      by.forEach((xy, f) => f && S.palette.dots(b, xy, RGB.deep, (S.palette.sub ? 0.2 : 0.09) * f, s));
      return;
    }
    b.fillStyle = rgba(RGB.deep, 0.09);
    b.beginPath();
    for (let j = 0; j < S.rows; j++) for (let i = 0; i < S.cols; i++) if (!S.palette.rest || restMap[j * S.cols + i]) b.rect(S.gx0 + i * S.cell - s / 2, S.gy0 + j * S.cell - s / 2, s, s);
    b.fill();
  }
  const cutGlow = (q) => 0.28 + 0.34 * q * q;     // brightness of grid dots inside the intro's loop (rim-weighted, like a planet)

  // ---------- painting dots, one batch for each look a dot can have ----------
  const BUCKET_MIN = 0.05;                         // darker than this: the base's own faint dot is enough
  const HOTTEST = 10;                              // the bucket in the accent colour
  const paths = BUCKETS.map(() => []);             // paths[b] = [x, y, x, y, …]
  function flush(ctx) {
    paths.forEach((xy, b) => {
      if (!xy.length) return;
      dots(ctx, xy, BUCKETS[b][0], BUCKETS[b][1], BUCKETS[b][2]);
      xy.length = 0;
    });
  }
  const bucketOf = (v) => Math.min(9, (v * 10) | 0);
  // hot cells only, over whatever the background is
  function flushHeat(from) {
    const { heat, cols, cell, gx0, gy0 } = S;
    for (let k = 0; k < heat.length; k++) if (heat[k] >= from) paths[bucketOf(heat[k])].push(gx0 + (k % cols) * cell, gy0 + ((k / cols) | 0) * cell);
    flush(S.ctx);
  }

  // A subpixel screen: every grid dot is three stripes, and each stripe samples the light at its own x.
  const LEVELS = 64, STRIPE = 2.5, STRIPE_H = 7.5;                                  // css px between stripes, and their height
  const stripes = PRIM.map(() => Array.from({ length: LEVELS }, () => []));         // stripes[channel][level] = [x, y, …]
  function flushStripes(ctx) {
    stripes.forEach((byLevel, ch) => byLevel.forEach((xy, l) => {
      if (!xy.length) return;
      ctx.fillStyle = `rgba(${PRIM[ch]},${(l + 1) / LEVELS})`;
      for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - STRIPE * 0.38, xy[q + 1] - STRIPE_H / 2, STRIPE * 0.76, STRIPE_H);
      xy.length = 0;
    }));
  }
  // how strong stripe `ch` is at brightness v: 0 = off, else its level + 1. Below the first bucket a stripe fades in proportion, so a
  // dimmed resting grid stays faint.
  function stripeLevel(ch, v) {
    if (v < 0.008) return 0;
    const [c, a, s] = BUCKETS[bucketOf(v)], lv = Math.min(1, (c[ch] / 255) * a * (0.75 + s * 0.2)) * Math.min(1, v / 0.1);
    return lv > 0.008 ? ((lv * (LEVELS - 0.01)) | 0) + 1 : 0;
  }

  // ---------- the picture of the grid that is kept between frames ----------
  // shown[n] = what dot (or stripe) n looked like when it was last painted there: 0 = nothing, else its bucket or level + 1.
  let kept = null, shown = new Uint8Array(0);
  function keptGrid() {
    const n = S.cols * S.rows * (S.palette.sub ? 3 : 1);
    if (!kept || kept.base !== baseCache || shown.length !== n) {
      const [art, g] = sheet(1, 1);
      art.width = baseCache.width; art.height = baseCache.height;
      g.drawImage(baseCache, 0, 0);
      g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
      kept = { art, g, base: baseCache }; shown = new Uint8Array(n);
    }
    return kept;
  }
  // back to the bare base under one cell (cells tile the screen in whole device pixels, and no dot is wider than its cell)
  function wipeCell(g, x, y) {
    const half = S.cell / 2, x0 = Math.max(0, Math.round((x - half) * S.dpr)), y0 = Math.max(0, Math.round((y - half) * S.dpr));
    const w = Math.min(baseCache.width, Math.round((x + half) * S.dpr)) - x0, h = Math.min(baseCache.height, Math.round((y + half) * S.dpr)) - y0;
    if (w <= 0 || h <= 0) return;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(baseCache, x0, y0, w, h, x0, y0, w, h);
    g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
  }

  // Behind the game's board the grid holds still: it is painted once and stamped each frame, and only the cells the
  // comet has warmed are painted over it.
  let still = null, stilling = false;
  function stillGrid() {
    if (!still || still.base !== baseCache || still.look !== S.look) {
      const [art, g] = sheet(S.W, S.H), screen = S.ctx, warm = S.heat;
      S.ctx = g; S.heat = new Float32Array(warm.length); stilling = true;
      drawGrid();
      S.ctx = screen; S.heat = warm; stilling = false;
      still = { art, base: baseCache, look: S.look };
    }
    S.ctx.drawImage(still.art, 0, 0, S.W, S.H);
    flushHeat(BUCKET_MIN);
  }

  // ---------- one frame ----------
  function drawGrid() {
    const ctx = S.ctx;
    if (S.painter && S.painter.background) {
      S.painter.background(ctx, S.W, S.H, S.t, env());
      if (S.painter.flame !== false) flushHeat(0.25);
      return;
    }
    if (S.mode === "game" && !stilling && !holes.length && !rings.length) return stillGrid();
    breathe();
    if (holes.length || stilling) {                // discs are cut out between the base and the dots: painted straight onto the screen
      ctx.drawImage(baseCache, 0, 0, S.W, S.H);
      drawHoles(ctx);
      collect(brightness(), null);
      flushStripes(ctx); flush(ctx);
    } else {
      const { art, g } = keptGrid();
      collect(brightness(), g);
      flushStripes(g); flush(g);
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.drawImage(art, 0, 0); ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    }
    if (S.palette.lamp) drawLamp(ctx);
  }

  // Works out every dot and puts it in its batch. g = the kept picture: only dots that changed, their cells wiped first.
  function collect(at, g) {
    const { cols, rows, cell, gx0, gy0, heat } = S, sub = S.palette.sub;
    for (let j = 0, k = 0; j < rows; j++) for (let i = 0; i < cols; i++, k++) {
      const x = gx0 + i * cell, y = gy0 + j * cell;
      if (sub) { collectStripes(at, g, x, y, i, j, k); continue; }
      const v = at(x, y, i, j, k, heat[k], true);
      let now = v >= BUCKET_MIN ? bucketOf(v) + 1 : 0;
      if (now && heat[k] >= 0.9 && Math.abs(x - pend.x) < cell * 1.5 && Math.abs(y - pend.y) < cell * 3.5) now = HOTTEST + 1;
      if (g) {
        if (shown[k] === now) continue;
        if (shown[k]) wipeCell(g, x, y);
        shown[k] = now;
      }
      if (now) paths[now - 1].push(x, y);
    }
  }
  const level = [0, 0, 0];
  function collectStripes(at, g, x, y, i, j, k) {
    const { cols, cell, heat } = S;
    for (let ch = 0; ch < 3; ch++) {
      const o = ch - 1;                            // stripe offset, in thirds of a cell
      const hv = o && i + o >= 0 && i + o < cols ? heat[k] * (2 / 3) + heat[k + o] / 3 : heat[k];
      level[ch] = stripeLevel(ch, at(x + o * cell / 3, y, i, j, k, hv, !o));
    }
    if (g) {
      const n = 3 * k;
      if (shown[n] === level[0] && shown[n + 1] === level[1] && shown[n + 2] === level[2]) return;
      if (shown[n] || shown[n + 1] || shown[n + 2]) wipeCell(g, x, y);
      shown.set(level, n);
    }
    for (let ch = 0; ch < 3; ch++) if (level[ch]) stripes[ch][level[ch] - 1].push(x + (ch - 1) * STRIPE, y);
  }

  // the resting grid's slow breathing is one wave across times one wave down: worked out once per column and row
  function breathe() {
    const { cols, rows, motion } = S, t = motion ? S.t : 0;
    if (waveX.length !== cols || waveY.length !== rows) { waveX = new Float32Array(cols); waveY = new Float32Array(rows); }
    for (let i = 0; i < cols; i++) waveX[i] = motion ? 0.035 * Math.sin(i * 0.21 + t * 1.1) : 0;
    for (let j = 0; j < rows; j++) waveY[j] = Math.sin(j * 0.17 - t * 0.7);
  }

  // How bright the screen is at (x, y) this frame: heat (hv) + beam + ambient + ripples + pointer + cuts. ign: ripples may set it alight.
  function brightness() {
    const rest = S.palette.rest;
    const ambient = (i, j, k) => (0.07 + waveX[i] * waveY[j]) * light[k];
    const beamAt = torch(), live = rings.filter((r) => S.t - r.t0 < r.life), glow = S.mode !== "game" && ptr.v > 0.01 ? ptr.v : 0;
    const cut = cuts.length && !cuts[cuts.length - 1].closed ? cuts[cuts.length - 1] : null;   // the loop being cut right now
    if (!beamAt && !live.length && !glow && !cut && !holes.length) {                           // at rest: nothing but heat and breathing
      return (x, y, i, j, k, hv) => { const amb = ambient(i, j, k), v = hv + amb; return rest ? v - amb * (1 - restMap[k]) : v; };
    }
    return (x, y, i, j, k, hv, ign) => {
      const amb = ambient(i, j, k);
      let v = hv;
      if (beamAt) v += beamAt(x, y);
      v += amb;
      for (const r of live) v += rippleAt(r, x, y, k, ign);
      if (glow) { const dx = x - ptr.x, dy = y - ptr.y, d2 = dx * dx + dy * dy; if (d2 < 22500) v += glow * 0.24 * Math.exp(-d2 / 2600); }
      if (cut) v += sweptAt(cut, x, y);
      for (const h of holes) {
        const d = Math.hypot(x - h.x, y - h.y);
        if (d < h.R + 10) { if (d < h.front) v = 0; const z = (d - h.front) / 7; if (z > -1.5 && z < 1.5) v += 0.5 * h.glow * Math.exp(-z * z); }
      }
      return rest ? v - amb * (1 - restMap[k]) : v;      // only the resting part is dimmed
    };
  }
  // The beam from the pendulum's flame to the lit world (the logo's lamp only glows along): on past it, fading out softly,
  // never reaching the column of text. null while no world is lit.
  function torch() {
    const p = beam.i >= 0 && beam.v > 0.01 && S.mode !== "game" ? S.planets[beam.i] : null;
    if (!p) return null;
    const src = pend.visible ? pend : lamp, dx = p.x - src.x, dy = p.y + (p.dy || 0) - src.y, bd = Math.hypot(dx, dy) || 1, ux = dx / bd, uy = dy / bd, R = p.R * p.scale;
    const shade = beam.v > 0.05 ? spotOf(p) : null, flat = S.palette.flat, across = !tall();
    const edge = S.stage ? (across ? S.stage.x0 - 40 : S.stage.y0 - 12) : 0, soft = across ? 140 : 60;
    const reach = flat ? 0.26 : S.palette.sub ? 0.34 : 0.5;
    return (x, y) => {
      const ax = x - src.x, ay = y - src.y, al = ax * ux + ay * uy;                   // al: along the beam, pp: beside it
      if (al <= 0 || (flat && al >= bd + R)) return 0;
      const pp = ax * uy - ay * ux, wd = 12 + R * 1.75 * al / bd;                     // wide + soft = diffused
      if (pp * pp > 7 * wd * wd) return 0;
      let w = reach * Math.exp(-(pp * pp) / (wd * wd)) * (0.55 + 0.45 * Math.min(1, al / bd)) * clamp(al / 40, 0, 1);
      if (al > bd) w *= Math.exp(-(al - bd) * (al - bd) / (8 * R * R));
      w *= clamp(((across ? x : y) - edge) / soft, 0, 1);
      if (shade && w > 0.01) w *= 1 - spotNear(shade, x, y);                          // the finer dots take over round the shadow
      return beam.v * w;
    };
  }
  function rippleAt(r, x, y, k, ign) {
    const age = S.t - r.t0, z = (Math.hypot(x - r.x, y - r.y) - (age * r.speed - r.lag)) / r.width;
    if (z <= -3 || z >= 3) return 0;
    if (ign && r.ignite && age < 1.1 && z > -1 && z < 1 && Math.random() < 0.22) S.heat[k] = Math.max(S.heat[k], 0.75 * (1 - age / 1.1) * Math.max(S.fire, 0.6));
    return r.amp * Math.exp(-z * z) * (1 - age / r.life);
  }
  // dots the bob has already swept light up: this is the disc that will come loose
  function sweptAt(c, x, y) {
    const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy);
    if (d >= c.R) return 0;
    let da = (Math.atan2(dx, dy) - c.a0) % TAU; if (da < 0) da += TAU;
    return da <= c.a1 - c.a0 ? cutGlow(d / c.R) : 0;
  }
  // where a disc came out, the grid refills from the edge inward; a dark disc hides the dim base dots meanwhile
  function drawHoles(ctx) {
    for (let k = holes.length - 1; k >= 0; k--) {
      const h = holes[k], q = (S.t - h.t0) / h.dur;
      if (q >= 1) { holes.splice(k, 1); continue; }
      h.front = h.R * (1 - q * q); h.glow = 1 - q;
      ctx.fillStyle = S.palette.void; ctx.beginPath(); ctx.arc(h.x, h.y, h.front, 0, TAU); ctx.fill();
    }
  }
  // soft lamp glow (the dot of the i is the light source)
  function drawLamp(ctx) {
    const R = 340, g = ctx.createRadialGradient(lamp.x, lamp.y, 0, lamp.x, lamp.y, R);
    g.addColorStop(0, rgba(RGB.glow, (0.08 + 0.08 * beam.v) * S.palette.lamp)); g.addColorStop(1, rgba(RGB.cyan, 0));
    ctx.fillStyle = g; ctx.fillRect(Math.max(0, lamp.x - R), Math.max(0, lamp.y - R), 2 * R, 2 * R);
  }

  NK.skyParts.grid = { cutGlow, drawGrid, buildLight, buildBase };
})();
