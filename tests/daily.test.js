// node tests/daily.test.js — every daily level from today on passes the full (fine) solver, and is quick to generate.
const S = require("../js/sling-core.js");
const DAY = 864e5, fails = [];
const starts = [Date.UTC(2026, 11, 24), Date.UTC(2027, 0, 1)], days = new Set();
starts.forEach((s) => { for (let i = 0; i < 60; i++) days.add(s + i * DAY); });
let slow = 0, lo = 100, hi = 0;
for (const ms of [...days].sort()) {
  const t0 = process.hrtime.bigint();
  const lvl = S.daily(new Date(ms));
  const gen = Number(process.hrtime.bigint() - t0) / 1e6;
  slow = Math.max(slow, gen);
  let hits = 0, total = 0;
  for (let a = -90; a <= 90; a += 0.5) for (let p = 0.1; p <= 1.0001; p += 0.03) { total++; if (S.simulate(lvl, a * Math.PI / 180, p) === "hit") hits++; }
  const pct = 100 * hits / total; lo = Math.min(lo, pct); hi = Math.max(hi, pct);
  const bad = lvl.seed < 0 || pct < 0.4 || pct > 2.5 || S.straightHits(lvl);
  console.log(`${lvl.key} #${String(lvl.n).padStart(2)} seed ${String(lvl.seed).padStart(2)} planets ${lvl.planets.length}  ${pct.toFixed(2)}%  ${gen.toFixed(0)}ms${bad ? "  FAIL" : ""}`);
  if (bad) fails.push(lvl.key);
  if (JSON.stringify(S.daily(new Date(ms + DAY - 1))) !== JSON.stringify(lvl)) fails.push(lvl.key + " not stable within the day");
}
const n = (s) => S.dayNumber(new Date(s));
if (n("2026-12-31T23:59:59Z") !== 0 || n("2027-01-01T00:00:00Z") !== 1 || n("2027-01-12T12:00:00Z") !== 12) fails.push("numbering");
console.log(`\n${days.size} days · solutions ${lo.toFixed(2)}–${hi.toFixed(2)}% · slowest generation ${slow.toFixed(0)}ms · ${fails.length ? "FAILED: " + fails.join(", ") : "all pass"}`);
process.exit(fails.length || slow > 200 ? 1 : 0);
