/* SKY, pendulum — the threads and what hangs on them. Dotted lines: colon to hub, hub to each world, the arcs the intro cuts. The
   pendulum: a point on an elastic string that swings, loops, can be dragged, and snaps when shaken or yanked. That is how Orbit
   Sling is found (the "snap" event).
   Uses core, fire, worlds. Offers drawFuse(), drawCuts(), drawWeb(), bindBob(), pendStep(dt), drawPendulum(), … */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const {
    anchor, bobEl, clamp, cuts, emit, fuse, ga, kick, lerp, pend, pivot, RGB, rgba, TAU, uni, web
  } = NK.skyParts.core;
  const { addHeat, drawFlame, ring, spark } = NK.skyParts.fire;
  const { env } = NK.skyParts.worlds;

  // ---------- pendulum (2-D point on an elastic string: swings, loops, snaps) ----------
  function pendStep(dt) {
    if (pend.scripted || pend.grabbed) return;
    const g = pend.L * 8.2;                       // ≈2.2 s period
    const n = S.palette.fps ? 10 : 4, h = dt / n;
    const to = S.planets[S.aimAt];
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
      const E0 = S.motion && S.mode !== "game" ? 8.2 * (1 - Math.cos(0.2)) : 0;
      const c = clamp(0.9 * (E - E0) / Math.max(E0, 0.02), -0.25, 1.4);
      ax -= -uy * vt * c; ay -= ux * vt * c;
      pend.vx += ax * h; pend.vy += ay * h;
      pend.x += pend.vx * h; pend.y += pend.vy * h;
    }
    const sp = Math.hypot(pend.vx, pend.vy);
    if (sp > 520 && S.fire > 0) addHeat(pend.x, pend.y, Math.min(0.35, sp / 5000) * S.fire, 0);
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
    if (S.mode !== "idle") return;
    pend.charge = 0; pend.grabbed = false; pend.snapped = true;
    uni.classList.remove("grabbing");
    spark(pend.x, pend.y, 30, 220, RGB.orange);
    ring(pend.x, pend.y, 420, 16, 0.5, 0.9);
    emit("snap", how);
  }

  function bindBob() {
    let lastX = 0, lastY = 0, lastT = 0;
    bobEl.addEventListener("pointerdown", (e) => {
      if (S.mode !== "idle") return;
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
      if (sp > 700) addHeat(x, y, Math.min(0.4, sp / 4000) * Math.max(S.fire, 0.4), 0);
      kick();
    });
    const up = () => { if (!pend.grabbed) return; pend.grabbed = false; uni.classList.remove("grabbing"); pend.charge = 0; emit("grab", false); kick(); };
    bobEl.addEventListener("pointerup", up);
    bobEl.addEventListener("pointercancel", up);
    bobEl.addEventListener("lostpointercapture", up);
    bobEl.addEventListener("keydown", (e) => {
      if (S.mode !== "idle") return;
      const dir = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
      if (dir) {
        e.preventDefault();
        pend.vx += dir * pend.L * 2.6;
        feedShake(dir * 40);
        kick();
      }
    });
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
      S.ctx.fillStyle = head > 0.05 ? rgba(RGB.ember, fuse.a * (0.5 + 0.5 * head)) : rgba(live ? RGB.cyan : RGB.deep, fuse.a * (live ? 0.55 : 0.34));
      const s = 1.4 + head * 1.4; S.ctx.fillRect(x - s / 2, y - s / 2, s, s);
    }
  }

  function dottedLine(x0, y0, x1, y1, gap, col, a, s) {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, (L / gap) | 0);
    S.ctx.fillStyle = rgba(col, a);
    for (let k = 0; k <= n; k++) { const q = k / n; S.ctx.fillRect(lerp(x0, x1, q) - s / 2, lerp(y0, y1, q) - s / 2, s, s); }
  }

  // Cut lines: the arc the bob has burned so far; once closed, the ring lingers and fades (concentric with the next ones).
  function drawCuts() {
    for (let k = cuts.length - 1; k >= 0; k--) {
      const c = cuts[k], age = c.closed ? S.t - c.closed : 0, life = 2.4;
      if (age > life) { cuts.splice(k, 1); continue; }
      const span = Math.min(TAU, c.a1 - c.a0), n = Math.max(2, Math.floor(span * c.R / 6));
      const all = c.closed ? 1 - age / life : 1, flash = c.closed ? Math.max(0, 1 - age / 0.3) : 0;
      for (let j = 0; j <= n; j++) {
        const q = j / n, a = c.a1 - span * (1 - q), x = c.x + c.R * Math.sin(a), y = c.y + c.R * Math.cos(a);
        const head = c.closed ? flash : Math.max(0, (q - 0.82) / 0.18);          // white-hot at the bob, and all round as it closes
        S.ctx.fillStyle = head > 0.05 ? rgba([0, 1, 2].map((n) => RGB.cyan[n] + (RGB.ice[n] - RGB.cyan[n]) * head | 0), all * (c.closed ? 0.8 : 0.3 + 0.7 * q)) : rgba(RGB.cyan, all * (c.closed ? 0.8 : 0.3 + 0.7 * q));
        const s = 2.6 + head * 1.2; S.ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }
  // The web: a dotted thread from the colon to each world. Bright while it slings a world out, faint at rest.
  function drawWeb() {
    if (S.painter && S.painter.threads === false) return;
    const pu = S.t - web.pulse, qp = pu >= 0 && pu < 0.6 ? pu / 0.6 : -1;
    for (const p of S.planets) {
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
        S.ctx.fillStyle = wt > 0.05 ? rgba(RGB.ice, Math.min(1, a + wt * 0.8 * a0)) : rgba(lit > 0.3 || flying ? RGB.cyan : RGB.deep, a);
        const s = 1.4 + wt * 1.2; S.ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
  }

  // Classic backup: a dotted chain from world to world.
  function drawConstellation() {
    const ps = S.planets.filter((p) => p.born && !p.fly && !p.gone && p.scale > 0.9);
    for (let k = 0; k < ps.length - 1; k++) {
      const a = ps[k], b = ps[k + 1];
      const dx = b.x - a.x, dy = (b.y + (b.dy || 0)) - (a.y + (a.dy || 0)), L = Math.hypot(dx, dy) || 1;
      const ux = dx / L, uy = dy / L;
      dottedLine(a.x + ux * (a.R + 8), a.y + (a.dy || 0) + uy * (a.R + 8), b.x - ux * (b.R + 8), b.y + (b.dy || 0) - uy * (b.R + 8), 9, RGB.deep, 0.35, 1.4);
    }
  }

  function drawPendulum() {
    const ctx = S.ctx;
    if (!pend.visible || S.mode === "game") return;
    if (pend.spinning && pend.th > 0) {
      const n = Math.max(2, Math.floor(pend.th * pend.L / 9));
      ctx.fillStyle = rgba(RGB.cyan, 1);
      for (let j = 0; j <= n; j++) { const a = pend.th * j / n; ctx.globalAlpha = ga(0.3 + 0.7 * j / n); ctx.fillRect(pivot.x + pend.L * Math.sin(a) - 1.5, pivot.y + pend.L * Math.cos(a) - 1.5, 3, 3); }
      ctx.globalAlpha = 1;
    }
    if (!pend.leaping && !(S.painter && S.painter.string === false)) {
      dottedLine(pivot.x, pivot.y, pend.x, pend.y, 9, RGB.orange, 0.55, 2);
      ctx.fillStyle = rgba(RGB.spice, 1); ctx.shadowColor = rgba(RGB.spice, 1); ctx.shadowBlur = 8 * S.palette.blur;
      ctx.beginPath(); ctx.arc(pivot.x, pivot.y, 2.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;   // the hub pin: the same accent as the colon it came from
    }
    const ch = pend.charge, r = 4.2 + ch * 3;
    if (S.palette.trail) drawAfterglow(r);
    drawFlame();
    if (S.painter && S.painter.bob) return S.painter.bob(ctx, pend.x, pend.y, S.t, env());
    // bob: a small dot cluster + faint halo
    ctx.fillStyle = rgba(RGB.orange, 0.14 + ch * 0.2);
    ctx.beginPath(); ctx.arc(pend.x, pend.y, r + 7 + ch * 8, 0, TAU); ctx.fill();
    const k = pend.leaping ? clamp(fuse.q * 1.4, 0, 1) : 1;                    // on its way from the colon it turns from the accent to orange
    const bc = `rgb(${[0, 1, 2].map((n) => RGB.spice[n] + (RGB.orange[n] - RGB.spice[n]) * k | 0)})`;
    ctx.fillStyle = bc; ctx.shadowColor = bc; ctx.shadowBlur = 16 * S.palette.blur;
    ctx.beginPath(); ctx.arc(pend.x, pend.y, r + 0.8, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
  }

  // slow phosphor: where the bob has just been keeps glowing for a moment
  const glowTrail = [];
  function drawAfterglow(r) {
    const ctx = S.ctx;
    if (S.motion) glowTrail.push(pend.x, pend.y, S.t);
    while (glowTrail.length && (S.t - glowTrail[2] > S.palette.trail || glowTrail.length > 600)) glowTrail.splice(0, 3);
    for (let q = 0; q < glowTrail.length - 3; q += 3) {
      const k = 1 - (S.t - glowTrail[q + 2]) / S.palette.trail;
      ctx.fillStyle = rgba(RGB.orange, 0.16 * k * k);
      ctx.beginPath(); ctx.arc(glowTrail[q], glowTrail[q + 1], r * (0.45 + 0.55 * k), 0, TAU); ctx.fill();
    }
  }

  NK.skyParts.pendulum = {
    fusePt, pendStep, drawFuse, drawCuts, drawWeb, drawConstellation, drawPendulum, glowTrail, bindBob
  };
})();
