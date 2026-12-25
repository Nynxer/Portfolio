/* WOODBLOCK, land — sky, mountain, hills and shore, painted once; on them what moves: mist, glints and light on the water, koi, petals.
   While the log is open the land dissolves out from behind the text.
   Uses print, lanterns. Offers background(), veil() (the print steps back behind the game's board), withdraw(). */
(function () {
  "use strict";
  const S = NK.woodParts.state;
  const { active, bay, clamp, mix, night, P, painter, rng, root, season, sm, TAU } = NK.woodParts.print;
  const { farLanterns, halo, mini } = NK.woodParts.lanterns;

  let skyC = null, land = null, front = null, mists = [], lantern = null;
  function geometry(W, H) {
    const s = W <= 760 ? 2 : 3, w = Math.ceil(W / s), h = Math.ceil(H / s);
    const tall = W <= 760 || innerHeight > W * 1.1;
    let base = h;
    // phones: the prompt bar is solid, so the water sits just above it instead of under it
    if (tall) {
      const dock = document.querySelector(".term-dock"), fixed = dock && getComputedStyle(dock).position === "fixed";
      base = Math.min(h, Math.ceil((innerHeight - (fixed ? dock.offsetHeight - 16 : 0)) / s));
    }
    let wh = tall ? 17 : Math.round(clamp(base * 0.062, 12, 24)), low = 1;
    // wide: "Open to" rests under the prompt; the water and the western hills stay below it
    const st = !tall && document.querySelector("#term-status");
    if (st && st.offsetHeight) {
      const limit = Math.ceil((st.getBoundingClientRect().bottom + scrollY + 8) / s);
      if (base - wh - base * 0.07 < limit) {
        wh = Math.round(clamp(base - limit - 8, 7, wh));
        low = clamp((base - wh - limit) / (base * 0.07), 0, 1);
      }
    }
    return { s, w, h, base, tall, wh, low, hz: base - wh, U: tall ? Math.min(base, 220) : base };
  }

  function build(W, H) {
    const g = S.G = geometry(W, H), { w, h, hz, U, tall, base } = g, C = P(), N = night(), p = painter(w, h), hills = painter(w, h), fr = painter(w, h);
    // held upright, the log follows the first screen in the page: any more room it needs to start below the scene.
    // (The screen's own height comes from js/sky/stage.js and already holds the lanterns.)
    const screen = tall && document.querySelector(".screen");
    if (screen) root.style.setProperty("--scene-extra", Math.max(0, Math.ceil(base * g.s + 8 - screen.getBoundingClientRect().bottom - scrollY)) + "px");
    let px = p.px;
    // sky: flat printed bands with a narrow dithered seam between them (bokashi)
    const stops = [0, 0.13, 0.34, 0.62, 0.8], seam = 0.05;
    for (let j = 0; j < h; j++) {
      const v = j / base;
      let i = 0; while (i < 4 && v > stops[i + 1]) i++;
      const u = i < 4 ? clamp((v - (stops[i + 1] - seam)) / seam) : 0;
      for (let a = 0; a < w; a++) px(a, j, u > bay(a, j) ? C.sky[i + 1] : C.sky[i]);
    }
    const skyAt = (j) => { const v = j / base; let i = 0; while (i < 4 && v > stops[i + 1]) i++; return C.sky[i]; };
    const R = rng(7);
    for (let i = 0; i < w * h * 0.004; i++) px(R() * w, R() * h, C.grain, R() > 0.8 ? 2 : 1);      // paper grain
    const hero = N && document.querySelector(".hero").getBoundingClientRect();
    if (N) for (let i = 0; i < w * 0.16; i++) {
      const x = R() * w, y = R() * hz * 0.72, b = R();
      if (hero && x * g.s < hero.right + 16 && y * g.s < hero.bottom + 16 && y * g.s > 64) continue;                                                    // nothing behind the words
      px(x, y, mix(C.sky[1], "#e6e2d2", 0.2 + b * 0.45));
    }
    skyC = p.end(); px = hills.px;                                   // the sky stays put; all the land can withdraw
    // mountains: a ragged outline, a lit face, and a foot that dissolves into the paper
    const jag = (a, k) => (sm(a * 0.09, k * 9) - 0.5) * 4 + (sm(a * 0.33, k * 5) - 0.5) * 2;
    const mount = (cx, T, half, k, c, fog, pw, cap) => {
      for (let a = Math.max(0, Math.floor(cx - half)); a < Math.min(w, cx + half); a++) {
        const d = 1 - Math.abs(a - cx) / half; if (d <= 0) continue;
        const t = Math.min(T * 0.96, T * Math.pow(d, pw)) + jag(a, k) * Math.min(1, d * 3); if (t < 1) continue;
        const y0 = Math.round(hz - t);
        const tongue = Math.max(0, Math.sin((a - cx) * 0.33 + 1.2)) ** 3;
        const snow = cap ? hz - T * (1 - cap) + tongue * T * 0.11 - Math.abs(a - cx) * 0.12 + (sm(a * 0.12, k) - 0.5) * T * 0.07 : -1;
        for (let j = y0; j < hz; j++) {
          // the foot fades in two flat printed tones, each entered through one row-pair of 50% dither
          const m = (j - (hz - T * fog)) / (T * fog), e = 1.5 / (T * fog), half = (a + j) & 1;
          const tone = m < -e ? 0 : m < e ? (half ? 1 : 0) : m < 0.4 - e ? 1 : m < 0.4 + e ? (half ? 2 : 1) : m < 0.75 - e ? 2 : m < 0.75 + e ? (half ? 3 : 2) : 3;
          if (tone === 3) continue;
          const shade = a - cx > (j - y0) * 0.3 ? 1 : 0, ink = j < snow ? C.snow[shade] : c[shade];
          px(a, j, tone ? mix(ink, skyAt(j), tone * 0.34) : ink);
        }
      }
    };
    const X = (u) => u * w, M = tall ? 0.78 : 1;
    if (!tall && g.low > 0.1) mount(X(0.11), U * 0.07 * g.low, X(0.2), 1, C.far, 0.7, 1.1);
    mount(X(tall ? 0.16 : 0.36), U * (tall ? 0.09 : 0.05 * g.low), X(tall ? 0.34 : 0.16), 6, C.far, 0.7, 1.1);
    mount(X(0.6), U * 0.15 * M, X(tall ? 0.4 : 0.17), 2, C.far, 0.9, 1.15);
    mount(X(0.97), U * 0.24 * M, X(tall ? 0.34 : 0.19), 3, C.far, 0.8, 1.2);
    mount(X(tall ? 0.72 : 0.79), U * 0.3 * M, X(tall ? 0.52 : 0.215), 4, C.mount, 0.36, 1.5, 0.27);
    mount(X(tall ? 0.3 : 0.635), U * 0.105 * M, X(tall ? 0.3 : 0.13), 5, C.mid, 0.55, 1.25);
    mount(X(0.985), U * 0.13 * M, X(tall ? 0.24 : 0.12), 8, C.mid, 0.65, 1.2);
    px = fr.px;                                                    // from here on: in front of the mist
    // the near shore: low hills that all but disappear under the words
    const env = (a) => { const u = a / w, v = clamp((u - 0.44) / 0.16), rise = v * v * (3 - 2 * v); return tall ? 3 + 5 * clamp((u - 0.4) * 2) : (2.5 + 11 * clamp((u - 0.46) / 0.4)) * rise; };
    for (let a = 0; a < w; a++) {
      const t = env(a) * (0.45 + 0.9 * sm(a * 0.045, 2)) + sm(a * 0.21, 9) * 1.6;
      for (let j = Math.round(hz - t); j < hz; j++) {
        const d = (j - (hz - t)) / t;
        const west = 0;                  // the shore pales westwards, in two flat steps
        const ink = d < 0.28 ? C.hill[0] : d > 0.3 + bay(a, j) * 0.6 ? C.hill[2] : C.hill[1];
        px(a, j, west > 0.66 ? C.far[1] : west > 0.33 ? mix(ink, C.far[1], 0.6) : ink);
      }
    }
    // water
    for (let a = 0; a < w; a++) {
      px(a, hz, C.bank);
      for (let j = hz + 1; j < h; j++) {
        const v = (j - hz) / (g.wh * 0.9) * 2 + (sm(a * 0.06, j * 0.5) - 0.5) * 0.6;
        px(a, j, v > 1 + bay(a, j) ? C.water[2] : v > bay(a, j) ? C.water[1] : C.water[0]);
      }
    }
    // one pine on a rock at the right edge, one stone lantern on the shore
    const blob = (x0, y0, rx, ry, c, sd) => {
      for (let j = Math.floor(-ry - 1); j <= ry + 1; j++) for (let i = Math.floor(-rx - 1); i <= rx + 1; i++) {
        const x = x0 + i, y = y0 + j, v = 1 - (i / rx) ** 2 - (j / ry) ** 2, e = sm(x * 0.36 + sd, y * 0.5 + sd);
        if (v < e * 0.42 - 0.05) continue;
        const l = 0.5 - j / ry * 0.46 - i / rx * 0.2 + (sm(x * 0.3 + sd * 3, y * 0.55) - 0.5) * 0.7;
        px(x, y, c[l > 0.62 ? 0 : l > 0.33 ? 1 : 2]);
      }
    };
    const limb = (pts, w0, w1) => {
      for (let k = 0; k + 1 < pts.length; k++) for (let n = 0; n <= 14; n++) {
        const u = n / 14, th = w0 + (w1 - w0) * (k + u) / (pts.length - 1);
        const x = pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, y = pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u;
        px(x - th / 2, y, C.bark[1], th, 1); px(x - th / 2, y, C.bark[0], th * 0.45, 1);
      }
    };
    const z = tall ? 25 : clamp(U * 0.17, 30, 52), tx = w - z * 0.66, ty = hz + 1;
    for (let k = 0; k < 6; k++) { const half = z * 0.5 * Math.sqrt(1 - ((5 - k) / 6) ** 2); px(tx - half, ty - 4 + k, C.stone[1], half * 2); px(tx - half, ty - 4 + k, C.stone[0], half * 0.7); }
    limb([[tx + z * 0.06, ty - 3], [tx + z * 0.14, ty - z * 0.34], [tx - z * 0.06, ty - z * 0.62], [tx - z * 0.04, ty - z * 0.92]], Math.max(2.4, z * 0.11), 1);
    [[-0.44, 0.48, 0.34, 0.1], [0.3, 0.62, 0.3, 0.095], [-0.34, 0.76, 0.28, 0.09], [-0.02, 0.98, 0.24, 0.095]].forEach((l, i) => {
      limb([[tx, ty - z * (l[1] - 0.1)], [tx + z * l[0] * 0.8, ty - z * l[1] + 2]], 1.4, 1);
      blob(tx + z * l[0], ty - z * l[1], z * l[2], z * l[3] + 1, C.pine, 31 + i * 7);
    });
    lantern = null;
    if (!tall) {
      const lx = Math.round(X(0.615)), ly = hz;
      [[-4, 0, 9, 2], [-1, -6, 3, 6], [-3, -8, 7, 2], [-3, -13, 7, 5], [-6, -15, 13, 2], [-4, -16, 9, 1], [-1, -18, 3, 2]].forEach((r) => {
        px(lx + r[0], ly + r[1] - 1, C.stone[1], r[2], r[3]); px(lx + r[0], ly + r[1] - 1, C.stone[0], Math.ceil(r[2] * 0.45), 1);
      });
      px(lx - 1, ly - 13, C.window, 3, 4);
      if (N) { for (let j = -12; j <= 12; j++) for (let i = -12; i <= 12; i++) { const d = Math.hypot(i, j); if (d > 4 && d < 12 && (1 - (d - 4) / 8) * 0.34 > bay(lx + i, ly - 12 + j)) px(lx + i, ly - 12 + j, "#a8854c"); } }
      lantern = [lx, ly - 11];
    }
    if (tall) for (let j = base - 9; j < h; j++) for (let a = 0; a < w; a++) if ((j - base + 9) / 8 > bay(a, j)) fr.px(a, j, N ? "#141f38" : "#efe6d2");
    land = hills.end(); front = fr.end(); masks.clear(); gone = null;
    // flat mist bars with rounded, stepped ends: each its own small picture, so it can drift
    const bar = (rows) => {
      const bw = Math.max(...rows.map((r) => r[0] + r[1])), q2 = painter(bw, rows.length * 3);
      rows.forEach(([x, len], k) => {
        for (let j = 0; j < 3; j++) { const inset = j === 1 ? 0 : 2; for (let a = x + inset; a < x + len - inset; a++) q2.px(a, k * 3 + j, C.mist); }
      });
      return q2.end();
    };
    mists = (tall
      ? [[0.34, hz - U * 0.13 * M, [[10, 50], [0, 80], [22, 40]]], [0.0, hz - U * 0.05, [[0, 44], [12, 52]]]]
      : [[0.66, hz - U * 0.13, [[22, 56], [0, 104], [40, 82]]], [0.5, hz - U * 0.055, [[18, 46], [0, 82]]], [0.86, hz - U * 0.085, [[0, 54], [16, 56]]]]
    ).map(([u, y, rows], i) => ({ x: u * w, y: Math.round(y), c: bar(rows), ph: i * 2.3 }));
  }

  // ---------- what moves ----------
  const petals = [];
  let lastT = 0;
  let drift = 0;                                          // the far lanterns' own clock
  const FISH = [[0.6, 0.45, 2.4], [0.855, 0.66, 3.1]];
  // ---------- the land steps back from the log ----------
  // While the log is open the sky stays; hills, shore and water dissolve out from behind the text, west of 62%.
  let level = 0, scene = null, fading = 0, since = 0;
  const masks = new Map();
  const wanted = () => {
    return active() && S.G && !S.G.tall && document.body.classList.contains("scrolled") ? 1 : 0;      // back again at the top
  };
  function withdraw() {
    const goal = wanted();
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { if (level !== goal) { level = goal; NK.sky.kick(); } return; }
    if (fading || level === goal) return;
    since = performance.now();
    const step = (now) => {
      const g = wanted(), d = clamp((now - since) / 400, 0, 1); since = now;
      level = g > level ? Math.min(g, level + d) : Math.max(g, level - d);
      NK.sky.kick();                                            // also draws while the terminal holds the universe still
      fading = level === g ? 0 : requestAnimationFrame(step);
    };
    fading = requestAnimationFrame(step);
  }
  // how far gone each art pixel is when all of it has withdrawn; worked out once for a scene, the masks are eight steps towards it
  let gone = null;
  function goneField() {
    const { w, h } = S.G, f = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (x / w >= 0.67) break;                                  // east of the band nothing goes
      // a ragged western edge: two sizes of noise, so no line in it runs straight (on both sides of the band)
      const ragged = x / w > 0.49 ? (sm(x * 0.09, y * 0.08) - 0.5) * 0.9 + (sm(x * 0.31 + 7, y * 0.27) - 0.5) * 0.45 : 0;
      f[y * w + x] = 1 - clamp((x / w - 0.54) / 0.08 + ragged);
    }
    return f;
  }
  function mask(n) {
    let c = masks.get(n);
    if (c) return c;
    const { w, h } = S.G, p = painter(w, h);
    if (!gone || gone.length !== w * h) gone = goneField();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (gone[y * w + x] * n / 8 > bay(x, y)) p.px(x, y, "#000000");
    c = p.end(); masks.set(n, c);
    return c;
  }
  function background(ctx, W, H, t, motion) {
    const k = [W, H, innerHeight, root.dataset.wood].join();
    if (k !== S.key || !land) { S.key = k; build(W, H); level = wanted(); }
    const { s, w, hz, wh, tall } = S.G, C = P(), N = night();
    const dt = clamp(t - lastT, 0, 0.05); lastT = t;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(skyC, 0, 0, skyC.width * s, skyC.height * s);
    if (motion) drift += dt;                              // their own clock: stands still when motion is off
    const playing = NK.sky.mode === "game";
    const far = playing ? [] : farLanterns(drift);         // while playing, the only lantern in the sky is yours
    ctx.save(); ctx.scale(s, s);
    for (const l of far) {
      const c = mini(l.size);
      const g = halo(l.size * 2, true);
      ctx.globalAlpha = l.alpha * 0.22; ctx.drawImage(g, l.x - g.width / 4, l.y - g.height / 4, g.width / 2, g.height / 2);
      ctx.globalAlpha = l.alpha; ctx.drawImage(c, l.x - c.width / 2, l.y - c.height / 2);
    }
    ctx.restore();
    // the land goes straight onto the canvas, or through its own picture while some of it is dissolved away
    const step = Math.round(level * 8), main = ctx;
    let g2 = ctx;
    if (step) {
      scene = scene || document.createElement("canvas");
      const cw = ctx.canvas.width, ch = ctx.canvas.height;
      if (scene.width !== cw || scene.height !== ch) { scene.width = cw; scene.height = ch; }
      g2 = scene.getContext("2d");
      g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, cw, ch);
      g2.setTransform(main.getTransform()); g2.imageSmoothingEnabled = false;
    }
    g2.drawImage(land, 0, 0, land.width * s, land.height * s);
    for (const m of mists) g2.drawImage(m.c, (m.x + Math.sin(t * 0.07 + m.ph) * 7 - 8) * s, m.y * s, m.c.width * s, m.c.height * s);
    g2.drawImage(front, 0, 0, front.width * s, front.height * s);
    g2.save(); g2.scale(s, s);                                  // art pixels from here; positions stay fractional so things glide
    let pen = g2;
    const f = (x, y, c, p = 1, r = 1) => { pen.fillStyle = c; pen.fillRect(x, y, p, r); };
    if (N && !tall) { const R = rng(19); for (let i = 0; i < 7; i++) { const x = w * (0.58 + R() * 0.4), y = 8 + R() * hz * 0.4, a = Math.sin(t * 0.8 + i * 2); if (a > 0.2) { main.save(); main.scale(s, s); main.globalAlpha = a * 0.6; main.fillStyle = "#f1e7d3"; main.fillRect(x, y, 1, 1); main.restore(); } } }
    if (lantern && N) { g2.globalAlpha = 0.25 + 0.2 * Math.sin(t * 2.3) * Math.sin(t * 1.1); f(lantern[0] - 1, lantern[1] - 2, "#ffe2a0", 3, 4); g2.globalAlpha = 1; }
    // water: slow glints, the light under the sun or moon, one or two koi
    const R = rng(3);
    for (let i = 0; i < w / 14; i++) {
      const x = ((R() * w + t * 1.4) % (w + 12)) - 6, y = hz + 2 + Math.floor(R() * (wh - 3)), ph = R() * TAU;
      g2.globalAlpha = 0.18 + 0.4 * (0.5 + 0.5 * Math.sin(t * 0.7 + ph));
      f(x, y, C.glint, 3 + R() * 6);
    }
    const sky = NK.sky, pend = sky && sky.pend;
    if (pend && pend.visible && !pend.leaping && !playing) {
      const x = pend.x / s;
      for (let j = 2, n = 0; j < wh; j += 2, n++) {
        const len = 3 + ((n * 5) % 7); g2.globalAlpha = (N ? 0.6 : 0.75) * (1 - j / wh * 0.6);
        f(x - len / 2 + Math.sin(t * 1.3 + n * 2) * 1.6, hz + j, N ? "#efe8cf" : "#f2c27a", len);
      }
    }
    g2.globalAlpha = 1;
    if (N) for (const l of far) {                        // their light lies on the water
      g2.globalAlpha = l.alpha * 0.34;
      for (let j = 0; j < 2 + (l.size > 2); j++) f(l.x - l.size * 0.8 + Math.sin(t * 1.1 + j * 2 + l.x) * 1.2, hz + 3 + j * 3 + (l.size % 3) * 2, "#f6a94b", l.size * 1.6);
    }
    g2.globalAlpha = 1;
    FISH.slice(0, playing ? 0 : tall ? 1 : 2).forEach(([u, depth, sp], i) => {
      const a = t * sp / 60 + i * 2, x = w * u + Math.sin(a) * w * 0.035, dir = Math.cos(a) > 0 ? 1 : -1, y = hz + wh * depth + Math.sin(t * 0.6 + i) * 0.6;
      const [c1, c2] = i ? [C.koi[1], C.koi[0]] : C.koi, tail = Math.sin(t * 3 + i) * 0.9;
      f(x - 4, y, c1, 8, 2); f(x - 3, y - 1, c1, 5); f(x - 3, y + 2, c1, 5); f(x - 1, y, c2, 3);
      f(x + (dir > 0 ? 4 : -5), y, c1, 1.4, 2); f(x - dir * 5.5, y - 1 + tail, c1, 2); f(x - dir * 5.5, y + 2 + tail, c1, 2);
    });
    g2.restore();
    if (step) {
      g2.save(); g2.globalCompositeOperation = "destination-out"; g2.imageSmoothingEnabled = false;
      const m = mask(step); g2.drawImage(m, 0, 0, m.width * s, m.height * s); g2.restore();
      main.drawImage(scene, 0, 0, W, H);
    }
    main.scale(s, s); pen = main;
    // the flame became a few petals (embers after dark) coming off the sun or moon
    if (motion && pend && pend.visible && sky.mode !== "game") {
      if (petals.length < (tall ? 7 : 12) && Math.random() < dt * 3.2) petals.push({ x: pend.x + (Math.random() - 0.5) * 14, y: pend.y + 6, vx: (Math.random() - 0.5) * 14, vy: 8 + Math.random() * 14, f: Math.random() * TAU, life: 0, max: 2.4 + Math.random() * 2 });
    }
    const col = C.petal[season()];
    for (let i = petals.length - 1; i >= 0; i--) {
      const q2 = petals[i];
      q2.life += dt; if (q2.life > q2.max) { petals.splice(i, 1); continue; }
      q2.x += (q2.vx + Math.sin(q2.life * 2 + q2.f) * 12) * dt; q2.y += (N ? q2.vy * 0.3 - 9 : q2.vy) * dt;
      const e = Math.abs(Math.sin(q2.life * 2.6 + q2.f));
      ctx.globalAlpha = Math.min(1, q2.life * 3) * (1 - q2.life / q2.max);
      if (N) f(q2.x / s, q2.y / s, col, 1, 1);
      else f(q2.x / s, q2.y / s, col, 1 + e, 2 - e);
    }
    ctx.restore();
  }
  function veil(ctx, W, H) {
    const rgb = night() ? "20,31,56" : "239,230,210";
    ctx.fillStyle = `rgba(${rgb},.5)`; ctx.fillRect(0, 0, W, H);
    const foot = ctx.createLinearGradient(0, H - 130, 0, H - 40);       // plain paper under the buttons and the help line
    foot.addColorStop(0, `rgba(${rgb},0)`); foot.addColorStop(1, `rgba(${rgb},.92)`);
    ctx.fillStyle = foot; ctx.fillRect(0, H - 130, W, 130);
  }

  NK.woodParts.land = { withdraw, background, veil };
})();
