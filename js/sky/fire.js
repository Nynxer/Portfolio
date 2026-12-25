/* SKY, fire — everything that burns for a moment. Heat that rises and cools: the pendulum's flame on a fine grid of its own, and
   sparks of heat left on the background grid, which grid.js shows. Ripples, flying embers, a world bursting and growing back, and the
   dart of fire that runs to a clicked world.
   Uses core, stage. Offers addHeat(), stepHeat(dt), drawFlame(), douse(), ring(), spark(), burst(i), ignite(i), regrow(i), … */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const { clamp, dots, kick, lerp, orbit, pend, PRIM, RGB, rgba, rings, sparks, TAU } = NK.skyParts.core;
  const { mobile } = NK.skyParts.stage;

  // ---------- effects ----------
  function addHeat(x, y, amt, rad) {
    const ci = Math.round((x - S.gx0) / S.cell), cj = Math.round((y - S.gy0) / S.cell), r = rad || 1;
    for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (i < 1 || j < 1 || i >= S.cols - 1 || j >= S.rows - 1) continue;
      const k = j * S.cols + i;
      S.heat[k] = Math.min(1.2, S.heat[k] + amt * (1 - (Math.abs(i - ci) + Math.abs(j - cj)) / (2 * r + 1)));
    }
    S.heatAny = true;
  }
  function ring(x, y, speed, width, amp, life, ignite, lag) {
    const b = S.mode === "intro" && S.intro && S.intro.box;
    if (b) {
      const room = Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) - 2 * width;
      if (room < 16) return;
      life = Math.min(life, (room + (lag || 0)) / speed);
    }
    rings.push({ x, y, t0: S.t, speed, width, amp, life, ignite: !!ignite, lag: lag || 0 }); kick();
  }
  function spark(x, y, n, spd, col, flint) {
    const b = S.mode === "intro" && S.intro && S.intro.box;       // nor do embers fly into it
    if (b) spd = Math.min(spd, Math.hypot(Math.max(b.l - x, 0, x - b.r), Math.max(b.t - y, 0, y - b.b)) * 0.8);
    for (let k = 0; k < n; k++) {
      const a = flint ? -Math.PI / 2 + (Math.random() - 0.5) * 2.6 : Math.random() * TAU, v = spd * (0.4 + Math.random() * 0.9);
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: flint ? 0.3 + Math.random() * 0.3 : 0.8, flint: !!flint, col: col || RGB.ember });
    }
    if (sparks.length > 400) sparks.splice(0, sparks.length - 400);
    kick();
  }
  function burst(i) {
    const p = S.planets[i];
    if (!p || p.gone) return;
    p.gone = true; p.el.classList.add("gone");
    p.burst = { t0: S.t, x: p.x, y: p.y + (p.dy || 0), R: p.R * p.scale };
    kick();
  }
  // Clicking a world: an ember runs from the flame to it, then it bursts. Quick, so navigation never waits on it.
  const darts = [];
  function ignite(i) {
    const p = S.planets[i];
    if (!p || p.gone) return;
    // Keep the orbit still from the click until the world has burst (after that it stays still because a world is open).
    orbit.hold = S.t + 0.6;
    if (!pend.visible || S.mode !== "idle" || matchMedia("(prefers-reduced-motion: reduce)").matches) return burst(i);
    darts.push({ i, t0: S.t, dur: 0.2 }); kick();
  }
  function drawDarts() {
    for (const d of darts) {
      const p = S.planets[d.i], q = clamp((S.t - d.t0) / d.dur, 0, 1), e = q * q;
      const tx = p.x, ty = p.y + (p.dy || 0);
      for (let k = 0; k < 6; k++) {
        const u = Math.max(0, e - k * 0.045), x = lerp(pend.x, tx, u), y = lerp(pend.y, ty, u), s = 4.2 - k * 0.5;
        S.ctx.fillStyle = k === 0 ? rgba(RGB.ember, 1) : rgba(RGB.orange, 0.8 - k * 0.12);
        S.ctx.fillRect(x - s / 2, y - s / 2, s, s);
        if (k === 0) addHeat(x, y, 0.5 * Math.max(S.fire, 0.5), 0);
      }
    }
  }
  const BURST_S = 0.9;                            // a burst lasts this long, seconds
  function warmBursts() {
    for (const p of S.planets) if (p.burst) {
      const u = (S.t - p.burst.t0) / BURST_S; if (u >= 1) continue;
      for (let q = 0; q < p.dots.length; q += 28) { const [x, y] = burstPt(p, q, u); addHeat(x, y, 0.6 * Math.max(S.fire, 0.6) * (1 - u), 0); }
    }
  }
  // where loose dot q of world p is, u (0..1) into its burst
  function burstPt(p, q, u) {
    const b = p.burst, d = p.dots, eo = 1 - Math.pow(1 - u, 3), ph = d[q + 3];
    const sp = 1 + 2.4 * eo * (0.6 + 0.4 * Math.sin(ph * 3));
    return [b.x + d[q] * b.R * sp + Math.sin(ph + u * 4) * 10 * u, b.y + d[q + 1] * b.R * sp - 80 * u * u];
  }
  function regrow(i) {
    const list = i == null ? S.planets : [S.planets[i]];
    list.forEach((p) => { if (p && p.gone) { p.gone = false; p.burst = null; p.el.classList.remove("gone"); p.scale = 0.4; } });
    kick();
  }

  // ---------- the flame ----------
  // The rule from mockup 2a (each cell takes the heat of the cell below, nudged -1/0/+1 columns and cooled by a random
  // amount), on a grid twice as fine as the background's, in a small window that travels with the bob.
  const FW = 26, FH = 34, FB = FH - 4;          // the bob sits in column FW/2 of row FB
  let fine = new Float32Array(FW * FH), spare = new Float32Array(FW * FH), fineAt = null, still = false;
  const flameOn = () => pend.visible && !pend.leaping && S.mode !== "game" && S.fire > 0 && !(S.painter && S.painter.flame === false);
  const douse = () => { fine.fill(0); still = false; };
  const bobCell = () => [Math.round((pend.x - S.gx0) / (S.cell / 2)), Math.round((pend.y - S.gy0) / (S.cell / 2))];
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
    const cool = S.palette.cool * (mobile() ? 1.8 : 1) * (S.mode === "intro" && !pend.scripted ? 1.7 : 1);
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
    const ctx = S.ctx;
    if (!flameOn()) return;
    if (!S.motion) {                              // paused: one still flame, the same every time
      if (!still) { let n = 7; fine.fill(0); fineAt = null; for (let k = 0; k < 40; k++) fineStep(() => (n = (n * 16807) % 2147483647) / 2147483647); still = true; }
      fineAt = bobCell();
    } else still = false;
    if (!fineAt) return;
    const c = S.cell / 2;
    for (let j = 0; j < FH; j++) for (let i = 0; i < FW; i++) {
      const v = fine[j * FW + i]; if (v < 0.16) continue;
      const x = S.gx0 + (fineAt[0] + i - FW / 2) * c, y = S.gy0 + (fineAt[1] + j - FB) * c, dy = y - pend.y;
      if (dy > 7 || Math.hypot(x - pend.x, dy * (dy < 0 ? 0.55 : 1)) < 9.5) continue;       // the bob itself stays clear
      let k = 0; while (v < FLAME[k][0]) k++;
      flames[k].push(x, y);
    }
    flames.forEach((xy, k) => {
      if (!xy.length) return;
      const [, col, a, s, w] = FLAME[k];
      if (S.palette.sub) {
        const sw = c / 3;
        if (k < 3) {                              // red and green stripes alone read red: an orange bed under them
          ctx.fillStyle = rgba(RGB.orange, 0.5);
          for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] - c * 0.42, xy[q + 1] - c * 0.41, c * 0.86, c * 0.82);
        }
        for (let ch = 0; ch < 3; ch++) if (w[ch] > 0.03) { ctx.fillStyle = `rgba(${PRIM[ch]},${w[ch]})`; for (let q = 0; q < xy.length; q += 2) ctx.fillRect(xy[q] + (ch - 1.42) * sw, xy[q + 1] - c * 0.41, sw * 0.86, c * 0.82); }
      } else dots(ctx, xy, col, S.palette.flat ? (k < 2 ? 1 : k < 4 ? 0.5 : 0.2) : a, s);      // paper: ink, then two greys
      xy.length = 0;
    });
  }

  // Sparks of heat left on the background grid (bursts, ripples, a yanked bob) rise by the same rule.
  // feed() lets a bursting world add its own heat first (effects.js).
  function stepHeat(dt, feed) {
    fireAcc += dt;
    if (fireAcc < 1 / 30) return;
    fireAcc = 0;
    if (S.motion && flameOn()) fineStep(Math.random);
    feed();
    if (!S.heatAny) return;
    let any = 0;
    const cool = (mobile() ? 0.34 : 0.13) * S.palette.cool;           // flame height: stays below the text
    for (let j = 0; j < S.rows - 1; j++) for (let i = 0; i < S.cols; i++) {
      const r = Math.random(), h = S.heat[(j + 1) * S.cols + i];
      const x = clamp(i - ((r * 3) | 0) + 1, 0, S.cols - 1);
      const v = Math.max(0, h - r * cool);
      S.heat[j * S.cols + x] = v; any += v;
    }
    for (let i = 0; i < S.cols; i++) S.heat[(S.rows - 1) * S.cols + i] *= 0.5;
    S.heatAny = any > 0.01;
  }
  let fireAcc = 0;

  function drawSparks(dt) {
    const ctx = S.ctx;
    if (!sparks.length) return;
    for (let k = sparks.length - 1; k >= 0; k--) {
      const s = sparks[k];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.flint ? 520 : 120) * dt; s.life -= dt * (s.flint ? 1.6 : 1.4);
      if (s.life <= 0) { sparks.splice(k, 1); continue; }
      const l = s.life;
      if (s.flint) {
        const [a, b] = S.palette.flint;
        ctx.strokeStyle = rgba([0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * l | 0), Math.min(1, l * 2)); ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * 0.025, s.y - s.vy * 0.025); ctx.stroke();
      } else { const [a, b] = S.palette.spark; ctx.fillStyle = rgba([0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * l | 0), l); ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3); }
    }
  }

  NK.skyParts.fire = {
    BURST_S, burstPt, addHeat, ring, spark, drawFlame, douse, darts, flameOn, burst, warmBursts, stepHeat, drawDarts,
    drawSparks, ignite, regrow
  };
})();
