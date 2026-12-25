/* FIGURE — puts a diagram on a canvas in the page: sized to whole pixels, lit up dot by dot, printed in black on white. A click opens
   it large. With full: { src, w, h } (the same crop as the dot grid, see tools/dotpic.py) the real photo loads then, and dissolves
   in over the dots.
   Uses lib/, photo, diagram. Offers NK.figure: render(canvas, figure, maxWidth, maxHeight), soft() (for a look's painters). */
(function () {
  "use strict";
  const { reduced } = NK.page;
  const S = NK.figureParts.state;
  const { edge, soft, themed } = NK.figureParts.photo;
  const { C, DEFAULTS, describe, INK, plan } = NK.figureParts.diagram;

  // The canvas is exactly as many pixels as it covers on screen: no css scaling, and it starts on a whole pixel.
  function align(cv, dpr) {
    cv.style.position = "relative";
    // where it would be without the nudge it already has (measuring again after resetting it is not reliable)
    const r = cv.getBoundingClientRect(), x = r.left - (parseFloat(cv.style.left) || 0), y = r.top - (parseFloat(cv.style.top) || 0);
    cv.style.left = Math.round(x * dpr) / dpr - x + "px";
    cv.style.top = Math.round(y * dpr) / dpr - y + "px";
  }

  // A canvas holding one figure, laid out for `room()` = [width, height or 0]: the biggest whole-pixel pitch that fits.
  function mount(cv, fig, room, o = {}) {
    const g = cv.getContext("2d"), M = {};
    const make = () => {
      const dpr = M.dpr = Math.min(3, window.devicePixelRatio || 1);
      let step = 1;                                        // canvas sizes in this step are whole css pixels too
      while (step < 20 && Math.abs(step / dpr - Math.round(step / dpr)) > 1e-6) step++;
      const up = (v) => Math.ceil(v * dpr / step - 1e-6) * step;
      const [maxW, maxH] = room(), width = Math.floor(maxW * dpr / step) * step / dpr;
      let L = plan(fig, width, g, dpr, o);
      if (!L) return false;
      // too tall: step the pitch down, but never below a photo some 270px wide
      const tall = () => (fig.labels || fig.screen ? L.H : L.ph);
      for (let p = L.pitch - 1; maxH && tall() > maxH && p >= 1 && p * L.cols / dpr >= 270; p--) L = plan(fig, width, g, dpr, Object.assign({}, o, { maxPitch: p }));
      M.L = L;
      cv.width = up(L.W); cv.height = up(L.H);
      cv.style.width = cv.width / dpr + "px"; cv.style.height = cv.height / dpr + "px";
      cv.nkRoutes = L.routes;                              // for tests
      align(cv, dpr);
      return true;
    };
    M.paint = (rev, t) => {
      Object.assign(C, DEFAULTS, themed() ? themed().C : null);
      g.setTransform(M.dpr, 0, 0, M.dpr, 0, 0); g.clearRect(0, 0, cv.width, cv.height);
      M.L.paint(g, rev, t);
    };
    M.fitAgain = () => { const was = cv.style.width + cv.style.height; make(); return was !== cv.style.width + cv.style.height; };
    return make() ? M : null;
  }

  /* ---------- the large view: one figure, alone, over the dimmed page ---------- */
  let open = null;
  function view(cv, fig, from) {
    if (open) return;
    const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
    const dlg = el("dialog", "figview"), big = el("canvas"), shut = el("button", "figview-x", "close"), line = fig.caption || fig.alt || "";
    const t = themed();
    dlg.style.setProperty("--ground", t ? t.paper : "#04060A");
    dlg.style.color = (t && t.ink ? t.ink : INK).note;
    dlg.setAttribute("aria-label", line || "Photo");
    shut.type = "button"; big.setAttribute("role", "img"); big.setAttribute("aria-label", describe(fig));
    dlg.append(shut, big);
    if (line) dlg.append(el("p", null, line));
    document.body.appendChild(dlg);
    dlg.showModal();                                        // the page behind is inert from here
    // the real photo (figure.full), if there is one: asked for only now, and dissolved in from where you clicked
    let real = null, share = 0, raf = 0;
    // cut to the part of the grid that shows, with soft sides, so the photo melts into the page too
    let masked = null;
    const mask = (D) => {
      const c = el("canvas"), pen = c.getContext("2d"), m = el("canvas");
      c.width = real.naturalWidth; c.height = real.naturalHeight; m.width = D.w; m.height = D.h;
      const im = m.getContext("2d").createImageData(D.w, D.h);
      for (let i = 0; i < D.w * D.h; i++) im.data[4 * i + 3] = Math.round(255 * edge(i % D.w, (i / D.w) | 0, D.box));
      m.getContext("2d").putImageData(im, 0, 0);
      pen.drawImage(real, 0, 0); pen.globalCompositeOperation = "destination-in"; pen.imageSmoothingQuality = "high";
      pen.drawImage(m, 0, 0, c.width, c.height);
      return c;
    };
    const overlay = (g, D, x, y, w) => {
      if (!real || share <= 0) return;
      const h = w * D.h / D.w, p = w / D.w, B = D.box, fx = (B.x + from[0] * B.w) / D.w, fy = (B.y + from[1] * B.h) / D.h;
      g.save(); g.translate(x, y);
      if (share < 1) {
        g.beginPath();
        for (let j = 0; j < D.h; j++) for (let i = 0; i < D.w; i++) {
          const d = Math.hypot((i + 0.5) * p - fx * w, (j + 0.5) * p - fy * h) / Math.hypot(w, h);
          if (d * 0.75 + D.order[j * D.w + i] * 0.25 < share) g.rect(i * p, j * p, p, p);
        }
        g.clip();
      }
      g.clearRect(0, 0, w, h); g.drawImage(masked || (masked = mask(D)), 0, 0, w, h); g.restore();      // the dots give way to it
    };
    // a phone: the photo gets the whole width, and the drawn menu stays out (it is in the page already)
    const phone = !!fig.screen && innerWidth < 520;
    const M = mount(big, Object.assign({}, fig, { caption: "" }, phone && { screen: null }), () => [innerWidth - (phone ? 0 : 32), innerHeight - 132], { big: true, overlay });
    const draw = () => M.paint(1, Infinity);
    draw();
    if (fig.full) {
      const img = new Image();
      img.onload = () => {
        if (open !== dlg) return;
        real = img;
        const t0 = performance.now();
        (function frame(now) { share = reduced ? 1 : Math.min(1, (now - t0) / 600); draw(); if (share < 1 && open === dlg) raf = requestAnimationFrame(frame); })(t0);
      };
      img.src = fig.full.src;                               // if it fails (offline), the dots simply stay
    }
    const keys = (e) => { if (e.key !== "Tab") e.stopPropagation(); };     // "type anywhere" must not hear keys meant for this
    const resize = () => { M.fitAgain(); draw(); };
    const done = () => {
      open = null; cancelAnimationFrame(raf);
      window.removeEventListener("keydown", keys, true); window.removeEventListener("resize", resize);
      dlg.remove(); if (cv.isConnected) cv.focus({ preventScroll: true });
    };
    open = dlg;
    window.addEventListener("keydown", keys, true); window.addEventListener("resize", resize);
    dlg.addEventListener("close", done);
    dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target === shut) dlg.close(); });
    shut.focus({ preventScroll: true });
  }

  // ---------- every figure on the page follows the look, the printer, the window and the scroll ----------
  const figures = new Set();
  const each = (f) => figures.forEach((x) => (x.cv.isConnected ? f(x) : figures.delete(x)));      // cleared from the log: forgotten
  const repaint = () => each((x) => x.repaint());
  const onPaper = (on) => { S.printing = on; repaint(); };      // it stays so: printing may resize the page before the sheet is made
  if (NK.theme) NK.theme.on(repaint);
  window.addEventListener("beforeprint", () => onPaper(true));
  window.addEventListener("afterprint", () => onPaper(false));
  matchMedia("print").addEventListener("change", (e) => onPaper(e.matches));
  window.addEventListener("resize", () => each((x) => { x.M.fitAgain(); if (x.done || S.printing) x.repaint(); }));
  // whatever moves one (the log scrolling it into view) can leave it between two pixels: line it up once that stops
  let still = 0;
  const settle = () => { clearTimeout(still); still = setTimeout(() => each((x) => align(x.cv, x.M.dpr)), 200); };
  window.addEventListener("scroll", settle, { capture: true, passive: true });

  // maxW and maxH may be functions, read again whenever the window changes (maxH 0 or absent: any height)
  function render(cv, fig, maxW, maxH) {
    const read = (v) => (typeof v === "function" ? v() : v || 0);
    const M = mount(cv, fig, () => [read(maxW), read(maxH)]);
    if (!M) return false;
    cv.setAttribute("role", "button"); cv.tabIndex = 0;
    cv.setAttribute("aria-label", "View larger: " + describe(fig));
    const zoom = (from) => view(cv, fig, from);
    cv.addEventListener("click", (e) => zoom([Math.min(1, e.offsetX / M.L.pw), Math.max(0, Math.min(1, (e.offsetY - (M.L.top || 0)) / M.L.ph))]));
    cv.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); zoom([0.5, 0.5]); } });
    const shown = { cv, M, done: false, repaint: () => M.paint(1, Infinity) };
    figures.add(shown);
    settle();
    // the dots light up in random order, then the lines draw themselves out to the labels and the words follow
    const t0 = performance.now();
    (function frame(now) {
      const t = now - t0 - 600, rev = reduced ? 1 : Math.min(1, (t + 600) / 600);
      shown.done = reduced || t >= (M.L.last || 0);
      M.paint(rev, shown.done ? Infinity : t);
      if (!shown.done) requestAnimationFrame(frame); else align(cv, M.dpr);
    })(t0);
    return true;
  }

  NK.figure = { render, soft };
})();
