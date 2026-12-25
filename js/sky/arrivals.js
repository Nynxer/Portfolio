/* SKY, arrivals — the three ways the worlds arrive in the intro. "carve" (the default): the bob cuts each world out of the dot
   grid and it winds out to its place. "classic": a ring at the bob that wanders out. "rise": they float up (a look's choice).
   Each plan is { order, tick(ms) }; flyOn(p, dt) moves a world that is still on its way.
   Uses core, stage, fire, grid. Offers planArrival(), flyOn(). */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const { clamp, cuts, D, easeIO, easeOut, holes, lerp, pend, pivot, RGB, TAU } = NK.skyParts.core;
  const { mobile, orbiting, RING, tall } = NK.skyParts.stage;
  const { addHeat, ring, spark } = NK.skyParts.fire;
  const { cutGlow } = NK.skyParts.grid;

  // The intro is a queue of beats with one voice at a time: while there are words to read everything else holds still,
  // and when there is nothing to read the motion may run fast. A beat starts only when the one before it has finished,
  // on a clock that advances with the frames, so a slow device or a hidden tab never piles them on top of each other.
  const NAME_GAP = 350;                       // ms between two names

  // ----- carve intro -----
  // One segment per world: reel the string to that loop's radius (the wind-up), then one full loop around the colon.
  // Each loop is quicker than the one before: nothing to read here.
  function planCarve() {
    const A = 0.34;
    let order = S.planets.map((p, i) => i), radii;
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
          if (!s.flared) { s.flared = true; addHeat(pend.x, pend.y, 0.9 * Math.max(S.fire, 0.6), 1); }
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
    if (s.cut) { s.cut.a1 = s.cut.a0 + TAU; s.cut.closed = S.t; }
    birthCarve(S.planets[s.pi], R);
  }
  // The disc inside the loop comes loose: it is the grid's own dots (the "slab"), and it leaves a hole behind.
  function birthCarve(p, R) {
    const slab = [];
    const i0 = Math.floor((pivot.x - R - S.gx0) / S.cell), i1 = Math.ceil((pivot.x + R - S.gx0) / S.cell);
    const j0 = Math.floor((pivot.y - R - S.gy0) / S.cell), j1 = Math.ceil((pivot.y + R - S.gy0) / S.cell);
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = S.gx0 + i * S.cell - pivot.x, dy = S.gy0 + j * S.cell - pivot.y, d = Math.hypot(dx, dy);
      if (d < R) slab.push(dx / R, dy / R, cutGlow(d / R));
    }
    p.born = true; p.bornAt = S.t; p.el.classList.add("born", "forming");
    p.x = pivot.x; p.y = pivot.y; p.scale = R / p.R; p.form = 0; p.hot = 0; p.thr = 0;
    p.fly = { carve: true, phase: orbiting() ? "spiral" : "fall", t0: S.t, t1: 0, vx: 0, vy: 0, R0: R, slab };
    if (orbiting()) p.hot = 1;
    holes.push({ x: pivot.x, y: pivot.y, R, t0: S.t, dur: 0.6 });
    ring(pivot.x, pivot.y, 520, 10, 0.24, 0.7);
    spark(pivot.x, pivot.y + R, 12, 130, RGB.ember);
  }
  // Fall under gravity, then one spring pulls the disc to its slot: it keeps the speed of the fall, overshoots once, settles.
  function flyCarve(p, dt) {
    const f = p.fly;
    let R = f.R0;
    if (f.phase === "spiral") {
      // Wide screens: the disc keeps the spin of the cut. It winds outward round the hub the way the bob was turning,
      // overshoots its orbit once and settles into it, already moving. No falling.
      const el = S.t - f.t0, w = 5.0, zt = 0.5, wd = w * Math.sqrt(1 - zt * zt);
      const k = 1 - Math.exp(-zt * w * el) * (Math.cos(wd * el) + (zt * w / wd) * Math.sin(wd * el));
      const lag = 2.6 * Math.exp(-el / 0.42), c = Math.cos(lag), sn = Math.sin(lag), dx = p.sx - pivot.x, dy = p.sy - pivot.y;
      p.x = pivot.x + (dx * c - dy * sn) * k; p.y = pivot.y + (dx * sn + dy * c) * k;
      p.form = easeOut(clamp(el / 0.5, 0, 1));
      R = lerp(f.R0, p.sR, easeOut(clamp(el / 0.95, 0, 1)));
      if (el > 1.9) { p.fly = null; p.x = p.sx; p.y = p.sy; p.R = p.sR; p.scale = 1; p.form = 1; return; }
    } else if (f.phase === "fall") {
      f.vy += 2300 * dt; p.y += f.vy * dt;
      if (S.t - f.t0 >= 0.24) { f.phase = "sling"; f.t1 = S.t; p.hot = 1; spark(pivot.x, pivot.y, 5, 90, RGB.ember, true); }   // the thread goes taut
    } else {
      const w = 5.6, z = 0.62, n = 3, h = dt / n;
      for (let s = 0; s < n; s++) {
        f.vx += (w * w * (p.sx - p.x) - 2 * z * w * f.vx) * h; f.vy += (w * w * (p.sy - p.y) - 2 * z * w * f.vy) * h;
        p.x += f.vx * h; p.y += f.vy * h;
      }
      const el = S.t - f.t1;
      p.form = easeOut(clamp(el / 0.5, 0, 1));                       // grid dots cross-fade into the planet's own
      R = lerp(f.R0, p.R, easeOut(clamp(el / 0.95, 0, 1)));
      if ((Math.hypot(p.sx - p.x, p.sy - p.y) < 0.7 && Math.hypot(f.vx, f.vy) < 10) || el > 2.4) { p.fly = null; p.x = p.sx; p.y = p.sy; p.scale = 1; p.form = 1; return; }
    }
    p.scale = R / p.R;
  }

  // a world still on its way in: one step
  function flyOn(p, dt) {
    if (p.fly.carve) flyCarve(p, dt);
    else if (p.fly.rise) flyRise(p);
    else flyClassic(p);
  }

  // ----- classic intro (backup) -----
  // A world is born as a dotted ring at the bob, wanders out and settles into its slot.
  const FORM = 2.1;
  function birth(p) {
    p.born = true; p.bornAt = S.t; p.el.classList.add("born");
    p.fly = { x0: pend.x, y0: pend.y, t0: S.t, dur: FORM };
    p.trail = [];
    p.x = pend.x; p.y = pend.y; p.scale = 1; p.form = 0;
    spark(pend.x, pend.y, 18, 140, RGB.ember);
  }
  function planClassic() {
    const durs = S.planets.map((p, i) => Math.max(320, 600 - 70 * i));
    const tick = (e) => {
      let li = 0, u = e;
      while (li < durs.length && u >= durs[li]) u -= durs[li++];
      for (let j = 0; j < li; j++) if (!S.planets[j].born) birth(S.planets[j]);
      if (li >= durs.length) { letGo(); return; }
      const spin = durs[li] - 90, th = u < spin ? TAU * easeIO(u / spin) : 0.1 * Math.exp(-(u - spin) / 200) * Math.sin((u - spin) / 100);
      pend.th = u < spin ? th : 0; pend.spinning = u < spin;
      pend.x = pivot.x + Math.sin(th) * pend.L; pend.y = pivot.y + Math.cos(th) * pend.L;
      if (!S.planets[li].born && u >= spin) birth(S.planets[li]);
    };
    return { order: S.planets.map((p, i) => i), tick };
  }
  function flyClassic(p) {
    const el = S.t - p.fly.t0, q = clamp(el / p.fly.dur, 0, 1), e = easeIO(q), mo = easeIO(Math.min(1, el / 0.7));
    const A = Math.min(230, S.W * 0.16), ph = p.i * 1.9 + el * 1.15, amp = A * Math.sin(Math.PI * q) * (1 - 0.35 * q);
    p.x = p.fly.x0 + (p.sx - p.fly.x0) * e + (0.5 + 0.5 * Math.cos(ph)) * amp * 1.1;
    p.y = p.fly.y0 + (p.sy - p.fly.y0) * e + Math.sin(ph * 1.3 + p.i) * amp * 0.75;
    const ringR = Math.min(pend.L, 110);
    p.scale = (ringR + (p.R - ringR) * mo) / p.R; p.form = mo; p.flyQ = q;
    p.trail.push(p.x, p.y); if (p.trail.length > 56) p.trail.splice(0, 2);
    if (q >= 1) { p.fly = null; p.scale = 1; p.form = 1; p.trail = []; }
  }
  // A look with `rise` (the sky lanterns) has no dot grid to cut: its worlds float up into place one by one.
  function planRise() {
    const order = S.planets.map((p, i) => i);
    if (!tall()) order.sort((a, b) => RING[b % RING.length][2] - RING[a % RING.length][2]);
    const tick = (e) => {
      letGo();
      order.forEach((i, k) => {
        const p = S.planets[i];
        if (p.born || e < k * NAME_GAP) return;
        p.born = true; p.bornAt = S.t; p.el.classList.add("born", "forming");
        p.fly = { rise: true, t0: S.t, dur: 1.1 }; p.x = p.sx; p.y = p.sy + riseFrom(); p.R = p.sR; p.scale = 1; p.form = 0;
      });
    };
    return { order, tick, after: 0.6 };
  }

  const planArrival = () => (S.painter && S.painter.rise ? planRise() : S.introStyle === "carve" ? planCarve() : planClassic());
  const riseFrom = () => (mobile() ? 50 : 130);   // px below its place
  function flyRise(p) {
    const q = clamp((S.t - p.fly.t0) / p.fly.dur, 0, 1);
    p.x = p.sx; p.y = p.sy + riseFrom() * (1 - easeOut(q)); p.R = p.sR; p.form = easeOut(q); p.scale = 1;
    if (q >= 1) { p.fly = null; p.y = p.sy; p.form = 1; }
  }

  NK.skyParts.arrivals = { NAME_GAP, planArrival, flyOn };
})();
