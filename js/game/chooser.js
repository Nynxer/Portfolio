/* GAME, chooser — the three cards: Classic, Wild Orbits and Daily, each with a small living picture of one of its levels.
   Uses saves, board, hud. Offers menu(), drawMini(). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const {
    count, DY, hud, hudHelp, hudMenu, hudRow, hudTop, loadDay, loadStreak, MODES, P, S, sky, solved, still, touch, W
  } = NK.gameParts.saves;
  const { fit, placePlanets } = NK.gameParts.board;
  const { actions, announce, levelDots, plural, say, setDone, setHud } = NK.gameParts.hud;

  // ---------- the chooser ----------
  function menu() {
    clearTimeout(G.later);
    const after = G.warm;                                 // straight from the very first level
    G.st = "menu"; G.warm = false; G.mode = null; G.day = null; G.lvl = null; G.comet = null; G.ghosts = []; G.hint = G.hintJob = null; G.drag = null;
    setDone(false); say("", 0); actions([]); placePlanets(); levelDots();
    hud.classList.add("menu"); hudRow.hidden = true;
    const now = new Date(), rec = loadDay(S.dayKey(now)), streak = DY.streakNow(loadStreak(), S.dayKey(now)), today = DY.today(now);
    const pick = (id, name, line, more) => `<button type="button" class="pick" data-mode="${id}"><canvas aria-hidden="true"></canvas>` +
      `<span class="pick-t"><b>${name}</b><span>${line}</span><span class="dim">${more}</span></span></button>`;
    const card = (id) => {
      const m = MODES[id], p = G.save[id], done = p.done.reduce((a, b) => a + b, 0), sp = p.sp.reduce((a, b) => a + count(b), 0), n = m.levels.length;
      return pick(id, m.name, m.line, done || sp ? `${done} of ${n} lit · ${plural(sp, "star")}` : `${n} levels`);
    };
    const daily = [solved(rec) ? `done in ${plural(rec.marks.length, "shot")}` : rec ? `${plural(rec.marks.length, "shot")} so far` : `${DY.WEEK[now.getUTCDay()].name}'s is waiting`];
    if (streak >= 2) daily.push(`${streak} days in a row`);
    hudMenu.innerHTML = `<div class="picks" role="group" aria-label="Choose a game">${card("classic")}${card("wild")}` +
      pick("daily", "Daily", "One a day, the same for all. Gentle on Monday, a fight on Sunday.", daily.join(" · ")) + `</div>`;
    hudMenu.hidden = false;
    hudHelp.textContent = touch() ? "tap one" : "← → or 1 2 3 to choose · enter to play · esc to leave";
    setHud(); fit();
    if (after) hudTop.textContent = "First beacon lit. What next?";
    G.mini = [...hudMenu.querySelectorAll(".pick")].map((b) => specimen(b.dataset.mode, b.querySelector("canvas"), today));
    hudMenu.querySelector(`[data-mode=${G.save.last}]`).focus({ preventScroll: true });
    announce((after ? "First beacon lit. What next? " : "Orbit sling. ") + "Choose Classic, Wild Orbits or Daily.");
    if (G.onMode) G.onMode(null);
    sky.kick();
  }
  // a small living picture of each mode: one of its levels, and a comet going round a shot that works.
  // The daily shows today's board, and keeps the way to solve it to itself
  function specimen(id, canvas, today) {
    const level = id === "daily" ? today : id === "classic" ? S.LEVELS[0] : W.LEVELS[3];
    let shot = null;
    if (id !== "daily") for (let a = id === "classic" ? -30 : 0; a <= 60 && !shot; a += 2) for (let p = 0.3; p <= 0.9 && !shot; p += 0.06) {
      const r = W.fly(level, (a * Math.PI) / 180, p, 0, { every: 4 });
      if (r.r === "hit" && (id === "classic" || r.t > 1.4)) shot = r.path;
    }
    // frame just what is in it: the sling, the worlds, the beacon and the flight
    const xs = [S.LAUNCH.x, level.beacon.x], ys = [S.LAUNCH.y, level.beacon.y];
    for (const p of level.planets) { const r = (p.out != null ? W.ringR(p) : p.R) + 20; xs.push(p.x - r, p.x + r); ys.push(p.y - r, p.y + r); }
    for (let i = 0; shot && i < shot.length; i += 2) { xs.push(shot[i]); ys.push(shot[i + 1]); }
    const box = [Math.min(...xs) - 60, Math.min(...ys) - 60, Math.max(...xs) + 60, Math.max(...ys) + 60];
    return { canvas, level, path: shot || [], box, from: performance.now() };
  }
  function drawMini(m, now) {
    const c = m.canvas, w = c.clientWidth, h = c.clientHeight;
    if (!w) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d");
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const [x0, y0, x1, y1] = m.box, s = Math.min(w / (x1 - x0), h / (y1 - y0));
    const v = { s, k: Math.min(0.75, s * 4.5), mini: true, bottom: h, at: (x, y) => [(w - (x1 - x0) * s) / 2 + (x - x0) * s, (h - (y1 - y0) * s) / 2 + (y - y0) * s] };
    const t = still.matches ? 0 : now / 1000, run = m.path.length / 2;
    for (const p of m.level.planets) { const [x, y] = v.at(p.x, p.y); sky.paintWorld(g, p.w, x, y, Math.max(9, p.R * s)); }
    P.worldMarks(g, v, m.level, t % W.PERIOD, t);
    W.beacons(m.level).forEach((b) => P.beacon(g, v, b, false, t));
    if (!run) return P.comet(g, ...v.at(S.LAUNCH.x, S.LAUNCH.y), 0.65);
    P.pathDots(g, v, m.path, "cyan", 0.4, 1.8, 7);
    const q = still.matches ? 0.66 : ((now - m.from) / 3000) % 1.15, i = Math.min(run - 1, Math.floor(q * run)) * 2;
    P.pathDots(g, v, m.path.slice(Math.max(0, i - 28), i + 2), "ember", 0.8, 2.4, 5);
    const [sx, sy] = v.at(S.LAUNCH.x, S.LAUNCH.y), [x, y] = q <= 1 ? v.at(m.path[i], m.path[i + 1]) : [sx, sy];
    P.comet(g, x, y, 0.65);
  }

  NK.gameParts.chooser = { menu, drawMini };
})();
