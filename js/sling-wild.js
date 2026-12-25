/* ORBIT SLING — Wild Orbits: the five world rules and the ten levels. Pure (no DOM), shared by the game and the tests.
   Every rule is a function of the world clock T (seconds), so a shot can be replayed and solved.
   A level without any rule behaves exactly like sling-core.js, step for step. */
(function (root) {
  "use strict";
  const S = typeof module !== "undefined" && module.exports ? require("./sling-core.js") : root.NK.sling;
  const { H, VW, VH, COMET_R, BEACON_R, SPARK_R, G, MARGIN, MAX_T } = S;
  const TAU = Math.PI * 2;

  const PERIOD = 10;                  // every clock in a level comes round again after this many seconds
  const RING_PAD = 42;                // Tinkering: how far outside the world its catch ring sits
  const SPRINT = 5, SPRINT_ON = 3, SPRINT_PULL = 1.9;
  const PRINT_LAYERS = 12, PRINT_GROW = 6, PRINT_HOLD = 9, WALL_HALF = 9, BOUNCE = 0.9;
  const K_MIN = 0.5, K_MAX = 1.6;

  const mod = (a, n) => ((a % n) + n) % n;
  // where a world is at time T (only Automation moves: round its rail, at the same pace every time)
  function pos(p, T) {
    const r = p.rail;
    if (!r) return p;
    const a = (mod(T, r.period) / r.period) * TAU + (r.phase || 0);
    return { x: r.cx + Math.cos(a) * r.rx, y: r.cy + Math.sin(a) * r.ry };
  }
  // Hackathons: { on, q } where q runs 0..1 towards the next switch
  function sprint(p, T) {
    const t = mod(T + (p.sprint.off || 0), SPRINT), on = t < SPRINT_ON;
    return { on, q: on ? t / SPRINT_ON : (t - SPRINT_ON) / (SPRINT - SPRINT_ON) };
  }
  // 3D Printing: how much of its wall stands at time T (0..1, in whole layers)
  function printed(p, T) {
    const t = mod(T + (p.wall.off || 0), PERIOD);
    if (t >= PRINT_HOLD) return 0;
    return Math.min(1, Math.floor((t / PRINT_GROW) * PRINT_LAYERS) / PRINT_LAYERS);
  }
  const ringR = (p) => p.R + RING_PAD;
  const beacons = (lvl) => lvl.beacons || [lvl.beacon];
  const isWild = (lvl) => !!(lvl.wind || lvl.g || lvl.beacons || lvl.planets.some((p) => p.rail || p.learn || p.wall || p.out != null || p.sprint));

  function launch(lvl, angle, power, t0) {
    const s = S.launch(angle, power);
    s.t0 = t0 || 0; s.wild = isWild(lvl); s.sp = 0; s.lit = 0; s.used = 0; s.car = null; s.ev = null;
    return s;
  }

  function collect(s, lvl) {
    const sp = lvl.sparks;
    if (!sp) return;
    for (let i = 0; i < sp.length; i++) {
      if (s.sp & (1 << i)) continue;
      const dx = s.x - sp[i][0], dy = s.y - sp[i][1], r = SPARK_R + COMET_R;
      if (dx * dx + dy * dy < r * r) { s.sp |= 1 << i; s.ev = "spark"; }
    }
  }

  // carried round a Tinkering ring, then thrown along its arrow
  function carry(s) {
    const c = s.car, p = c.p, R = ringR(p), d = Math.min(c.left, c.w * H);
    c.a += d * c.dir; c.left -= d;
    s.x = p.x + Math.cos(c.a) * R; s.y = p.y + Math.sin(c.a) * R;
    s.vx = -Math.sin(c.a) * c.w * R * c.dir; s.vy = Math.cos(c.a) * c.w * R * c.dir;
    if (c.left <= 0) { s.vx = Math.cos(p.out) * c.v; s.vy = Math.sin(p.out) * c.v; s.car = null; s.ev = "fling"; }
  }

  // Advance one fixed step. null while flying, or {r:'hit'|'crash'|'lost', planet}
  function step(s, lvl) {
    if (!s.wild) {
      const r = S.step(s, lvl);
      collect(s, lvl);
      return r;
    }
    const T = s.t0 + s.t;
    if (s.car) {
      carry(s); s.t += H;
    } else {
      let ax = 0, ay = 0;
      for (let i = 0; i < lvl.planets.length; i++) {
        const p = lvl.planets[i], q = pos(p, T);
        const dx = q.x - s.x, dy = q.y - s.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
        const caught = !!(s.used & (1 << i));
        if (p.out != null && !caught && d < ringR(p)) {
          const dir = p.spin || 1, a = Math.atan2(-dy, -dx), exit = p.out - dir * Math.PI / 2;
          let left = mod((exit - a) * dir, TAU);
          if (left < Math.PI / 2) left += TAU;                    // always carried far enough to be seen
          const v = Math.max(380, Math.min(1150, Math.hypot(s.vx, s.vy)));
          s.used |= 1 << i; s.car = { p, a, dir, left, v, w: v / ringR(p) }; s.ev = "catch";
          carry(s); s.t += H; collect(s, lvl);
          return null;
        }
        if (d < p.R * 0.92 + COMET_R * 0.5) return { r: "crash", planet: p };
        let k = 1;
        if (p.learn) k = p.k == null ? 1 : p.k;
        if (p.sprint) k = sprint(p, T).on ? p.sprint.pull || SPRINT_PULL : 0;
        if (p.out != null) k = 0.6;                               // a light pull, so the strength of a throw matters
        const a = ((G * p.R * p.R) / Math.max(d2, p.R * p.R)) * k * (lvl.g || 1);
        ax += (a * dx) / d; ay += (a * dy) / d;
      }
      if (lvl.wind) { ax += lvl.wind[0]; ay += lvl.wind[1]; }
      s.vx += ax * H; s.vy += ay * H;
      s.x += s.vx * H; s.y += s.vy * H; s.t += H;
      for (const p of lvl.planets) {
        if (!p.wall) continue;
        const f = printed(p, T);
        if (f <= 0) continue;
        const w = p.wall, ex = (w.x2 - w.x1) * f, ey = (w.y2 - w.y1) * f;
        const u = Math.max(0, Math.min(1, ((s.x - w.x1) * ex + (s.y - w.y1) * ey) / (ex * ex + ey * ey)));
        const nx = s.x - (w.x1 + ex * u), ny = s.y - (w.y1 + ey * u), n = Math.hypot(nx, ny), min = WALL_HALF + COMET_R;
        if (n < min && n > 0.001) {
          const ux = nx / n, uy = ny / n, vn = s.vx * ux + s.vy * uy;
          if (vn < 0) { s.vx -= (1 + BOUNCE) * vn * ux; s.vy -= (1 + BOUNCE) * vn * uy; if (vn < -40) s.ev = "bounce"; }
          s.x = w.x1 + ex * u + ux * min; s.y = w.y1 + ey * u + uy * min;
        }
      }
    }
    collect(s, lvl);
    const bs = beacons(lvl);
    for (let i = 0; i < bs.length; i++) {
      if (s.lit & (1 << i)) continue;
      if ((s.x - bs[i].x) ** 2 + (s.y - bs[i].y) ** 2 < (BEACON_R + COMET_R) ** 2) { s.lit |= 1 << i; s.ev = "beacon"; }
    }
    if (s.lit === (1 << bs.length) - 1) return { r: "hit" };
    if (s.x < -MARGIN || s.x > VW + MARGIN || s.y < -MARGIN || s.y > VH + MARGIN || s.t > MAX_T) return { r: "lost" };
    return null;
  }

  // Fly a whole shot: {r, sp (sparks mask), min (closest approach to the beacon), t, path}
  function fly(lvl, angle, power, t0, opts) {
    const s = launch(lvl, angle, power, t0), every = opts && opts.every, path = every ? [] : null;
    const b = beacons(lvl)[0], n = MAX_T / H + 5;
    let min = 1e9, r = null;
    for (let i = 0; i < n && !r; i++) {
      r = step(s, lvl);
      const d = (s.x - b.x) ** 2 + (s.y - b.y) ** 2;
      if (d < min) min = d;
      if (path && i % every === 0) path.push(s.x, s.y);
    }
    return { r: r ? r.r : "lost", planet: r && r.planet, sp: s.sp, t: s.t, path, min: r && r.r === "hit" ? 0 : Math.max(0, Math.sqrt(min) - BEACON_R - COMET_R) };
  }
  const simulate = (lvl, angle, power, t0) => fly(lvl, angle, power, t0).r;

  function preview(lvl, angle, power, t0, seconds, every) {
    const s = launch(lvl, angle, power, t0), out = [], n = Math.round(seconds / H);
    for (let i = 0; i < n; i++) {
      if (step(s, lvl)) break;
      if (i % every === 0) out.push(s.x, s.y);
    }
    return out;
  }

  // ---------- AI & Robotics: one step of gradient descent on its own gravity ----------
  // loss = how far the last shot passed from the beacon. It never steps anywhere that would make that shot worse.
  function learn(lvl, shot) {
    const p = lvl.planets.find((q) => q.learn);
    if (!p) return null;
    const k0 = p.k == null ? 1 : p.k;
    const loss = (k) => { p.k = k; return fly(lvl, shot.angle, shot.power, shot.t0).min / 1000; };
    const before = loss(k0), h = 0.01;
    const grad = loss(Math.min(K_MAX, k0 + h)) - loss(Math.max(K_MIN, k0 - h));
    let k = k0, after = before;
    if (grad) for (let step = 0.08; step > 0.004; step /= 2) {
      const next = Math.max(K_MIN, Math.min(K_MAX, k0 - Math.sign(grad) * step)), l = loss(next);
      if (l < before - 1e-4) { k = next; after = l; break; }
    }
    p.k = k;
    return { before, after, k };
  }
  const forget = (lvl) => lvl.planets.forEach((p) => { if (p.learn) p.k = 1; });
  // a working copy: the game and the tests may change what a level has learned
  const clone = (lvl) => Object.assign({}, lvl, { planets: lvl.planets.map((p) => Object.assign({}, p)) });

  // ---------- the ten levels. w = which world plays the part, and so which rule it has ----------
  const auto = (R, rail) => ({ w: 0, x: rail.cx, y: rail.cy, R, rail: Object.assign({ period: PERIOD }, rail) });
  const ai = (x, y, R) => ({ w: 1, x, y, R, learn: true });
  const printer = (x, y, R, wall) => ({ w: 2, x, y, R, wall });
  const tinker = (x, y, R, deg, spin) => ({ w: 3, x, y, R, out: deg * Math.PI / 180, spin: spin || 1 });
  const hack = (x, y, R, off, pull) => ({ w: 4, x, y, R, sprint: { off: off || 0, pull: pull || SPRINT_PULL } });

  const LEVELS = [
    { name: "Cron job", line: "This one keeps a schedule. Wait for your gap.", sparks: [[720,330],[1080,540],[480,570]], beacon: { x: 1260, y: 460 },
      planets: [auto(70, { cx: 850, cy: 530, rx: 0, ry: 270 })] },
    { name: "Needs more data", line: "It learns from every miss. Shoot again.", sparks: [[720,360],[1020,720],[420,660]], beacon: { x: 1120, y: 530 },
      planets: [ai(860, 650, 120)] },
    { name: "Supports not included", line: "The wall bounces. Use it, or wait for a clean plate.", sparks: [[840,690],[630,240],[1140,390]], beacon: { x: 1040, y: 550 },
      planets: [printer(780, 340, 110, { x1: 1220, y1: 700, x2: 1220, y2: 190 })] },
    { name: "Duct tape express", line: "Fly into the ring. It throws you along the arrow.", sparks: [[780,780],[480,420],[1290,690]], beacon: { x: 1400, y: 840 },
      planets: [tinker(810, 520, 95, 27, 1)] },
    { name: "Submit at 3 a.m.", line: "It only pulls in sprints. Watch the ring fill.", sparks: [[630,720],[1200,690],[900,390]], beacon: { x: 1260, y: 540 },
      planets: [hack(1020, 690, 85, -3, 2)] },
    { name: "Ship it on Friday", sparks: [[1200,900],[420,690],[810,660]], beacon: { x: 1420, y: 810 },
      planets: [auto(110, { cx: 1170, cy: 430, rx: 0, ry: 220 }), hack(780, 300, 70, 1.5, 1.6)] },
    { name: "Works on my printer", sparks: [[870,480],[1320,720],[510,780]], beacon: { x: 1120, y: 810 },
      planets: [ai(810, 630, 110), printer(1180, 420, 90, { x1: 1530, y1: 810, x2: 1530, y2: 360 })] },
    { name: "Hot glue and YAML", sparks: [[1260,750],[570,720],[900,360]], beacon: { x: 1400, y: 820 },
      planets: [tinker(700, 380, 62, 30, 1), auto(80, { cx: 1010, cy: 490, rx: 0, ry: 240 })] },
    { name: "Demo day", sparks: [[750,840],[1290,720],[1230,210]], beacon: { x: 1360, y: 500 },
      planets: [ai(640, 230, 95), hack(860, 740, 65, 2.5, 1.9), printer(1080, 240, 90, { x1: 1520, y1: 680, x2: 1520, y2: 260 })] },
    { name: "The whole CV", sparks: [[390,780],[300,120],[1050,750]], beacon: { x: 1330, y: 850 },
      planets: [ai(560, 200, 95), auto(60, { cx: 915, cy: 485, rx: 0, ry: 190 }), printer(1300, 200, 67.5, { x1: 1330, y1: 685, x2: 1330, y2: 415 }), tinker(560, 790, 55, -13, -1), hack(1150, 655, 75, 3.5, 1.3)] }
  ];

  const api = { PERIOD, RING_PAD, SPRINT, SPRINT_ON, PRINT_LAYERS, WALL_HALF, K_MIN, K_MAX, LEVELS, pos, sprint, printed, ringR, beacons, isWild, launch, step, fly, simulate, preview, learn, forget, clone,
    make: { auto, ai, printer, tinker, hack } };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.NK.wild = api;
})(typeof window !== "undefined" ? window : globalThis);
