/* FIGURE, photo — a photo as dots: unpacking its grid (js/photos.js), bringing out the light, fading its edges, and painting it in the
   look's own way, or as a positive print on paper. Photos of people exist only as these dots.
   Uses nothing. Offers NK.figureParts.photo: dotsOf(key, light), drawDots(), fit(), edge(), soft() (for a look), themed(). */
window.NK = window.NK || {};
NK.figureParts = { state: { printing: false } };      // printing: the page is being printed, so black on white
(function () {
  "use strict";
  const S = NK.figureParts.state;

  // Dots sit on whole device pixels, or the browser smears them. `pitch` is one dot's cell and `dot` its square, both in
  // device pixels; the photo's drawn width follows from the pitch, never the other way round.
  const fit = (cols, room, dpr) => Math.max(1, Math.floor((room * dpr + 0.01) / cols));
  const dotSize = (pitch) => Math.max(1, pitch - Math.max(1, Math.round(pitch * 0.2)));

  // js/photos.js as tools/dotpic.py packed it (pack, there): one character per colour value, as the difference from what the
  // neighbours predict. Gives back the picture as bytes in a string, r g b r g b …
  function unpack({ w, h, px }) {
    const n = w * h, steps = new Int16Array(3 * n), out = new Uint8Array(3 * n);
    for (let i = 0, k = 0; i < steps.length; i++) {
      let c = px.charCodeAt(k++), z = 0;
      if (c < 35) { z = c === 32 ? 90 : 180; c = px.charCodeAt(k++); }      // a big step takes two letters
      z += c > 92 ? c - 36 : c - 35;
      steps[i] = z & 1 ? -(z + 1) / 2 : z / 2;
    }
    // stored green first, then red and blue, each less green's step
    for (let c = 0; c < 3; c++) for (let i = 0, k = c; i < n; i++, k += 3) {
      const step = c === 1 ? steps[i] : steps[i] + steps[(c ? 2 : 1) * n + i];
      const left = i % w ? out[k - 3] : i ? out[k - 3 * w] : 0, above = i >= w ? out[k - 3 * w] : left;
      const corner = i % w && i >= w ? out[k - 3 * w - 3] : above;
      out[k] = step + Math.max(Math.min(left, above), Math.min(Math.max(left, above), left + above - corner));
    }
    let bytes = "";
    for (let i = 0; i < out.length; i += 4096) bytes += String.fromCharCode(...out.subarray(i, i + 4096));
    return bytes;
  }

  // The photo for the dark looks, worked out once at draw time: mid tones up (a gamma on the brightest channel, so the
  // hue stays), then a soft shoulder so white cloth keeps its folds and never glares. Both taper out with the vignette,
  // and the faintest specks at the far edge are left out. No sharpening: a face is only some twenty dots wide.
  const tone = (v) => { v = Math.pow(v, 0.78); return v < 0.62 ? v : 0.62 + 0.24 * (1 - Math.exp(-(v - 0.62) / 0.24)); };
  // How much of each pixel is left, 0 to 1: it falls off smoothly with the distance to the picture's own outline (empty
  // cells reached from the border), so no photo ends in a straight or a ragged cut, whatever shape its vignette has.
  function fading(px, w, h) {
    const d = new Float32Array(w * h).fill(999), queue = [];
    const empty = (i) => px.charCodeAt(3 * i) + px.charCodeAt(3 * i + 1) + px.charCodeAt(3 * i + 2) < 36;
    const reach = (x, y, v) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = y * w + x; if (d[i] > v && empty(i)) { d[i] = 0; queue.push(i); } };
    for (let x = 0; x < w; x++) { reach(x, 0, 0); reach(x, h - 1, 0); }
    for (let y = 0; y < h; y++) { reach(0, y, 0); reach(w - 1, y, 0); }
    for (let n = 0; n < queue.length; n++) { const i = queue[n], x = i % w, y = (i / w) | 0; reach(x - 1, y, 0); reach(x + 1, y, 0); reach(x, y - 1, 0); reach(x, y + 1, 0); }
    const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]);
    const near = (x, y, sx, sy) => { const i = y * w + x; d[i] = Math.min(d[i], at(x - sx, y) + 1, at(x, y - sy) + 1, at(x - sx, y - sy) + 1.4, at(x + sx, y - sy) + 1.4); };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) near(x, y, 1, 1);
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) near(x, y, -1, -1);
    const reachIn = Math.min(w, h) * 0.17;
    return d.map((v) => { const t = Math.min(1, v / reachIn); return t * t * (3 - 2 * t); });
  }
  function tune(D) {
    if (D.tuned) return D.tuned;
    const { w, h, px, light, fade } = D, list = [];
    let lit = "";
    for (let i = 0; i < w * h; i++) {
      const x = i % w, y = (i / w) | 0, c = [px.charCodeAt(3 * i), px.charCodeAt(3 * i + 1), px.charCodeAt(3 * i + 2)], max = Math.max(...c);
      const dx = (x + 0.5) / w - 0.52, dy = (y + 0.5) / h - 0.45;
      const k = Math.max(0, Math.min(1, 1.5 - 2.1 * Math.sqrt(dx * dx * 1.45 + dy * dy * 1.5)));
      const f = max ? 1 + (tone(max / 255) * 255 / max - 1) * k * light : 1;
      const a = c.map((v) => Math.min(255, Math.round(v * f)));
      lit += String.fromCharCode(...a);
      if (fade[i] > 0.02 && (a[0] | a[1] | a[2])) list.push(x, y, `rgba(${a},${fade[i].toFixed(2)})`, D.order[i]);
    }
    return (D.tuned = Object.assign({}, D, { lit, list, softs: {} }));
  }
  // Under the dots, the same picture scaled up smoothly, so the gaps between them aren't black. It comes up with the dots.
  // colour(r, g, b) is the look's own ink for a pixel (css [r, g, b]); `key` names it in the cache.
  function soft(g, D, x, y, w, rev, key, colour, strength = 0.55) {
    let pic = D.softs[key];
    if (!pic) {
      pic = D.softs[key] = document.createElement("canvas");
      pic.width = D.w; pic.height = D.h;
      const pen = pic.getContext("2d"), im = pen.createImageData(D.w, D.h);
      for (let i = 0; i < D.w * D.h; i++) {
        const r = D.lit.charCodeAt(3 * i), gr = D.lit.charCodeAt(3 * i + 1), b = D.lit.charCodeAt(3 * i + 2);
        if (r | gr | b) im.data.set([...(colour ? colour(r, gr, b) : [r, gr, b]), Math.round(255 * D.fade[i])], 4 * i);
      }
      pen.putImageData(im, 0, 0);
    }
    g.save(); g.globalAlpha = strength * rev; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(pic, x, y, w, w * D.h / D.w); g.restore();
  }
  // 0 at the sides of box B, 1 a little way in: whatever still reaches the edge of the picture fades there, never cut.
  const smooth = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const edge = (x, y, B) => { const r = Math.min(B.w, B.h) * 0.1; return smooth(Math.min(x + 0.5 - B.x, B.x + B.w - x - 0.5) / r) * smooth(Math.min(y + 0.5 - B.y, B.y + B.h - y - 0.5) / r); };
  // A photo's grid, and `box`: the part of it that shows. The blank margins are not drawn, so the picture starts on the
  // text's left edge and its caption sits close under it. Worked out once for each photo.
  const read = new Map();                      // key → { px, fade, box }
  function pictureOf(key, d) {
    if (read.has(key)) return read.get(key);
    const { w, h } = d, px = unpack(d), fade = fading(px, w, h);
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let i = 0; i < w * h; i++) {
      if (fade[i] * Math.max(px.charCodeAt(3 * i), px.charCodeAt(3 * i + 1), px.charCodeAt(3 * i + 2)) < 14) continue;
      const x = i % w, y = (i / w) | 0;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x + 1); y1 = Math.max(y1, y + 1);
    }
    const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    for (let i = 0; i < w * h; i++) fade[i] *= edge(i % w, (i / w) | 0, box);
    read.set(key, { px, fade, box });
    return read.get(key);
  }
  function dotsOf(key, light = 1) {
    const d = NK.photos && NK.photos[key];
    if (!d) return null;
    const chance = () => Array.from({ length: d.w * d.h }, Math.random);      // the order the dots light up in
    return { w: d.w, h: d.h, key, light, ...pictureOf(key, d), order: chance(), seed: chance(), tuned: null };
  }
  const themed = () => (!S.printing && NK.theme ? NK.theme.figure() : null);
  // on paper: a positive print in greys, the edges fading to white as the photo's own edges fade to black
  function printDots(g, D, x, y, w, rev) {
    const p = w / D.w;
    for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
      const q = 3 * (j * D.w + i), lum = (0.3 * D.px.charCodeAt(q) + 0.59 * D.px.charCodeAt(q + 1) + 0.11 * D.px.charCodeAt(q + 2)) / 255;
      const dx = (i + 0.5) / D.w - 0.52, dy = (j + 0.5) / D.h - 0.45;
      const k = Math.max(0, Math.min(1, 1.5 - 2.1 * Math.sqrt(dx * dx * 1.45 + dy * dy * 1.5)));
      if (k < 0.08) continue;
      const v = Math.round(255 - (1 - Math.pow(Math.min(1, lum / k), 0.7)) * Math.min(1, k * 1.2) * D.fade[j * D.w + i] * 255);
      if (v > 244 || D.seed[j * D.w + i] > rev) continue;
      g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + i * p, y + j * p, p + 0.3, p + 0.3);
    }
  }
  function drawDots(g, D, x, y, w, rev) {
    if (S.printing) return printDots(g, D, x, y, w, rev);
    const dpr = g.getTransform().a || 1, pitch = Math.round(w * dpr / D.w), V = tune(D);
    V.dot = dotSize(pitch) / dpr;
    V.solid = Math.max(1, pitch - Math.round(pitch * 0.1)) / dpr;      // for looks that print nearly solid cells
    const T = themed();
    if (T) return T.dots(g, V, x, y, w, rev, V.seed);      // a theme's own greys (js/look/theme.js)
    soft(g, V, x, y, w, rev, "own");
    const p = w / V.w, s = V.dot, L = V.list;
    for (let q = 0; q < L.length; q += 4) { if (L[q + 3] > rev) continue; g.fillStyle = L[q + 2]; g.fillRect(x + L[q] * p, y + L[q + 1] * p, s, s); }
  }

  NK.figureParts.photo = { unpack, dotsOf, drawDots, soft, themed, fit, edge };
})();
