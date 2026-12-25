// node tools/build-daily.js [weeks] — chooses the daily levels of Orbit Sling and writes js/game/days.js.
// For every day it tries seeds until a board is fair (never solved by aiming straight at the beacon), about as hard as
// js/game/daily.js asks for that weekday (simulated newcomers play it), and has room for three stars that one winning
// shot can take. On the easy days the stars show a way through; from Wednesday on they lie on a harder way than the usual one.
// Days already in js/game/days.js stay as they are, so a longer table only adds weeks; delete the file to choose afresh.
// It uses every processor core and takes about half an hour for a year. Then run: node tests/daily.test.js
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const fs = require("fs"), path = require("path"), os = require("os");
const S = require("../js/game/core.js"), W = require("../js/game/wild.js"), D = require("../js/game/daily.js");
const DEG = Math.PI / 180, { LAUNCH, SPARK_R, VW, VH } = S, CELL = D.CELL;

const timed = (l) => l.planets.some((p) => p.rail || p.sprint || p.wall);
const normal = (rand) => Math.sqrt(-2 * Math.log(rand() + 1e-9)) * Math.cos(2 * Math.PI * rand());

// a newcomer: aims near the beacon, corrects by how close the last shot came, tries something else when stuck
function newcomer(lvl0, rand, most) {
  const N = () => normal(rand), lvl = W.clone(lvl0), b = lvl.beacon, at = Math.atan2(b.y - LAUNCH.y, b.x - LAUNCH.x);
  let A = at + N() * 0.15, P = 0.55 + N() * 0.15, best = null, stale = 0;
  for (let n = 1; n < most; n++) {
    const angle = A + N() * 0.02, power = Math.max(0.05, Math.min(1, P + N() * 0.02)), t0 = rand() * W.PERIOD;
    const r = W.fly(lvl, angle, power, t0);
    if (r.r === "hit") return n;
    W.learn(lvl, { angle, power, t0 });
    if (!best || r.min < best.min) { best = { angle, power, min: r.min }; stale = 0; } else stale++;
    if (stale > 4) { A = at + N() * 0.9; P = 0.25 + rand() * 0.7; best = null; stale = 0; }
    else { const w = Math.min(1, best.min / 250); A = best.angle + N() * (0.03 + 0.25 * w); P = best.power + N() * (0.02 + 0.15 * w); }
  }
  return most;
}
function crowd(lvl, players, rand) {
  const c = Array.from({ length: players }, () => newcomer(lvl, rand, 30)).sort((x, y) => x - y);
  return { shots: c[players >> 1], stuck: c.filter((n) => n >= 30).length / players, first: c.filter((n) => n === 1).length / players };
}

function straight(lvl) {
  for (const b of W.beacons(lvl)) {
    const a = Math.atan2(b.y - LAUNCH.y, b.x - LAUNCH.x);
    for (let p = 0.1; p <= 1.0001; p += 0.015) for (const t of timed(lvl) ? [0, 2.5, 5, 7.5] : [0]) if (W.fly(lvl, a, p, t).r === "hit") return true;
  }
  return false;
}
// every winning shot on a grid of angles, strengths and moments
function winners(lvl, da, dp, moments) {
  const out = [];
  let total = 0;
  for (let m = 0; m < moments; m++) for (let a = -88; a <= 88; a += da) for (let p = 0.12; p <= 1; p += dp) {
    const t0 = (m * W.PERIOD) / moments, r = W.fly(lvl, a * DEG, p, t0, { every: 2 });
    total++;
    if (r.r === "hit") out.push({ a: a * DEG, p, t0, path: r.path, way: way(lvl, r.path) });
  }
  return { list: out, share: out.length / total };
}
// which side of every world a shot passes: shots with the same answer are the same idea
function way(lvl, xy) {
  return lvl.planets.map((q) => {
    let at = 2, near = 1e9;
    for (let i = 2; i < xy.length; i += 2) { const d = (xy[i] - q.x) ** 2 + (xy[i + 1] - q.y) ** 2; if (d < near) { near = d; at = i; } }
    return (xy[at] - xy[at - 2]) * (q.y - xy[at + 1]) - (xy[at + 1] - xy[at - 1]) * (q.x - xy[at]) > 0 ? "L" : "R";
  }).join("");
}

