/* SKY, shadow — the lit world's symbol, thrown on the background behind it in torch light.
   Uses core, stage, worlds. Offers drawShadows(), spotOf(p) (where it fell) and spotNear() (grid.js steps back around it). */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const { $, byStep, clamp, dots, pend, PRIM, RGB, sheet, uni } = NK.skyParts.core;
  const { mobile, tall, textBox } = NK.skyParts.stage;
  const { env, flameHome, symbol, symSize, target } = NK.skyParts.worlds;

  // ----- the shadow: the lit world's symbol, thrown on the background behind it -----
  const SHADE = 1.3;                              // a little bigger than inside the world
  // Where it lands: straight behind the world seen from the flame, turned aside only as far as needed to stay on
  // screen and off the header, the text and the other worlds. No room at all: no shadow.
  function spotPlace(p, was) {
    const g = p.w.glyph, R = p.R, size = symSize(g, R) * SHADE, hw = size * 0.3 * g.length, hh = size * 0.4;
    const f = flameHome(), a0 = Math.atan2(p.y - f.y, p.x - f.x), text = textBox(), u = uni.getBoundingClientRect();
    const col = tall() ? 8 : Math.max(text.r, $("#term-out").childElementCount ? $(".session").getBoundingClientRect().right - u.left : 0) + 16;
    const top = tall() ? Math.max(70, text.b + 8) : 70, dock = tall() ? $(".term-dock") : null, bot = Math.min(S.H, dock ? S.vh - dock.offsetHeight : S.H) - 8;
    // tall layouts hang the names under the circles: those are text too
    const names = tall() ? S.planets.map((o) => o.el.querySelector(".name").getBoundingClientRect()).map((r) => ({ l: r.left - u.left, r: r.right - u.left, t: r.top - u.top, b: r.bottom - u.top })) : [];
    const gap = (x, y, X, Y) => Math.hypot(Math.max(0, Math.abs(x - X) - hw), Math.max(0, Math.abs(y - Y) - hh));   // from a point to the symbol's box
    const at = (turn) => {
      const c = Math.cos(a0 + turn), q = Math.sin(a0 + turn); let far = R;
      while (gap(p.x, p.y, p.x + c * far, p.y + q * far) < R + 10) far += 3;
      const x = p.x + c * far, y = p.y + q * far;
      if (x - hw < col || x + hw > S.W - 8 || y - hh < top || y + hh > bot) return null;
      for (const o of S.planets) if (o !== p && gap(o.x, o.y, x, y) < o.R + 8) return null;
      for (const n of names) if (x + hw > n.l - 4 && x - hw < n.r + 4 && y + hh > n.t - 4 && y - hh < n.b + 4) return null;
      return { x, y, turn };
    };
    let s = was != null && (!mobile() || Math.abs(was) < 0.62) ? at(was) : null;
    for (let k = 0; k <= (mobile() ? 7 : 18) && !s; k++) s = at(k * 0.087) || (k ? at(-k * 0.087) : null);     // on a phone, only nearly straight behind
    return s && { x: s.x, y: s.y, turn: s.turn, hw, hh, size, col };
  }
  // 1 on the symbol, easing to nothing well beyond it: an oval with no corners, no flat middle to read as a disc, no edge
  const SPREAD = 76;
  function spotNear(s, x, y) {
    const dx = (x - s.x) / (s.hw + SPREAD), dy = (y - s.y) / (s.hh + SPREAD), q = Math.max(0, 1 - dx * dx - dy * dy);
    return q * q;
  }
  // The torch light round the symbol, in dots finer than the grid's so the letters keep their shape; painted once.
  function spotArt(p, s) {
    const c = S.palette.sub ? S.cell / 2 : 4, ex = s.hw + SPREAD, ey = s.hh + SPREAD;
    const x0 = S.gx0 + Math.floor((s.x - ex - S.gx0) / c) * c, y0 = S.gy0 + Math.floor((s.y - ey - S.gy0) / c) * c;
    const [art, g] = sheet(ex * 2 + 2 * c, ey * 2 + 2 * c), own = S.painter && S.painter.shadow;
    s.art = art; s.ox = x0 - c / 2; s.oy = y0 - c / 2;
    g.translate(-s.ox, -s.oy);
    if (own) return own(g, p, s.x, s.y, s.size, env());
    const f = flameHome(), bd = Math.hypot(p.x - f.x, p.y - f.y) || 1, ux = (p.x - f.x) / bd, uy = (p.y - f.y) / bd, steps = byStep(50);
    for (let y = y0; y <= s.y + ey; y += c) for (let x = x0; x <= s.x + ex; x += c) {
      const n = spotNear(s, x, y); if (n < 0.02) continue;
      const ax = x - f.x, ay = y - f.y, al = ax * ux + ay * uy, pp = ax * uy - ay * ux, wd = 24 + p.R * 1.9 * al / bd;
      const v = n * Math.round(Math.exp(-(pp * pp) / (wd * wd)) * 6) / 6 * (S.palette.sub ? 0.4 : 0.36) * (tall() ? 1 : clamp((x - s.col) / 60, 0, 1));
      if (v >= 0.01) steps[Math.min(49, Math.round(v * 100))].push(x, y);
    }
    steps.forEach((xy, k) => {
      if (!k || !xy.length) return;
      const v = k / 100;
      if (!S.palette.sub) return dots(g, xy, RGB.cyan, v, 2);
      const sw = c / 3, weight = [0.3, 0.95, 1];
      for (let ch = 0; ch < 3; ch++) { g.fillStyle = `rgba(${PRIM[ch]},${v * weight[ch]})`; for (let q = 0; q < xy.length; q += 2) g.fillRect(xy[q] + (ch - 1.4) * sw, xy[q + 1] - c * 0.4, sw * 0.8, c * 0.8); }
    });
    symbol(g, p, s.x, s.y, s.size, S.palette.void, 1.6);      // a touch heavier than inside: it reads by its dark, not by more light
  }
  // A shadow settles when its world is pointed at (the orbit holds still then) and again only if something moved.
  function spotOf(p) {
    if (S.painter && S.painter.shadow === false) return null;
    if (target(p)) {
      const key = [S.look, S.W, S.H, Math.round(p.x / 6), Math.round(p.y / 6), Math.round(p.R / 3), p.la, pend.visible, document.fonts ? document.fonts.status : ""].join();
      if (key !== p.spotKey) {
        const s = spotPlace(p, p.spot ? p.spot.turn : null);
        p.spotKey = key; p.spot = s; if (s) spotArt(p, s);
      }
    }
    return p.spot;
  }
  function drawShadows() {
    const ctx = S.ctx;
    if (S.mode === "game") return;
    for (const p of S.planets) {
      if (p.lit < 0.02 || p.fly || !p.born) continue;
      const s = spotOf(p); if (!s) continue;
      ctx.globalAlpha = p.lit * (p.gone ? p.scale : 1);
      ctx.drawImage(s.art, Math.round(s.ox * S.dpr) / S.dpr, Math.round(s.oy * S.dpr) / S.dpr, s.art.width / S.dpr, s.art.height / S.dpr);
    }
    ctx.globalAlpha = 1;
  }

  NK.skyParts.shadow = { spotNear, spotOf, drawShadows };
})();
