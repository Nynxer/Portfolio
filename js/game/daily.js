/* ORBIT SLING — the daily level and the streak. Pure (no DOM), shared by the game, the tests and tools/build-daily.js.
   Each weekday has its own kind of level, and the week climbs: gentle on Monday, a fight on Sunday.
   A day is a seed (which builds the level) and three places for the stars, chosen beforehand by tools/build-daily.js
   with simulated players and kept in js/game/days.js, so nothing has to be searched for while someone waits. */
(function (root) {
  "use strict";
  const node = typeof module !== "undefined" && module.exports;
  const S = node ? require("./core.js") : root.NK.sling;
  const W = node ? require("./wild.js") : root.NK.wild;
  const { VW, VH, LAUNCH, EPOCH, BEACON_R } = S;
  const DAY = 864e5, CELL = 30;                 // CELL: stars sit on a grid of this size

  // ---------- the week ----------
  // worlds: [fewest, most]. wild: how many of them follow a rule of their own. odd: a rule for the whole sky.
  // shots: how many a newcomer should typically need, stuck: how many may still be missing after thirty (the tool aims for both)
  const WEEK = [
    { name: "Sunday", worlds: [4, 5], wild: 3, shots: 17, stuck: 0.4 },
    { name: "Monday", worlds: [2, 3], wild: 0, shots: 7, stuck: 0.15 },
    { name: "Tuesday", worlds: [2, 3], wild: 1, shots: 9, stuck: 0.18 },
    { name: "Wednesday", worlds: [4, 4], wild: 0, shots: 11, stuck: 0.24 },
    { name: "Thursday", worlds: [3, 4], wild: 2, shots: 12, stuck: 0.26 },
    { name: "Friday", worlds: [2, 3], wild: 0, odd: ["reverse", "two", "wind"], shots: 13, stuck: 0.34 },
    { name: "Saturday", worlds: [3, 3], wild: 1, odd: ["wind", "reverse", "wind"], shots: 15, stuck: 0.34 }
  ];
  const RULES = ["rail", "learn", "print", "catch", "sprint"];       // in the order of the worlds that have them
  const SAY = {
    rail: "one world keeps a schedule", learn: "one world learns from your misses", print: "one world is printing a wall",
    catch: "one world catches and throws", sprint: "one world only pulls in sprints",
    reverse: "gravity runs backwards. Worlds push", two: "two beacons, one shot. Light both", wind: "there is a wind"
  };

  // ---------- building a level from its seed ----------
  const far = (ax, ay, bx, by, min) => (ax - bx) ** 2 + (ay - by) ** 2 > min * min;
  // the whole place a world needs: its rail, ring or wall included
  function room(p) {
    if (p.rail) return [p.x - p.R, p.rail.cy - p.rail.ry - p.R, p.x + p.R, p.rail.cy + p.rail.ry + p.R];
    const r = p.out != null ? W.ringR(p) : p.R, box = [p.x - r, p.y - r, p.x + r, p.y + r];
    if (p.wall) { box[2] = p.wall.x1 + 20; box[1] = Math.min(box[1], p.wall.y2); box[3] = Math.max(box[3], p.wall.y1); }
    return box;
  }
  const apart = (a, b, gap) => a[2] + gap < b[0] || b[2] + gap < a[0] || a[3] + gap < b[1] || b[3] + gap < a[1];
  const beaconBox = (b) => [b.x - BEACON_R, b.y - BEACON_R, b.x + BEACON_R, b.y + BEACON_R];

  function wilder(p, rule, rand, beacon) {
    if (rule === "learn") p.learn = true;
    if (rule === "sprint") p.sprint = { off: Math.round(rand() * 50) / 10 };
    if (rule === "rail") p.rail = { cx: p.x, cy: p.y, rx: 0, ry: Math.round(90 + rand() * 130), period: W.PERIOD };
    if (rule === "catch") {
      p.R = Math.min(p.R, 75);
      p.out = Math.round((Math.atan2(beacon.y - p.y, beacon.x - p.x) + (rand() - 0.5) * 1.4) * 100) / 100;
      p.spin = rand() < 0.5 ? 1 : -1;
    }
    if (rule === "print") p.wall = { x1: p.x + p.R + 110, y1: p.y + 200, x2: p.x + p.R + 110, y2: p.y - 200 };
  }
  // null when the seed gives a board that does not fit together
  function build(day, week, seed) {
    const kind = WEEK[day], rand = S.rng(`${kind.name}:${week}:${seed}`), int = (lo, hi) => Math.round(lo + rand() * (hi - lo));
    const lvl = { beacon: { x: int(1050, 1440), y: int(170, 830) }, planets: [] };
    const want = int(kind.worlds[0], kind.worlds[1]), free = [0, 1, 2, 3, 4], odd = kind.odd && kind.odd[week % kind.odd.length];
    const small = want > 3 ? 22 : 0, taken = [beaconBox(lvl.beacon)];
    if (odd === "two") {
      lvl.beacons = [{ x: int(560, 1000), y: int(170, 830) }, lvl.beacon];
      if (!far(lvl.beacons[0].x, lvl.beacons[0].y, lvl.beacon.x, lvl.beacon.y, 300)) return null;
      taken.push(beaconBox(lvl.beacons[0]));
    }
    const rules = [];
    for (let i = 0; i < kind.wild; i++) {
      let r = i || kind.wild > 1 ? free[int(0, free.length - 1)] : (week + day) % 5;       // a lone rule takes turns
      free.splice(free.indexOf(r), 1); rules.push(r);
    }
    for (let tries = 0; lvl.planets.length < want && tries < 60; tries++) {
      const rule = rules[lvl.planets.length], p = { x: int(450, 1230), y: int(170, 830), R: int(65, 125) - small };
      p.w = rule != null ? rule : free[0];
      if (rule != null) wilder(p, RULES[rule], rand, lvl.beacon);
      const box = room(p);
      if (box[1] < 40 || box[3] > VH - 40 || box[2] > VW - 30 || box[0] < LAUNCH.x + 180) continue;
      if (!taken.every((b) => apart(b, box, small ? 34 : 50))) continue;
      if (rule == null) free.shift();
      taken.push(box); lvl.planets.push(p);
    }
    if (lvl.planets.length < want) return null;
    if (odd === "reverse") lvl.g = -1;
    if (odd === "wind") lvl.wind = [0, (rand() < 0.5 ? -1 : 1) * int(220, 380)];
    lvl.line = line(kind, odd, rules);
    lvl.odd = odd || null;
    return lvl;
  }
  function line(kind, odd, rules) {
    const wild = rules.length === 1 ? SAY[RULES[rules[0]]] : "";
    if (kind.name === "Monday") return "Monday: a gentle one.";
    if (kind.name === "Wednesday") return "Wednesday: a crowd. Find a way round.";
    if (kind.name === "Sunday") return "Sunday: the big one.";
    if (odd && wild) return `${kind.name}: ${odd === "reverse" ? "gravity runs backwards" : SAY[odd]}, and ${wild}.`;
    return `${kind.name}: ${odd ? SAY[odd] : wild || "two worlds with rules of their own"}.`;
  }

  // ---------- today ----------
  const mod = (a, n) => ((a % n) + n) % n;
  // a day's place in the table: weeks run Sunday to Saturday, and after the last one the table starts over
  function place(date) {
    const day = date.getUTCDay(), sunday = Date.parse(S.dayKey(date)) - day * DAY, first = EPOCH - new Date(EPOCH).getUTCDay() * DAY;
    return { day, week: Math.round((sunday - first) / (7 * DAY)) };
  }
  // one entry: "seed.star.star.star" in base 36; a star is column * 40 + row on the grid
  function read(entry) {
    const [seed, ...at] = entry.split(".").map((v) => parseInt(v, 36));
    return { seed, sparks: at.map((v) => [Math.floor(v / 40) * CELL, (v % 40) * CELL]) };
  }
  const write = (seed, sparks) => [seed, ...sparks.map(([x, y]) => (x / CELL) * 40 + y / CELL)].map((v) => v.toString(36)).join(".");
  function today(date, table) {
    const days = table || (node ? require("./days.js") : root.NK.slingDays), at = place(date), weeks = days.length / 7;
    const week = mod(at.week, weeks), { seed, sparks } = read(days[week * 7 + at.day]);
    return Object.assign(build(at.day, week, seed), { name: "Daily", n: S.dayNumber(date), key: S.dayKey(date), sparks });
  }

  // ---------- streak: days in a row with a solved daily. A missed day just starts again, quietly ----------
  const dayBefore = (key) => S.dayKey(new Date(Date.parse(key) - DAY));
  function streakAfter(prev, key) {
    if (prev && prev.last === key) return prev;
    return { last: key, n: prev && prev.last === dayBefore(key) ? prev.n + 1 : 1 };
  }
  const streakNow = (prev, key) => (prev && (prev.last === key || prev.last === dayBefore(key)) ? prev.n : 0);

  const api = { today, build, room, write, read, WEEK, CELL, streakAfter, streakNow };
  if (node) module.exports = api;
  else root.NK.daily = api;
})(typeof window !== "undefined" ? window : globalThis);