// three places along one winning shot. teach: near the usual way; otherwise the shot must go another way.
function stars(lvl, won, teach, rand, until) {
  const count = {};
  won.forEach((h) => (count[h.way] = (count[h.way] || 0) + 1));
  const usual = Object.keys(count).sort((x, y) => count[y] - count[x])[0];
  let heroes = teach ? won : won.filter((h) => h.way !== usual);
  if (heroes.length < 6) heroes = won;            // there is only one idea here: at least ask for precision
  const clear = (x, y) => x >= 90 && x <= VW - 90 && y >= 90 && y <= VH - 90 && Math.hypot(x - LAUNCH.x, y - LAUNCH.y) > 230 &&
    W.beacons(lvl).every((b) => Math.hypot(x - b.x, y - b.y) > 120) &&
    lvl.planets.every((p) => { const b = D.room(p), g = SPARK_R + 10; return (p.wall ? Math.hypot(x - p.x, y - p.y) < p.R + g || (Math.abs(x - p.wall.x1) < g + 14 && y > b[1] - g && y < b[3] + g) : p.rail ? x > b[0] - g && x < b[2] + g && y > b[1] - g && y < b[3] + g : Math.hypot(x - p.x, y - p.y) < (b[2] - b[0]) / 2 + g) === false; });
  const goal = teach ? 0.14 : 0.07, moves = timed(lvl);
  let best = null, top = -9;
  while (Date.now() < until) {
    const h = heroes[Math.floor(rand() * heroes.length)], spots = [];
    for (let n = 0; n < 24 && spots.length < 3; n++) {
      const i = 2 * Math.floor(rand() * (h.path.length / 2)), x = Math.round(h.path[i] / CELL) * CELL, y = Math.round(h.path[i + 1] / CELL) * CELL;
      if (Math.hypot(x - h.path[i], y - h.path[i + 1]) < SPARK_R - 2 && clear(x, y) && spots.every((s) => Math.hypot(s[0] - x, s[1] - y) > 130)) spots.push([x, y]);
    }
    if (spots.length < 3) continue;
    const l = Object.assign({}, lvl, { sparks: spots.sort((a, b) => a[0] - b[0]) });
    // still all three when the aim is a little off
    let steady = 0, n = 0;
    for (const da of [-0.45, 0, 0.45]) for (const dp of [-0.01, 0, 0.01]) for (const dt of moves ? [-0.12, 0.12] : [0]) {
      const r = W.fly(l, h.a + da * DEG, h.p + dp, (h.t0 + dt + W.PERIOD) % W.PERIOD); n++;
      if (r.r === "hit" && r.sp === 7) steady++;
    }
    if (steady < n * 0.75) continue;
    let all = 0, none = 0, easy = 0, seen = 0;
    for (let i = 0; i < won.length; i += Math.max(1, won.length / 160)) {
      const w = won[Math.floor(i)], sp = W.fly(l, w.a, w.p, w.t0).sp; seen++;
      if (sp === 7) { all++; if (w.way === usual) easy++; }
      if (!sp) none++;
    }
    if (all / seen > 0.35) continue;
    const score = -Math.abs(Math.log((all / seen + 0.005) / goal)) - (teach ? Math.max(0, none / seen - 0.4) * 2 : (2 * easy) / Math.max(1, all));
    if (score > top) { top = score; best = { spots: l.sparks, all: all / seen }; if (score > -0.25) break; }
  }
  return best;
}

