/* WOODBLOCK, print — the paper and the inks: a painter that sets single art pixels, dithering, noise, the day and night palettes,
   and what the clock says. The look is four files, fetched only when it is on; ?wood=day|night forces the hour.
     print · lanterns · land · woodblock
   Uses nothing. Offers NK.woodParts.print. */
window.NK = window.NK || {};
// key: what the land was painted for ("" = paint it again); G: its geometry (land.js, geometry)
NK.woodParts = { state: { key: "", G: null } };
(function () {
  "use strict";

  const root = document.documentElement, q = new URLSearchParams(location.search);
  // day or night by the visitor's own clock
  const forced = q.get("wood") === "day" || q.get("wood") === "night" ? q.get("wood") : null;
  const hourNow = () => forced || ((h) => (h >= 7 && h < 19 ? "day" : "night"))(new Date().getHours());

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
  // the colours the sky draws threads, cut lines and darts with
  const RGBS = {
    day:   { cyan: [58, 84, 110], deep: [178, 166, 138], ice: [28, 28, 26], orange: [184, 52, 26], ember: [156, 98, 36], spice: [200, 55, 31] },
    night: { cyan: [160, 190, 214], deep: [84, 100, 130], ice: [241, 231, 211], orange: [240, 150, 90], ember: [255, 196, 120], spice: [240, 100, 70] }
  };

  NK.woodParts.print = {
    clamp, bay, painter, mix, night, rng, TAU, sm, moonAge, root, P, active, season, hex, ready, RGBS, hourNow
  };
})();
