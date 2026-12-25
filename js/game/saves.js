/* GAME, saves — what the parts of Orbit Sling share: the state of play, the page's own elements, the two modes, and what is
   remembered between visits (progress, today's daily, the streak).
   The game is found by shaking or yanking the pendulum, or with `sling` in the terminal, and fetched then (js/site/main.js). In order:
     core (physics, Classic) · wild (the five world rules) · days + daily (one level a day) · draw (the board's painting)
     saves · board · hud · chooser · result · levels · flight · input · game
   Uses lib/, core, wild, daily, draw, sky. Offers NK.gameParts: `state` (G) and `saves`. */
window.NK = window.NK || {};
NK.gameParts = {};

(function () {
  "use strict";
  const { $, touch } = NK.page, S = NK.sling, W = NK.wild, DY = NK.daily, P = NK.slingDraw, sky = NK.sky;
  const el = {
    hud: $("#hud"), hudTop: $("#hud-top"), hudRow: $("#hud-row"), hudSparks: $("#hud-sparks"), hudLevels: $("#hud-levels"),
    hudPick: $("#hud-pick"), hudMsg: $("#hud-msg"), hudMenu: $("#hud-menu"), hudActs: $("#hud-acts"), hudHelp: $("#hud-help"), hudSr: $("#hud-sr")
  };
  const still = matchMedia("(prefers-reduced-motion: reduce)"), phone = matchMedia("(max-width:760px)");
  const MODES = {
    classic: { name: "Classic", line: "One rule: gravity.", levels: S.LEVELS },
    wild: { name: "Wild Orbits", line: "Every world has a mind of its own.", levels: W.LEVELS }
  };
  const DEFAULT_AIM = { angle: 0, power: 0.5 };       // dead ahead: hits nothing by itself, on any level

  const G = {
    on: false, st: "off",                             // st: menu | loading | enter | aim | fly | solved | won | card
    mode: null, idx: 0, lvl: null, day: null,         // the mode and level being played, or today's daily
    shots: 0, misses: 0, angle: DEFAULT_AIM.angle, power: DEFAULT_AIM.power,
    comet: null, trail: [], path: [], ghosts: [],     // the flight, its last bit, all of it, and the last three misses
    clock: 0, paused: false, acc: 0,                  // the worlds' clock (s); time not yet flown
    enterT: 0, from: null, msgT: 0, litT: 0, launchT: 0,      // moments: level opened, message ends, beacon lit, launched
    slowT: 0, slowUsed: false,                        // the near miss: how much slow motion is left
    loss: null, hint: null, hintJob: null, told: {}, tally: {},      // tally: shots per level, for the total
    map: { s: 1, ox: 0, oy: 0, rot: false }, edge: 0,         // board → screen; nothing is written below edge
    drag: null, quitBtn: null, inerted: [], mini: [], copiedT: 0, later: 0, totalShots: 0,
    onExit: null, onMode: null, stop: null,           // told to js/site/main.js; the way out (game.js)
    marks: [], saved: null,                           // daily: one entry per shot (true = hit), today's stored result
    warm: false,                                      // the very first level, played before anything is chosen
    save: null, starsDue: false                       // starsDue: the one line about the stars still has to be said
  };

  const burst = (...a) => { if (!still.matches) sky.spark(...a); };      // reduced motion: no flying embers

  // ---------- what is remembered ----------
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (_) { return null; } };
  const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} };
  const STORE = "nk.sling.save", DAILY = "nk.sling.daily", STREAK = "nk.sling.streak";
  const count = (mask) => (mask & 1) + ((mask >> 1) & 1) + ((mask >> 2) & 1);
  function loadSave() {
    const raw = read(STORE) || {}, out = { last: raw.last === "wild" ? "wild" : "classic", stars: raw.stars ? 1 : 0 };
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
    const out = { last: G.save.last, stars: G.save.stars };
    for (const m in MODES) out[m] = { reached: G.save[m].reached, done: G.save[m].done.join(""), sp: G.save[m].sp };
    write(STORE, out);
  }
  function loadDay(key) {
    const r = read(DAILY);
    return r && r.key === key && typeof r.marks === "string" && /^0*1?$/.test(r.marks) ? { key, marks: r.marks, sp: Number.isInteger(r.sp) && r.sp >= 0 && r.sp < 8 ? r.sp : 0 } : null;
  }
  const solved = (r) => !!r && r.marks.endsWith("1");
  // saved from the first launch, so leaving and coming back continues the same attempt
  function saveDay(sp) {
    const r = { key: G.day.key, marks: G.marks.map((h) => (h ? "1" : "0")).join(""), sp: sp || 0 };
    write(DAILY, r);
    return r;
  }
  const loadStreak = () => { const r = read(STREAK); return r && typeof r.last === "string" && /^\d{4}-\d\d-\d\d$/.test(r.last) && Number.isInteger(r.n) && r.n > 0 ? r : null; };
  const kept = () => (G.day ? (G.saved ? G.saved.sp : 0) : G.save[G.mode].sp[G.idx]);
  // the level after this one, or the first still unsolved; null when all are lit
  function nextIndex() {
    const m = G.save[G.mode], n = MODES[G.mode].levels.length;
    if (G.idx + 1 < n) return G.idx + 1;
    const gap = m.done.findIndex((d) => !d);
    return gap < 0 ? null : gap;
  }

  NK.gameParts.state = G;
  NK.gameParts.saves = {
    S, W, DY, P, sky,                                 // physics, wild rules, daily, painting, and the canvas they are painted on
    $, touch, ...el, still, phone, MODES, DEFAULT_AIM, burst,
    read, write, DAILY, STREAK, count, loadSave, persist, loadDay, solved, saveDay, loadStreak, kept, nextIndex
  };
})();
