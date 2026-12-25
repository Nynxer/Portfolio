/* GAME, levels — opening a mode, a level or today's daily, and going on to the next one.
   Uses saves, board, hud, result. Offers open(mode), loadLevel(i), begin(), next(), skip(). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const {
    burst, count, DEFAULT_AIM, DY, hud, hudMenu, hudPick, hudRow, loadDay, MODES, nextIndex, persist, read, sky,
    solved, touch, W, write
  } = NK.gameParts.saves;
  const { fit, placePlanets, toScreen } = NK.gameParts.board;
  const { announce, levelDots, levelName, plural, refreshActs, say, setDone, setHud } = NK.gameParts.hud;
  const { showDay } = NK.gameParts.result;

  // ---------- starting a level ----------
  function open(which) {
    clearTimeout(G.later);
    hud.classList.remove("menu"); hudMenu.hidden = true; hudMenu.textContent = ""; G.mini = [];
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (G.onMode) G.onMode(which);
    if (which === "daily") return openDaily();
    G.mode = which; G.day = null; G.save.last = which; persist();
    const m = G.save[G.mode];
    let i = m.done.findIndex((d, n) => !d && n <= m.reached);
    if (i < 0) i = m.done.every(Boolean) ? 0 : m.reached;
    G.tally = {};
    loadLevel(i);
  }
  function loadLevel(i) {
    G.idx = i; G.lvl = W.clone(MODES[G.mode].levels[i]);
    begin();
    // phones hide the help line under the buttons, so the first level says how to aim
    const how = i === 0 && touch() ? "Drag to aim, let go." : "";
    say([G.lvl.line || (how ? "" : `Level ${i + 1}: ${G.lvl.name}`), how].filter(Boolean).join(" "), G.lvl.line || how ? 8000 : 2600);
  }
  function openDaily() {
    G.mode = null; clearTimeout(G.later);
    G.day = DY.today(new Date()); G.lvl = G.day;
    const rec = loadDay(G.day.key);
    G.saved = solved(rec) ? rec : null; G.marks = rec && !G.saved ? [...rec.marks].map(() => false) : [];
    begin(); G.shots = G.marks.length; setHud();
    if (G.saved) showDay();
    else say(G.shots ? `Same attempt as before: ${plural(G.shots, "shot")} so far.` : G.day.line, 7000);
  }
  function begin() {
    W.forget(G.lvl);
    G.st = "enter"; G.enterT = performance.now(); G.comet = null; G.trail = []; G.ghosts = []; G.path = []; G.angle = DEFAULT_AIM.angle; G.power = DEFAULT_AIM.power;
    G.shots = 0; G.misses = 0; G.clock = 0; G.paused = false; G.loss = null; G.hint = G.hintJob = null; G.told = {}; G.litT = 0; G.slowT = 0; G.drag = null;
    hudRow.hidden = false; hudPick.setAttribute("aria-expanded", "false"); hud.classList.remove("picking");
    hud.classList.remove("menu"); setDone(false);
    fit(); placePlanets(); levelDots(); setHud(); refreshActs();
    announce(G.day ? `Orbit sling ${levelName()}.` : `Level ${G.idx + 1} of ${MODES[G.mode].levels.length}: ${G.lvl.name}.`);
    sky.kick();
  }
  function next() {
    const i = nextIndex();
    if (i == null) return win();
    loadLevel(i);
  }
  function win() {
    G.st = "won"; G.comet = null;
    const m = G.save[G.mode], n = MODES[G.mode].levels.length, sp = m.sp.reduce((a, b) => a + count(b), 0);
    const all = Object.keys(G.tally).length === n;
    G.totalShots = all ? Object.values(G.tally).reduce((a, b) => a + b, 0) : 0;
    let tail = "";
    if (all) {
      const key = G.mode === "classic" ? "nk.sling.best" : "nk.sling.best.wild", best = +read(key) || 0;
      if (!best || G.totalShots < best) write(key, G.totalShots);
      tail = ` In ${plural(G.totalShots, "shot")}${best && best < G.totalShots ? `, your best is ${best}` : best && G.totalShots < best ? ", a new best" : ""}.`;
    }
    say(`All ${n === 10 ? "ten" : "five"} beacons lit.${tail} ${sp} of ${n * 3} stars.`);
    W.beacons(G.lvl).forEach((b) => { const [x, y] = toScreen(b.x, b.y); burst(x, y, 40, 220, [255, 138, 61]); });
    G.litT = performance.now(); refreshActs();
  }
  function skip() {
    if (G.day || G.misses < 10 || G.idx >= MODES[G.mode].levels.length - 1) return;
    G.save[G.mode].reached = Math.max(G.save[G.mode].reached, G.idx + 1); persist();
    loadLevel(G.idx + 1);
  }

  NK.gameParts.levels = { open, loadLevel, begin, next, skip };
})();
