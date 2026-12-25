/* FIGURE, diagram — the photo's labels: metro-style leader lines (45 degrees, one bend, level) to words, a drawn copy of what is on
   the device's screen, and a caption. Wide: the labels in a column to the right. Narrow: numbered markers on the photo, a legend and
   the screen underneath.
   Data (project.figure in js/data.js; dot grids in js/photos.js, built by tools/dotpic.py):
     { photo, labels: [{ title, note, at: [x, y], … }], screen: { title, status, items: [first, …] }, caption, alt, say, light }
   `at` is the spot on the photo (0 to 1); `say` replaces the whole spoken description; `light` scales the lift that brightens the photo in the dark (1, or 0 for none).
   Optional on a label: screen (carries the drawn screen), face (big words: the title and, in the accent colour, the
   note; narrow, the first goes above the photo and the next below it, without numbers), to (height of its level run,
   0 to 1, to place it by hand), pin (another spot for the pin on a phone), beat (milliseconds to wait after the first
   labels before this one draws).
   Uses photo. Offers NK.figureParts.diagram: plan() (the layout, with its paint), describe() (for screen readers). */
(function () {
  "use strict";
  const S = NK.figureParts.state;
  const { dotsOf, drawDots, fit, themed } = NK.figureParts.photo;

  const FONT = '"JetBrains Mono", ui-monospace, monospace';
  const C = { text: "#C3D3D8", dim: "#6F8F97", line: "rgba(95,243,255,.55)", cyan: "#5FF3FF" };
  // the diagram's own inks; a theme's figure() may name others (note = the dim second line, at least 6:1)
  const INK = { title: "#FFFFFF", note: "#8FA9B0", wire: "#4FC3D4", bright: "#5FF3FF", face: "#FF66A5", screen: { bg: "#DDE3E0", ink: "#14171A", edge: "#DDE3E0" } };
  const PAPER = { title: "#000000", note: "#333333", wire: "#000000", bright: "#000000", face: "#000000", screen: { bg: "#FFFFFF", ink: "#000000", edge: "#000000" } };
  const accent = () => getComputedStyle(document.documentElement).getPropertyValue("--spice").trim() || "#FF3D8B";
  const DEFAULTS = Object.assign({ frame: "rgba(143,169,176,.25)" }, C);
  function pin(g, x, y, n, big) {
    const a = S.printing ? "#000000" : themed() ? (big && themed().ink.face) || themed().accent : accent(), ground = S.printing ? "#FFFFFF" : themed() ? themed().paper : "rgba(4,6,10,.85)";
    g.fillStyle = ground; g.beginPath(); g.arc(x, y, n ? 8 : big ? 6.5 : 4.5, 0, Math.PI * 2); g.fill();
    g.fillStyle = a; g.beginPath(); g.arc(x, y, n ? 6.5 : big ? 4.2 : 2.6, 0, Math.PI * 2); g.fill();
    if (n) { g.fillStyle = S.printing ? "#FFFFFF" : themed() ? themed().paper : "#04060A"; g.font = `700 9px ${FONT}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(String(n), x, y + 0.5); g.textAlign = "left"; }
  }
  function wrap(g, text, maxW) {
    const words = text.split(" "), lines = []; let cur = "";
    for (const w of words) { const t = cur ? cur + " " + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
    if (cur) lines.push(cur);
    return lines;
  }

  const font = (px, bold) => `${bold ? "700 " : "400 "}${px}px ${FONT}`;
  const text = (g, s, x, y, colour, px, bold) => { g.font = font(px, bold); g.fillStyle = colour; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillText(s, Math.round(x), Math.round(y)); };

  // The device's screen, drawn: header with status and battery, a rule, then the menu with the first entry bold.
  const screenHeight = (sc, fs) => Math.round(fs * 3.7 + sc.items.length * fs * 1.55);
  function drawScreen(g, sc, x, y, w, fs, ink) {
    const h = screenHeight(sc, fs), pad = Math.round(fs * 1.1), c = ink.screen;
    g.fillStyle = c.bg; g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, 6); else g.rect(x, y, w, h); g.fill();
    g.strokeStyle = c.edge; g.lineWidth = 1; g.beginPath(); if (g.roundRect) g.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 6); else g.rect(x + 0.5, y + 0.5, w - 1, h - 1); g.stroke();
    const head = y + Math.round(fs * 1.75);
    text(g, sc.title, x + pad, head, c.ink, fs, true);
    const bw = Math.round(fs * 1.6), bh = Math.round(fs * 0.8), bx = x + w - pad - bw - 2, by = head - bh;
    g.strokeStyle = g.fillStyle = c.ink; g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1); g.fillRect(bx + 2, by + 2, bw - 4, bh - 4); g.fillRect(bx + bw, by + Math.round(bh * 0.3), 2, Math.round(bh * 0.4));
    g.font = font(fs - 3); text(g, sc.status, bx - 6 - g.measureText(sc.status).width, head, c.ink, fs - 3);
    const rule = y + Math.round(fs * 2.45);
    g.fillStyle = c.ink; g.fillRect(x + pad, rule, w - pad * 2, 1);
    sc.items.forEach((item, k) => text(g, item, x + pad, rule + Math.round(fs * 1.65) + Math.round(k * fs * 1.55), c.ink, fs, !k));
  }

  // A metro line: leaves the pin at 45 degrees, one rounded bend, level into its end. Level all the way if the heights match.
  function route(pin, end) {
    const dy = end[1] - pin[1];
    if (Math.abs(dy) < 1) return [pin, end];
    const d = Math.min(Math.abs(dy), Math.abs(end[0] - pin[0]));
    return [pin, [pin[0] + Math.sign(end[0] - pin[0]) * d, pin[1] + Math.sign(dy) * d], end];
  }
  function wire(g, pts, share, colour, ground, thick = 1.5) {
    if (share <= 0) return;
    const R = 14, len = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
    const path = () => {
      g.beginPath(); g.moveTo(pts[0][0], pts[0][1]);
      if (pts.length > 2) g.arcTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1], R);
      g.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    };
    g.lineCap = "butt"; g.setLineDash(share < 1 ? [len * share, len * 2] : []);
    path(); g.strokeStyle = ground; g.lineWidth = thick + 2.5; g.stroke();          // a thin edge of the page, so it reads over the photo
    path(); g.strokeStyle = colour; g.lineWidth = thick; g.stroke();
    g.setLineDash([]);
  }

  // Where the right-hand blocks sit, for one top-to-bottom order: spread over the photo's height, never overlapping,
  // and each near enough to its pin that a 45-degree line can reach it with a level run to spare.
  function stack(blocks, ph, x1) {
    const total = blocks.reduce((s, b) => s + b.h, 0);
    const gap = blocks.length > 1 ? Math.max(24, Math.min(40, (ph - total) / (blocks.length - 1))) : 0;
    let y = Math.max(0, (ph - total - gap * (blocks.length - 1)) / 2);
    for (const b of blocks) { b.y = y; y += b.h + gap; }
    for (let pass = 0; pass < 8; pass++) {
      for (const b of blocks) {
        const dy = b.y + b.port - b.pin[1], max = Math.max(0, x1 - b.pin[0] - 24);
        if (Math.abs(dy) > max) b.y -= dy - Math.sign(dy) * max;
        if (Math.abs(b.y + b.port - b.pin[1]) < 7) b.y = b.pin[1] - b.port;        // nearly level: make it exactly level
        b.y = Math.max(0, b.y);
      }
      for (let i = 1; i < blocks.length; i++) blocks[i].y = Math.max(blocks[i].y, blocks[i - 1].y + blocks[i - 1].h + 14);
    }
    for (const b of blocks) b.y = Math.round(b.y);
  }
  // a label placed by hand: pulled toward its pin if the 45-degree leg would leave no level run
  const reachable = (y, b, x) => { const max = Math.abs(x - b.pin[0]) - 16, dy = y + b.port - b.pin[1]; return Math.abs(dy) > max ? Math.round(b.pin[1] + Math.sign(dy) * max - b.port) : y; };
  const side = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  const cross = (a, b) => a.slice(1).some((a1, i) => b.slice(1).some((b1, j) =>
    side(a[i], a1, b[j]) * side(a[i], a1, b1) < 0 && side(b[j], b1, a[i]) * side(b[j], b1, a1) < 0));
  const orders = (list) => (list.length < 2 ? [list] : list.flatMap((x, i) => orders(list.filter((_, k) => k !== i)).map((rest) => [x, ...rest])));

  // Try the orders (pin order first) and keep the shortest one whose lines don't cross and all finish level. None: null.
  function arrange(blocks, ph, x1) {
    let best = null;
    for (const order of orders(blocks.slice().sort((a, b) => a.pin[1] - b.pin[1] || a.pin[0] - b.pin[0]))) {
      stack(order, ph, x1);
      const routes = order.map((b) => route(b.pin, [b.end, b.y + b.port]));
      const bad = routes.some((r, i) => (r.length > 2 && r[1][0] > r[2][0] - 8) || routes.some((q, k) => k > i && cross(r, q)));
      const cost = order.reduce((s, b) => s + Math.abs(b.y + b.port - b.pin[1]), 0);
      if (!bad && (!best || cost < best.cost)) best = { cost, routes, order, ys: order.map((b) => b.y) };
    }
    if (best) best.order.forEach((b, i) => { b.y = best.ys[i]; });
    return best;
  }

  // Lay everything out at 1×; returns the size and a paint(g, rev, t) function: rev is how much of the photo
  // is lit (0 to 1), t the milliseconds since it was (negative while it still is).
  function plan(fig, maxW, g, dpr, o = {}) {
    const LINE = 350;                                    // how long a line takes to draw
    const P = dotsOf(fig.photo, fig.light);
    if (!P) return null;
    const B = P.box, spot = (at, p) => [Math.round((at[0] * P.w - B.x) * p), Math.round((at[1] * P.h - B.y) * p)];     // p: css px per dot
    const labels = fig.labels || [], sc = fig.screen, LH = 15, big = o.big;
    const fitP = (room) => Math.min(fit(B.w, room, dpr), o.maxPitch || 99);
    const photo = (g, p, rev) => {
      g.save(); g.beginPath(); g.rect(0, 0, B.w * p, B.h * p); g.clip();
      drawDots(g, P, -B.x * p, -B.y * p, P.w * p, rev); if (o.overlay) o.overlay(g, P, -B.x * p, -B.y * p, P.w * p);
      g.restore();
    };      // the large view lays the real photo over the dots
    g.font = `11px ${FONT}`;
    if (!labels.length && !sc) {   // just the photo and its caption (whoami)
      const pitch = fitP(big ? maxW : Math.min(maxW, 600)), W = B.w * pitch / dpr, ph = B.h * pitch / dpr, capLines = wrap(g, fig.caption || "", W);
      const H = ph + (capLines.length ? 14 + capLines.length * LH : 0);
      return {
        W, H, pitch, pw: W, ph, cols: B.w,
        paint(g, rev, t) {
          photo(g, pitch / dpr, rev);
          if (t < 0) return;
          g.font = `11px ${FONT}`; g.textBaseline = "alphabetic"; g.fillStyle = C.dim;
          capLines.forEach((l, k) => g.fillText(l, 0, ph + 18 + k * LH));
        }
      };
    }
    const inks = () => (S.printing ? PAPER : Object.assign({}, INK, themed() ? themed().ink : null));
    const ground = () => (S.printing ? "#FFFFFF" : themed() ? themed().paper : "#04060A");
    // title and note sizes; `face` labels are the big ones (2px smaller on a phone)
    const block = (l, width, small) => {
      const size = l.face ? (small ? 18 : 20) : 13, noteSize = l.face ? (small ? 24 : 26) : 12;
      const step = l.face ? size + 4 : 17, lead = l.face ? noteSize + 8 : 16;
      g.font = font(size, true); const title = wrap(g, l.title, width), titleW = Math.max(...title.map((s) => g.measureText(s).width));
      g.font = font(noteSize, l.face); const note = l.note ? wrap(g, l.note, width) : [];
      const wide = Math.max(titleW, ...note.map((s) => g.measureText(s).width));
      return { l, title, note, size, noteSize, step, lead, wide, titleW, port: Math.round(size * 0.62), h: title.length * step + note.length * lead, delay: l.beat ? LINE + l.beat : 0 };
    };
    const words = (g, b, x, y, ink) => {
      b.title.forEach((s, k) => text(g, s, x, y + b.size + k * b.step, ink.title, b.size, true));
      b.note.forEach((s, k) => text(g, s, x, y + b.title.length * b.step + b.noteSize + k * b.lead, b.l.face ? ink.face : ink.note, b.noteSize, b.l.face));
    };
    const line = (g, b, t, ink) => wire(g, route(b.pin, [b.end, b.y + b.port]), share(b, t), b.l.face ? ink.bright : ink.wire, ground(), b.l.face ? 2 : 1.5);
    const snap = (v) => Math.ceil(v * dpr - 1e-6) / dpr;      // moving the photo down keeps its dots on whole pixels
    const last = Math.max(0, ...labels.map((l) => (l.beat ? LINE + l.beat : 0))) + LINE;   // when the last words are due
    const share = (b, t) => Math.max(0, Math.min(1, (t - b.delay) / LINE));
    const byHand = labels.some((l) => l.to != null), faces = labels.length > 0 && labels.every((l) => l.face);
    const wide = maxW >= (byHand ? 460 : 520) && (() => {
      // MIN: the narrowest label column; big words are short, so theirs is just what they need and the photo gets the rest
      const full = big ? maxW : Math.min(maxW, 640), gutter = 40, MIN = faces ? Math.ceil(Math.max(...labels.map((l) => block(l, full).wide))) + 4 : 180;                    // MIN: the narrowest label column
      const pitch = fitP(full - gutter - MIN), pw = B.w * pitch / dpr, ph = B.h * pitch / dpr, x0 = pw + gutter;
      if (pw < 270) return null;
      const col = Math.min(220, full - x0), W = x0 + col;
      const blocks = labels.map((l) => {
        const b = block(l, col);
        if (l.screen && sc) { b.screenAt = b.h + 8; b.h = b.screenAt + screenHeight(sc, 13); b.port = b.screenAt + 23; b.end = x0; }      // the line touches the screen
        else b.end = x0 - 10;                                                                                          // and stops short of words
        b.pin = spot(l.at, pitch / dpr);
        return b;
      });
      if (byHand) {
        for (const b of blocks) b.y = reachable(spot([0, b.l.to], pitch / dpr)[1] - b.port, b, b.end);
        const top = snap(Math.max(0, ...blocks.map((b) => -b.y)));      // a label may stand higher than the photo
        for (const b of blocks) { b.y += top; b.pin[1] += top; }
        return { W, col, pw, ph, x0, pitch, top, blocks, routes: blocks.map((b) => route(b.pin, [b.end, b.y + b.port])) };
      }
      const found = arrange(blocks, ph, x0 - 10);
      return found && { W, col, pw, ph, x0, pitch, blocks, routes: found.routes };
    })();
    if (wide) {
      const { W, col, pw, ph, x0, pitch, blocks, routes, top = 0 } = wide;
      const bottom = Math.max(top + ph, ...blocks.map((b) => b.y + b.h));
      g.font = `11px ${FONT}`; const cap = fig.caption ? wrap(g, fig.caption, W) : [];
      const H = bottom + (cap.length ? 10 + cap.length * LH : 4);
      return {
        W, H, routes, last, pitch, pw, ph, top, cols: B.w,
        paint(g, rev, t) {
          const ink = inks();
          g.save(); g.translate(0, top); photo(g, pitch / dpr, rev); g.restore();
          blocks.forEach((b) => line(g, b, t, ink));
          if (rev >= 1) blocks.forEach((b) => { if (t >= b.delay) pin(g, b.pin[0], b.pin[1], 0, b.l.face); });
          for (const b of blocks) {
            if (share(b, t) < 1) continue;
            words(g, b, x0, b.y, ink); if (b.screenAt != null) drawScreen(g, sc, x0, b.y + b.screenAt, col, 13, ink);
          }
          if (t >= last) cap.forEach((s, k) => text(g, s, 0, bottom + 18 + k * LH, ink.note, 11));
        }
      };
    }
    // narrow, big words: the first label above the photo, the next below it, each on a short line from its pin
    if (faces && labels.length === 2) {
      const pitch = fitP(big ? maxW : Math.min(maxW, 520)), pw = B.w * pitch / dpr, ph = B.h * pitch / dpr;
      const blocks = labels.map((l) => block(l, maxW, true));
      const top = snap(blocks[0].h + 8);
      blocks.forEach((b, k) => {
        const p = spot(b.l.pin || b.l.at, pitch / dpr);
        b.pin = [p[0], p[1] + top]; b.end = Math.round(b.titleW) + 8;      // the line stops after the first word
        b.y = k ? Math.ceil(top + ph) + 4 : 0;                            // the second label: wholly under the photo
        // too far down for a 45-degree leg with a level run left: the pin moves down the same spot of shirt
        if (k) b.pin[1] = Math.max(b.pin[1], b.y + b.port - (b.pin[0] - b.end - 8));
      });
      const W = Math.max(pw, ...blocks.map((b) => b.wide)), H = blocks[1].y + blocks[1].h + 4;
      return {
        W, H, last, pitch, pw, ph, top, cols: B.w, routes: blocks.map((b) => route(b.pin, [b.end, b.y + b.port])),
        paint(g, rev, t) {
          const ink = inks();
          g.save(); g.translate(0, top); photo(g, pitch / dpr, rev); g.restore();
          blocks.forEach((b) => line(g, b, t, ink));
          if (rev >= 1) blocks.forEach((b) => { if (t >= b.delay) pin(g, b.pin[0], b.pin[1], 0, true); });
          for (const b of blocks) if (share(b, t) >= 1) words(g, b, 0, b.y, ink);
        }
      };
    }
    // narrow (or no clean way to draw the lines): numbered pins on the photo, the legend below, the screen under that
    const pitch = fitP(big ? maxW : Math.min(maxW, 520)), pw = B.w * pitch / dpr, ph = B.h * pitch / dpr;
    const W = pw >= 300 ? pw : maxW;                   // legend and screen share the photo's width, unless it got narrow
    let y = ph + 16;
    const items = labels.map((l, k) => { const b = block(l, W - 28), at = l.pin || l.at; b.n = k + 1; b.y = y; y += b.h + 12; b.pin = spot(at, pitch / dpr); return b; });
    const sy = y + 4, fs = W < 340 ? 14 : 15;
    if (sc) y = sy + screenHeight(sc, fs);
    g.font = `11px ${FONT}`; const cap = fig.caption ? wrap(g, fig.caption, W) : [];
    const H = y + (cap.length ? 12 + cap.length * LH : 4);
    return {
      W, H, last, pitch, pw, ph, cols: B.w,
      paint(g, rev, t) {
        const ink = inks();
        photo(g, pitch / dpr, rev);
        if (rev >= 1) items.forEach((b) => { if (t >= b.delay) pin(g, b.pin[0], b.pin[1], b.n); });
        for (const b of items) { if (share(b, t) < 1) continue; pin(g, 8, b.y + 8, b.n); words(g, b, 28, b.y, ink); }
        if (t < last) return;
        if (sc) drawScreen(g, sc, 0, sy, W, fs, ink);
        cap.forEach((s, k) => text(g, s, 0, y + 20 + k * LH, ink.note, 11));
      }
    };
  }

  // What the picture says, for screen readers.
  function describe(fig) {
    const sc = fig.screen;
    if (fig.say) return fig.say;
    return [fig.alt, fig.caption, ...(fig.labels || []).map((l) => [l.title, l.note].filter(Boolean).join(": ")),
      sc && `On the screen: ${sc.title}, ${sc.status}, battery. Menu: ${sc.items.join(", ")}`].filter(Boolean).join(". ");
  }

  NK.figureParts.diagram = { C, DEFAULTS, plan, INK, describe };
})();
