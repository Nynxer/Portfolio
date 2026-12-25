/* WOODBLOCK, lanterns — the worlds as sky lanterns (khom loi), the comet of Orbit Sling as a small one, a few far ones at night, and
   the sun or the real moon on the pendulum. Every print is made once for its size and light, then stamped.
   Uses print. Offers planet() and bob() for the sky, lanternAt() and glowAt() for the game, farLanterns(), mini(), halo() for the land. */
(function () {
  "use strict";
  const S = NK.woodParts.state;
  const { bay, clamp, mix, moonAge, night, painter, rng, sm, TAU } = NK.woodParts.print;

  // ---------- the worlds: sky lanterns (khom loi) ----------
  // A tall paper bag with a domed top, widest a third of the way down, open at a bamboo ring with a small flame.
  // All five are the same warm paper; only a quiet tint at the dome tells them apart.
  const TINTS = ["#3b4f8a", "#24747c", "#6b7a33", "#2c6650"], HOT = "#c8371f";
  const sprites = new Map();
  // half width at height y (art px), for a lantern of radius r; top at -H, ring at +H
  function profile(r) {
    const H = Math.round(r * (S.G && S.G.tall ? 1.03 : 1.1)), yw = -H + (2 * H) / 3, max = r * 0.85, mouth = r * 0.58;
    return { H, half: (y) => {
      if (y < yw) { const u = (yw - y) / (yw + H + 0.6); return u >= 1 ? 0 : Math.floor(max * Math.pow(1 - Math.pow(u, 2.05), 1 / 2.05) + 0.6); }
      return Math.floor(max - (max - mouth) * Math.pow(clamp((y - yw) / (H - yw)), 1.5) + 0.6);
    } };
  }
  // stepped colour down the paper: dithered seams between flat printed tones
  const ramp = (stops, v, x, y) => { const n = stops.length - 1, q = clamp(v) * n, i = Math.min(n - 1, Math.floor(q)), f = clamp((q - i - 0.5) * 2.2 + 0.5); return f > bay(x, y) ? stops[i + 1] : stops[i]; };
  function sprite(r, tint, lit, N) {
    const k = [r, tint, lit, N, S.G && S.G.tall].join();
    let c = sprites.get(k);
    if (c) return c;
    if (sprites.size > 90) sprites.clear();
    const { H, half } = profile(r), w = r * 2 + 8, h = H * 2 + 8, p = painter(w, h), px = p.px, ox = r + 4, oy = H + 4;
    const tones = N
      ? (lit ? ["#e07c2c", "#f29c3e", "#ffc562", "#ffd87e", "#ffe7a0", "#fff1c0", "#fff6d4"] : ["#c25c1e", "#dc7a2a", "#f29c40", "#f9b452", "#ffca68", "#ffe19a", "#ffedb8"])
      : (lit ? ["#f6dfae", "#fbe6b4", "#ffeab2", "#ffe6a2", "#ffdf8c"] : ["#f7efdc", "#fbf3df", "#fbf2dc", "#f9ecca", "#f6e0ac"]);
    const hot = tint === HOT, strength = N ? (hot ? 0.74 : 0.58) : (hot ? 0.68 : 0.58);
    const ry = Math.max(2, Math.round(r * 0.14)), rx = half(H - ry), cy = H - ry;
    for (let y = -H; y <= cy; y++) {
      const hw = half(y); if (!hw) continue;
      const t = (y + H) / (2 * H), above = half(y - 1);
      for (let x = -hw; x <= hw; x++) {
        const X = ox + x, Y = oy + y, e = Math.abs(x) / hw;
        let col = ramp(tones, t, X, Y);
        if (e > 0.66 && (e - 0.66) / 0.34 > bay(X, Y)) col = mix(col, N ? "#b4561c" : "#c9ad78", N ? 0.34 : 0.3);        // the paper turns away
        const dome = clamp((0.4 - t) / 0.3);
        if (dome) col = mix(col, tint, Math.min(3, Math.floor(dome * 3 + bay(X, Y))) / 3 * strength);
        // two seams where the panels meet, following the swell of the paper
        if (y > -H + 2 && Math.abs(x) === Math.round(hw * 0.56)) col = mix(col, N ? "#a04c18" : "#a8884f", N ? 0.26 : 0.3);
        if (Math.abs(x) >= hw || Math.abs(x) > above) col = N ? mix(col, "#7a3410", lit ? 0.25 : 0.42) : mix(col, "#6a5030", 0.72);
        px(X, Y, col);
      }
    }
    // the open mouth: we look a little up into it. A thin bamboo ring, the lit inside behind it, the flame in the middle.
    for (let y = -ry; y <= ry; y++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (ry + 0.4)) ** 2))), next = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((Math.abs(y) + 1) / (ry + 0.4)) ** 2)));
      for (let x = -hw; x <= hw; x++) {
        const X = ox + x, Y = oy + cy + y, near = Math.hypot(x / (rx * 0.7), y / ry);
        px(X, Y, ramp(N ? ["#ffe9a8", "#ffc75e", "#e8862f"] : lit ? ["#ffeaa6", "#ffc75e", "#d9944a"] : ["#ffd98a", "#e2b472", "#b98d55"], near * 0.8, X, Y));
        if (Math.abs(x) > next || Math.abs(y) === ry) px(X, Y, y > 0 ? (N ? "#8a4a1c" : "#6b4a28") : (N ? "#c06a24" : "#94703f"));
      }
    }
    // the little fuel pad on its wire, and the flame standing on it
    px(ox - Math.round(rx * 0.3), oy + cy + 1, N ? "#a85a20" : "#8a6638", Math.round(rx * 0.6) + 1, 1);
    const fh = Math.max(4, Math.round(r * (lit ? 0.46 : 0.3))), fw = Math.max(1, Math.round(r * (lit ? 0.11 : 0.075)));
    for (let j = 0; j < fh; j++) {
      const u = j / (fh - 1), hw = Math.round(fw * (u < 0.3 ? 0.6 + u * 1.33 : (1 - u) / 0.7));
      for (let x = -hw; x <= hw; x++) px(ox + x, oy + cy - j, u > 0.7 || (hw && Math.abs(x) === hw) ? "#f5831f" : N || lit ? "#fffef6" : "#ffdc6a");
    }
    c = p.end(); sprites.set(k, c);
    return c;
  }
  function halo(r, N) {
    const k = ["halo", r, N].join();
    let c = sprites.get(k);
    if (c) return c;
    const R1 = Math.round(r * 1.7), R2 = Math.round(r * 1.8), p = painter(R1 * 2, R2 * 2);
    for (let y = -R2; y < R2; y++) for (let x = -R1; x < R1; x++) {
      const d = Math.hypot(x / R1, (y - r * 0.15) / R2);
      if (d < 1 && Math.pow(1 - d, 0.9) * 1.25 > bay(x + R1, y + R2)) p.px(x + R1, y + R2, N ? "#e08a3c" : "#f2bd62");
    }
    c = p.end(); sprites.set(k, c);
    return c;
  }
  const tintOf = (w) => (w.color === "orange" ? HOT : TINTS[NK.data.worlds.filter((o) => o.color !== "orange").indexOf(w) % TINTS.length]);
  const cooled = new WeakMap();
  function cool(sprite, N) {
    let c = cooled.get(sprite);
    if (c) return c;
    c = document.createElement("canvas"); c.width = sprite.width; c.height = sprite.height;
    const g = c.getContext("2d"); g.drawImage(sprite, 0, 0);
    g.globalCompositeOperation = "source-atop"; g.fillStyle = N ? "rgba(30,50,92,.74)" : "rgba(128,150,176,.6)"; g.fillRect(0, 0, c.width, c.height);
    cooled.set(sprite, c);
    return c;
  }
  // A print blown up to its size on screen, once: hard-edged cells that can still sit between two screen pixels,
  // so a drifting lantern glides instead of hopping.
  const blown = new WeakMap();
  function big(c, s) {
    const k = Math.max(2, Math.ceil(s * Math.min(window.devicePixelRatio || 1, 2)));
    let sizes = blown.get(c);                          // one print can be wanted at two sizes: a world's halo and the comet's
    if (!sizes) blown.set(c, (sizes = new Map()));
    if (sizes.has(k)) return sizes.get(k);
    const o = document.createElement("canvas"); o.k = k; o.width = c.width * k; o.height = c.height * k;
    const g = o.getContext("2d"); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, o.width, o.height);
    sizes.set(k, o); return o;
  }
  function planet(ctx, p, t) {
    const motion = NK.sky.motion, s = S.G ? S.G.s : 3, N = night();
    let X, Y, sc, alpha, lit = p.lit, dy = 0;
    if (p.burst) {                                        // clicked: it lets go, rises and fades away
      const u = clamp((t - p.burst.t0) / 0.9);
      if (u >= 1) return;
      X = p.burst.x; Y = p.burst.y - 190 * u * u - 14 * u; sc = 1 - 0.3 * u; alpha = 1 - u * u; lit = 1 - u; p.dy = 0;
    } else {
      if (!p.born || p.scale < 0.02 || (p.gone && p.scale < 0.999)) return;
      // slow rise and fall, each a little out of step with the others
      dy = motion && !p.fly && NK.sky.mode !== "game" ? Math.sin(t * 0.45 + p.phase) * 4.5 + Math.sin(t * 0.23 + p.phase * 2.1) * 2 : 0;
      p.dy = dy; X = p.x; Y = p.y + dy; sc = p.scale; alpha = p.fly && p.fly.carve ? 1 : p.form == null ? 1 : p.form;
      // coming back after a visit: it drifts up into its place instead of growing there
      if (!p.fly && sc < 0.999 && NK.sky.mode === "idle") { const u = clamp((sc - 0.4) / 0.6); Y += (1 - u) * 90; alpha = u; sc = 1; }
    }
    const r = Math.round(p.R / s), tint = tintOf(p.w);
    if (r < 4) return;                                    // too small to be a lantern (Orbit Sling puts spare worlds away like this)
    const sway = motion && !p.fly && NK.sky.mode !== "game" ? Math.sin(t * 0.62 + p.phase * 1.7) * 0.028 : 0;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(X, Y); ctx.scale(sc * s, sc * s);
    const put = (c, k = 1) => ctx.drawImage(big(c, s), -c.width / 2 * k, -c.height / 2 * k, c.width * k, c.height * k);
    const dim = p.dim || 0, glow = (N ? (S.G.tall ? 0.16 : 0.25) + lit * 0.4 : lit * 0.8) * (1 - dim);
    if (glow > 0.01) { const g = halo(r, N), k = S.G.tall ? 0.66 : 1; ctx.globalAlpha = alpha * glow; put(g, k); }
    ctx.transform(1, 0, sway, 1, 0, 0);                   // the bottom swings a touch; the middle, where the name is, stays put
    const c = sprite(r, tint, false, N);
    ctx.globalAlpha = alpha; put(c);
    if (lit > 0.01) { ctx.globalAlpha = alpha * lit; put(sprite(r, tint, true, N)); }
    if (dim > 0.01) { ctx.globalAlpha = alpha * dim; put(cool(c, N)); }
    ctx.restore();
  }

  // ---------- Orbit Sling: your comet is one small sky lantern, and the print steps back behind the board ----------
  // Drawn like the worlds (blown up once, then smoothed), so the comet glides between pixels instead of hopping.
  function stamp(ctx, c, x, y, s) { ctx.drawImage(big(c, s), x - c.width * s / 2, y - c.height * s / 2, c.width * s, c.height * s); }
  function lanternAt(ctx, x, y, r, lit) {
    const N = night(), a = Math.max(5, Math.round(r / 2)), c = sprite(a, HOT, !!lit, N), s = r / a;
    ctx.save(); ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = N ? 0.4 : 0.55; stamp(ctx, halo(a, N), x, y, s);
    ctx.globalAlpha = 1; stamp(ctx, c, x, y, s);
    ctx.restore();
  }
  function glowAt(ctx, x, y, r, strength) {
    const k = Math.max(6, Math.round(r / 3));
    ctx.save(); ctx.imageSmoothingEnabled = true; ctx.globalAlpha = strength;
    stamp(ctx, halo(k, night()), x, y, r / k);
    ctx.restore();
  }

  // ---------- night extra: a few far lanterns, rising very slowly ----------
  function mini(size) {
    const k = "mini" + size;
    let c = sprites.get(k);
    if (c) return c;
    const hw = size, H = Math.round(size * 1.45), p = painter(hw * 2 + 1, H * 2 + 1);
    for (let y = -H; y <= H; y++) {                     // the same shape, very small: round dome, narrowing to a lit mouth
      const t = (y + H) / (2 * H), half = Math.round(t < 0.36 ? hw * Math.sqrt(Math.max(0, 1 - ((0.36 - t) / 0.39) ** 2)) : hw * (1 - (t - 0.36) * 0.6));
      for (let x = -half; x <= half; x++) p.px(x + hw, y + H, t < 0.28 ? "#d66f28" : y >= H - 1 && Math.abs(x) < half ? "#fff1c0" : t < 0.66 ? "#f6a94b" : "#ffd479");
    }
    c = p.end(); sprites.set(k, c);
    return c;
  }
  // where they may be: desktop, the right of the sky above the mountain; phones, the gaps among the five
  function farLanterns(t) {
    const { s, w, hz, U, tall } = S.G, N = night(), sky = NK.sky;
    const count = !N ? 0 : tall ? 8 : 13;
    const hero = tall ? document.querySelector(".hero").getBoundingClientRect().bottom + scrollY : 0;
    const top = tall ? hero / s + 4 : 34, bottom = tall ? hz - 14 : hz - U * 0.34;
    if (bottom - top < 12) return [];
    const worlds = sky.planets || [], R = rng(23), list = [];
    for (let i = 0; i < count; i++) {
      const size = i < 2 ? 4 : i < 6 ? 3 : 2, speed = [0, 0, 0.0034, 0.0048, 0.0065][size], a = R(), b = R();
      const u = (b + t * speed) % 1;
      const x = (tall ? 8 + a * (w - 16) : w * (0.56 + a * 0.42)) + Math.sin(t * 0.12 + i * 2.4) * 3;
      const y = bottom - u * (bottom - top);
      let alpha = clamp(u * 7) * clamp((1 - u) * 5) * [0, 0, 0.6, 0.74, 0.9][size];
      for (const p of worlds) {                             // never behind one of the five, or its name
        const d = Math.hypot((x * s - p.x) / (p.R * 1.25), (y * s - p.y - (tall ? 14 : 0)) / (p.R * (tall ? 1.9 : 1.45)));
        alpha *= clamp((d - 1) * 4);
      }
      if (alpha > 0.15) list.push({ x, y, size, alpha });
    }
    return list;
  }

  // ---------- the pendulum: a thread, and the sun or the moon on it ----------
  let orb = null, orbKey = "";
  function makeOrb(r, N) {
    const R1 = r + 7, p = painter(R1 * 2 + 1, R1 * 2 + 1), px = p.px, c = R1;
    const age = moonAge(new Date()), k = Math.cos(age * TAU);
    for (let y = -R1; y <= R1; y++) for (let x = -R1; x <= R1; x++) {
      const d = Math.hypot(x, y);
      if (d > r + 0.5) { if (d < R1 && (1 - (d - r) / (R1 - r)) * 0.55 > bay(x + c, y + c)) px(c + x, c + y, N ? "#8e93a0" : "#e8ad5c"); continue; }
      if (!N) { px(c + x, c + y, (x - y) < -r * 0.5 && bay(x + c, y + c) > 0.45 ? "#e2933f" : (x - y) > r * 0.7 && bay(x + c, y + c) > 0.4 ? "#b9541f" : "#d2702a"); continue; }
      const half = Math.sqrt(Math.max(0, r * r - y * y)), lit = age < 0.5 ? x >= k * half - 0.5 : x <= -k * half + 0.5;
      const sea = sm((x + 9) * 0.42, (y + 4) * 0.42) > 0.62;
      px(c + x, c + y, lit ? (sea ? "#d3cdb6" : "#f3ecd4") : d > r - 0.7 ? "#7f8798" : "#2c3a55");
    }
    return p.end();
  }
  function bob(ctx, x, y) {
    const sky = NK.sky, pend = sky.pend, pivot = sky.pivot, s = S.G ? S.G.s : 3, N = night();
    if (!pend.leaping) {
      ctx.strokeStyle = N ? "rgba(241,231,211,.55)" : "rgba(44,36,29,.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pivot.x, pivot.y); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = N ? "#f1e7d3" : "#2c241d"; ctx.fillRect(pivot.x - 2.5, pivot.y - 2.5, 5, 5);
    }
    const r = Math.round((S.G && S.G.tall ? 13 : 18) / s + pend.charge * 3), k = [r, N, new Date().toDateString()].join();
    if (k !== orbKey) { orbKey = k; orb = makeOrb(r, N); }
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(orb, x - orb.width * s / 2, y - orb.height * s / 2, orb.width * s, orb.height * s);
    ctx.restore();
  }

  NK.woodParts.lanterns = { halo, mini, farLanterns, planet, bob, lanternAt, glowAt };
})();
