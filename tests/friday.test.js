// node tests/friday.test.js — ordinary days are exactly the v2.0 levels; the next 26 Fridays are odd and solvable;
// the streak counts days in a row.
const S = require("../js/sling-core.js"), W = require("../js/sling-wild.js"), D = require("../js/sling-daily.js");
const was = require("./daily-v2.0.json"), DAY = 864e5, DEG = Math.PI / 180, fails = [];
const check = (ok, what) => { if (!ok) fails.push(what); };

let days = 0;
for (let ms = Date.UTC(2026, 11, 24); days < 60; ms += DAY) {
  const date = new Date(ms);
  if (date.getUTCDay() === 5) continue;
  const l = D.today(date), [seed, beacon, planets] = was[l.key];
  days++;
  check(l.seed === seed && JSON.stringify(l.beacon) === JSON.stringify(beacon) && JSON.stringify(l.planets) === JSON.stringify(planets), l.key + " differs from v2.0");
  check(l.sparks.length === 3, l.key + ": not three sparks");
  let got = 0;
  for (let a = -90; a <= 90 && got !== 7; a += 0.5) for (let p = 0.1; p <= 1.0001 && got !== 7; p += 0.03) {
    const r = W.fly(l, a * DEG, p, 0);
    if (r.r === "hit") got |= r.sp;
  }
  check(got === 7, l.key + ": a spark is out of reach");
}
console.log(`${days} ordinary days unchanged, sparks reachable`);

const rules = new Set();
let slow = 0;
for (let i = 0; i < 26; i++) {
  const date = new Date(Date.UTC(2026, 11, 25) + i * 7 * DAY), t = Date.now(), l = D.today(date), ms = Date.now() - t;
  slow = Math.max(slow, ms); rules.add(l.special);
  const timed = l.planets.some((p) => p.rail || p.sprint || p.wall), moments = timed ? 5 : 1;
  let hits = 0, total = 0, got = 0;
  for (let m = 0; m < moments; m++) for (let a = -90; a <= 90; a += 1.5) for (let p = 0.1; p <= 1.0001; p += 0.06) {
    const r = W.fly(l, a * DEG, p, (m * W.PERIOD) / moments);
    total++; if (r.r === "hit") { hits++; got |= r.sp; }
  }
  const share = (100 * hits) / total;
  console.log(`${l.key} ${String(l.special).padEnd(8)} seed ${String(l.seed).padStart(3)}  solutions ${share.toFixed(2)}%  ${ms}ms`);
  check(!!l.special, l.key + ": Friday is not special");
  check(share >= (l.beacons ? 0.25 : 0.4) && share <= 3.5, `${l.key}: share ${share.toFixed(2)}%`);
  check(l.sparks.length === 3 && got === 7, l.key + ": sparks");
  check(JSON.stringify(D.today(new Date(date.getTime() + DAY - 1))) === JSON.stringify(l), l.key + ": not stable within the day");
}
for (const r of ["reverse", "two", "wind"]) check(rules.has(r), "rule never comes up: " + r);
check([...rules].some((r) => ["rail", "catch", "sprint", "print", "learn"].includes(r)), "no wild world Friday");

let s = D.streakAfter(null, "2027-01-30");
check(s.n === 1 && D.streakNow(s, "2027-01-30") === 1, "streak starts at 1");
s = D.streakAfter(s, "2027-01-31"); s = D.streakAfter(s, "2027-02-01");
check(s.n === 3 && D.streakNow(s, "2027-02-02") === 3, "streak across a month");
check(D.streakAfter(s, "2027-02-01").n === 3, "the same day twice counts once");
check(D.streakNow(s, "2027-02-03") === 0 && D.streakAfter(s, "2027-02-03").n === 1, "a missed day starts again");

console.log(`slowest Friday ${slow}ms\n${fails.length ? "FAILED\n" + fails.join("\n") : "friday: all pass"}`);
process.exit(fails.length ? 1 : 0);
