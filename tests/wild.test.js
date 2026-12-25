// node tests/wild.test.js — Wild Orbits: every level is solvable at a sensible rate, at most moments of its clock;
// in both modes one hitting shot takes all three stars, but most take fewer; the learning world stays in bounds and helps; plain levels
// behave exactly as in Classic.
// Each level is its own job, shared out over the processor's cores (about 20 s on four).
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const S = require("../js/game/core.js"), W = require("../js/game/wild.js");
const DEG = Math.PI / 180, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };
const timed = (l) => l.planets.some((p) => p.rail || p.sprint || p.wall);

function solve(lvl, moments, da) {
  let hits = 0, total = 0, sparks = 0, full = 0;
  const per = [];
  for (let m = 0; m < moments; m++) {
    let h = 0, n = 0;
    for (let a = -90; a <= 90; a += da) for (let p = 0.1; p <= 1.0001; p += 0.06) {
      const r = W.fly(lvl, a * DEG, p, (m * W.PERIOD) / moments);
      n++; if (r.r === "hit") { h++; sparks |= r.sp; if (r.sp === 7) full++; }
    }
    hits += h; total += n; per.push((100 * h) / n);
  }
  return { share: (100 * hits) / total, per, sparks, full: full / hits, good: per.filter((v) => v >= 0.4).length / per.length };
}
const show = (tag, i, lvl, r) => `${tag} ${String(i + 1).padStart(2)} ${lvl.name.padEnd(22)} solutions ${r.share.toFixed(2)}%  good moments ${(100 * r.good).toFixed(0)}%  all three stars: ${(100 * r.full).toFixed(0)}% of hits`;

function classic(i, say) {
  const lvl = S.LEVELS[i], r = solve(lvl, 1, 1);
  say(show("classic", i, lvl, r));
  check(lvl.sparks.length === 3 && r.full >= 0.04 && r.full <= 0.35, `classic ${i + 1}: one shot takes all three stars in ${(100 * r.full).toFixed(1)}% of hits`);
}
function wild(i, say) {
  const lvl = W.LEVELS[i], r = solve(lvl, timed(lvl) ? 5 : 1, 1.5);
  say(show("wild   ", i, lvl, r));
  check(r.share >= (i < 5 ? 1.2 : 0.8) && r.share <= 4.5, `wild ${i + 1}: share ${r.share.toFixed(2)}% is outside its band`);
  check(r.good >= 0.6, `wild ${i + 1}: too few good moments`);
  check(lvl.sparks.length === 3 && r.full >= 0.04 && r.full <= 0.35, `wild ${i + 1}: one shot takes all three stars in ${(100 * r.full).toFixed(1)}% of hits`);
  check(!!lvl.line === i < 5, `wild ${i + 1}: levels 1 to 5 each have one line`);
  // the straight shot the sling starts with never does it, whenever it is let go
  for (let t = 0; t < W.PERIOD; t += 1.25) check(W.fly(lvl, 0, 0.5, t).r !== "hit", `wild ${i + 1}: the first, straight shot hits`);
  if (!lvl.planets.some((p) => p.learn)) return;
  const near = [];
  for (let a = -90; a <= 90; a += 2) for (let p = 0.15; p <= 1; p += 0.08) {
    const r = W.fly(lvl, a * DEG, p, 0);
    if (r.r !== "hit" && r.min < 150) near.push({ angle: a * DEG, power: p, t0: 0 });
  }
  let tried = 0, won = 0;
  for (let j = 0; j < near.length; j += Math.max(1, (near.length / 30) | 0)) {
    const l = W.clone(lvl), shot = near[j];
    tried++;
    for (let k = 0; k < 10; k++) {
      const res = W.learn(l, shot);
      check(res.after <= res.before + 1e-9 && res.k >= W.K_MIN && res.k <= W.K_MAX, "learning went the wrong way or out of bounds");
      if (W.fly(l, shot.angle, shot.power, 0).r === "hit") { won++; break; }
    }
  }
  say(`wild    ${i + 1}: ${won}/${tried} near misses became hits by repeating them`);
  check(won / tried > 0.5, `wild ${i + 1}: learning does not help enough`);
  for (const k of [W.K_MIN, W.K_MAX]) {
    const l = W.clone(lvl); l.planets.find((p) => p.learn).k = k;
    check(solve(l, timed(l) ? 2 : 1, 3).share > 0.5, `wild ${i + 1}: not solvable once it has learned k=${k}`);
  }
}

if (!isMainThread) {
  const [kind, i] = workerData, lines = [];
  (kind === "classic" ? classic : wild)(i, (l) => lines.push(l));
  parentPort.postMessage({ lines, fails });
} else {
  // a level without any rule flies exactly like Classic
  for (const lvl of S.LEVELS) for (let a = -80; a <= 80; a += 7) for (let p = 0.1; p <= 1; p += 0.11) {
    const x = S.launch(a * DEG, p), y = W.launch(lvl, a * DEG, p, 3.7);
    for (let i = 0; i < 2000; i++) {
      const r = S.step(x, lvl), q = W.step(y, lvl);
      if (x.x !== y.x || x.y !== y.y || (r && r.r) !== (q && q.r)) { fails.push("plain level differs from the core engine"); break; }
      if (r) break;
    }
  }

  // the first five introduce one world each, alone; the last uses all five
  W.LEVELS.slice(0, 5).forEach((l, i) => check(l.planets.length === 1 && l.planets[0].w === i, `wild ${i + 1} should be world ${i} alone`));
  check(new Set(W.LEVELS[9].planets.map((p) => p.w)).size === 5, "wild 10 uses all five");

  const jobs = [...S.LEVELS.map((_, i) => ["classic", i]), ...W.LEVELS.map((_, i) => ["wild", i])], done = new Array(jobs.length);
  let next = 0;
  const run = () => {
    if (next >= jobs.length) return Promise.resolve();
    const n = next++;
    return new Promise((ok, no) => new Worker(__filename, { workerData: jobs[n] }).on("message", (m) => (done[n] = m)).on("error", no).on("exit", ok)).then(run);
  };
  Promise.all(Array.from({ length: Math.max(1, require("os").cpus().length) }, run)).then(() => {
    done.forEach((m) => { m.lines.forEach((l) => console.log(l)); fails.push(...m.fails); });
    console.log(fails.length ? "FAILED\n" + [...new Set(fails)].join("\n") : "wild: all pass");
    process.exit(fails.length ? 1 : 0);
  });
}
