/* ORBIT SLING — pure physics + levels (no DOM). Shared by game.js and tests. */
(function (root) {
  "use strict";
  const VW = 1600, VH = 1000;              // virtual board (landscape)
  const G = 2600;                          // gravity constant (virtual units)
  const H = 1 / 240;                       // fixed physics step
  const MAX_T = 9;                         // seconds before a shot counts as lost
  const COMET_R = 8, BEACON_R = 30, SPARK_R = 24, MARGIN = 260;
  const LAUNCH = { x: 170, y: 500 };

  // w = index into NK.data.worlds (which planet plays the part)
  const LEVELS = [
    { name: "First light", sparks: [[1110,420],[450,300],[720,750]], beacon: { x: 1390, y: 610 }, planets: [{ w: 0, x: 820, y: 380, R: 110 }] },
    { name: "In the way", sparks: [[540,240],[1080,240],[720,810]], beacon: { x: 1420, y: 500 }, planets: [{ w: 1, x: 800, y: 500, R: 120 }] },
    { name: "Around the back", sparks: [[840,900],[390,720],[630,780]], beacon: { x: 1040, y: 860 }, planets: [{ w: 2, x: 900, y: 560, R: 130 }] },
    { name: "Two moons", sparks: [[630,510],[1290,540],[1020,120]], beacon: { x: 1420, y: 250 }, planets: [{ w: 3, x: 640, y: 330, R: 95 }, { w: 0, x: 1000, y: 660, R: 115 }] },
    { name: "Grand tour", sparks: [[360,900],[1200,450],[390,270]], beacon: { x: 1440, y: 830 }, planets: [{ w: 0, x: 700, y: 290, R: 105 }, { w: 1, x: 1180, y: 620, R: 80 }, { w: 2, x: 560, y: 760, R: 85 }, { w: 3, x: 1250, y: 230, R: 80 }, { w: 4, x: 930, y: 500, R: 55 }] }
  ];

  const speed = (power) => 260 + power * 900;

  function launch(angle, power) {
    const v = speed(power);
    return { x: LAUNCH.x, y: LAUNCH.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, t: 0 };
  }

  // Advance one fixed step. Returns null while flying, or {r:'hit'|'crash'|'lost', planet}
  function step(s, lvl) {
    let ax = 0, ay = 0;
    for (const p of lvl.planets) {
      const dx = p.x - s.x, dy = p.y - s.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
      if (d < p.R * 0.92 + COMET_R * 0.5) return { r: "crash", planet: p };
      const a = (G * p.R * p.R) / Math.max(d2, p.R * p.R);
      ax += (a * dx) / d; ay += (a * dy) / d;
    }
    s.vx += ax * H; s.vy += ay * H;
    s.x += s.vx * H; s.y += s.vy * H; s.t += H;
    const b = lvl.beacon;
    if ((s.x - b.x) ** 2 + (s.y - b.y) ** 2 < (BEACON_R + COMET_R) ** 2) return { r: "hit" };
    if (s.x < -MARGIN || s.x > VW + MARGIN || s.y < -MARGIN || s.y > VH + MARGIN || s.t > MAX_T) return { r: "lost" };
    return null;
  }

  function simulate(lvl, angle, power, maxSteps) {
    const s = launch(angle, power), n = maxSteps || MAX_T / H + 5;
    for (let i = 0; i < n; i++) { const r = step(s, lvl); if (r) return r.r; }
    return "flying";
  }

  // Short trajectory preview (for aiming): returns [x,y,...] every `every` steps.
  function preview(lvl, angle, power, seconds, every) {
    const s = launch(angle, power), out = [];
    const n = Math.round(seconds / H);
    for (let i = 0; i < n; i++) {
      if (step(s, lvl)) break;
      if (i % every === 0) out.push(s.x, s.y);
    }
    return out;
  }

  // ---------- daily level: one per UTC date, the same for everyone ----------
  const EPOCH = Date.UTC(2027, 0, 1);       // Orbit Sling #1; days before it are practice (#0)
  const dayKey = (d) => d.toISOString().slice(0, 10);
  const dayNumber = (d) => Math.max(0, Math.floor((Date.parse(dayKey(d)) - EPOCH) / 864e5) + 1);
  function rng(str) {                        // FNV-1a seed + mulberry32
    let a = 2166136261;
    for (let i = 0; i < str.length; i++) a = Math.imul(a ^ str.charCodeAt(i), 16777619);
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function candidate(rand) {
    const int = (lo, hi) => Math.round(lo + rand() * (hi - lo));
    const beacon = { x: int(1000, 1440), y: int(170, 830) };
    const free = [0, 1, 2, 3, 4], planets = [], want = 1 + int(0, 2);
    const far = (x, y, p, min) => Math.hypot(x - p.x, y - p.y) > min;
    for (let tries = 0; planets.length < want && tries < 40; tries++) {
      const p = { x: int(450, 1220), y: int(170, 830), R: int(65, 130) };
      if (far(p.x, p.y, LAUNCH, p.R + 190) && far(p.x, p.y, beacon, p.R + 100) && planets.every((q) => far(p.x, p.y, q, p.R + q.R + 70))) {
        p.w = free.splice(int(0, free.length - 1), 1)[0]; planets.push(p);
      }
    }
    return planets.length === want ? { beacon, planets } : null;
  }
  // the unaided shot: pointed straight at the beacon, at any strength
  function straightHits(lvl) {
    const a = Math.atan2(lvl.beacon.y - LAUNCH.y, lvl.beacon.x - LAUNCH.x);
    for (let p = 0.1; p <= 1.0001; p += 0.03) if (simulate(lvl, a, p) === "hit") return true;
    return false;
  }
  // A coarse brute force (under 2000 shots) with a band narrower than the real one (0.4–2.5%), so the fine solver
  // in tests/sling.test.js agrees. Stops as soon as a level is clearly too easy.
  function sensible(lvl) {
    if (straightHits(lvl)) return false;
    const N = 121 * 16, lo = Math.ceil(N * 0.0065), hi = Math.floor(N * 0.019);
    let hits = 0;
    for (let i = 0; i < 121; i++) for (let j = 0; j < 16; j++) {
      if (simulate(lvl, (-90 + i * 1.5) * Math.PI / 180, 0.1 + j * 0.06) === "hit" && ++hits > hi) return false;
    }
    return hits >= lo;
  }
  function daily(date) {
    const key = dayKey(date), n = dayNumber(date);
    for (let seed = 0; seed < 200; seed++) {
      const lvl = candidate(rng(key + ":" + seed));
      if (lvl && sensible(lvl)) return Object.assign(lvl, { name: "Daily", n, key, seed });
    }
    return Object.assign({ n, key, seed: -1 }, LEVELS[3]);        // never seen in practice; a known good level
  }

  const api = { daily, dayKey, dayNumber, straightHits, candidate, rng, EPOCH, SPARK_R, G, MARGIN, MAX_T, VW, VH, H, LEVELS, LAUNCH, COMET_R, BEACON_R, launch, step, simulate, preview, speed };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.NK = root.NK || {}; root.NK.sling = api; }
})(typeof window !== "undefined" ? window : globalThis);
