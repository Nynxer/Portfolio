/* SKY — the canvas as the rest of the site knows it: NK.sky. One frame at a time it moves everything a little, then paints it from
   back to front: full rate while something is on its way somewhere, 30 a second when idle, none when motion is paused and settled
   or the tab is hidden. It also lays everything out after a resize, takes on a new look, and listens to the window and the pointer.
   Uses every part before it (they are listed in core.js). Offers NK.sky. */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const {
    accentRGB, anchor, BASE, beam, bobEl, cuts, cv, D, dots, fuse, holes, kick, lerp, on, orbit, pend, pivot, ptr,
    reduced, RGB, rgba, rings, sparks, uni, web
  } = NK.skyParts.core;
  const { fitUniverse, low, measure, mobile, orbiting, orbitPos, slotFor, tall } = NK.skyParts.stage;
  const {
    addHeat, burst, BURST_S, darts, douse, drawDarts, drawSparks, flameOn, ignite, regrow, ring, spark, stepHeat,
    warmBursts
  } = NK.skyParts.fire;
  const {
    buildPlanets, dimWant, drawMarks, drawPlanet, markWant, paintWorld, planetDots, setHover, specimens, target
  } = NK.skyParts.worlds;
  const { drawShadows } = NK.skyParts.shadow;
  const { buildBase, buildLight, drawGrid } = NK.skyParts.grid;
  const {
    bindBob, drawConstellation, drawCuts, drawFuse, drawPendulum, drawWeb, glowTrail, pendStep
  } = NK.skyParts.pendulum;
  const { flyOn } = NK.skyParts.arrivals;
  const { finishIntro, hurry, introTick, readMs, startIntro } = NK.skyParts.intro;

  let lastDraw = 0;

  function layout() {
    S.vh = window.innerHeight;
    let r = uni.getBoundingClientRect();
    if (!r.width || !r.height) return;              // hidden (printing): keep the last size, a canvas of nothing can't be drawn
    S.W = Math.round(r.width); S.H = Math.round(r.height);
    fitUniverse();
    r = uni.getBoundingClientRect(); S.H = Math.round(r.height);
    S.dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(S.W * S.dpr); cv.height = Math.round(S.H * S.dpr);
    S.cell = mobile() ? 11 : low ? 12 : 10;
    S.cols = Math.ceil(S.W / S.cell) + 1; S.rows = Math.ceil(S.H / S.cell) + 1;
    S.gx0 = ((S.W % S.cell) / 2) | 0; S.gy0 = ((S.H % S.cell) / 2) | 0;
    S.heat = new Float32Array(S.cols * S.rows);
    measure();
    buildLight();
    S.planets.forEach((p, i) => {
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

  // ---------- main loop ----------
  // Anything still on its way to where it should be? Then frames come at the full rate; otherwise 30 a second, or none.
  const off = (v, goal, by = 0.01) => Math.abs((v || 0) - goal) > by;
  const settling = (p) => p.fly || p.burst || p.tx != null || p.hot > 0.01 || (p.born && !p.gone && p.scale < 0.999) || (p.gone && p.scale > 0.01) ||
    off(p.lit, target(p)) || off(p.dim, dimWant(p)) || off(p.mk, markWant(p)) || off(p.thr, p.thrT || 0);
  function busy() {
    return S.mode === "intro" || S.mode === "game" || S.aimAt >= 0 || pend.grabbed || (S.motion && flameOn()) || S.heatAny ||
      sparks.length > 0 || cuts.length > 0 || holes.length > 0 || darts.length > 0 || rings.some((r) => S.t - r.t0 < r.life) || S.t - web.pulse < 0.7 ||
      S.planets.some(settling) || (!pend.scripted && Math.hypot(pend.vx, pend.vy) > 3) ||
      off(beam.v, S.hover >= 0 || S.pinned >= 0 ? 1 : 0) || off(orbit.v, orbitGoal(), 0.02) || off(fuse.a, fuse.t || 0) ||
      off(ptr.v, ptr.on ? 1 : 0) || (ptr.on && performance.now() - ptr.last < 400);          // full frame rate while the mouse moves
  }
  // The orbit turns (1) or holds still (0): while you aim at a world, while one is open (burst and not yet regrown),
  // during the game, and when motion is paused.
  const orbitGoal = () => (orbiting() && S.stage && S.motion && (S.mode === "idle" || S.mode === "intro") && S.hover < 0 && S.pinned < 0 && !S.marks &&
    !pend.grabbed && S.t >= orbit.hold && !S.planets.some((p) => p.gone) ? 1 : 0);
  let lampLit = false;
  const logoEl = document.querySelector(".logo");
  function frame(now) {
    S.inFrame = true;
    try { frameBody(now); } finally { S.inFrame = false; }
  }
  function frameBody(now) {
    S.raf = 0;
    if (S.hidden) return;
    const hot = busy();
    if (!S.motion && !hot) return draw(0);   // paused & settled → stop
    // idle ambient: 30fps is plenty
    if (!hot && now - lastDraw < 31) { S.raf = requestAnimationFrame(frame); return; }
    if (S.palette.fps && S.mode !== "game" && !pend.grabbed && now - lastDraw < 1000 / S.palette.fps - 2) { S.raf = requestAnimationFrame(frame); return; }   // e-paper's calm rate
    const playing = S.mode === "intro" && S.intro;
    const since = (now - (lastDraw || now)) / 1000; lastDraw = now;
    const real = Math.min(S.palette.fps || playing ? 0.1 : 0.05, since);
    const fdt = real * (playing ? S.intro.rate : 1);
    if (S.motion || hot) S.t += fdt;
    if (playing) introTick(Math.min(0.25, since) * S.intro.rate * 1000);      // keeps time on a slow device; one beat a frame at most
    update(fdt);
    draw(fdt);
    S.raf = requestAnimationFrame(frame);
  }

  function update(dt) {
    if (S.mode === "game" && NK.game) NK.game.tick(dt);       // before the worlds move: the game places them
    pendStep(dt);
    stepHeat(dt, warmBursts);
    moveLights(dt);
    moveOrbit(dt);
    for (let k = darts.length - 1; k >= 0; k--) if (S.t - darts[k].t0 >= darts[k].dur) { burst(darts[k].i); darts.splice(k, 1); }
    fuse.t = S.mode !== "game" && pend.visible && anchor.y > 70 && anchor.y < S.H ? 1 : 0;      // hidden once the colon has scrolled away
    fuse.a += (fuse.t - fuse.a) * Math.min(1, dt * 6);
    for (let k = rings.length - 1; k >= 0; k--) if (S.t - rings[k].t0 > rings[k].life) rings.splice(k, 1);
    for (const p of S.planets) { easeWorld(p, dt); moveWorld(p, dt); }
  }
  // the torch, the lamp in the logo and the glow under the pointer
  function moveLights(dt) {
    const want = S.hover >= 0 ? S.hover : S.pinned;
    if (want >= 0) beam.i = want;
    const lit = want >= 0 && S.mode !== "game";              // the i's dot lights up only while a world is lit
    if (lit !== lampLit && logoEl) { lampLit = lit; logoEl.classList.toggle("lit", lit); }
    beam.v += ((want >= 0 ? 1 : 0) - beam.v) * Math.min(1, dt * 9);
    ptr.v += ((ptr.on ? 1 : 0) - ptr.v) * Math.min(1, dt * (ptr.on ? 12 : 5));
  }
  function moveOrbit(dt) {
    const go = orbitGoal();
    orbit.v += (go - orbit.v) * Math.min(1, dt * (go ? 2 : 6));       // brakes in about half a second, picks up again over a second and a half
    if (!orbiting() || !S.stage) return;
    orbit.a = (orbit.a + orbit.v * 1.5 * dt) % 360;                   // one turn in about four minutes
    orbit.t += orbit.v * dt;
    for (const p of S.planets) { const o = orbitPos(p.i, S.stage); p.sx = o.x; p.sy = o.y; p.sR = o.R; p.z = o.z; }
  }
  // how lit, dimmed and marked a world is, and how bright its thread
  function easeWorld(p, dt) {
    const towards = (v, goal, speed) => (v || 0) + (goal - (v || 0)) * Math.min(1, dt * speed);
    p.lit = towards(p.lit, target(p), 9); p.dim = towards(p.dim, dimWant(p), 7); p.mk = towards(p.mk, markWant(p), 7);
    p.el.classList.toggle("lit", p.lit > 0.5 || (!!S.painter && S.painter.marks === false && p.mk > 0.5));
    p.el.classList.toggle("dimmed", p.dim > 0.5);
    p.el.classList.toggle("forming", !!p.fly);
    // thread: on while it slings the world out; at rest a faint web wherever the worlds ring the hub (wide screens and phones)
    const atRest = S.introStyle === "carve" && (!tall() || mobile()) && pend.visible && S.mode !== "game" && p.born && !p.gone;
    p.thrT = (p.fly && p.fly.carve ? p.fly.phase !== "fall" : atRest) ? 1 : 0;
    p.thr = towards(p.thr, p.thrT, p.thrT ? 14 : 2.5);
    if (p.hot) p.hot = Math.max(0, p.hot - dt * 2.4);
  }
  // Where a world is and how big: flying in, gliding to a place the game gave it (tx, ty, tR), or on its orbit.
  function moveWorld(p, dt) {
    if (p.fly) flyOn(p, dt); else if (p.tx != null) glide(p, dt);
    if (p.fly) return;
    if (orbiting() && S.stage && S.mode !== "game") {
      if (p.tx == null) { p.x = p.sx; p.y = p.sy; p.R = p.sR; }
      else if (p.release) { p.tx = p.sx; p.ty = p.sy; p.tR = p.sR; }           // gliding home (after the game): aim at where the slot is now
    }
    if (p.gone) { p.scale = Math.max(0, p.scale - dt * 3.2); if (p.burst && S.t - p.burst.t0 > BURST_S) p.burst = null; }
    else if ((p.born || S.mode === "game") && p.scale < 1) p.scale = Math.min(1, p.scale + (1 - p.scale) * Math.min(1, dt * 6) + dt * 0.3);   // regrow ≈0.5 s, easing out
  }
  function glide(p, dt) {
    const k = Math.min(1, dt * 5);
    p.x = lerp(p.x, p.tx, k); p.y = lerp(p.y, p.ty, k); p.R = lerp(p.R, p.tR, k);
    if (Math.abs(p.x - p.tx) + Math.abs(p.y - p.ty) + Math.abs(p.R - p.tR) >= 0.5) return;
    p.x = p.tx; p.y = p.ty; p.R = p.tR;
    if (p.release) { p.tx = p.ty = p.tR = null; p.release = false; }
  }

  function draw(dt) {
    const ctx = S.ctx;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    drawGrid();
    drawShadows();
    if (S.mode === "game" && S.painter && S.painter.veil) S.painter.veil(ctx, S.W, S.H);    // the look quietens its backdrop behind the board
    if (S.mode !== "game") { drawFuse(); if (S.introStyle === "classic") { if (!tall()) drawConstellation(); } else { drawCuts(); drawWeb(); } }
    S.planets.forEach(drawPlanet);
    if (S.mode !== "game") S.planets.forEach(drawMarks);
    drawDarts();
    drawPendulum();
    if (S.mode === "game" && NK.game) NK.game.draw(ctx);
    drawSparks(dt);
    placeButtons();
  }
  // the page's own buttons (what is clicked, focused and read out) follow what was painted
  function placeButtons() {
    S.planets.forEach((p) => {
      const tr = `translate(${(p.x - p.R).toFixed(1)}px,${(p.y + (p.dy || 0) - p.R).toFixed(1)}px) scale(${p.scale.toFixed(3)})`;
      if (p._tr !== tr) { p.el.style.transform = tr; p._tr = tr; }
      const sz = (p.R * 2).toFixed(1) + "px";
      if (p._sz !== sz) { p.el.style.width = p.el.style.height = sz; p.el.style.setProperty("--d", sz); p._sz = sz; }
    });
    if (pend.visible) bobEl.style.transform = `translate(${pend.x.toFixed(1)}px,${pend.y.toFixed(1)}px)`;
  }
  // ---------- for the game: paint in the current look's own language ----------
  // A colour by role (cyan, deep, ice, orange, ember, spice, glow), a batch of dots in the look's own dot shape,
  // and one world as the look draws it, onto any canvas.
  const ink = (role, a) => rgba(RGB[role], a);
  const gameDots = (c2, xy, role, a, size) => dots(c2, xy, RGB[role], a, size);
  function applyTheme(th) {
    S.palette = th.palette ? Object.assign({}, BASE, th.palette) : BASE;
    S.painter = th.renderer || null;
    specimens.clear();
    ["cyan", "deep", "ice", "orange", "ember", "glow"].forEach((n) => RGB[n].splice(0, 3, ...S.palette[n]));
    RGB.spice.splice(0, 3, ...(S.palette.spice || accentRGB));
    glowTrail.length = 0; S.look++; douse();
    if (S.cols) { buildBase(); kick(); }
  }

  // ---------- public ----------
  function init() {
    buildPlanets();
    bindBob();
    layout();
    watchWindow();
    watchVisitorAhead();
    if (matchMedia("(pointer:fine)").matches && !reduced) watchPointer();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measure(); layout(); });
  }
  function watchWindow() {
    let wait = 0;
    const again = () => {
      // the phone keyboard shrinks the window: don't rearrange the worlds under someone who is typing
      if (mobile() && Math.round(uni.getBoundingClientRect().width) === S.W && document.activeElement && document.activeElement.id === "term-input") return;
      layout();
      if (NK.game && NK.game.active()) NK.game.resize();
    };
    window.addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(again, 120); });
    document.addEventListener("visibilitychange", () => { S.hidden = document.hidden; if (!S.hidden) kick(); });
  }
  // signs that the visitor is ahead of the intro
  function watchVisitorAhead() {
    window.addEventListener("pointermove", (e) => {
      if (S.mode !== "intro" || e.pointerType !== "mouse" || tall() || !S.stage) return;
      if (e.clientX - uni.getBoundingClientRect().left > S.stage.x0) hurry();
    }, { passive: true });
    window.addEventListener("scroll", () => { if (window.scrollY > 4) hurry(); }, { passive: true });
    document.addEventListener("focusin", (e) => { if (e.target.matches("a, button")) hurry(); });
  }
  // The visitor keeps their own mouse pointer; the grid glows softly under it, and a fast move leaves a brief trail.
  function watchPointer() {
    window.addEventListener("pointermove", (e) => {
      if (e.pointerType && e.pointerType !== "mouse") return;
      const u = uni.getBoundingClientRect(), x = e.clientX - u.left, y = e.clientY - u.top, now = performance.now();
      const sp = ptr.on ? Math.hypot(x - ptr.x, y - ptr.y) / Math.max(8, now - ptr.last) * 1000 : 0;
      ptr.x = x; ptr.y = y; ptr.last = now; ptr.on = true;
      if (sp > 900 && S.motion && S.mode !== "game") addHeat(x, y, Math.min(0.22, sp / 9000), 0);
      kick();
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => { ptr.on = false; kick(); });
  }

  const api = {
    // everything already in its place: nothing burst, nothing mid-flight, the pendulum gently swinging
    settle() {
      S.planets.forEach((p) => { p.gone = false; p.burst = null; p.fly = null; p.scale = 1; p.form = 1; p.el.classList.remove("gone", "forming"); });
      rings.length = 0; sparks.length = 0; darts.length = 0; cuts.length = 0; holes.length = 0; S.heat.fill(0); douse();
      pend.visible = true; pend.scripted = false; pend.grabbed = false; pend.snapped = false;
      pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * (S.motion ? 1.2 : 0); pend.vy = 0; bobEl.classList.add("on");
      kick();
    },
    init, layout, kick, on,
    startIntro, skipIntro: () => { if (S.mode === "intro") finishIntro(true); }, readMs,
    get mode() { return S.mode; },
    set mode(m) { S.mode = m; kick(); },
    ink, dots: gameDots, paintWorld, lightFrom(x, y) { S.lightAt = { x, y }; },
    get flat() { return !!S.palette.flat; }, get ground() { return S.palette.void; },
    get motion() { return S.motion; },
    setMotion(on) { S.motion = !!on; kick(); },
    setFire(f) { S.fire = f; },
    setHover, pin(i) { S.pinned = i; kick(); },
    burst, ignite, regrow, spark, ring, addHeat,
    highlight(ids) { const l = (ids || []).map((id) => D.worlds.findIndex((w) => w.id === id)).filter((i) => i >= 0); S.marks = l.length ? new Set(l) : null; kick(); },
    aim(i) { S.aimAt = i; kick(); },
    get planets() { return S.planets; }, get pivot() { return pivot; }, get pend() { return pend; },
    get size() { return { W: S.W, H: S.H }; }, measure,
    resetPendulum() { pend.snapped = false; pend.visible = true; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * 1.2; pend.vy = 0; bobEl.classList.add("on"); kick(); },
    hidePendulum() { bobEl.classList.remove("on"); },
    // stow: while the terminal log is on screen the pendulum is put away (no bob, no flame); unstow re-hangs it at rest
    stow(on) {
      if (S.mode === "intro" || S.mode === "game") return;
      if (on) { pend.visible = false; pend.grabbed = false; bobEl.classList.remove("on"); S.heat.fill(0); douse(); sparks.length = 0; }
      else if (!pend.visible) { measure(); pend.visible = true; pend.snapped = false; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * 0.5; pend.vy = 0; bobEl.classList.add("on"); }
      kick();
    },
    uni,
    _dbg: () => ({ orbit: orbit.a, orbitV: orbit.v, setOrbit(a) { orbit.a = a; }, cuts: cuts.length, holes: holes.length, style: S.introStyle, sparks: sparks.length, heat: S.heat.reduce((a, b) => a + b, 0), rings: rings.length, mode: S.mode, t: S.t, rate: S.intro ? S.intro.rate : 0, ringAt: rings.map((r) => ({ x: r.x, y: r.y, r: (S.t - r.t0) * r.speed - r.lag, w: r.width, a: r.amp })), sparkAt: sparks.map((s) => [s.x, s.y]) })
  };

  S.onFrame = frame;
  if (NK.theme) { applyTheme(NK.theme.def()); NK.theme.on(applyTheme); }
  NK.sky = api;
})();
