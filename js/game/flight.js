/* GAME, flight — a shot from launch to landing: the steps in between, slow motion on a near miss, what a hit or a miss means, and
   the hint, which looks for a shot that works a little at a time so nothing stutters.
   Uses saves, board, hud, chooser, result. Offers launch(), fly(dt), startHint(), hintSlice(), sayStars(). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const { burst, count, hudMsg, MODES, persist, S, saveDay, sky, still, W } = NK.gameParts.saves;
  const { toScreen } = NK.gameParts.board;
  const { announce, levelDots, nm, refreshActs, say, setHud } = NK.gameParts.hud;
  const { menu } = NK.gameParts.chooser;
  const { dayHit } = NK.gameParts.result;

  const SLOW = 0.34, SLOW_FACTOR = 0.35;
  const STARS = "Stars are extra. One good shot can take all three.", STARS_MS = 6000;

  // Once ever, after a first shot has landed: what the stars are for. It waits until nothing else is being said.
  function sayStars() {
    if (G.st !== "aim" || G.day || G.paused || G.drag || hudMsg.textContent) return;
    G.starsDue = false; G.save.stars = 1; persist();
    say(STARS, STARS_MS);
  }

  // ---------- flight ----------
  function launch() {
    if (G.st !== "aim") return;
    if (G.paused) { G.paused = false; refreshActs(); }
    G.shots++; if (G.day) { G.marks.push(false); if (!G.saved) saveDay(); }
    G.comet = W.launch(G.lvl, G.angle, G.power, G.clock); G.trail = []; G.path = [G.comet.x, G.comet.y]; G.st = "fly";
    G.acc = 0; G.slowUsed = false; G.slowT = 0; G.launchT = performance.now(); G.told = {};
    if (hudMsg.textContent && hudMsg.textContent !== STARS) say("", 0);      // that one may stay up during the flight
    setHud();
    // what the worlds that run on a clock were doing at that moment, for those who cannot see it
    const doing = G.lvl.planets.filter((p) => p.sprint || p.wall).map((p) => p.sprint
      ? `${nm(p.w)} ${W.sprint(p, G.clock).on ? "sprinting" : "resting"}` : `${nm(p.w)} wall ${Math.round(W.printed(p, G.clock) * 100)} percent up`);
    announce(["Launched.", ...doing].join(" "));
    const [x, y] = toScreen(G.comet.x, G.comet.y);
    burst(x, y, 8, 100, [255, 138, 61]);
  }
  // skimming a world or the beacon, fast, and not about to hit it
  function skims() {
    if (Math.hypot(G.comet.vx, G.comet.vy) < 450 || G.comet.car) return false;
    const b = W.beacons(G.lvl);
    if (b.some((q, i) => !(G.comet.lit & (1 << i)) && Math.hypot(G.comet.x - q.x, G.comet.y - q.y) < S.BEACON_R + S.COMET_R + 14)) return true;
    for (const p of G.lvl.planets) {
      const q = W.pos(p, G.comet.t0 + G.comet.t);
      if (p.out == null && Math.hypot(G.comet.x - q.x, G.comet.y - q.y) - p.R < 14 + S.COMET_R) {
        const ghost = Object.assign({}, G.comet);
        for (let i = 0; i < 60; i++) { const r = W.step(ghost, G.lvl); if (r) return r.r === "hit"; }
        return true;
      }
    }
    return false;
  }
  function fly(dt) {
    let factor = 1;
    if (G.slowT > 0) {                                   // near miss: time leans back for a third of a second (the path is untouched)
      const u = 1 - G.slowT / SLOW;
      factor = 1 - (1 - SLOW_FACTOR) * Math.min(1, Math.min(u, 1 - u) * 4);
      G.slowT -= dt;
    }
    G.acc += dt * factor;
    let res = null, n = 0;
    while (G.acc >= S.H && !res) {
      G.acc -= S.H;
      res = W.step(G.comet, G.lvl);
      if (++n % 6 === 0) G.path.push(G.comet.x, G.comet.y);
      if (G.comet.ev) { onEvent(G.comet.ev); G.comet.ev = null; }
      if (!res && !G.slowUsed && !still.matches && n % 3 === 0 && skims()) { G.slowUsed = true; G.slowT = SLOW; }
    }
    G.clock = G.comet.t0 + G.comet.t;
    G.path.push(G.comet.x, G.comet.y);
    const [x, y] = toScreen(G.comet.x, G.comet.y);
    G.trail.push(G.comet.x, G.comet.y); if (G.trail.length > 56) G.trail.splice(0, 2);
    sky.addHeat(x, y, 0.22, 0);
    if (res) land(res, x, y);
  }
  function onEvent(ev) {
    const [x, y] = toScreen(G.comet.x, G.comet.y);
    if (ev === "spark") {
      burst(x, y, 10, 90, [255, 178, 122]); setHud();
      announce(`Star. ${count(G.comet.sp)} of 3 this flight.`);
    } else if (ev === "beacon" && G.lvl.beacons && G.comet.lit !== 3) { burst(x, y, 16, 120, [255, 138, 61]); announce("One beacon lit. One to go."); }
    else if (!G.told[ev] && (ev === "catch" || ev === "bounce")) {
      G.told[ev] = true;
      announce(ev === "catch" ? `Caught by ${nm(3)}.` : "Bounced off the printed wall.");
    }
  }
  function land(res, x, y) {
    if (!G.day && !G.save.stars && G.lvl.sparks) G.starsDue = true;
    if (res.r === "hit") return hit();
    G.misses++;
    G.ghosts.push(G.path); if (G.ghosts.length > 3) G.ghosts.shift();
    let text = "Lost in space.";
    if (res.r === "crash") {
      text = `Crashed into ${nm(res.planet.w)}.`;
      burst(x, y, 20, 150, [255, 178, 122]);
      for (let k = 0; k < 10; k++) sky.addHeat(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30, 0.45, 0);
    }
    const shot = { angle: Math.atan2(G.comet.vy, G.comet.vx), power: G.power, t0: G.comet.t0 };
    shot.angle = G.angle;
    G.st = "aim"; G.comet = null; G.trail = [];
    let learned = "";
    if (G.lvl.planets.some((p) => p.learn)) {
      G.loss = W.learn(G.lvl, shot);
      learned = G.loss.after < G.loss.before - 0.005 ? ` ${nm(1)} adjusted its pull: loss ${G.loss.before.toFixed(2)} to ${G.loss.after.toFixed(2)}.` : "";
      if (G.hint || G.hintJob) { G.hint = null; startHint(); }
    }
    say(text, 2200, true); announce(text + learned);
    setHud(); refreshActs();
  }
  function hit() {
    G.st = "solved"; G.litT = performance.now(); G.slowT = 0;
    G.ghosts = []; G.hint = G.hintJob = null;
    const [bx, by] = toScreen(W.beacons(G.lvl)[0].x, W.beacons(G.lvl)[0].y);
    burst(bx, by, 26, 170, [255, 138, 61]);
    const got = G.comet.sp, first = G.shots === 1 ? " first try" : "";
    if (G.day) return dayHit(got);
    const m = G.save[G.mode], before = count(m.sp[G.idx]);
    m.done[G.idx] = 1; m.sp[G.idx] |= got; m.reached = Math.max(m.reached, Math.min(G.idx + 1, MODES[G.mode].levels.length - 1)); persist();
    if (G.tally[G.idx] == null) G.tally[G.idx] = G.shots;
    const now = count(m.sp[G.idx]);
    const stars = got === 7 ? " All three stars in one shot!" : now > before ? ` ${now} of 3 stars.` : got ? " Stars already yours." : "";
    say(`Beacon lit${first}.${stars}`);
    G.comet = null; setHud(); levelDots(); refreshActs();
    if (G.warm) { clearTimeout(G.later); G.later = setTimeout(() => { if (G.on && G.warm && G.st === "solved") menu(); }, 2200); }
  }

  // ---------- hint: find a shot that works right now, a little at a time so nothing stutters ----------
  function startHint() {
    if (G.misses < 6 || G.hint) return;
    const timed = G.lvl.planets.some((p) => p.rail || p.sprint || p.wall);
    G.hintJob = { timed, m: 0, a: -90, hits: [] };
    refreshActs();
  }
  function hintSlice() {
    const j = G.hintJob, until = performance.now() + 5, base = j.timed ? G.clock : 0;
    while (j && performance.now() < until) {
      const t0 = (base + j.m) % W.PERIOD;
      for (let p = 0.14; p <= 0.98; p += 0.06) {
        const r = W.fly(G.lvl, (j.a * Math.PI) / 180, p, t0);
        if (r.r === "hit") j.hits.push({ a: j.a, p, t0 });
      }
      j.a += 1.5;
      if (j.a <= 90) continue;
      j.a = -90; j.m++;
      if (j.hits.length >= 4 || j.m >= (j.timed ? W.PERIOD : 1)) return foundHint();
    }
  }
  function foundHint() {
    const j = G.hintJob;
    G.hintJob = null;
    // the most forgiving one: the most neighbours that also work, and (with moving worlds) a little early or late still works
    let best = null, score = -1;
    for (const h of j.hits) {
      let v = j.hits.filter((o) => o.t0 === h.t0 && Math.abs(o.a - h.a) <= 3 && Math.abs(o.p - h.p) <= 0.07).length;
      if (j.timed) for (const d of [-0.25, 0.25]) if (W.simulate(G.lvl, (h.a * Math.PI) / 180, h.p, (h.t0 + d + W.PERIOD) % W.PERIOD) === "hit") v += 4;
      if (v > score) { score = v; best = h; }
    }
    if (!best) { say("No shot from here just now. Miss once more and ask again.", 3000); return refreshActs(); }
    const full = W.fly(G.lvl, (best.a * Math.PI) / 180, best.p, best.t0, { every: 4 }).path;
    G.hint = { t0: best.t0, timed: j.timed, angle: (best.a * Math.PI) / 180, power: best.p, path: full.slice(0, 2 * Math.ceil(full.length / 6)) };
    say(j.timed ? "Aim along the dots. Launch when the dial reaches the top." : "Aim along the dots.", 5000);
    refreshActs();
  }

  NK.gameParts.flight = { startHint, launch, sayStars, fly, hintSlice };
})();
