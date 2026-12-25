/* TERMINAL, output — the log: printing a line, the little pieces of HTML commands are made of, older output stepping back,
   and scrolling so the newest command sits just under the header.
   Uses lib/, files, data. Offers NK.termParts: `state` (what the parts share) and `output`. */
window.NK = window.NK || {};
NK.termParts = {};

(function () {
  "use strict";
  const { esc } = NK.text, { $, reduced } = NK.page;
  const out = $("#term-out"), dock = $(".term-dock");
  const phone = matchMedia("(max-width:760px)");
  const headerSpace = () => (phone.matches ? 76 : 96);

  // ---------- what the parts of the terminal share ----------
  const T = {
    cwd: [],                  // where we are: [] = ~, ["universe"], ["universe", worldId], ["blog"]
    lastCmd: null             // the newest command's line in the log; null = nothing was run yet
  };
  const files = NK.makeFiles(NK.data, NK.blogOn ? () => NK.posts : null);

  // ---------- pieces ----------
  const button = (cmd, label, cls) => `<button type="button" class="run${cls ? " " + cls : ""}" data-run="${esc(cmd)}">${esc(label == null ? cmd : label)}</button>`;   // runs a command
  const filler = (fill, label) => `<button type="button" class="run" data-fill="${esc(fill)}">${esc(label)}</button>`;                                                  // starts one, for you to finish
  const link = (url, label) => `<a href="${esc(url)}" target="${url.startsWith("mailto:") ? "_self" : "_blank"}" rel="noopener">${esc(label)}</a>`;
  // one prompt everywhere (hero, input, echoed lines): nikhil@universe:~/path$
  const prompt = () => `<span class="p-user">nikhil@universe</span><span class="p-dim">:</span><span class="c-path">${esc(files.pathOf(T.cwd))}</span><span class="p-dim">$</span> `;
  // a figure (js/figure/): "world/project" for a project's, "@key" for D.person[key] (whoami's photo, the easter egg)
  const figure = (ref) => `<canvas class="dotfig" role="img" data-fig="${esc(ref)}"></canvas>`;

  // ---------- printing ----------
  // Focus: only the latest command and its output are at full strength. Older blocks dim; hover one, or tab into it, to read it again.
  let block = 0;              // counts commands: a command and its output carry the same number
  function dimOld() { block++; for (const el of out.children) { el.classList.add("old"); el.classList.remove("fadein", "peek"); } }
  function print(html, cls) {
    const p = document.createElement(/<(ul|div|dl|h\d)/.test(html) ? "div" : "p");
    p.className = "ln" + (cls ? " " + cls : ""); p.dataset.g = block;
    p.innerHTML = html;
    out.appendChild(p);
    if (html.includes("dotfig")) drawFigures(p);
    follow();
    return p;
  }
  const say = (s, cls) => print(esc(s), cls);
  const peek = (e, on) => { const l = e.target.closest && e.target.closest(".ln.old"); if (l) out.querySelectorAll(`.ln[data-g="${l.dataset.g}"]`).forEach((x) => x.classList.toggle("peek", on)); };
  out.addEventListener("mouseover", (e) => peek(e, true)); out.addEventListener("mouseout", (e) => peek(e, false));
  out.addEventListener("focusin", (e) => peek(e, true)); out.addEventListener("focusout", (e) => peek(e, false));

  // ---------- figures: their code and photos (about 80 KB) are fetched when the first one is shown ----------
  const FIGURE = ["js/figure/photo.js", "js/figure/diagram.js", "js/figure/figure.js", "js/photos.js"];
  function drawFigures(root) {
    NK.load(FIGURE).then(() => root.querySelectorAll("canvas.dotfig:not([data-done])").forEach(drawFigure),
      () => root.querySelectorAll("canvas.dotfig:not([data-done])").forEach((c) => c.remove()));
  }
  function drawFigure(c) {
    const ref = c.dataset.fig, bare = c.dataset.bare, inLog = out.contains(c);      // data-bare="alt text": the photo alone, no caption
    const fig = figureOf(ref);
    c.dataset.done = "1";
    // in the log a figure also has to fit on screen: at most 56% of what shows between the header and the prompt
    const wide = () => Math.min(640, (c.parentElement || out).clientWidth || 360);
    const tall = inLog ? () => 0.56 * (innerHeight - headerSpace() - dock.offsetHeight - 28) : 0;
    if (!fig || !NK.figure.render(c, bare ? { photo: fig.photo, alt: bare } : fig, wide, tall)) c.remove();
    if (inLog) follow();
  }
  function figureOf(ref) {
    // photos of people stay dots on purpose: a person's figure never gets a real photo behind it (`full`)
    if (ref[0] === "@") { const me = NK.data.person[ref.slice(1)]; return me && Object.assign({}, me, { full: null }); }
    const [wid, pid] = ref.split("/"), w = files.worldBy(wid), p = w && w.projects.find((q) => q.id === pid);
    return p && p.figure;
  }

  // ---------- scrolling ----------
  // The page scrolls down so the newest command sits just under the header, showing as much of its output as fits
  // (or simply the bottom, when everything fits).
  let coming = 0;
  function follow() {
    cancelAnimationFrame(coming);
    coming = requestAnimationFrame(() => {
      if (!T.lastCmd || !T.lastCmd.isConnected) return;       // nothing was run yet: don't move
      const max = document.documentElement.scrollHeight - innerHeight;
      const top = Math.max(0, Math.min(T.lastCmd.getBoundingClientRect().top + scrollY - headerSpace(), max));
      // already there: still say so, or a smooth scroll that is on its way elsewhere (clear, back to top) carries the page off
      window.scrollTo({ top, behavior: reduced || Math.abs(top - scrollY) <= 2 ? "auto" : "smooth" });
    });
  }
  function stopFollowing() { cancelAnimationFrame(coming); T.lastCmd = null; }
  const toTop = () => window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  // a resized window: if the newest output has a figure, bring it back into view (it has just resized itself)
  window.addEventListener("resize", () => { if (T.lastCmd && out.querySelector(`[data-g="${block}"] .dotfig`)) requestAnimationFrame(follow); });

  NK.termParts.state = T;
  NK.termParts.output = { out, dock, phone, files, button, filler, link, prompt, figure, dimOld, print, say, drawFigures, follow, stopFollowing, toTop };
})();
