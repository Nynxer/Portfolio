// node tests/daily.test.js — the daily levels: every one in js/game/days.js can be solved, not by aiming straight at the
// beacon, and one winning shot takes all three stars; the table starts over without a gap; the streak counts days in a row.
// The days are shared out over the processor's cores.
const { Worker, isMainThread, parentPort, workerData } = require("worker_threads");
const S = require("../js/game/core.js"), W = require("../js/game/wild.js"), D = require("../js/game/daily.js"), DAYS = require("../js/game/days.js");
const DAY = 864e5, DEG = Math.PI / 180, START = S.EPOCH - new Date(S.EPOCH).getUTCDay() * DAY;      // the Sunday the table starts on
const dayAt = (i) => new Date(START + i * DAY);

function look(i) {
  const l = D.today(dayAt(i)), bad = [], timed = l.planets.some((p) => p.rail || p.sprint || p.wall), moments = timed ? 5 : 1;
  if (!l.beacon || !l.line || l.sparks.length !== 3) return { i, bad: ["does not build"] };
  let hits = 0, total = 0, all = 0;
  for (let m = 0; m < moments; m++) for (let a = -88; a <= 88; a += timed ? 2 : 1) for (let p = 0.12; p <= 1; p += timed ? 0.05 : 0.03) {
    const r = W.fly(l, a * DEG, p, (m * W.PERIOD) / moments);
    total++; if (r.r === "hit") { hits++; if (r.sp === 7) all++; }
  }
  const at = Math.atan2(l.beacon.y - S.LAUNCH.y, l.beacon.x - S.LAUNCH.x);
  for (let p = 0.1; p <= 1; p += 0.09) if (W.fly(l, at, p, 0).r === "hit") { bad.push("aiming straight at the beacon hits"); break; }
  if (hits < 8) bad.push(`only ${hits} winning shots`);
  if (!all) bad.push("no single shot takes all three stars");
  return { i, bad, share: (100 * hits) / total };
}

if (!isMainThread) parentPort.postMessage(workerData.map(look));
else {
  const fails = [], check = (ok, what) => { if (!ok) fails.push(what); };
  check(DAYS.length % 7 === 0 && DAYS.length >= 7, "the table is not whole weeks");
  const n = (s) => S.dayNumber(new Date(s));
  check(n("2026-12-31T23:59:59Z") === 0 && n("2027-01-01T00:00:00Z") === 1 && n("2027-01-12T12:00:00Z") === 12, "numbering");
  const same = (a, b) => JSON.stringify([a.planets, a.beacon, a.sparks]) === JSON.stringify([b.planets, b.beacon, b.sparks]);
  for (const i of [0, 5, DAYS.length - 1]) {
    check(same(D.today(dayAt(i)), D.today(new Date(+dayAt(i) + DAY - 1))), "not stable within the day");
    check(same(D.today(dayAt(i)), D.today(dayAt(i + DAYS.length))), "the table does not start over");
  }
  check(D.today(dayAt(-3)).planets.length > 0, "days before the table");
  let s = D.streakAfter(null, "2027-01-30");
  check(s.n === 1 && D.streakNow(s, "2027-01-30") === 1, "streak starts at 1");
  s = D.streakAfter(s, "2027-01-31"); s = D.streakAfter(s, "2027-02-01");
  check(s.n === 3 && D.streakNow(s, "2027-02-02") === 3, "streak across a month");
  check(D.streakAfter(s, "2027-02-01").n === 3, "the same day twice counts once");
  check(D.streakNow(s, "2027-02-03") === 0 && D.streakAfter(s, "2027-02-03").n === 1, "a missed day starts again");

  const cores = require("os").cpus().length, all = DAYS.map((_, i) => i);
  Promise.all(Array.from({ length: cores }, (_, c) => new Promise((ok, no) =>
    new Worker(__filename, { workerData: all.filter((i) => i % cores === c) }).on("message", ok).on("error", no)))).then((r) => {
    for (const d of r.flat()) d.bad.forEach((b) => fails.push(`week ${Math.floor(d.i / 7) + 1}, ${D.WEEK[d.i % 7].name}: ${b}`));
    console.log(`${DAYS.length} days checked`);
    console.log(fails.length ? "FAILED\n" + fails.join("\n") : "daily: all pass");
    process.exit(fails.length ? 1 : 0);
  });
}
