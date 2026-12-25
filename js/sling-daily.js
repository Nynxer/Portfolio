/* ORBIT SLING — the daily level (with its sparks), the Friday special and the streak. Pure (no DOM).
   Ordinary days are exactly S.daily(); sparks come from their own seed and never move anything. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const S = node ? require("./sling-core.js") : root.NK.sling;
  const W = node ? require("./sling-wild.js") : root.NK.wild;
  const { VW, VH, LAUNCH, SPARK_R, EPOCH } = S;
  const DAY = 864e5;
  const DEG = Math.PI / 180;

  // ---------- sparks: three places some hitting shot passes through, but most hitting shots miss ----------
  // flights: paths ([x, y, …]) of shots that hit. rand: seeded, so a level's sparks never move.
  const CELL = 30;
  function place(lvl, flights, rand) {
    const reach = SPARK_R - 2, cells = new Map(), bs = W.beacons(lvl);
    flights.forEach((path, n) => {
      for (let i = 0; i < path.length; i += 2) {
        const gx = Math.round(path[i] / CELL), gy = Math.round(path[i + 1] / CELL), key = gx * 1000 + gy;
        if ((path[i] - gx * CELL) ** 2 + (path[i + 1] - gy * CELL) ** 2 > reach * reach) continue;
        let c = cells.get(key);
        if (!c) cells.set(key, (c = { x: gx * CELL, y: gy * CELL, who: new Set() }));
        c.who.add(n);
      }
    });
    const clear = (c) => c.x > 90 && c.x < VW - 90 && c.y > 90 && c.y < VH - 90 &&
      Math.hypot(c.x - LAUNCH.x, c.y - LAUNCH.y) > 270 &&
      bs.every((b) => Math.hypot(c.x - b.x, c.y - b.y) > 150) &&
      lvl.planets.every((p) => Math.hypot(c.x - p.x, c.y - p.y) > (p.out != null ? W.ringR(p) + SPARK_R : p.R + SPARK_R + 16) &&
        (!p.wall || Math.abs(c.x - p.wall.x1) > SPARK_R + 30 || Math.abs(c.y - (p.wall.y1 + p.wall.y2) / 2) > Math.abs(p.wall.y1 - p.wall.y2) / 2 + 30));
    const least = Math.max(2, Math.ceil(flights.length * 0.025));    // a spark is never a one-in-a-hundred shot
    const all = [...cells.values()].filter(clear).map((c) => ({ x: c.x, y: c.y, f: c.who.size / flights.length, n: c.who.size, r: rand() }));
    // off the easy path first; loosen only if a level has too little room
    const out = [];
    for (const [maxF, minN, gap] of [[0.3, least, 240], [0.45, 2, 180], [0.7, 1, 130], [1, 1, 90], [1, 1, 60]]) {
      const pool = all.filter((c) => c.f <= maxF && c.n >= Math.min(minN, flights.length));
      while (out.length < 3 && pool.length) {
        let best = null, score = -1;
        for (const c of pool) {
          const d = out.length ? Math.min(...out.map((o) => Math.hypot(c.x - o[0], c.y - o[1]))) : 400;
          if (d < gap) continue;
          const v = Math.min(d, 500) * (1.1 - c.f) * (0.6 + 0.4 * c.r);
          if (v > score) { score = v; best = c; }
        }
        if (!best) break;
        out.push([best.x, best.y]);
      }
      if (out.length === 3) break;
    }
    return out;
  }

  // a coarse solver: the hitting shots on a grid, at a few moments of the world clock
  function hits(lvl, da, powers, moments, keep, max) {
    const out = [], per = [];
    let total = 0;
    for (let m = 0; m < moments; m++) {
      const t0 = (m * W.PERIOD) / moments;
      let h = 0, n = 0;
      for (let a = -90; a <= 90; a += da) for (let j = 0; j < powers; j++) {
        const p = 0.1 + j * (0.9 / (powers - 1)), r = W.fly(lvl, a * DEG, p, t0, keep ? { every: 4 } : null);
        n++; total++;
        if (r.r === "hit") { h++; out.push({ a: a * DEG, p, t0, path: r.path }); if (max && out.length > max) return { list: out, share: 1, per: [1] }; }
      }
      per.push(h / n);
    }
    return { list: out, share: out.length / total, per };
  }

  function sparksFor(lvl, seed) {
    const moments = W.isWild(lvl) && lvl.planets.some((p) => p.rail || p.sprint || p.wall) ? 4 : 1;
    const h = hits(lvl, moments > 1 ? 2.5 : 1.5, 16, moments, true);
    return place(lvl, h.list.map((x) => x.path), S.rng(seed + ":sparks"));
  }

  // ---------- Friday: one odd rule, rotating ----------
  const RULES = ["reverse", "two", "wind", "wild"];
  const WILD = ["rail", "catch", "sprint", "print", "learn"];
  const LINES = {
    reverse: "Friday: gravity runs backwards. Worlds push.",
    two: "Friday: two beacons, one shot. Light both.",
    wind: "Friday: there is a wind.",
    rail: "Friday: one world is on a schedule.",
    catch: "Friday: one world catches and throws.",
    sprint: "Friday: one world only pulls in sprints.",
    print: "Friday: one world is printing a wall.",
    learn: "Friday: one world learns from your misses."
  };
  const fridayIndex = (date) => Math.floor((Date.parse(S.dayKey(date)) - EPOCH) / (7 * DAY));
  const mod = (a, n) => ((a % n) + n) % n;

  function special(rule, base, rand) {
    const lvl = { beacon: base.beacon, planets: base.planets.map((p) => Object.assign({}, p)) };
    if (rule === "reverse") { if (lvl.planets.length < 2) return null; lvl.g = -1; }
    else if (rule === "wind") lvl.wind = [0, (rand() < 0.5 ? -1 : 1) * Math.round(220 + rand() * 160)];
    else if (rule === "two") {
      // the second beacon sits half way along a shot that already reaches the first
      const h = hits(lvl, 3, 12, 1, true).list;
      if (h.length < 4) return null;
      const path = h[Math.floor(rand() * h.length)].path, i = 2 * Math.floor((path.length / 2) * (0.45 + rand() * 0.2));
      const b = { x: Math.round(path[i]), y: Math.round(path[i + 1]) };
      if (b.x < 350 || b.x > VW - 80 || b.y < 90 || b.y > VH - 90 || Math.hypot(b.x - base.beacon.x, b.y - base.beacon.y) < 260 ||
        !lvl.planets.every((p) => Math.hypot(b.x - p.x, b.y - p.y) > p.R + 70)) return null;
      lvl.beacons = [b, base.beacon];
    } else {
      // one wild world takes a plain one's place (its w says which rule it has)
      const p = lvl.planets[0], w = { rail: 0, learn: 1, print: 2, catch: 3, sprint: 4 }[rule];
      const clash = lvl.planets.find((q) => q !== p && q.w === w);
      if (clash) clash.w = p.w;
      p.w = w;
      if (rule === "rail") p.rail = { cx: p.x, cy: p.y, rx: 0, ry: Math.round(Math.min(220, p.y - 60, VH - 60 - p.y)), period: W.PERIOD };
      if (rule === "rail" && p.rail.ry < 90) return null;
      if (rule === "learn") p.learn = true;
      if (rule === "sprint") p.sprint = { off: 0 };
      if (rule === "catch") { p.R = Math.min(p.R, 80); p.out = Math.atan2(base.beacon.y - p.y, base.beacon.x - p.x) + (rand() - 0.5) * 0.5; p.spin = rand() < 0.5 ? 1 : -1; }
      if (rule === "print") {
        const x = Math.round(p.x + p.R + 130), y = Math.round(p.y);
        if (Math.abs(x - base.beacon.x) < 90 || x > VW - 40) return null;
        p.wall = { x1: x, y1: Math.min(VH - 40, y + 220), x2: x, y2: Math.max(40, y - 220) };
      }
    }
    return lvl;
  }
  // fair: solvable at a fair share of moments, and not by pointing straight at the beacon
  function fair(lvl) {
    const timed = lvl.planets.some((p) => p.rail || p.sprint || p.wall);
    const b = W.beacons(lvl)[0], at = Math.atan2(b.y - LAUNCH.y, b.x - LAUNCH.x);
    for (let p = 0.1; p <= 1.0001; p += 0.06) if (W.simulate(lvl, at, p, 0) === "hit") return false;
    // a quick look first, so most rejects cost little
    const rough = hits(lvl, 3, 8, timed ? 4 : 1, false).share;
    if (rough < (lvl.beacons ? 0.001 : 0.002) || rough > 0.05) return false;
    const max = lvl.beacons ? 0 : timed ? 140 : 52;
    const h = hits(lvl, timed ? 3 : 1.5, timed ? 12 : 16, timed ? 4 : 1, false, max);
    const min = lvl.beacons ? 0.0035 : 0.006;
    if (h.share < min || h.share > 0.028) return false;
    return h.per.filter((v) => v >= 0.004).length >= Math.ceil(h.per.length * 0.75);
  }
  function friday(date) {
    const key = S.dayKey(date), i = fridayIndex(date), turn = RULES[mod(i, RULES.length)];
    const rule = turn === "wild" ? WILD[mod(Math.floor(i / RULES.length), WILD.length)] : turn;
    for (let seed = 0; seed < 300; seed++) {
      const rand = S.rng(key + ":friday:" + seed), base = S.candidate(rand);
      const lvl = base && special(rule, base, rand);
      if (lvl && fair(lvl)) return Object.assign(lvl, { name: "Friday", n: S.dayNumber(date), key, seed, special: rule, line: LINES[rule] });
    }
    return Object.assign(S.daily(date), { name: "Daily" });       // never seen (tests walk the next 26 Fridays)
  }

  function today(date) {
    const lvl = date.getUTCDay() === 5 ? friday(date) : S.daily(date);
    lvl.sparks = sparksFor(lvl, lvl.key);
    return lvl;
  }

  // ---------- streak: days in a row with a solved daily. A missed day just starts again, quietly ----------
  const dayBefore = (key) => S.dayKey(new Date(Date.parse(key) - DAY));
  function streakAfter(prev, key) {
    if (prev && prev.last === key) return prev;
    return { last: key, n: prev && prev.last === dayBefore(key) ? prev.n + 1 : 1 };
  }
  const streakNow = (prev, key) => (prev && (prev.last === key || prev.last === dayBefore(key)) ? prev.n : 0);

  const api = { today, friday, place, hits, sparksFor, streakAfter, streakNow, fridayIndex, LINES };
  if (node) module.exports = api;
  else root.NK.daily = api;
})(typeof window !== "undefined" ? window : globalThis);
