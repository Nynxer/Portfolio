/* ==========================================================================
   WOODBLOCK — the universe as one quiet woodblock print: paper lanterns for
   worlds, the sun or the real moon for the pendulum, hills and water below.
   A theme like the others: `theme woodblock` or ?theme=woodblock (?wood=day|night forces the hour).
   Fetched by js/theme.js only when this look is on.
   ========================================================================== */
(function () {
  "use strict";
  const root = document.documentElement, q = new URLSearchParams(location.search);
  // day or night by the visitor's own clock
  const forced = q.get("wood") === "day" || q.get("wood") === "night" ? q.get("wood") : null;
  const hourNow = () => forced || ((h) => (h >= 7 && h < 19 ? "day" : "night"))(new Date().getHours());
  root.dataset.wood = hourNow();

  window.NK = window.NK || {};
  const ready = (f) => (document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", f) : f());
  const active = () => root.dataset.theme === "woodblock";
  const TAU = Math.PI * 2;
  const night = () => root.dataset.wood === "night";
  const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);

  // ---------- pixel painter: writes straight into memory ----------
  const CC = new Map();
  const toC = (s) => { let v = CC.get(s); if (v === undefined) { const a = [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)); v = (255 << 24 | a[2] << 16 | a[1] << 8 | a[0]) >>> 0; CC.set(s, v); } return v; };
  function painter(w, h) {
    const b = new Uint32Array(w * h);
    const px = (a, j, c, p = 1, r = 1) => {
      a = Math.floor(a); j = Math.floor(j);
      const x1 = Math.min(w, a + Math.ceil(p)), y1 = Math.min(h, j + Math.ceil(r)), v = toC(c);
      for (let y = Math.max(0, j); y < y1; y++) for (let x = Math.max(0, a); x < x1; x++) b[y * w + x] = v;
    };
    const end = () => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(b.buffer), w, h), 0, 0);
      return c;
    };
    return { w, h, px, end };
  }
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const bay = (x, y) => (B4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
  const rng = (s) => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const n2 = (x, y) => { const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return v - Math.floor(v); };
  const sm = (x, y) => { const a = Math.floor(x), b = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - a), v = f(y - b); return (n2(a, b) * (1 - u) + n2(a + 1, b) * u) * (1 - v) + (n2(a, b + 1) * (1 - u) + n2(a + 1, b + 1) * u) * v; };
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const x = hex(a), y = hex(b); return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join(""); };
  const moonAge = (d) => (((d / 864e5 - 10962.76) % 29.5306) + 29.5306) % 29.5306 / 29.5306;
  const season = () => ["winter", "winter", "spring", "spring", "spring", "summer", "summer", "summer", "autumn", "autumn", "autumn", "winter"][new Date().getMonth()];

  // ---------- palette ----------
  const PAL = {
    day: {
      sky: ["#e4dfcc", "#eae3cf", "#efe6d2", "#f1e5cb", "#efdcbe"],
      grain: "#e8ddc4", far: ["#c6cec8", "#bac6c3"], mount: ["#7493a6", "#5b7a92"], snow: ["#f6f1e4", "#d8dde0"],
      mid: ["#587789", "#48667a"], hill: ["#8da382", "#6d8a6f", "#4d6d60"], mist: "#efe6d2",
      water: ["#93b4bd", "#6a93a6", "#4a758e"], glint: "#eef0e8", bank: "#a9ab85",
      pine: ["#6a9a8d", "#356869", "#22474e"], bark: ["#6e5140", "#48352a"], stone: ["#b8bfc1", "#667680"], window: "#56605c",
      koi: ["#c8522e", "#f4ecdc"],
      petal: { winter: "#c2606c", spring: "#d98d9c", summer: "#c08a2e", autumn: "#c0622a" }
    },
    night: {
      sky: ["#0e1629", "#121d35", "#17243f", "#1c2b48", "#243553"],
      grain: "#1c2945", far: ["#2c3f5e", "#263855"], mount: ["#304a6b", "#263d5c"], snow: ["#8fa0b6", "#66799a"],
      mid: ["#223654", "#1c2e49"], hill: ["#2a4648", "#213a40", "#182d36"], mist: "#2a3c5a",
      water: ["#223a57", "#1a2f4a", "#13243c"], glint: "#9fb4c6", bank: "#2c3f42",
      pine: ["#2f5254", "#1f3a42", "#14272f"], bark: ["#3a2f2e", "#271f22"], stone: ["#69758a", "#3a465a"], window: "#ffc65a",
      koi: ["#9a4a38", "#a9a79e"],
      petal: { winter: "#ffbe6a", spring: "#e9a6b2", summer: "#ffcf5e", autumn: "#f29a48" }
    }
  };
  const P = () => PAL[night() ? "night" : "day"];
  // the colours sky.js draws threads, cut lines and darts with
  const RGBS = {
    day:   { cyan: [58, 84, 110], deep: [178, 166, 138], ice: [28, 28, 26], orange: [184, 52, 26], ember: [156, 98, 36], spice: [200, 55, 31] },
    night: { cyan: [160, 190, 214], deep: [84, 100, 130], ice: [241, 231, 211], orange: [240, 150, 90], ember: [255, 196, 120], spice: [240, 100, 70] }
  };

  // ---------- the still land, painted once ----------
  let skyC = null, land = null, front = null, key = "", G = null, mists = [], lantern = null;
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
    const g = G = geometry(W, H), { w, h, hz, U, tall, base } = g, C = P(), N = night(), p = painter(w, h), hills = painter(w, h), fr = painter(w, h);
    // held upright, the log follows the first screen in the page: any more room it needs to start below the scene.
    // (The screen's own height comes from sky.js and already holds the lanterns.)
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
    land = hills.end(); front = fr.end(); masks.clear();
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
  const FISH = [[0.6, 0.45, 2.4], [0.855, 0.66, 3.1]];
  // ---------- the land steps back from the log ----------
  // While the log is open the sky stays; hills, shore and water dissolve out from behind the text, west of 62%.
  let level = 0, scene = null, fading = 0, since = 0;
  const masks = new Map();
  const wanted = () => {
    return active() && G && !G.tall && document.body.classList.contains("scrolled") ? 1 : 0;      // back again at the top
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
  function mask(n) {
    let c = masks.get(n);
    if (c) return c;
    const { w, h } = G, p = painter(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      // a ragged western edge: two sizes of noise, so no line in it runs straight
      const ragged = (sm(x * 0.09, y * 0.08) - 0.5) * 0.9 + (sm(x * 0.31 + 7, y * 0.27) - 0.5) * 0.45;
      const gone = 1 - clamp((x / w - 0.54) / 0.08 + (x / w > 0.49 && x / w < 0.67 ? ragged : 0));   // ragged on both sides of the band
      if (gone * n / 8 > bay(x, y)) p.px(x, y, "#000000");
    }
    c = p.end(); masks.set(n, c);
    return c;
  }
  function background(ctx, W, H, t, motion) {
    const k = [W, H, innerHeight, root.dataset.wood].join();
    if (k !== key || !land) { key = k; build(W, H); level = wanted(); }
    const { s, w, hz, wh, tall } = G, C = P(), N = night();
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

  // ---------- the worlds: sky lanterns (khom loi) ----------
  // A tall paper bag with a domed top, widest a third of the way down, open at a bamboo ring with a small flame.
  // All five are the same warm paper; only a quiet tint at the dome tells them apart.
  const TINTS = ["#3b4f8a", "#24747c", "#6b7a33", "#2c6650"], HOT = "#c8371f";
  const sprites = new Map();
  // half width at height y (art px), for a lantern of radius r; top at -H, ring at +H
  function profile(r) {
    const H = Math.round(r * (G && G.tall ? 1.03 : 1.1)), yw = -H + (2 * H) / 3, max = r * 0.85, mouth = r * 0.58;
    return { H, half: (y) => {
      if (y < yw) { const u = (yw - y) / (yw + H + 0.6); return u >= 1 ? 0 : Math.floor(max * Math.pow(1 - Math.pow(u, 2.05), 1 / 2.05) + 0.6); }
      return Math.floor(max - (max - mouth) * Math.pow(clamp((y - yw) / (H - yw)), 1.5) + 0.6);
    } };
  }
  // stepped colour down the paper: dithered seams between flat printed tones
  const ramp = (stops, v, x, y) => { const n = stops.length - 1, q = clamp(v) * n, i = Math.min(n - 1, Math.floor(q)), f = clamp((q - i - 0.5) * 2.2 + 0.5); return f > bay(x, y) ? stops[i + 1] : stops[i]; };
  function sprite(r, tint, lit, N) {
    const k = [r, tint, lit, N, G && G.tall].join();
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
    const motion = NK.sky.motion, s = G ? G.s : 3, N = night();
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
    const dim = p.dim || 0, glow = (N ? (G.tall ? 0.16 : 0.25) + lit * 0.4 : lit * 0.8) * (1 - dim);
    if (glow > 0.01) { const g = halo(r, N), k = G.tall ? 0.66 : 1; ctx.globalAlpha = alpha * glow; put(g, k); }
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
  function veil(ctx, W, H) {
    const rgb = night() ? "20,31,56" : "239,230,210";
    ctx.fillStyle = `rgba(${rgb},.5)`; ctx.fillRect(0, 0, W, H);
    const foot = ctx.createLinearGradient(0, H - 130, 0, H - 40);       // plain paper under the buttons and the help line
    foot.addColorStop(0, `rgba(${rgb},0)`); foot.addColorStop(1, `rgba(${rgb},.92)`);
    ctx.fillStyle = foot; ctx.fillRect(0, H - 130, W, 130);
  }

  // ---------- night extra: a few far lanterns, rising very slowly ----------
  let drift = 0;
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
    const { s, w, hz, U, tall } = G, N = night(), sky = NK.sky;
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
    const sky = NK.sky, pend = sky.pend, pivot = sky.pivot, s = G ? G.s : 3, N = night();
    if (!pend.leaping) {
      ctx.strokeStyle = N ? "rgba(241,231,211,.55)" : "rgba(44,36,29,.6)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(pivot.x, pivot.y); ctx.lineTo(x, y); ctx.stroke();
      ctx.fillStyle = N ? "#f1e7d3" : "#2c241d"; ctx.fillRect(pivot.x - 2.5, pivot.y - 2.5, 5, 5);
    }
    const r = Math.round((G && G.tall ? 13 : 18) / s + pend.charge * 3), k = [r, N, new Date().toDateString()].join();
    if (k !== orbKey) { orbKey = k; orb = makeOrb(r, N); }
    ctx.save(); ctx.imageSmoothingEnabled = false;
    ctx.drawImage(orb, x - orb.width * s / 2, y - orb.height * s / 2, orb.width * s, orb.height * s);
    ctx.restore();
  }

  // ---------- dot photos as woodblock prints (figure.js) ----------
  // Each cell is pulled towards one of ten inks; the lightest ink is the paper itself; soft edges break up in a Bayer dither.
  const INKS = ["#1c1c1a", "#2a426b", "#5b7689", "#9db2b6", "#56663f", "#b3873c", "#ac3a1f", "#7d4c36", "#bd7c58", "#e2b08c", "#efe6d2"];
  const INK3 = INKS.map(hex), PAPER = INKS.length - 1;
  const prints = new WeakMap();
  function makePrint(D, soft, N) {
    const { w, h, px } = D, src = new Array(w * h).fill(null);      // the original tones: the print does its own lifting
    for (let i = 0; i < w * h; i++) {
      const c = [px.charCodeAt(3 * i), px.charCodeAt(3 * i + 1), px.charCodeAt(3 * i + 2)];
      if (c[0] | c[1] | c[2]) src[i] = c;
    }
    // outside = empty (or nearly black) cells reachable from the border; black inside the picture is real ink
    const out = new Int16Array(w * h).fill(-1), queue = [];
    const empty = (i) => !src[i] || src[i][0] + src[i][1] + src[i][2] < 36;
    const seed = (x, y) => { const i = y * w + x; if (out[i] < 0 && empty(i)) { out[i] = 0; queue.push(i); } };
    for (let x = 0; x < w; x++) { seed(x, 0); seed(x, h - 1); }
    for (let y = 0; y < h; y++) { seed(0, y); seed(w - 1, y); }
    const around = (i, f) => { const x = i % w, y = (i / w) | 0; if (x) f(i - 1, x - 1, y); if (x < w - 1) f(i + 1, x + 1, y); if (y) f(i - w, x, y - 1); if (y < h - 1) f(i + w, x, y + 1); };
    for (let n = 0; n < queue.length; n++) around(queue[n], (j, x, y) => seed(x, y));
    const dist = new Int16Array(w * h).fill(999), front = queue.slice();
    for (const i of front) dist[i] = 0;
    for (let n = 0; n < front.length; n++) around(front[n], (j) => { if (dist[j] > dist[front[n]] + 1) { dist[j] = dist[front[n]] + 1; front.push(j); } });
    const cells = new Array(w * h).fill(null), feather = w * 0.08;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; if (out[i] >= 0) continue;
      // the source darkens towards its rim: lift it back, then fade the rim into the paper and let it break up
      const rr = Math.hypot((x - w * 0.5) / (w * 0.5), (y - h * 0.5) / (h * 0.52));
      const raw = src[i] || [0, 0, 0];
      let keep = Math.min(1, dist[i] / feather, clamp((1.04 - rr) / 0.4));
      if (raw[0] + raw[1] + raw[2] < 110) keep = Math.min(keep, clamp((0.96 - rr) / 0.34));      // the dark surround goes first
      if (keep < 1 && keep * 1.25 <= bay(x, y)) continue;
      const wide = w > h * 1.5;                                  // the tiger: lots of white fur to keep
      const lift = soft && !wide ? 1 + clamp((rr - 0.25) / 0.6) * 1.1 : 1;       // a product shot keeps its greys
      let c = raw.map((v) => 255 * Math.pow(Math.min(1, v * lift / 255), soft ? (wide ? 0.98 : 0.76) : 1.08));
      if (!N && keep < 1) c = c.map((v, n) => v + (INK3[PAPER][n] - v) * (1 - keep) * 0.75);
      // the two nearest inks, and how far the colour sits between them
      let a = 0, b = 0, da = 1e9, db = 1e9;
      for (let k = 0; k < INK3.length; k++) {
        const t = INK3[k], mr = (c[0] + t[0]) / 2, dr = c[0] - t[0], dg = c[1] - t[1], dB = c[2] - t[2];
        const d = (2 + mr / 256) * dr * dr + 4 * dg * dg + (3 - mr / 256) * dB * dB;
        if (d < da) { b = a; db = da; a = k; da = d; } else if (d < db) { b = k; db = d; }
      }
      const mixq = Math.sqrt(da) / (Math.sqrt(da) + Math.sqrt(db) || 1);
      // skin keeps its own shading (no dither across a face); elsewhere the two inks dither
      const skin = c[0] > 70 && c[0] > c[1] * 1.12 && c[1] > c[2] * 1.02 && c[0] - c[2] > 28;
      const k = !skin && mixq * (soft && (a === PAPER || b === PAPER) ? 0.45 : 0.85) > bay(x, y) ? b : a;
      const t = INK3[k], own = skin ? 0.55 : 0.32;
      if (!N && k === PAPER && !skin) continue;                            // light areas are simply the paper
      const rgbv = t.map((v, n) => v + (c[n] - v) * own);
      const fade = N ? (1 - keep) * 0.7 : 0;                              // after dark the rim sinks into the indigo
      cells[i] = "#" + rgbv.map((v, n) => Math.round(N ? (v * 0.84 + [6, 9, 16][n]) * (1 - fade) + [23, 36, 63][n] * fade : v).toString(16).padStart(2, "0")).join("");
    }
    return cells;
  }
  function print(g, D, x, y, w, rev, soft) {
    const N = night(), key = (soft ? "s" : "h") + (N ? "n" : "d");
    let per = prints.get(D);
    if (!per) prints.set(D, per = {});
    const cells = per[key] || (per[key] = makePrint(D, soft, N));
    const p = w / D.w, m = g.getTransform(), d = m.a || 1;
    const snap = (v) => Math.round(v * d) / d;                           // whole device pixels: no seams between cells
    const L = D.list;
    const shown = rev >= 1 ? null : new Map();
    if (shown) for (let q = 0; q < L.length; q += 4) shown.set(L[q + 1] * D.w + L[q], L[q + 3]);
    for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
      const c = cells[j * D.w + i];
      if (!c || (shown && (shown.get(j * D.w + i) || 0) > rev)) continue;
      const x0 = snap(x + i * p), y0 = snap(y + j * p);
      g.fillStyle = c; g.fillRect(x0, y0, snap(x + (i + 1) * p) - x0, snap(y + (j + 1) * p) - y0);
    }
  }
  const fig = () => (night()
    ? { text: "#e9e0cd", dim: "#c6c0b2", line: "rgba(180,208,234,.6)", cyan: "#b4d0ea", pinBg: "rgba(23,36,63,.9)", pinInk: "#17243f", box: "rgba(241,231,211,.26)" }
    : { text: "#2b2a26", dim: "#42413b", line: "rgba(34,69,107,.6)", cyan: "#22456b", pinBg: "rgba(239,230,210,.92)", pinInk: "#fbf4e2", box: "rgba(28,28,26,.24)" });

  // ---------- the log fades into the sky: above the prompt, and under the header ----------
  // No panel: the text itself turns transparent, so whatever colour the sky has there is what shows.
  function trim() {
    const out = document.querySelector("#term-out"), dock = document.querySelector(".term-dock"), ses = document.querySelector("#session"), top = document.querySelector(".top");
    if (!out || !dock) return;
    if (!active() || root.classList.contains("gaming")) {
      out.style.removeProperty("--cut"); ses.style.removeProperty("--top"); top.style.removeProperty("--head");
      document.querySelector("#universe").style.visibility = "";
      return;
    }
    const o = out.getBoundingClientRect();
    let limit = dock.getBoundingClientRect().top - 8;
    if (out.childElementCount && o.bottom - 18 > limit) {
      // stop between lines: pull the limit up to the top of any line it would slice
      const walk = document.createTreeWalker(out, NodeFilter.SHOW_TEXT), lines = [], range = document.createRange();
      for (let n = walk.nextNode(); n; n = walk.nextNode()) { range.selectNodeContents(n); for (const r of range.getClientRects()) if (r.bottom > limit - 240 && r.top < limit) lines.push(r); }
      lines.sort((a, b) => b.bottom - a.bottom);
      for (const r of lines) if (r.top < limit && r.bottom > limit) limit = r.top - 3;
      for (const c of out.querySelectorAll("canvas")) { const r = c.getBoundingClientRect(); if (r.top < limit && r.top > limit - 90 && r.bottom > limit) limit = r.top; }   // no crumbs of a picture
      const picture = [...out.querySelectorAll("canvas")].some((c) => { const r = c.getBoundingClientRect(); return r.top < limit - 16 && r.bottom > limit; });
      out.style.setProperty("--cut", Math.round(limit - o.top) + "px");
      // the fade may only use the gap under the last whole line, or it takes that line's lower half with it
      const kept = Math.max(limit - 16, ...lines.filter((r) => r.bottom <= limit).map((r) => r.bottom));
      out.style.setProperty("--ramp", picture ? "64px" : Math.max(1, Math.floor(limit - kept)) + "px");
    } else out.style.removeProperty("--cut");
    ses.style.setProperty("--top", Math.round(top.getBoundingClientRect().bottom - 8 - ses.getBoundingClientRect().top) + "px");
    // phones: the header fade is the sky's top colour while the sky is under it, the page's paper after
    const uni = document.querySelector("#universe").getBoundingClientRect();
    top.style.setProperty("--head", uni.bottom > 160 ? P().sky[0] : "var(--paper)");
    document.querySelector("#universe").style.visibility = G && G.tall && uni.bottom < 160 && !root.classList.contains("gaming") ? "hidden" : "";
  }
  ready(() => {
    const out = document.querySelector("#term-out");
    if (!out) return;
    const later = () => { trim(); if (NK.sky && G) withdraw(); };
    addEventListener("scroll", later, { passive: true });
    addEventListener("resize", later);
    // and once more when things have stopped moving: the scroll, the fade-in, a photo that has just been drawn
    let settle = 0;
    const settled = () => { clearTimeout(settle); settle = setTimeout(later, 260); };
    addEventListener("scroll", settled, { passive: true });
    addEventListener("resize", settled);
    addEventListener("scrollend", later);
    out.addEventListener("animationend", later);
    document.addEventListener("nk:photos", settled);
    new MutationObserver(settled).observe(out, { childList: true, subtree: true, attributes: true });
    NK.theme.on(() => { key = ""; later(); });
    new MutationObserver(later).observe(out, { childList: true, subtree: true });
    new MutationObserver(later).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    if (window.ResizeObserver) new ResizeObserver(later).observe(out);
  });

  const INKSWATCH = () => [P().sky[1], "#2a426b", "#5b7689", "#ac3a1f", "#b3873c"];
  // the colours sky.js draws what is left to it: the colon's thread, cut lines, darts and sparks
  const palette = () => {
    const c = RGBS[night() ? "night" : "day"];
    return Object.assign({}, c, { glow: c.ice, void: P().sky[0], flint: [c.orange, c.ember], spark: [c.orange, c.ember], lamp: false, blur: 0, cool: 1 });
  };
  const figure = () => {
    const f = fig();
    return {
      C: { text: f.text, dim: f.dim, line: f.line, cyan: f.cyan, frame: f.box },
      accent: night() ? "#ff9a7c" : "#97240e", paper: night() ? "#17243f" : "#efe6d2",
      // the block's own inks; the drawn screen is a sheet of its paper
      ink: { title: night() ? "#f7eedc" : "#1c1c1a", note: f.dim, wire: f.cyan, bright: f.cyan, face: night() ? "#ffb8a1" : "#7a1d0a", screen: night() ? { bg: "#e9e0cd", ink: "#1c1c1a", edge: "#e9e0cd" } : { bg: "#fbf6ea", ink: "#1c1c1a", edge: "#5b7689" } },
      dots(g, D, x, y, w, rev) { print(g, D, x, y, w, rev, !/inkiniki/.test(D.key)); }   // portraits print soft
    };
  };
  const renderer = {
    rise: true,                                        // the intro floats the lanterns up one by one
    // what sky.js leaves out for this theme: its flame, the hub threads, the string, the mark rings
    flame: false, threads: false, string: false, marks: false, ownBurst: true, shadow: false,
    veil,
    background(ctx, W, H, t) { background(ctx, W, H, t, NK.sky.motion); },
    planet(ctx, p, t) {
      const lit = p.lit;
      p.lit = Math.max(lit, p.mk || 0);
      planet(ctx, p, t);
      p.lit = lit;
    },
    bob(ctx, x, y) { bob(ctx, x, y); }
  };
  NK.woodblock = { active, lantern: lanternAt, glow: glowAt, night };
  NK.theme.register({
    name: "woodblock", desc: "sky lanterns, day and night", renderer,
    get swatch() { return INKSWATCH(); }, get ground() { return P().sky[0]; }, get palette() { return palette(); }, get figure() { return figure(); }
  });

  const meta = () => { const m = document.querySelector('meta[name="theme-color"]'); if (m && active()) m.content = P().sky[0]; };
  ready(() => {
    // the phone layout settles after the first frames (prompt bar, fonts): paint the land again then
    window.addEventListener("load", () => { key = ""; if (NK.sky) NK.sky.kick(); });
  });
  function turn(h) {                                              // day turns to night (or back)
    if (h === root.dataset.wood) return;
    root.dataset.wood = h; meta();
    if (active()) NK.theme.refresh();                             // palette and printed photos follow
    if (NK.sky) NK.sky.kick();
  }
  NK.woodblock.turn = turn;
  setInterval(() => turn(hourNow()), 30000);
})();