function choose(day, week) {
  const kind = D.WEEK[day], rand = S.rng(`choose:${day}:${week}`), teach = day === 1 || day === 2, limit = kind.stuck;
  let spare = null;
  for (let seed = 0; seed < 6000; seed++) {
    const lvl = D.build(day, week, seed);
    if (!lvl || straight(lvl)) continue;
    const first = crowd(lvl, 7, rand);
    if (first.shots < kind.shots - 5 || first.shots > kind.shots + 9) continue;
    const quick = crowd(lvl, 30, rand);
    if (Math.abs(quick.shots - kind.shots) > 4 || quick.stuck > limit + 0.12) continue;
    const real = crowd(lvl, 160, rand);
    if (Math.abs(real.shots - kind.shots) > 1.5 || real.stuck > limit || real.first > 0.06) continue;
    const won = winners(lvl, timed(lvl) ? 2 : 1, timed(lvl) ? 0.05 : 0.03, timed(lvl) ? 5 : 1);
    if (won.list.length < 12) continue;
    const s = stars(lvl, won.list, teach, rand, Date.now() + 1800);
    if (!s) continue;
    const got = { day, week, seed, entry: D.write(seed, s.spots), shots: real.shots, stuck: real.stuck, all: s.all, tries: seed };
    if (s.all >= 0.02) return got;
    spare = spare || got;
  }
  return spare;
}

if (isMainThread) {
  const weeks = +process.argv[2] || 52, todo = [], out = new Array(weeks * 7);
  let old = [];
  try { old = require("../js/game/days.js"); } catch (_) {}
  for (let w = 0; w < weeks; w++) for (let d = 0; d < 7; d++) {
    const entry = old[w * 7 + d], lvl = entry && D.build(d, w, D.read(entry).seed);
    if (lvl && !straight(lvl)) out[w * 7 + d] = { day: d, week: w, entry }; else todo.push([d, w]);
  }
  console.log(`${out.filter(Boolean).length} days kept, ${todo.length} to choose`);
  const only = process.env.CORES ? +process.env.CORES : os.cpus().length, t = Date.now();
  let left = todo.length;
  const done = () => {
    if (out.some((e) => !e)) { console.log("no level found for: " + out.map((e, i) => (e ? "" : i)).filter((i) => i !== "").join(", ")); process.exit(1); }
    const lines = [];
    for (let w = 0; w < weeks; w++) lines.push("    " + JSON.stringify(out.slice(w * 7, w * 7 + 7).map((e) => e.entry)).slice(1, -1));
    fs.writeFileSync(path.join(__dirname, "../js/game/days.js"),
      `/* ORBIT SLING — the daily levels, one line a week from Sunday to Saturday: "seed.star.star.star" (see js/game/daily.js).\n   Written by tools/build-daily.js; do not edit by hand. */\n(function (root) {\n  const DAYS = [\n${lines.join(",\n")}\n  ];\n  if (typeof module !== "undefined" && module.exports) module.exports = DAYS;\n  else root.NK.slingDays = DAYS;\n})(typeof window !== "undefined" ? window : globalThis);\n`);
    for (let d = 0; d < 7; d++) {
      const m = out.filter((e) => e.day === d && e.shots), mid = (k) => m.map((e) => e[k]).sort((a, b) => a - b);
      if (!m.length) continue;
      const s = mid("shots"), k = mid("stuck"), a = mid("all");
      console.log(`${D.WEEK[d].name.padEnd(10)} shots ${s[0]}-${s[s.length - 1]}, typical ${s[s.length >> 1]} · stuck after 30: ${(100 * k[k.length >> 1]).toFixed(0)}% (most ${(100 * k[k.length - 1]).toFixed(0)}%) · all stars in ${(100 * a[0]).toFixed(0)}-${(100 * a[a.length - 1]).toFixed(0)}% of winning shots`);
    }
    console.log(`${out.length} days in ${Math.round((Date.now() - t) / 1000)}s`);
    process.exit(0);
  };
  if (!left) done();
  for (let i = 0; i < only; i++) {
    const w = new Worker(__filename, { workerData: 1 }), next = () => (todo.length ? w.postMessage(todo.shift()) : 0);
    w.on("message", (m) => { out[m.week * 7 + m.day] = m.got; if (process.env.SHOW) console.log(JSON.stringify(m.got)); if (!--left) done(); next(); });
    w.on("error", (e) => { console.error(e); process.exit(1); });
    next();
  }
} else if (workerData) parentPort.on("message", ([day, week]) => parentPort.postMessage({ day, week, got: choose(day, week) }));
