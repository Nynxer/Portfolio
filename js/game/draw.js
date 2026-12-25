/* ORBIT SLING — everything painted on the board, in the current look's own language.
   Shapes are built from sky.dots() and sky.ink(), so each look gives them its own dot and colours: universe squares,
   amber and phosphor glow, subpixel stripes, four greys on e-paper. Woodblock adds its own lanterns. No state. */
window.NK = window.NK || {};

NK.slingDraw = (function () {
  "use strict";
  const S = NK.sling, W = NK.wild, sky = NK.sky;
  const TAU = Math.PI * 2;
  const look = () => NK.theme.get();
  const wood = () => (look() === "woodblock" && NK.woodblock && NK.woodblock.lantern ? NK.woodblock : null);
  const FONT = '"JetBrains Mono", ui-monospace, Menlo, monospace';
  const NAME = '"Space Grotesk", ' + FONT;                  // the names of the worlds, as on the home page

  // one batch of dots, xy in screen pixels
  const dots = (c, xy, role, a, size) => { if (xy.length) sky.dots(c, xy, role, a, size); };
  function ringDots(c, x, y, r, role, a, size, gap, turn, from, to) {
    const span = (to == null ? TAU : to) - (from || 0), n = Math.max(3, Math.round((span * r) / gap)), xy = [];
    for (let k = 0; k < (to == null ? n : n + 1); k++) { const q = (turn || 0) + (from || 0) + (k / n) * span; xy.push(x + Math.cos(q) * r, y + Math.sin(q) * r); }
    dots(c, xy, role, a, size);
  }
  function lineDots(c, x0, y0, x1, y1, role, a, size, gap) {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / gap)), xy = [];
    for (let k = 0; k <= n; k++) xy.push(x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n);
    dots(c, xy, role, a, size);
  }
  // a path of virtual points, dotted at even screen distances
  function pathDots(c, v, path, role, a, size, gap) { dots(c, spaced(v, path, gap), role, a, size); }
  function spaced(v, path, gap) {
    const xy = [];
    let left = 0, px = null, py = null;
    for (let i = 0; i < path.length; i += 2) {
      const [x, y] = v.at(path[i], path[i + 1]);
      if (px != null) {
        const d = Math.hypot(x - px, y - py);
        let u = left;
        for (; u < d; u += gap) xy.push(px + ((x - px) * u) / d, py + ((y - py) * u) / d);
        left = u - d;
      }
      px = x; py = y;
    }
    return xy;
  }
  function disc(c, x, y, r, role, a) { c.fillStyle = sky.ink(role, a); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  // small words on the board, on a patch of the look's own ground so they read over anything. Each is set once and
  // kept as a little picture: setting type every frame cost more than everything else on the board
  const set = new Map();
  // fine: set finer than the screen, for a name that moves and so sits between two pixels
  function chip(text, px, name, fine) {
    const ink = sky.ink("ice", 1), screen = Math.min(window.devicePixelRatio || 1, 2), dpr = fine && screen < 1.5 ? screen * 2 : screen, key = [text, px, name, ink, sky.ground, sky.flat, dpr].join("|");
    let t = set.get(key);
    if (t) return t;
    const cv = document.createElement("canvas"), g = cv.getContext("2d"), font = name ? `500 ${px}px ${NAME}` : `600 ${px}px ${FONT}`;
    g.font = font;
    const w = Math.ceil(g.measureText(text).width) + 10, h = px + 6;
    cv.width = Math.ceil(w * dpr); cv.height = Math.ceil(h * dpr);
    g.scale(dpr, dpr);
    g.globalAlpha = sky.flat ? 1 : 0.86; g.fillStyle = sky.ground; g.fillRect(0, 0, w, h); g.globalAlpha = 1;
    g.font = font; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = ink; g.fillText(text, w / 2, h / 2 + 0.5);
    if (set.size > 60) set.clear();
    if (!document.fonts || document.fonts.check(font)) set.set(key, (t = { cv, w, h }));
    else t = { cv, w, h };
    return t;
  }
  function word(c, x, y, text, size, name) {
    const t = chip(text, size || 13, name);
    c.drawImage(t.cv, Math.round(x - t.w / 2), Math.round(y - t.h / 2), t.cv.width / (t.cv.height / t.h), t.h);
  }

  // ---------- the pieces ----------
  function comet(c, x, y, k, stretch) {
    const wd = wood();
    if (wd) { wd.lantern(c, x, y, 13 * k, true); return; }
    if (stretch) lineDots(c, x, y, x - stretch[0], y - stretch[1], "ember", 0.75, 3.4 * k, 3);
    if (look() === "epaper") { disc(c, x, y, 7 * k, "ice", 1); c.fillStyle = sky.ground; c.fillRect(x - 3 * k, y - 3 * k, 2.4 * k, 2.4 * k); return; }
    if (look() === "universe") {
      disc(c, x, y, 12 * k, "orange", 0.18); disc(c, x, y, 5 * k, "ember", 1); disc(c, x - 1.2 * k, y - 1.2 * k, 1.6 * k, "ice", 1);
      return;
    }
    const xy = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) xy.push(x + i * 3.6 * k, y + j * 3.6 * k);
    dots(c, xy, "ember", 1, (look() === "subpixel" ? 1 : 3) * k);
  }
  function beacon(c, v, b, lit, t) {
    const [x, y] = v.at(b.x, b.y), r = S.BEACON_R * v.s, k = v.k, wd = wood();
    if (wd) wd.glow(c, x, y, r * (lit ? 2.4 : 1.5), lit ? 0.9 : wd.night() ? 0.35 : 0.55);
    else if (!sky.flat) disc(c, x, y, r * (lit ? 2 : 1.6), "orange", lit ? 0.22 : 0.1);
    ringDots(c, x, y, r, "orange", 0.95, 3 * k, Math.max(5, r * 0.42), t / 2.4);
    if (lit) { disc(c, x, y, r * 0.62, "orange", 1); disc(c, x, y, r * 0.24, "ice", 1); }
    else disc(c, x, y, Math.max(2, 3.4 * k), "ember", 1);
  }
  // the board's one big moment: the beacon's light goes out in two quiet rings (q 0..1)
  function bloom(c, v, b, q) {
    if (q >= 1) return;
    const [x, y] = v.at(b.x, b.y), r = S.BEACON_R * v.s;
    for (let n = 0; n < 2; n++) {
      const u = q * 1.3 - n * 0.3;
      if (u > 0 && u < 1) ringDots(c, x, y, r + u * r * 4.5, n ? "ember" : "orange", sky.flat ? (u < 0.5 ? 1 : 0.4) : 1 - u, 3, 9);
    }
  }
  // a four-pointed spark: an outline to collect, faint once it is yours. Painted once per look and size, then stamped
  const stars = new Map();
  function spark(c, x, y, r, kept, t) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2), wd = wood(), side = Math.ceil(r * 3.6);
    const key = [look(), Math.round(r * 2), kept, sky.ink("ember", 1), wd ? wd.night() : "", dpr].join("|");
    let art = stars.get(key);
    if (!art) {
      art = document.createElement("canvas"); art.width = art.height = Math.ceil(side * dpr);
      const g = art.getContext("2d"); g.scale(dpr, dpr);
      star(g, side / 2, side / 2, r, kept);
      if (stars.size > 24) stars.clear();
      stars.set(key, art);
    }
    const size = (art.width / dpr) * (1 + 0.06 * Math.sin(t * 2 + x));
    c.drawImage(art, x - size / 2, y - size / 2, size, size);
  }
  function star(c, x, y, r, kept) {
    const xy = [], pts = [[0, -r], [r * 0.34, -r * 0.34], [r, 0], [r * 0.34, r * 0.34], [0, r], [-r * 0.34, r * 0.34], [-r, 0], [-r * 0.34, -r * 0.34]];
    const wd = wood(), breathe = 1;
    for (let i = 0; i < 8; i++) {
      const a = pts[i], b = pts[(i + 1) % 8], n = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) * breathe) / 3.5));
      for (let k = 0; k < n; k++) xy.push(x + (a[0] + ((b[0] - a[0]) * k) / n) * breathe, y + (a[1] + ((b[1] - a[1]) * k) / n) * breathe);
    }
    if (wd && !kept) wd.glow(c, x, y, r * 1.5, wd.night() ? 0.22 : 0.45);
    dots(c, xy, "ember", kept ? 0.4 : 1, kept ? 1.8 : 2.2);
    if (!kept) dots(c, [x, y], "ember", 1, 3);
  }
  function rail(c, v, p) {
    const r = p.rail, n = 46, xy = [];
    if (!r.rx || !r.ry) {
      const [x0, y0] = v.at(r.cx - r.rx, r.cy - r.ry), [x1, y1] = v.at(r.cx + r.rx, r.cy + r.ry);
      lineDots(c, x0, y0, x1, y1, "cyan", 0.55, 2.2 * v.k, 9 * v.k);
      const dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy), nx = (-dy / d) * 9 * v.k, ny = (dx / d) * 9 * v.k;
      lineDots(c, x0 - nx, y0 - ny, x0 + nx, y0 + ny, "cyan", 0.8, 2.4 * v.k, 3.5);      // the ends of the line
      lineDots(c, x1 - nx, y1 - ny, x1 + nx, y1 + ny, "cyan", 0.8, 2.4 * v.k, 3.5);
      return;
    }
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; xy.push(...v.at(r.cx + Math.cos(a) * r.rx, r.cy + Math.sin(a) * r.ry)); }
    dots(c, xy, "cyan", 0.55, 2.2 * v.k);
  }
  function catcher(c, v, p, t) {
    const [x, y] = v.at(p.x, p.y), r = W.ringR(p) * v.s, dir = p.spin || 1, k = v.k;
    ringDots(c, x, y, r, "cyan", 0.55, 2.2 * k, 8 * k);
    // which way it carries: three short chevrons going round
    const vec = (ang) => { const [x1, y1] = v.at(p.x + Math.cos(ang), p.y + Math.sin(ang)); const d = Math.hypot(x1 - x, y1 - y); return [(x1 - x) / d, (y1 - y) / d]; };
    for (let n = 0; n < 3; n++) {
      const a = (n / 3) * TAU + dir * t * 0.5, [ux, uy] = vec(a), [fx, fy] = vec(a + (dir * Math.PI) / 2);
      const hx = x + ux * r, hy = y + uy * r;
      for (const side of [-1, 1]) lineDots(c, hx, hy, hx - fx * 7 * k + ux * side * 5 * k, hy - fy * 7 * k + uy * side * 5 * k, "cyan", 0.9, 2 * k, 3);
    }
    // the arrow it throws you along
    const e = p.out - (dir * Math.PI) / 2, ex = p.x + Math.cos(e) * W.ringR(p), ey = p.y + Math.sin(e) * W.ringR(p);
    const [ax, ay] = v.at(ex, ey), [bx, by] = v.at(ex + Math.cos(p.out) * 150, ey + Math.sin(p.out) * 150);
    lineDots(c, ax, ay, bx, by, "orange", 0.95, 2.8 * k, 6 * k);
    const d = Math.hypot(bx - ax, by - ay), fx = (bx - ax) / d, fy = (by - ay) / d, h = 12 * k;
    for (const side of [-1, 1]) lineDots(c, bx, by, bx - fx * h - fy * side * h * 0.6, by - fy * h + fx * side * h * 0.6, "orange", 0.95, 2.8 * k, 3.5);
  }
  function sprinter(c, v, p, T) {
    const [x, y] = v.at(p.x, p.y), k = v.k, r = p.R * v.s + 13 * k, s = W.sprint(p, T);
    ringDots(c, x, y, r, "cyan", 0.22, 2 * k, 7 * k);
    ringDots(c, x, y, r, s.on ? "orange" : "cyan", s.on ? 1 : 0.8, (s.on ? 3.6 : 2.4) * k, 4.5 * k, -Math.PI / 2, 0, Math.max(0.05, s.q * TAU));
    if (s.on) for (let n = 0; n < 4; n++) {                 // pulling: ticks point in
      const a = Math.PI / 4 + (n / 4) * TAU, ux = Math.cos(a), uy = Math.sin(a);
      for (const side of [-1, 1]) lineDots(c, x + ux * (r + 7 * k), y + uy * (r + 7 * k), x + ux * (r + 14 * k) - uy * side * 5 * k, y + uy * (r + 14 * k) + ux * side * 5 * k, "orange", 0.9, 2 * k, 3);
    }
  }
  function printing(c, v, p, T) {
    const w = p.wall, f = W.printed(p, T), k = v.k, N = W.PRINT_LAYERS;
    const [x0, y0] = v.at(w.x1, w.y1), [x1, y1] = v.at(w.x2, w.y2);
    const d = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / d, uy = (y1 - y0) / d, half = W.WALL_HALF * v.s;
    // where it is going: two faint dotted edges
    for (const side of [-1, 1]) lineDots(c, x0 - uy * half * side, y0 + ux * half * side, x1 - uy * half * side, y1 + ux * half * side, "orange", 0.45, 1.8 * k, 8 * k);
    const built = Math.round(f * N), xy = [], layer = d / N;
    for (let n = 0; n < built; n++) for (let u = 2; u < layer - 1.5; u += 3.6 * k) for (let a = -1; a <= 1; a++)
      xy.push(x0 + ux * (n * layer + u) - uy * a * half * 0.75, y0 + uy * (n * layer + u) + ux * a * half * 0.75);
    dots(c, xy, "orange", 1, 3 * k);
    if (f < 1) {                                             // the print head
      const hx = x0 + ux * f * d, hy = y0 + uy * f * d;
      lineDots(c, hx - uy * (half + 7), hy + ux * (half + 7), hx + uy * (half + 7), hy - ux * (half + 7), "ice", 0.9, 2.4 * k, 3.5);
    }
  }
  function worldMarks(c, v, lvl, T, t) {
    for (const p of lvl.planets) {
      if (p.rail) rail(c, v, p);
      if (p.out != null) catcher(c, v, p, t);
      if (p.sprint) sprinter(c, v, p, T);
      if (p.wall) printing(c, v, p, T);
      if (lvl.g === -1) {                                    // Friday, backwards: chevrons point away
        const [x, y] = v.at(p.x, p.y), r = p.R * v.s + 8;
        for (let n = 0; n < 6; n++) {
          const a = (n / 6) * TAU + 0.3, ux = Math.cos(a), uy = Math.sin(a);
          for (const side of [-1, 1]) lineDots(c, x + ux * (r + 10), y + uy * (r + 10), x + ux * (r + 3) - uy * side * 6, y + uy * (r + 3) + ux * side * 6, "cyan", 0.8, 2 * v.k, 3);
        }
      }
    }
    if (lvl.wind) {                                          // Friday wind: streaks drifting the way it blows
      const up = lvl.wind[1] < 0, streak = [];
      for (let i = 0; i < 18; i++) {
        const x = 140 + ((i * 397) % 1320), y = ((((i * 263 + (up ? -t : t) * 90) % 900) + 900) % 900) + 50;
        const [ax, ay] = v.at(x, y), [bx, by] = v.at(x, y + (up ? 46 : -46));
        for (let n = 0; n < 6; n++) streak.push(ax + ((bx - ax) * n) / 6, ay + ((by - ay) * n) / 6);
        dots(c, [ax, ay], "cyan", 0.75, 2.8);
      }
      dots(c, streak, "cyan", 0.35, 1.8);
    }
  }
  // under each world: its name, and what it is doing right now. Off the world, so it reads at any size and in any look
  let written = { key: "" };                    // where every name goes: worked out again only when something has changed
  const faded = new WeakMap();                  // how much of a moving name shows
  function labels(c, v, lvl, T, loss) {
    let key = `${v.s} ${v.at(0, 0)} ${look()} ${sky.ground} ${loss ? loss.before + " " + loss.after : ""} ${document.fonts ? document.fonts.status : ""}`;
    for (const p of lvl.planets) if (p.sprint) key += W.sprint(p, T).on ? " on" : " off"; else if (p.learn) key += ` ${p.k}`;
    if (written.key !== key || written.lvl !== lvl) written = Object.assign({ key, lvl }, layout(v, lvl, T, loss));
    // a name goes wherever its world is this very frame: nothing is rounded to pixels while it moves
    for (const n of written.still) {
      const w = sky.planets[n.p.w], dx = w.x - w.tx, dy = w.y - w.ty, moving = Math.abs(dx) + Math.abs(dy) > 0.05;
      for (const [t, x, y] of n.lines) c.drawImage(t.cv, moving ? x + dx : x, moving ? y + dy : y, t.w, t.h);
    }
    for (const n of written.rail) {
      const q = W.pos(n.p, T), [x, y] = v.at(q.x, q.y), w = sky.planets[n.p.w], cx = n.fit(x) + (w.x - w.tx), top = y + n.r + 4 + (w.y - w.ty);
      // it gives way, softly, while it would cross a name that stays put
      const clear = written.avoid.every((t) => t[2] < cx - n.half || t[0] > cx + n.half || t[3] < top || t[1] > top + n.tall);
      const a = Math.max(0, Math.min(1, (faded.has(n.p) ? faded.get(n.p) : 1) + (clear ? 0.12 : -0.2)));
      faded.set(n.p, a);
      if (!a) continue;
      c.globalAlpha = a;
      n.lines.forEach((t, i) => c.drawImage(t.cv, cx - t.w / 2, top + 10 + i * 18 - t.h / 2, t.w, t.h));
      c.globalAlpha = 1;
    }
  }
  function layout(v, lvl, T, loss) {
    const still = [], rail = [], avoid = [];     // avoid: what a moving name must not cross (other worlds and their names)
    const radius = (p) => (p.out != null ? W.ringR(p) * v.s : p.R * v.s * (wood() ? 1.18 : 1)) + (p.sprint ? 22 * v.k : 6);     // a paper lantern hangs a little lower than its circle
    // boxes a name should not cover: sparks, beacons, the worlds that stay put, and names already written
    const box = (x, y, r) => [x - r, y - r, x + r, y + r];
    const taken = [...W.beacons(lvl).map((b) => box(...v.at(b.x, b.y), S.BEACON_R * v.s)), ...(lvl.sparks || []).map((q) => box(...v.at(q[0], q[1]), 12)),
      ...lvl.planets.filter((p) => !p.rail).map((p) => box(...v.at(p.x, p.y), p.R * v.s))];
    avoid.push(...lvl.planets.filter((p) => !p.rail).map((p) => box(...v.at(p.x, p.y), p.R * v.s)));
    // worlds that stay put are named first; a name on a rail only ever sits underneath (one that hops about is hard to read)
    for (const p of [...lvl.planets].sort((a, b) => !!a.rail - !!b.rail)) {
      const [x, y] = v.at(p.x, p.y), r = radius(p);
      const lines = [NK.data.worlds[p.w].name];
      if (p.sprint) lines.push(W.sprint(p, T).on ? "sprinting" : "resting");
      if (p.learn) {
        if (!loss) lines.push("learning, pull 1.00x");
        else lines.push(loss.after.toFixed(2) < loss.before.toFixed(2) ? `loss ${loss.before.toFixed(2)} > ${loss.after.toFixed(2)}` : `loss ${loss.before.toFixed(2)}, holding`, `pull ${(p.k == null ? 1 : p.k).toFixed(2)}x`);
      }
      // the width is that of the longest this label can get, so it does not jump about as the words change
      const longest = p.learn ? "learning, pull 1.00x" : lines[0];
      const art = lines.map((t, i) => chip(t, i ? 12 : 14.5, !i, !!p.rail));
      const half = Math.max(chip(longest, 12).w, ...art.map((t) => t.w)) / 2 + 1, tall = lines.length * 18;
      const fit = (cx) => Math.max(half + 3, Math.min(sky.size.W - half - 3, cx));
      if (p.rail) { rail.push({ p, r, half, tall, fit, lines: art }); continue; }
      const under = [fit(x), y + r + 4], places = [under, [fit(x), y - r - tall - 4], [fit(x + r + half + 4), y - tall / 2], [fit(x - r - half - 4), y - tall / 2], [fit(x), y + r + 26]];
      const clear = ([cx, top]) => top >= v.top && top + tall <= v.bottom && taken.every((t) => t[2] < cx - half || t[0] > cx + half || t[3] < top || t[1] > top + tall);
      const [cx, top] = places.find(clear) || under;
      still.push({ p, lines: art.map((t, i) => [t, Math.round(cx - t.w / 2), Math.round(top + 10 + i * 18 - t.h / 2)]) });
      const named = [cx - half, top, cx + half, top + tall];
      taken.push(named); avoid.push(named);
    }
    return { still, rail, avoid };
  }
  // the comet has left the part of the screen that shows it: a small arrow at the edge keeps pointing to it
  function beyond(c, x, y, top, bottom, k) {
    const ex = Math.max(14, Math.min(sky.size.W - 14, x)), ey = Math.max(top, Math.min(bottom, y));
    const d = Math.hypot(x - ex, y - ey), W2 = sky.size.W / 2;
    const off = x < 0 || x > sky.size.W || y < 0 || y > sky.size.H, behindWords = y < top && Math.abs(x - W2) < 360;
    if (d < 6 || (!off && !behindWords)) return false;
    const ux = (x - ex) / d, uy = (y - ey) / d;
    for (const side of [-1, 1]) lineDots(c, ex + ux * 7, ey + uy * 7, ex - ux * 3 - uy * side * 7, ey - uy * 3 + ux * side * 7, "ember", 1, 2.6 * k, 3.5);
    disc(c, ex - ux * 9, ey - uy * 9, 2.4 * k, "ember", 1);
    return true;
  }
  // aim: preview dots and the strength dial round the sling
  function aim(c, v, pts, power) {
    const [lx, ly] = v.at(S.LAUNCH.x, S.LAUNCH.y), n = pts.length;
    for (let band = 0; band < 3; band++) {
      const xy = [];
      for (let i = Math.floor((band * n) / 6) * 2; i < Math.floor(((band + 1) * n) / 6) * 2; i += 2) xy.push(...v.at(pts[i], pts[i + 1]));
      dots(c, xy, "cyan", [0.95, 0.75, 0.55][band], [3.2, 2.6, 2][band]);
    }
    const lit = Math.max(1, Math.round(power * 20)), on = [], off = [];
    for (let k = 0; k < 20; k++) { const a = -Math.PI / 2 + (k / 20) * TAU; (k < lit ? on : off).push(lx + Math.cos(a) * 22, ly + Math.sin(a) * 22); }
    dots(c, on, "ember", 1, 3); dots(c, off, "cyan", 0.2, 2);
  }
  // hint: the first third of a shot that works, and (when timing matters) a dial that says when
  function hint(c, v, h, clock) {
    pathDots(c, v, h.path, "ember", 0.95, 2.8, 8);
    const end = v.at(h.path[h.path.length - 2], h.path[h.path.length - 1]);
    ringDots(c, end[0], end[1], 7, "ember", 1, 2.2, 5);
    if (!h.timed) return;
    const [lx, ly] = v.at(S.LAUNCH.x, S.LAUNCH.y), rem = (((h.t0 - clock) % W.PERIOD) + W.PERIOD) % W.PERIOD;
    const now = rem < 0.25 || rem > W.PERIOD - 0.25, r = 36;
    ringDots(c, lx, ly, r, "cyan", 0.3, 2, 7);
    lineDots(c, lx, ly - r - 8, lx, ly - r + 4, "ice", 1, 2.6, 3);
    const a = -Math.PI / 2 - (rem / W.PERIOD) * TAU;
    disc(c, lx + Math.cos(a) * r, ly + Math.sin(a) * r, now ? 6 : 4, "orange", 1);
    if (now) word(c, lx, ly - r - 18, "now", 14);
  }
  const ghostStyle = [[0.55, 2.6, 10], [0.38, 2.2, 13], [0.24, 2, 16]];          // newest first
  const laid = new WeakMap();                      // a trail never changes: its dots are worked out once for a board size
  function ghosts(c, v, list) {
    for (let i = list.length - 1; i >= 0; i--) {
      const [a, size, gap] = ghostStyle[list.length - 1 - i], [x, y] = v.at(0, 0), key = [v.s, x, y, gap].join();
      let g = laid.get(list[i]);
      if (!g || g.key !== key) laid.set(list[i], (g = { key, xy: spaced(v, list[i], gap) }));
      dots(c, g.xy, "cyan", a, size);
    }
  }
  return { comet, beacon, bloom, spark, worldMarks, labels, beyond, aim, hint, ghosts, pathDots, dots, ringDots, lineDots, word };
})();
