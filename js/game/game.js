/* GAME — Orbit Sling as the rest of the site knows it: going in and out, and one frame (tick moves things before the sky moves its
   worlds, draw paints over them).
   Uses every part before it. Offers NK.game. */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const {
    $, DAILY, hud, hudActs, hudMenu, hudMsg, hudSr, kept, loadDay, loadSave, loadStreak, MODES, P, read, S, sky,
    solved, still, touch, W
  } = NK.gameParts.saves;
  const { fit, placePlanets, placeWorld, preview, view } = NK.gameParts.board;
  const { levelDots, setDone } = NK.gameParts.hud;
  const { drawMini, menu } = NK.gameParts.chooser;
  const { open } = NK.gameParts.levels;
  const { fly, hintSlice, sayStars } = NK.gameParts.flight;
  const { listen, onKey } = NK.gameParts.input;

  // ---------- per frame: tick before the sky moves its worlds, draw after it has painted them ----------
  function tick(dt) {
    if (!G.on) return;
    const now = performance.now();
    if (G.msgT && now > G.msgT) { hudMsg.textContent = ""; G.msgT = 0; }
    if (!G.lvl || G.st === "menu" || G.st === "loading") return;
    if (G.starsDue) sayStars();
    if (G.hintJob) hintSlice();
    if (G.paused) return;
    if (G.st === "fly" && G.comet) fly(dt);
    else if (G.st === "enter") { if (now - G.enterT >= (still.matches ? 200 : 700)) { G.st = "aim"; G.clock = 0; } }
    else G.clock += dt;
    for (const p of G.lvl.planets) if (p.rail) placeWorld(p, G.st !== "enter");
  }

  function draw(ctx) {
    if (!G.on) return;
    const now = performance.now(), t = still.matches ? 0 : now / 1000;
    if (G.st === "menu") { G.mini.forEach((m) => drawMini(m, now)); return; }
    if (!G.lvl || G.st === "loading") return;
    const v = view(), [lx, ly] = v.at(S.LAUNCH.x, S.LAUNCH.y);
    const lighting = G.litT && (G.st === "solved" || G.st === "won" || G.st === "card");

    P.worldMarks(ctx, v, G.lvl, G.clock, still.matches ? 0 : G.clock);
    W.beacons(G.lvl).forEach((b, i) => {
      const done = lighting || (G.comet && G.comet.lit & (1 << i));
      P.beacon(ctx, v, b, !!done, t);
      if (lighting && !still.matches) P.bloom(ctx, v, b, (now - G.litT) / 700);
    });
    const have = kept(), flying = G.comet ? G.comet.sp : 0;
    (G.lvl.sparks || []).forEach((s, i) => {
      if (flying & (1 << i)) return;
      const [x, y] = v.at(s[0], s[1]);
      P.spark(ctx, x, y, Math.max(8, S.SPARK_R * G.map.s * 0.75), !!(have & (1 << i)), t);
    });
    if (G.st !== "card") P.labels(ctx, v, G.lvl, G.clock, G.loss);      // over the sparks: a moving name stays readable
    ctx.save(); ctx.beginPath(); ctx.rect(0, G.map.top - 8, sky.size.W, sky.size.H); ctx.clip();     // old trails never run over the words above
    P.ghosts(ctx, v, G.ghosts);
    ctx.restore();

    if (G.st === "enter") {
      const q = still.matches ? 1 : Math.min(1, (now - G.enterT) / 700), e = 1 - Math.pow(1 - q, 3);
      const sx = G.from ? G.from.x : lx, sy = G.from ? G.from.y : ly;
      P.comet(ctx, sx + (lx - sx) * e, sy + (ly - sy) * e, v.k);
      return;
    }
    if (G.st === "aim") {
      if (G.hint) P.hint(ctx, v, G.hint, G.clock);
      P.aim(ctx, v, preview(), G.power);
      P.comet(ctx, lx, ly, v.k);
      return;
    }
    if (G.st === "fly" && G.comet) {
      // the trail: brighter towards the comet
      for (let band = 0; band < 3; band++) {
        const from0 = Math.floor((band * G.trail.length) / 6) * 2, to = Math.floor(((band + 1) * G.trail.length) / 6) * 2;
        P.pathDots(ctx, v, G.trail.slice(from0, to + 2), "ember", [0.25, 0.45, 0.7][band], [1.6, 2.2, 2.8][band], 6);
      }
      const [x, y] = v.at(G.comet.x, G.comet.y);
      // a little stretch as it leaves the sling
      let stretch = null;
      const age = (now - G.launchT) / 180;
      if (age < 1 && !still.matches) {
        const [x2, y2] = v.at(G.comet.x + G.comet.vx * 0.03, G.comet.y + G.comet.vy * 0.03);
        stretch = [(x2 - x) * (1 - age), (y2 - y) * (1 - age)];
      }
      P.comet(ctx, x, y, v.k, stretch);
      P.beyond(ctx, x, y, G.map.top - 4, G.edge, v.k);       // high shots pass behind the words: keep pointing at them
    }
  }

  // ---------- in and out ----------
  function start(how, opts) {
    if (G.on) return;
    G.on = true; G.st = "off"; G.save = loadSave(); G.lvl = null; G.day = null; G.mode = null; G.told = {};
    G.from = sky.pend.visible ? { x: sky.pend.x, y: sky.pend.y } : null;
    document.body.classList.add("gaming");
    // lock the page while playing: no scrolling, pull-to-refresh or pinch; the board is pinned to the screen (see .gaming in the CSS)
    document.documentElement.classList.add("gaming"); window.scrollTo(0, 0);
    G.inerted = [$(".skip"), $(".top"), $("#universe"), $("#session")].filter((el) => el && !el.inert);
    G.inerted.forEach((el) => (el.inert = true));
    hud.hidden = false;
    sky.mode = "game"; sky.hidePendulum(); sky.layout();
    [0, 250, 700].forEach((ms) => setTimeout(() => { if (G.on) window.scrollTo(0, 0); }, ms));      // the terminal may still be scrolling to its last line
    addQuit();
    listen(true);
    fit();
    const which = opts && (opts.daily ? "daily" : opts.mode);
    // whoever has never lit a beacon starts by playing: one Classic level, then the choice. Everyone else chooses at once
    G.warm = how === "pendulum" && !which && !loadStreak() && !read(DAILY) && !Object.keys(MODES).some((m) => G.save[m].done.some(Boolean));
    if (G.warm) open("classic"); else if (which) open(which); else menu();
    sky.kick();
  }
  function addQuit() {
    if (G.quitBtn) return;
    G.quitBtn = document.createElement("button");
    G.quitBtn.type = "button"; G.quitBtn.className = "pill ghost hud-quit";
    G.quitBtn.innerHTML = touch() ? "quit" : '<span class="kbd">esc</span> quit';
    G.quitBtn.addEventListener("click", () => G.stop("quit"));
    document.body.appendChild(G.quitBtn);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function stop(why) {
    if (!G.on) return;
    const stats = { level: G.idx + 1, shots: G.totalShots, daily: !!G.day, solved: !!(G.day && solved(loadDay(G.day.key))) };
    G.on = false; G.st = "off"; G.comet = null; G.drag = null; G.hint = G.hintJob = null; G.mini = []; G.lvl = null; G.totalShots = 0; G.starsDue = false;
    clearTimeout(G.later); setDone(false);
    document.body.classList.remove("gaming", "aiming");
    document.documentElement.classList.remove("gaming");
    G.inerted.forEach((el) => (el.inert = false)); G.inerted = [];
    hud.hidden = true; hud.classList.remove("menu", "has-acts", "picking"); hudMsg.textContent = ""; hudMsg.classList.remove("card");
    hudMenu.textContent = ""; hudMenu.hidden = true; hudActs.textContent = ""; hudSr.textContent = "";
    if (G.quitBtn) { G.quitBtn.remove(); G.quitBtn = null; }
    listen(false);
    sky.planets.forEach((p) => { p.tx = p.sx; p.ty = p.sy; p.tR = p.sR; p.release = true; p.el.classList.remove("off"); });
    sky.mode = "idle"; sky.layout();
    sky.resetPendulum();
    if (G.onExit) G.onExit(why, stats);
  }

  function resize() { if (!G.on) return; fit(); if (G.lvl) placePlanets(); if (G.st !== "menu" && G.lvl) { levelDots(); } }

  const api = { start, stop: G.stop, draw, tick, onKey, resize, active: () => G.on, onExit: (f) => (G.onExit = f), onMode: (f) => (G.onMode = f),
    // for tests: what is on the board right now
    peek: () => ({ st: G.st, mode: G.mode, idx: G.idx, shots: G.shots, misses: G.misses, clock: G.clock, angle: G.angle, power: G.power, paused: G.paused, level: G.lvl, comet: G.comet, hint: G.hint, ghosts: G.ghosts.length, map: G.map, view: G.map.s, slow: G.slowT > 0, loss: G.loss }),
    set: (a, p) => { G.angle = a; G.power = p; } };

  G.stop = stop;
  NK.game = api;
})();
