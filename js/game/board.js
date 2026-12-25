/* GAME, board — where the board sits on the screen (every level fills the room there is), and putting the sky's worlds on it.
   Uses saves. Offers fit(), toScreen(), toVirtualVec(), view() (for draw.js), placePlanets(), moving(), preview() (the aim line). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const { hud, phone, S, sky, W } = NK.gameParts.saves;

  // ---------- virtual board → screen ----------
  const portrait = () => { const { W: w, H: h } = sky.size; return h > w * 1.05; };
  // what is actually on this level's board, in virtual units, with room for the names under the worlds
  function bounds(l) {
    const xs = [S.LAUNCH.x - 60, S.LAUNCH.x + 60], ys = [S.LAUNCH.y - 60, S.LAUNCH.y + 60];
    const add = (x, y, r) => { xs.push(x - r, x + r); ys.push(y - r, y + r); };
    W.beacons(l).forEach((b) => add(b.x, b.y, 70));
    (l.sparks || []).forEach((s) => add(s[0], s[1], 50));
    for (const p of l.planets) {
      const r = (p.out != null ? W.ringR(p) : p.sprint ? p.R + 24 : p.R) + 60;
      if (p.rail) { add(p.rail.cx - p.rail.rx, p.rail.cy - p.rail.ry, r); add(p.rail.cx + p.rail.rx, p.rail.cy + p.rail.ry, r); } else add(p.x, p.y, r);
      if (p.wall) { add(p.wall.x1, p.wall.y1, 30); add(p.wall.x2, p.wall.y2, 30); }
    }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  // The level fills the room there is (up to 1.4 times the whole-board size). Only the picture is scaled: the physics
  // and every position relative to the others stay as they are.
  function fit() {
    const { W: w, H: h } = sky.size, rot = portrait();
    const vw = rot ? S.VH : S.VW, vh = rot ? S.VW : S.VH;
    const narrow = phone.matches, short = h < 560;
    const cs = getComputedStyle(hud), inset = (side) => parseFloat(cs["padding" + side]) || 0;
    const padT = (short ? 124 : narrow ? (h < 700 ? 184 : 196) : 138) + inset("Top"), padB = (short ? 64 : narrow ? 100 : 104) + inset("Bottom");
    const padX = 12 + Math.max(inset("Left"), inset("Right"));
    G.edge = h - padB + 2;
    const aw = w - padX * 2, ah = h - padT - padB, full = Math.max(0.05, Math.min(aw / vw, ah / vh));
    G.map = { s: full, rot, top: padT, ox: (w - vw * full) / 2, oy: padT + (ah - vh * full) / 2 };
    if (!G.lvl) return;
    const [x0, y0, x1, y1] = bounds(G.lvl), bw = rot ? y1 - y0 : x1 - x0, bh = rot ? x1 - x0 : y1 - y0;
    const s = Math.max(full, Math.min(aw / bw, ah / bh, full * 1.4)), cx = padX + aw / 2, cy = padT + ah / 2;
    // centred on what is there
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    G.map = { s, rot, top: padT, ox: cx - (rot ? my : mx) * s, oy: cy - (rot ? S.VW - mx : my) * s };
  }
  function toScreen(x, y) {
    if (G.map.rot) return [G.map.ox + y * G.map.s, G.map.oy + (S.VW - x) * G.map.s];   // portrait: turned so the sling is at the bottom and you shoot upward
    return [G.map.ox + x * G.map.s, G.map.oy + y * G.map.s];
  }
  function toVirtualVec(dx, dy) { return G.map.rot ? [-dy / G.map.s, dx / G.map.s] : [dx / G.map.s, dy / G.map.s]; }
  const view = () => ({ s: G.map.s, k: Math.max(0.75, Math.min(1.15, G.map.s / 0.66)), at: toScreen, top: G.map.top, bottom: G.edge });

  // ---------- the worlds on the board ----------
  function placeWorld(p, snap) {
    const sp = sky.planets[p.w], q = W.pos(p, G.clock), [x, y] = toScreen(q.x, q.y);
    sp.tx = x; sp.ty = y; sp.tR = p.R * G.map.s; sp.release = false;
    if (snap) { sp.x = x; sp.y = y; }
  }
  function placePlanets() {
    sky.lightFrom(...toScreen(S.LAUNCH.x, S.LAUNCH.y));       // the worlds are lit from the sling
    const used = new Set();
    (G.lvl ? G.lvl.planets : []).forEach((p) => {
      used.add(p.w); placeWorld(p);
      const sp = sky.planets[p.w];
      sp.el.classList.remove("off");
      if (sp.gone) sky.regrow(p.w);
    });
    // worlds not in this level drift to the edge, tiny and inert
    sky.planets.forEach((p, i) => {
      if (used.has(i)) return;
      p.tx = p.sx; p.ty = p.sy; p.tR = 0.01; p.release = false; p.el.classList.add("off");
    });
  }
  const moving = () => !!G.lvl && G.lvl.planets.some((p) => p.rail || p.sprint || p.wall || p.out != null);

  // the aim line is flown again only when something it depends on has changed
  let seen = { key: "", pts: [] };
  function preview() {
    const l = G.lvl.planets.find((p) => p.learn), clocked = G.lvl.planets.some((p) => p.rail || p.sprint || p.wall);
    const key = [G.mode, G.idx, G.day && G.day.key, G.angle, G.power, l && l.k, clocked ? Math.round(G.clock * 120) : 0].join();
    if (seen.key !== key || seen.lvl !== G.lvl) seen = { key, lvl: G.lvl, pts: W.preview(G.lvl, G.angle, G.power, G.clock, 0.6, 6) };
    return seen.pts;
  }

  NK.gameParts.board = { moving, fit, placePlanets, toScreen, toVirtualVec, placeWorld, view, preview };
})();
