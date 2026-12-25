/* ==========================================================================
   ORBIT SLING — the hidden game. Found by shaking / yanking the pendulum, or `sling` in the terminal.
   Two modes (Classic, Wild Orbits) and a daily level. This file holds the state, the input and the words;
   physics is in sling-core.js, sling-wild.js and sling-daily.js, painting is in sling-draw.js.
   ========================================================================== */
window.NK = window.NK || {};

NK.game = (function () {
  "use strict";
  const S = NK.sling, W = NK.wild, DY = NK.daily, P = NK.slingDraw, sky = NK.sky;
  const $ = (s) => document.querySelector(s);
  const hud = $("#hud"), hudTop = $("#hud-top"), hudRow = $("#hud-row"), hudSparks = $("#hud-sparks"), hudLevels = $("#hud-levels"),
    hudPick = $("#hud-pick"), hudMsg = $("#hud-msg"), hudMenu = $("#hud-menu"), hudActs = $("#hud-acts"), hudHelp = $("#hud-help"), hudSr = $("#hud-sr");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const phone = matchMedia("(max-width:760px)");
  const touch = () => matchMedia("(pointer:coarse)").matches;
  const MODES = {
    classic: { name: "Classic", line: "One rule: gravity.", levels: S.LEVELS },
    wild: { name: "Wild Orbits", line: "Every world has a mind of its own.", levels: W.LEVELS }
  };
  const DEFAULT_AIM = { angle: 0, power: 0.5 };       // dead ahead: hits nothing by itself, on any level
  const SLOW = 0.34, SLOW_FACTOR = 0.35;

  let on = false, st = "off", mode = null, idx = 0, lvl = null, day = null;
  let shots = 0, misses = 0, angle = DEFAULT_AIM.angle, power = DEFAULT_AIM.power;
  let comet = null, trail = [], path = [], ghosts = [], clock = 0, paused = false, acc = 0;
  let enterT = 0, from = null, msgT = 0, litT = 0, slowT = 0, slowUsed = false, launchT = 0;
  let loss = null, hint = null, hintJob = null, told = {}, tally = {};
  let map = { s: 1, ox: 0, oy: 0, rot: false }, edge = 0;            // edge: nothing is written below this
  let drag = null, onExit = null, onMode = null, quitBtn = null, inerted = [], mini = [], copiedT = 0, later = 0, totalShots = 0;
  let marks = [], saved = null;                       // daily: one entry per shot (true = hit), today's stored result
  let save = null;

  const burst = (...a) => { if (!still.matches) sky.spark(...a); };      // reduced motion: no flying embers

  // ---------- what is remembered ----------
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (_) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const STORE = "nk.sling.save", DAILY = "nk.sling.daily", STREAK = "nk.sling.streak";
  const count = (mask) => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
  function loadSave() {
    const raw = read(STORE) || {}, out = { last: raw.last === "wild" ? "wild" : "classic" };
    for (const m in MODES) {
      const n = MODES[m].levels.length, r = raw[m] || {};
      out[m] = {
        reached: Number.isInteger(r.reached) && r.reached >= 0 && r.reached < n ? r.reached : 0,
        done: typeof r.done === "string" && new RegExp(`^[01]{${n}}$`).test(r.done) ? [...r.done].map(Number) : new Array(n).fill(0),
        sp: Array.isArray(r.sp) && r.sp.length === n ? r.sp.map((v) => (Number.isInteger(v) && v >= 0 && v < 8 ? v : 0)) : new Array(n).fill(0)
      };
    }
    // someone who lit all five before there were modes keeps them lit
    if (!raw.classic && +read("nk.sling.best") > 0) { out.classic.done.fill(1); out.classic.reached = S.LEVELS.length - 1; }
    return out;
  }
  function persist() {
    const out = { last: save.last };
    for (const m in MODES) out[m] = { reached: save[m].reached, done: save[m].done.join(""), sp: save[m].sp };
    write(STORE, out);
  }
  function loadDay(key) {
    const r = read(DAILY);
    return r && r.key === key && typeof r.marks === "string" && /^0*1?$/.test(r.marks) ? { key, marks: r.marks, sp: Number.isInteger(r.sp) && r.sp >= 0 && r.sp < 8 ? r.sp : 0 } : null;
  }
  const solved = (r) => !!r && r.marks.endsWith("1");
  // saved from the first launch, so leaving and coming back continues the same attempt
  function saveDay(sp) {
    const r = { key: day.key, marks: marks.map((h) => (h ? "1" : "0")).join(""), sp: sp || 0 };
    write(DAILY, r);
    return r;
  }
  const loadStreak = () => { const r = read(STREAK); return r && typeof r.last === "string" && /^\d{4}-\d\d-\d\d$/.test(r.last) && Number.isInteger(r.n) && r.n > 0 ? r : null; };
  const kept = () => (day ? (saved ? saved.sp : 0) : save[mode].sp[idx]);

  // ---------- virtual board → screen ----------
  const portrait = () => { const { W: w, H: h } = sky.size; return h > w * 1.05; };
  // what is actually on this level's board, in virtual units, with room for the names under the worlds
  function bounds(l) {
    const xs = [S.LAUNCH.x - 60, S.LAUNCH.x + 60], ys = [S.LAUNCH.y - 60, S.LAUNCH.y + 60];
    const add = (x, y, r) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
    W.beacons(l).forEach((b) => add(b.x, b.y, 70));
    (l.sparks || []).forEach((s) => add(s[0], s[1], 50));
    for (const p of l.planets) {
      const r = (p.out != null ? W.ringR(p) : p.sprint ? p.R + 24 : p.R) + 60;
      if (p.rail) { add(p.rail.cx - p.rail.rx, p.rail.cy - p.rail.ry, r); add(p.rail.cx + p.rail.rx, p.rail.cy + p.rail.ry, r); } else add(p.x, p.y, r);
      if (p.wall) { add(p.wall.x1, p.wall.y1, 30); add(p.wall.x2, p.wall.y2, 30); }
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  // The level fills the room there is (up to 1.4 times the whole-board size). Only the picture is scaled: the physics
  // and every position relative to the others stay as they are.
  function fit() {
    const { W: w, H: h } = sky.size, rot = portrait();
    const vw = rot ? S.VH : S.VW, vh = rot ? S.VW : S.VH;
    const narrow = phone.matches, short = h < 560;
    const cs = getComputedStyle(hud), inset = (side) => parseFloat(cs["padding" + side]) || 0;
    const padT = (short ? 124 : narrow ? (h < 700 ? 184 : 196) : 138) + inset("Top"), padB = (short ? 64 : narrow ? 100 : 104) + inset("Bottom");
    const padX = 12 + Math.max(inset("Left"), inset("Right"));
    edge = h - padB + 2;
    const aw = w - padX * 2, ah = h - padT - padB, full = Math.max(0.05, Math.min(aw / vw, ah / vh));
    map = { s: full, rot, top: padT, ox: (w - vw * full) / 2, oy: padT + (ah - vh * full) / 2 };
    if (!lvl) return;
    const [x0, y0, x1, y1] = bounds(lvl), bw = rot ? y1 - y0 : x1 - x0, bh = rot ? x1 - x0 : y1 - y0;
    const s = Math.max(full, Math.min(aw / bw, ah / bh, full * 1.4)), cx = padX + aw / 2, cy = padT + ah / 2;
    // centred on what is there
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    map = { s, rot, top: padT, ox: cx - (rot ? my : mx) * s, oy: cy - (rot ? S.VW - mx : my) * s };
  }
  function toScreen(x, y) {
    if (map.rot) return [map.ox + y * map.s, map.oy + (S.VW - x) * map.s];   // portrait: turned so the sling is at the bottom and you shoot upward
    return [map.ox + x * map.s, map.oy + y * map.s];
  }
  function toVirtualVec(dx, dy) { return map.rot ? [-dy / map.s, dx / map.s] : [dx / map.s, dy / map.s]; }
  const view = () => ({ s: map.s, k: Math.max(0.75, Math.min(1.15, map.s / 0.66)), at: toScreen, top: map.top, bottom: edge });

  // ---------- the worlds on the board ----------
  function placeWorld(p, snap) {
    const sp = sky.planets[p.w], q = W.pos(p, clock), [x, y] = toScreen(q.x, q.y);
    sp.tx = x; sp.ty = y; sp.tR = p.R * map.s; sp.release = false;
    if (snap) { sp.x = x; sp.y = y; }
  }
  function placePlanets() {
    sky.lightFrom(...toScreen(S.LAUNCH.x, S.LAUNCH.y));       // the worlds are lit from the sling
    const used = new Set();
    (lvl ? lvl.planets : []).forEach((p) => {
      used.add(p.w); placeWorld(p);
      const sp = sky.planets[p.w];
      sp.el.classList.remove("off");
      if (sp.gone) sky.regrow(p.w);
    });
    // worlds not in this level drift to the edge, tiny and inert
    sky.planets.forEach((p, i) => {
      if (used.has(i)) return;
      p.tx = p.sx; p.ty = p.sy; p.tR = 0.01; p.release = false; p.el.classList.add("off");
    });
  }
  const moving = () => !!lvl && lvl.planets.some((p) => p.rail || p.sprint || p.wall || p.out != null);

  // ---------- words ----------
  const nm = (w) => NK.data.worlds[w].name;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  function announce(text) { hudSr.textContent = ""; hudSr.textContent = text; }
  function say(text, ms, quiet) { hudMsg.classList.remove("card"); hudMsg.textContent = text; msgT = ms ? performance.now() + ms : 0; if (!quiet && text) announce(text); }
  const levelName = () => (day ? (day.special ? "Friday special" : day.n ? "Daily" : "Practice") : lvl.name);

  function setHud() {
    if (st === "menu") { hudTop.textContent = "Orbit sling"; return; }
    hudTop.innerHTML = day
      ? `Orbit sling <b>#${day.n}</b> · ${levelName()} · shots <b>${shots}</b>`
      : `<span class="hud-mode">${MODES[mode].name} · </span><b>${idx + 1}</b>/${MODES[mode].levels.length} · ${lvl.name} · shots <b>${shots}</b>`;
    const have = kept(), now = comet ? comet.sp : 0;
    hudSparks.innerHTML = [0, 1, 2].map((i) => `<i class="${have & (1 << i) ? "kept" : now & (1 << i) ? "got" : ""}"></i>`).join("");
    hudSparks.setAttribute("aria-label", `Sparks: ${count(have)} of 3 kept${now & ~have ? `, ${count(now & ~have)} picked up this flight` : ""}`);
    hudHelp.textContent = touch()
      ? "drag back anywhere to aim, let go to launch"
      : "drag back to aim, or ← → aim · ↑ ↓ power · space launch · r clear · esc quit";
  }
  function levelDots() {
    if (day || !mode || st === "menu") { hudLevels.textContent = ""; hudPick.hidden = true; hudLevels.hidden = true; return; }
    const m = save[mode], levels = MODES[mode].levels;
    hudPick.hidden = false;
    hudPick.textContent = "levels";
    hudLevels.hidden = phone.matches && hudPick.getAttribute("aria-expanded") !== "true";
    hudLevels.innerHTML = levels.map((l, i) => {
      const open = i <= m.reached || m.done[i], cls = [m.done[i] ? "done" : "", i === idx ? "here" : "", open ? "" : "locked"].join(" ").trim();
      const what = `Level ${i + 1}, ${l.name}${m.done[i] ? ", solved" : open ? "" : ", not reached yet"}${m.sp[i] ? `, ${count(m.sp[i])} of 3 sparks` : ""}`;
      return `<button type="button" class="${cls}" data-lv="${i}" aria-label="${what}"${i === idx ? ' aria-current="step"' : ""}${open ? "" : " disabled"}><i></i></button>`;
    }).join("");
  }
  function picker(show) {                               // phones: the level dots open under a button
    hudPick.setAttribute("aria-expanded", String(show)); hudLevels.hidden = !show;
    hud.classList.toggle("picking", show);
  }
  function actions(list) {
    hudActs.innerHTML = list.map(([g, label, key, primary]) =>
      `<button type="button" class="pill${primary ? "" : " ghost"}" data-g="${g}">${label}${key && !touch() ? ` <span class="kbd">${key}</span>` : ""}</button>`).join("");
    hud.classList.toggle("has-acts", !!list.length);
  }
  // the quiet row of buttons at the bottom: only what makes sense right now
  function refreshActs() {
    if (st === "menu" || st === "card" || st === "loading") return actions([]);
    if (st === "solved") return actions(day ? [] : [["next", nextLabel(), "n", true], ["again", "again", "r"], ["menu", "modes", "m"]]);
    if (st === "won") return actions(day ? [] : [["restart", "play again", "", true], ["daily", "today's level"], ["quit", "back to universe"]]);
    const list = [];
    if (misses >= 6 && !hint) list.push(["hint", hintJob ? "looking…" : "show me a hint", "h"]);
    if (misses >= 10 && !day && idx < MODES[mode].levels.length - 1) list.push(["skip", "skip", "s"]);
    if (moving()) list.push(["pause", paused ? "resume" : "pause", "p"]);
    if (!day) list.push(["menu", "modes", "m"]);
    actions(list);
  }
  const nextLabel = () => (nextIndex() == null ? "see the total" : "next level");

  // ---------- the chooser ----------
  function menu() {
    clearTimeout(later);
    st = "menu"; mode = null; day = null; lvl = null; comet = null; ghosts = []; hint = hintJob = null; drag = null;
    setDone(false); say("", 0); actions([]); placePlanets(); levelDots();
    hud.classList.add("menu"); hudRow.hidden = true;
    const today = new Date(), rec = loadDay(S.dayKey(today)), streak = DY.streakNow(loadStreak(), S.dayKey(today));
    const card = (id) => {
      const m = MODES[id], p = save[id], done = p.done.reduce((a, b) => a + b, 0), sp = p.sp.reduce((a, b) => a + count(b), 0), n = m.levels.length;
      return `<button type="button" class="pick" data-mode="${id}"><canvas aria-hidden="true"></canvas><span class="pick-t"><b>${m.name}</b><span>${m.line}</span>` +
        `<span class="dim">${done || sp ? `${done} of ${n} lit · ${plural(sp, "spark")}` : `${n} levels`}</span></span></button>`;
    };
    hudMenu.innerHTML = `<div class="picks" role="group" aria-label="Choose a game">${card("classic")}${card("wild")}</div>` +
      `<p class="pick-day"><button type="button" class="run" data-mode="daily">today's daily level</button>${solved(rec) ? " · done" : ""}${streak >= 2 ? ` · ${streak} days in a row` : ""}</p>`;
    hudMenu.hidden = false;
    hudHelp.textContent = touch() ? "tap one" : "← → or 1 2 to choose · enter to play · esc to leave";
    setHud(); fit();
    mini = [...hudMenu.querySelectorAll(".pick")].map((b) => specimen(b.dataset.mode, b.querySelector("canvas")));
    hudMenu.querySelector(`[data-mode=${save.last}]`).focus({ preventScroll: true });
    announce("Orbit sling. Choose Classic or Wild Orbits.");
    if (onMode) onMode(null);
    sky.kick();
  }
  // a small living picture of each mode: one of its levels, and a comet going round a shot that works
  function specimen(id, canvas) {
    const level = id === "classic" ? S.LEVELS[0] : W.LEVELS[3];
    let shot = null;
    for (let a = id === "classic" ? -30 : 0; a <= 60 && !shot; a += 2) for (let p = 0.3; p <= 0.9 && !shot; p += 0.06) {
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
    const v = { s, k: 0.75, mini: true, bottom: h, at: (x, y) => [(w - (x1 - x0) * s) / 2 + (x - x0) * s, (h - (y1 - y0) * s) / 2 + (y - y0) * s] };
    const t = still.matches ? 0 : now / 1000, run = m.path.length / 2;
    for (const p of m.level.planets) { const [x, y] = v.at(p.x, p.y); sky.paintWorld(g, p.w, x, y, Math.max(9, p.R * s)); }
    P.worldMarks(g, v, m.level, t % W.PERIOD, t);
    P.beacon(g, v, m.level.beacon, false, t);
    if (!run) return;
    P.pathDots(g, v, m.path, "cyan", 0.4, 1.8, 7);
    const q = still.matches ? 0.66 : ((now - m.from) / 3000) % 1.15, i = Math.min(run - 1, Math.floor(q * run)) * 2;
    P.pathDots(g, v, m.path.slice(Math.max(0, i - 28), i + 2), "ember", 0.8, 2.4, 5);
    const [sx, sy] = v.at(S.LAUNCH.x, S.LAUNCH.y), [x, y] = q <= 1 ? v.at(m.path[i], m.path[i + 1]) : [sx, sy];
    P.comet(g, x, y, 0.65);
  }

  // ---------- starting a level ----------
  function open(which) {
    clearTimeout(later);
    hud.classList.remove("menu"); hudMenu.hidden = true; hudMenu.textContent = ""; mini = [];
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (onMode) onMode(which);
    if (which === "daily") return openDaily();
    mode = which; day = null; save.last = which; persist();
    const m = save[mode];
    let i = m.done.findIndex((d, n) => !d && n <= m.reached);
    if (i < 0) i = m.done.every(Boolean) ? 0 : m.reached;
    tally = {};
    loadLevel(i);
  }
  function loadLevel(i) {
    idx = i; lvl = W.clone(MODES[mode].levels[i]);
    begin();
    // phones hide the help line under the buttons, so the first level says how to aim
    const how = i === 0 && touch() ? "Drag to aim, let go." : "";
    say([lvl.line || (how ? "" : `Level ${i + 1}: ${lvl.name}`), how].filter(Boolean).join(" "), lvl.line || how ? 8000 : 2600);
  }
  function openDaily() {
    mode = null; st = "loading"; lvl = null; placePlanets(); levelDots(); actions([]); hudRow.hidden = true;
    hudTop.textContent = "Orbit sling · daily"; say("Setting up today's level…", 0, true);
    clearTimeout(later);
    later = setTimeout(() => {                       // (a Friday takes a moment to check)
      if (!on || st !== "loading") return;
      day = DY.today(new Date()); lvl = day;
      const rec = loadDay(day.key);
      saved = solved(rec) ? rec : null; marks = rec && !saved ? [...rec.marks].map(() => false) : [];
      begin(); shots = marks.length; setHud();
      if (saved) showDay();
      else say(shots ? `Same attempt as before: ${plural(shots, "shot")} so far.` : day.line || "One level a day, the same for everyone.", day.line ? 7000 : 4000);
    }, 40);
  }
  function begin() {
    W.forget(lvl);
    st = "enter"; enterT = performance.now(); comet = null; trail = []; ghosts = []; path = []; angle = DEFAULT_AIM.angle; power = DEFAULT_AIM.power;
    shots = 0; misses = 0; clock = 0; paused = false; loss = null; hint = hintJob = null; told = {}; litT = 0; slowT = 0; drag = null;
    hudRow.hidden = false; hudPick.setAttribute("aria-expanded", "false"); hud.classList.remove("picking");
    hud.classList.remove("menu"); setDone(false);
    fit(); placePlanets(); levelDots(); setHud(); refreshActs();
    announce(day ? `Orbit sling ${levelName()}.` : `Level ${idx + 1} of ${MODES[mode].levels.length}: ${lvl.name}.`);
    sky.kick();
  }

  // ---------- flight ----------
  function launch() {
    if (st !== "aim") return;
    if (paused) { paused = false; refreshActs(); }
    shots++; if (day) { marks.push(false); if (!saved) saveDay(); }
    comet = W.launch(lvl, angle, power, clock); trail = []; path = [comet.x, comet.y]; st = "fly";
    acc = 0; slowUsed = false; slowT = 0; launchT = performance.now(); told = {};
    if (hudMsg.textContent) say("", 0);
    setHud();
    // what the worlds that run on a clock were doing at that moment, for those who cannot see it
    const doing = lvl.planets.filter((p) => p.sprint || p.wall).map((p) => p.sprint
      ? `${nm(p.w)} ${W.sprint(p, clock).on ? "sprinting" : "resting"}` : `${nm(p.w)} wall ${Math.round(W.printed(p, clock) * 100)} percent up`);
    announce(["Launched.", ...doing].join(" "));
    const [x, y] = toScreen(comet.x, comet.y);
    burst(x, y, 8, 100, [255, 138, 61]);
  }
  // skimming a world or the beacon, fast, and not about to hit it
  function skims() {
    if (Math.hypot(comet.vx, comet.vy) < 450 || comet.car) return false;
    const b = W.beacons(lvl);
    if (b.some((q, i) => !(comet.lit & (1 << i)) && Math.hypot(comet.x - q.x, comet.y - q.y) < S.BEACON_R + S.COMET_R + 14)) return true;
    for (const p of lvl.planets) {
      const q = W.pos(p, comet.t0 + comet.t);
      if (p.out == null && Math.hypot(comet.x - q.x, comet.y - q.y) - p.R < 14 + S.COMET_R) {
        const ghost = Object.assign({}, comet);
        for (let i = 0; i < 60; i++) { const r = W.step(ghost, lvl); if (r) return r.r === "hit"; }
        return true;
      }
    }
    return false;
  }
  function fly(dt) {
    let factor = 1;
    if (slowT > 0) {                                   // near miss: time leans back for a third of a second (the path is untouched)
      const u = 1 - slowT / SLOW;
      factor = 1 - (1 - SLOW_FACTOR) * Math.min(1, Math.min(u, 1 - u) * 4);
      slowT -= dt;
    }
    acc += dt * factor;
    let res = null, n = 0;
    while (acc >= S.H && !res) {
      acc -= S.H;
      res = W.step(comet, lvl);
      if (++n % 6 === 0) path.push(comet.x, comet.y);
      if (comet.ev) { onEvent(comet.ev); comet.ev = null; }
      if (!res && !slowUsed && !still.matches && n % 3 === 0 && skims()) { slowUsed = true; slowT = SLOW; }
    }
    clock = comet.t0 + comet.t;
    path.push(comet.x, comet.y);
    const [x, y] = toScreen(comet.x, comet.y);
    trail.push(comet.x, comet.y); if (trail.length > 56) trail.splice(0, 2);
    sky.addHeat(x, y, 0.22, 0);
    if (res) land(res, x, y);
  }
  function onEvent(ev) {
    const [x, y] = toScreen(comet.x, comet.y);
    if (ev === "spark") {
      burst(x, y, 10, 90, [255, 178, 122]); setHud();
      announce(`Spark. ${count(comet.sp)} of 3 this flight.`);
    } else if (ev === "beacon" && lvl.beacons && comet.lit !== 3) { burst(x, y, 16, 120, [255, 138, 61]); announce("One beacon lit. One to go."); }
    else if (!told[ev] && (ev === "catch" || ev === "bounce")) {
      told[ev] = true;
      announce(ev === "catch" ? `Caught by ${nm(3)}.` : "Bounced off the printed wall.");
    }
  }
  function land(res, x, y) {
    if (res.r === "hit") return hit();
    misses++;
    ghosts.push(path); if (ghosts.length > 3) ghosts.shift();
    let text = "Lost in space.";
    if (res.r === "crash") {
      text = `Crashed into ${nm(res.planet.w)}.`;
      burst(x, y, 20, 150, [255, 178, 122]);
      for (let k = 0; k < 10; k++) sky.addHeat(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30, 0.45, 0);
    }
    const shot = { angle: Math.atan2(comet.vy, comet.vx), power, t0: comet.t0 };
    shot.angle = angle;
    st = "aim"; comet = null; trail = [];
    let learned = "";
    if (lvl.planets.some((p) => p.learn)) {
      loss = W.learn(lvl, shot);
      learned = loss.after < loss.before - 0.005 ? ` ${nm(1)} adjusted its pull: loss ${loss.before.toFixed(2)} to ${loss.after.toFixed(2)}.` : "";
      if (hint || hintJob) { hint = null; startHint(); }
    }
    say(text, 2200, true); announce(text + learned);
    setHud(); refreshActs();
  }
  function hit() {
    st = "solved"; litT = performance.now(); slowT = 0;
    ghosts = []; hint = hintJob = null;
    const [bx, by] = toScreen(W.beacons(lvl)[0].x, W.beacons(lvl)[0].y);
    burst(bx, by, 26, 170, [255, 138, 61]);
    const got = comet.sp, first = shots === 1 ? " first try" : "";
    if (day) return dayHit(got);
    const m = save[mode], before = count(m.sp[idx]);
    m.done[idx] = 1; m.sp[idx] |= got; m.reached = Math.max(m.reached, Math.min(idx + 1, MODES[mode].levels.length - 1)); persist();
    if (tally[idx] == null) tally[idx] = shots;
    const now = count(m.sp[idx]);
    const sparks = now > before ? ` ${now} of 3 sparks.` : got ? " Sparks already yours." : "";
    say(`Beacon lit${first}.${sparks}`);
    comet = null; setHud(); levelDots(); refreshActs();
  }
  function nextIndex() {
    const m = save[mode], n = MODES[mode].levels.length;
    if (idx + 1 < n) return idx + 1;
    const gap = m.done.findIndex((d) => !d);
    return gap < 0 ? null : gap;
  }
  function next() {
    const i = nextIndex();
    if (i == null) return win();
    loadLevel(i);
  }
  function win() {
    st = "won"; comet = null;
    const m = save[mode], n = MODES[mode].levels.length, sp = m.sp.reduce((a, b) => a + count(b), 0);
    const all = Object.keys(tally).length === n;
    totalShots = all ? Object.values(tally).reduce((a, b) => a + b, 0) : 0;
    let tail = "";
    if (all) {
      const key = mode === "classic" ? "nk.sling.best" : "nk.sling.best.wild", best = +read(key) || 0;
      if (!best || totalShots < best) write(key, totalShots);
      tail = ` In ${plural(totalShots, "shot")}${best && best < totalShots ? `, your best is ${best}` : best && totalShots < best ? ", a new best" : ""}.`;
    }
    say(`All ${n === 10 ? "ten" : "five"} beacons lit.${tail} ${sp} of ${n * 3} sparks.`);
    W.beacons(lvl).forEach((b) => { const [x, y] = toScreen(b.x, b.y); burst(x, y, 40, 220, [255, 138, 61]); });
    litT = performance.now(); refreshActs();
  }
  function skip() {
    if (day || misses < 10 || idx >= MODES[mode].levels.length - 1) return;
    save[mode].reached = Math.max(save[mode].reached, idx + 1); persist();
    loadLevel(idx + 1);
  }

  // ---------- hint: find a shot that works right now, a little at a time so nothing stutters ----------
  function startHint() {
    if (misses < 6 || hint) return;
    const timed = lvl.planets.some((p) => p.rail || p.sprint || p.wall);
    hintJob = { timed, m: 0, a: -90, hits: [] };
    refreshActs();
  }
  function hintSlice() {
    const j = hintJob, until = performance.now() + 5, base = j.timed ? clock : 0;
    while (j && performance.now() < until) {
      const t0 = (base + j.m) % W.PERIOD;
      for (let p = 0.14; p <= 0.98; p += 0.06) {
        const r = W.fly(lvl, (j.a * Math.PI) / 180, p, t0);
        if (r.r === "hit") j.hits.push({ a: j.a, p, t0 });
      }
      j.a += 1.5;
      if (j.a <= 90) continue;
      j.a = -90; j.m++;
      if (j.hits.length >= 4 || j.m >= (j.timed ? W.PERIOD : 1)) return foundHint();
    }
  }
  function foundHint() {
    const j = hintJob;
    hintJob = null;
    // the most forgiving one: the most neighbours that also work, and (with moving worlds) a little early or late still works
    let best = null, score = -1;
    for (const h of j.hits) {
      let v = j.hits.filter((o) => o.t0 === h.t0 && Math.abs(o.a - h.a) <= 3 && Math.abs(o.p - h.p) <= 0.07).length;
      if (j.timed) for (const d of [-0.25, 0.25]) if (W.simulate(lvl, (h.a * Math.PI) / 180, h.p, (h.t0 + d + W.PERIOD) % W.PERIOD) === "hit") v += 4;
      if (v > score) { score = v; best = h; }
    }
    if (!best) { say("No shot from here just now. Miss once more and ask again.", 3000); return refreshActs(); }
    const full = W.fly(lvl, (best.a * Math.PI) / 180, best.p, best.t0, { every: 4 }).path;
    hint = { t0: best.t0, timed: j.timed, angle: (best.a * Math.PI) / 180, power: best.p, path: full.slice(0, 2 * Math.ceil(full.length / 6)) };
    say(j.timed ? "Aim along the dots. Launch when the dial reaches the top." : "Aim along the dots.", 5000);
    refreshActs();
  }

  // ---------- daily result ----------
  function dayHit(got) {
    const run = day, fun = saved ? shots : 0;
    marks[marks.length - 1] = true;
    if (!saved) {
      saved = saveDay(got);
      write(STREAK, DY.streakAfter(loadStreak(), day.key));
    }
    say(`Beacon lit${shots === 1 ? " first try" : ""}.`);
    setHud(); refreshActs();
    clearTimeout(later);
    later = setTimeout(() => { if (on && day === run && st === "solved") showDay(fun); }, 1200);
  }
  const untilNext = () => {
    const m = Math.max(1, Math.ceil((86400000 - (Date.now() % 86400000)) / 60000));
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  function shareText(r) {
    const link = document.querySelector('link[rel="canonical"]'), sp = "✨".repeat(count(r.sp));
    return `Orbit Sling #${day.n} · ${plural(r.marks.length, "shot")}\n${[...r.marks].map((m) => (m === "1" ? "🟠" : "⚫")).join("")}${sp ? " " + sp : ""}\n${link ? link.href : location.origin + location.pathname}#/sling-daily`;
  }
  function copy(text) {
    const old = () => {                                  // plain http and older browsers have no clipboard API
      const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (_) {} t.remove(); return ok ? Promise.resolve() : Promise.reject();
    };
    return navigator.clipboard ? navigator.clipboard.writeText(text).catch(old) : old();
  }
  // while the result card is up, the aiming help and the world names step out of its way
  function setDone(v) { hud.classList.toggle("done", v); document.body.classList.toggle("done", v); if (!v) clearInterval(copiedT); }
  function showDay(funShots) {
    st = "card"; comet = null; msgT = 0;
    const r = saved, n = r.marks.length, sp = count(r.sp), streak = DY.streakNow(loadStreak(), day.key);
    setDone(true);
    shots = funShots || n; setHud(); refreshActs();
    hudMsg.classList.add("card");
    hudMsg.innerHTML = `<b>Orbit Sling #${day.n} · ${plural(n, "shot")}</b>` +
      `<span class="sq" role="img" aria-label="${n - 1} missed, then a hit">${[...r.marks].map((m) => `<i class="${m === "1" ? "hit" : ""}"></i>`).join("")}</span>` +
      `<span class="sparks" role="img" aria-label="${sp} of 3 sparks">${[0, 1, 2].map((i) => `<i class="${i < sp ? "kept" : ""}"></i>`).join("")}</span>` +
      (streak >= 2 ? `<span class="dim">${streak} days in a row</span>` : "") +
      (funShots ? `<span class="dim">this one, for fun: ${plural(funShots, "shot")}</span>` : "") +
      `<span class="dim">Next one in <span data-next>${untilNext()}</span></span>` +
      `<button type="button" class="pill" data-g="copy">Copy result</button>` +
      `<span><button type="button" class="run" data-g="fun">play again for fun</button> · <button type="button" class="run" data-g="quit">back to universe</button></span>`;
    announce(`Orbit Sling ${day.n}, solved in ${plural(n, "shot")}, ${sp} of 3 sparks.`);
    clearInterval(copiedT);
    copiedT = setInterval(() => { const el = hudMsg.querySelector("[data-next]"); if (el) el.textContent = untilNext(); }, 15000);
  }

  // ---------- buttons ----------
  function act(g, el) {
    if (g === "copy") copy(shareText(saved)).then(() => { el.textContent = "Copied"; announce("Copied."); }, () => (el.textContent = "Copy failed"));
    else if (g === "fun") { setDone(false); say("", 0); if (document.activeElement) document.activeElement.blur(); marks = []; begin(); }
    else if (g === "quit") stop("quit");
    else if (g === "next") next();
    else if (g === "again") loadLevel(idx);
    else if (g === "restart") { tally = {}; loadLevel(0); }
    else if (g === "daily") open("daily");
    else if (g === "hint") startHint();
    else if (g === "skip") skip();
    else if (g === "menu") menu();
    else if (g === "pause") togglePause();
  }
  function togglePause() {
    if (!moving() || (st !== "aim" && st !== "fly")) return;
    paused = !paused;
    if (paused) say("Paused.", 0);
    else if (hudMsg.textContent === "Paused.") say("", 0);
    refreshActs();
  }
  function onClick(e) {
    const b = e.target.closest("button");
    if (!b || !on) return;
    if (b.dataset.mode) return open(b.dataset.mode);
    if (b.dataset.g) return act(b.dataset.g, b);
    if (b.dataset.lv != null) { b.blur(); return loadLevel(+b.dataset.lv); }
    if (b === hudPick) {
      const show = hudPick.getAttribute("aria-expanded") !== "true";
      picker(show);
    }
  }

  // ---------- input ----------
  function pDown(e) {
    if (!on || st !== "aim" || e.target.closest("button, .hud-levels, .hud-msg.card")) return;
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (phone.matches && !hudLevels.hidden) picker(false);
    drag = { x: e.clientX, y: e.clientY, moved: false };
    document.body.classList.add("aiming");
  }
  function pMove(e) {
    if (!drag) return;
    const dx = drag.x - e.clientX, dy = drag.y - e.clientY; // pull back → shoot forward
    if (Math.hypot(dx, dy) < 8) return;
    drag.moved = true;
    const [vx, vy] = toVirtualVec(dx, dy);
    angle = Math.atan2(vy, vx);
    power = Math.max(0.05, Math.min(1, Math.hypot(dx, dy) / Math.max(120, Math.min(sky.size.W, sky.size.H) * 0.32)));
    sky.kick();
  }
  function pCancel() { drag = null; document.body.classList.remove("aiming"); }      // the browser took the touch (a system gesture): drop the aim, don't launch
  function pUp() {
    if (!drag) return;
    document.body.classList.remove("aiming");
    const moved = drag.moved; drag = null;
    if (moved) launch();
  }

  function onKey(e) {
    if (!on) return false;
    const k = e.key, onButton = !!(e.target && e.target.closest && e.target.closest("button"));
    if (k === "Escape") { stop("quit"); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;      // browser shortcuts (ctrl+R to reload) are not game keys
    if (k === "Tab" || ((k === "Enter" || k === " ") && onButton)) return false;   // a focused button presses itself
    if (st === "menu") {
      const picks = [...hudMenu.querySelectorAll(".pick")], at = picks.indexOf(document.activeElement);
      if (k === "1" || k === "2") picks[+k - 1].focus();
      else if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") picks[at < 0 ? 0 : 1 - at].focus();
      else if (k === "Enter") picks[at < 0 ? 0 : at].click();
      else return false;
      return true;
    }
    if (st === "loading" || st === "card") return false;
    const letter = k.length === 1 ? k.toLowerCase() : "";
    if (letter === "m" && !day) { menu(); return true; }
    if (st === "solved" || st === "won") {
      if (day) return false;
      if (letter === "r") { loadLevel(idx); return true; }
      if (st === "solved" && (letter === "n" || k === "Enter" || k === " ")) { next(); return true; }
      return false;
    }
    if (letter === "r") {
      if (st === "fly") { st = "aim"; comet = null; trail = []; setHud(); say("Cleared.", 1000); }
      else { angle = DEFAULT_AIM.angle; power = DEFAULT_AIM.power; ghosts = []; say("Cleared.", 1000); }
      return true;
    }
    if (letter === "p") { togglePause(); return true; }
    if (letter === "h") { startHint(); return true; }
    if (letter === "s") { skip(); return true; }
    if (st !== "aim") return ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k);
    const fine = e.shiftKey ? 0.25 : 1;
    if (k === "ArrowLeft") angle -= 0.035 * fine;
    else if (k === "ArrowRight") angle += 0.035 * fine;
    else if (k === "ArrowUp") power = Math.min(1, power + 0.04 * fine);
    else if (k === "ArrowDown") power = Math.max(0.05, power - 0.04 * fine);
    else if (k === " " || k === "Enter") launch();
    else return false;
    if (k.startsWith("Arrow")) {                        // for screen readers: where the sling points now
      const deg = Math.round((angle * 180) / Math.PI);
      announce(`Aim ${Math.abs(deg)} degrees ${deg > 0 ? "down" : "up"}, power ${Math.round(power * 100)} percent.`);
    }
    sky.kick();
    return true;
  }

  // the aim line is flown again only when something it depends on has changed
  let seen = { key: "", pts: [] };
  function preview() {
    const l = lvl.planets.find((p) => p.learn), clocked = lvl.planets.some((p) => p.rail || p.sprint || p.wall);
    const key = [mode, idx, day && day.key, angle, power, l && l.k, clocked ? Math.round(clock * 120) : 0].join();
    if (seen.key !== key || seen.lvl !== lvl) seen = { key, lvl, pts: W.preview(lvl, angle, power, clock, 0.6, 6) };
    return seen.pts;
  }

  // ---------- per frame: tick before the sky moves its worlds, draw after it has painted them ----------
  function tick(dt) {
    if (!on) return;
    const now = performance.now();
    if (msgT && now > msgT) { hudMsg.textContent = ""; msgT = 0; }
    if (!lvl || st === "menu" || st === "loading") return;
    if (hintJob) hintSlice();
    if (paused) return;
    if (st === "fly" && comet) fly(dt);
    else if (st === "enter") { if (now - enterT >= (still.matches ? 200 : 700)) { st = "aim"; clock = 0; } }
    else clock += dt;
    for (const p of lvl.planets) if (p.rail) placeWorld(p, st !== "enter");
  }

  function draw(ctx) {
    if (!on) return;
    const now = performance.now(), t = still.matches ? 0 : now / 1000;
    if (st === "menu") { mini.forEach((m) => drawMini(m, now)); return; }
    if (!lvl || st === "loading") return;
    const v = view(), [lx, ly] = v.at(S.LAUNCH.x, S.LAUNCH.y);
    const lighting = litT && (st === "solved" || st === "won" || st === "card");

    P.worldMarks(ctx, v, lvl, clock, still.matches ? 0 : clock);
    W.beacons(lvl).forEach((b, i) => {
      const done = lighting || (comet && comet.lit & (1 << i));
      P.beacon(ctx, v, b, !!done, t);
      if (lighting && !still.matches) P.bloom(ctx, v, b, (now - litT) / 700);
    });
    const have = kept(), flying = comet ? comet.sp : 0;
    (lvl.sparks || []).forEach((s, i) => {
      if (flying & (1 << i)) return;
      const [x, y] = v.at(s[0], s[1]);
      P.spark(ctx, x, y, Math.max(8, S.SPARK_R * map.s * 0.75), !!(have & (1 << i)), t);
    });
    if (st !== "card") P.labels(ctx, v, lvl, clock, loss);      // over the sparks: a moving name stays readable
    ctx.save(); ctx.beginPath(); ctx.rect(0, map.top - 8, sky.size.W, sky.size.H); ctx.clip();     // old trails never run over the words above
    P.ghosts(ctx, v, ghosts);
    ctx.restore();

    if (st === "enter") {
      const q = still.matches ? 1 : Math.min(1, (now - enterT) / 700), e = 1 - Math.pow(1 - q, 3);
      const sx = from ? from.x : lx, sy = from ? from.y : ly;
      P.comet(ctx, sx + (lx - sx) * e, sy + (ly - sy) * e, v.k);
      return;
    }
    if (st === "aim") {
      if (hint) P.hint(ctx, v, hint, clock);
      P.aim(ctx, v, preview(), power);
      P.comet(ctx, lx, ly, v.k);
      return;
    }
    if (st === "fly" && comet) {
      // the trail: brighter towards the comet
      for (let band = 0; band < 3; band++) {
        const from0 = Math.floor((band * trail.length) / 6) * 2, to = Math.floor(((band + 1) * trail.length) / 6) * 2;
        P.pathDots(ctx, v, trail.slice(from0, to + 2), "ember", [0.25, 0.45, 0.7][band], [1.6, 2.2, 2.8][band], 6);
      }
      const [x, y] = v.at(comet.x, comet.y);
      // a little stretch as it leaves the sling
      let stretch = null;
      const age = (now - launchT) / 180;
      if (age < 1 && !still.matches) {
        const [x2, y2] = v.at(comet.x + comet.vx * 0.03, comet.y + comet.vy * 0.03);
        stretch = [(x2 - x) * (1 - age), (y2 - y) * (1 - age)];
      }
      P.comet(ctx, x, y, v.k, stretch);
      P.beyond(ctx, x, y, map.top - 4, edge, v.k);       // high shots pass behind the words: keep pointing at them
    }
  }

  // ---------- in and out ----------
  function start(how, opts) {
    if (on) return;
    on = true; st = "off"; save = loadSave(); lvl = null; day = null; mode = null; told = {};
    from = sky.pend.visible ? { x: sky.pend.x, y: sky.pend.y } : null;
    document.body.classList.add("gaming");
    // lock the page while playing: no scrolling, pull-to-refresh or pinch; the board is pinned to the screen (see .gaming in the CSS)
    document.documentElement.classList.add("gaming"); window.scrollTo(0, 0);
    inerted = [$(".skip"), $(".top"), $("#universe"), $("#session")].filter((el) => el && !el.inert);
    inerted.forEach((el) => (el.inert = true));
    hud.hidden = false;
    sky.mode = "game"; sky.hidePendulum(); sky.layout();
    [0, 250, 700].forEach((ms) => setTimeout(() => { if (on) window.scrollTo(0, 0); }, ms));      // the terminal may still be scrolling to its last line
    addQuit();
    window.addEventListener("pointerdown", pDown, true);
    window.addEventListener("pointermove", pMove, true);
    window.addEventListener("pointerup", pUp, true);
    window.addEventListener("pointercancel", pCancel, true);
    hud.addEventListener("click", onClick);
    fit();
    const which = opts && (opts.daily ? "daily" : opts.mode);
    if (which) open(which); else menu();
    sky.kick();
  }
  function addQuit() {
    if (quitBtn) return;
    quitBtn = document.createElement("button");
    quitBtn.type = "button"; quitBtn.className = "pill ghost hud-quit";
    quitBtn.innerHTML = touch() ? "quit" : '<span class="kbd">esc</span> quit';
    quitBtn.addEventListener("click", () => stop("quit"));
    document.body.appendChild(quitBtn);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }

  function stop(why) {
    if (!on) return;
    const stats = { level: idx + 1, shots: totalShots, daily: !!day, solved: !!(day && solved(loadDay(day.key))) };
    on = false; st = "off"; comet = null; drag = null; hint = hintJob = null; mini = []; lvl = null; totalShots = 0;
    clearTimeout(later); setDone(false);
    document.body.classList.remove("gaming", "aiming");
    document.documentElement.classList.remove("gaming");
    inerted.forEach((el) => (el.inert = false)); inerted = [];
    hud.hidden = true; hud.classList.remove("menu", "has-acts", "picking"); hudMsg.textContent = ""; hudMsg.classList.remove("card");
    hudMenu.textContent = ""; hudMenu.hidden = true; hudActs.textContent = ""; hudSr.textContent = "";
    if (quitBtn) { quitBtn.remove(); quitBtn = null; }
    window.removeEventListener("pointerdown", pDown, true);
    window.removeEventListener("pointermove", pMove, true);
    window.removeEventListener("pointerup", pUp, true);
    window.removeEventListener("pointercancel", pCancel, true);
    hud.removeEventListener("click", onClick);
    sky.planets.forEach((p) => { p.tx = p.sx; p.ty = p.sy; p.tR = p.sR; p.release = true; p.el.classList.remove("off"); });
    sky.mode = "idle"; sky.layout();
    sky.resetPendulum();
    if (onExit) onExit(why, stats);
  }

  function resize() { if (!on) return; fit(); if (lvl) placePlanets(); if (st !== "menu" && lvl) { levelDots(); } }

  return { start, stop, draw, tick, onKey, resize, active: () => on, onExit: (f) => (onExit = f), onMode: (f) => (onMode = f),
    // for tests: what is on the board right now
    peek: () => ({ st, mode, idx, shots, misses, clock, angle, power, paused, level: lvl, comet, hint, ghosts: ghosts.length, map, view: map.s, slow: slowT > 0, loss }),
    set: (a, p) => { angle = a; power = p; } };
})();
