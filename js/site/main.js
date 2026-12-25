/* SITE, main — ties the parts together: motion, the full-screen views, what the sky and the terminal tell each other, replay,
   coming back, offline, and the start of a visit. The parts don't know each other; what happens between two of them is here.
   Uses everything. Offers nothing. */
(function () {
  "use strict";
  const { $, reduced, store, firstSign } = NK.page, { esc } = NK.text;
  const D = NK.data, { sky, term, hero, route } = NK, body = document.body;

  // ---------- motion: the visitor's choice is kept; without one, the system's "less motion" decides ----------
  const btnMotion = $("#btn-motion");
  const wantsMotion = () => (store.get("nk.motion") ? store.get("nk.motion") === "1" : !reduced);
  function setMotion(on) {
    sky.setMotion(on);
    btnMotion.setAttribute("aria-pressed", String(!on));
    btnMotion.classList.toggle("paused", !on);
    btnMotion.querySelector(".lbl").textContent = on ? "Pause motion" : "Play motion";
    btnMotion.title = on ? "Pause motion" : "Resume motion";
    store.set("nk.motion", on ? "1" : "0");
  }
  btnMotion.addEventListener("click", () => setMotion(!sky.motion));
  term.on("motion", setMotion);
  setMotion(wantsMotion());

  // ---------- full-screen views: simple view, blog, game ----------
  // While one covers the page, what is behind it is still and inert: Tab and screen readers stay in the view.
  const behind = [$(".skip"), $(".top"), $("#universe"), $("#session")];
  function cover(on) {
    behind.forEach((el) => { if (el) el.inert = on; });
    sky.setMotion(on ? false : wantsMotion());
  }

  const fetchSimple = () => NK.load(["css/simple.css", "js/site/simple.js"]);
  firstSign(() => fetchSimple().catch(() => {}));
  const openSimple = () => fetchSimple().then(() => {
    NK.simple.onToggle((on) => { cover(on); if (on) route.set("simple"); else route.sync(); });
    NK.simple.show(true);
  }, () => term.setStatus("the simple view didn't load, try again"));
  $("#btn-simple").addEventListener("click", openSimple);
  term.on("simple", openSimple);
  route.views.push({
    is: (h) => h === "simple", open: openSimple, isOpen: () => !!NK.simple && NK.simple.isOpen(), close: () => NK.simple.show(false),
    onKey(e) { if (e.key === "Escape") { e.preventDefault(); NK.simple.show(false); } }
  });

  // The blog (Obsidian-style vault): its files are asked for only while it is on (`blog` in js/data.js).
  if (NK.blogOn) {
    const ready = NK.load(["css/blog.css", "js/posts.js", "js/blog/markdown.js", "js/blog/blog.js"]).then(() => {
      NK.blog.onRoute(route.set);
      NK.blog.onClose(() => { cover(false); setTimeout(route.sync, 0); });
      return NK.blog;
    });
    const open = (target) => ready.then((blog) => { blog.open(target); cover(true); }, () => term.setStatus("the blog didn't load, try again"));
    const isOpen = () => !!NK.blog && NK.blog.isOpen();
    document.querySelectorAll('[data-cmd="blog"]').forEach((b) => (b.hidden = false));
    term.on("blog", (slug) => { term.close(); open(slug); });
    route.views.push({
      is: (h) => h === "blog" || h.startsWith("blog/"), isOpen, close: () => NK.blog.close(),
      open(h) { const rest = h.slice(5); open(rest.startsWith("tag/") ? { tag: rest.slice(4) } : rest || null); },
      onKey(e, typing) { if (e.key !== "Escape") return; if (typing) document.activeElement.blur(); else { e.preventDefault(); NK.blog.close(); } }
    });
  }

  // ---------- the game: Orbit Sling, fetched the first time it is played; `game` stands in for it until then ----------
  const PARTS = ["css/game.css", ...["core", "wild", "days", "daily", "draw", "saves", "board", "hud", "chooser", "result", "levels", "flight", "input", "game"].map((n) => `js/game/${n}.js`)];
  const MODES = ["classic", "wild", "daily"];                               // these go straight in; anything else opens the chooser
  const slingHash = (mode) => (mode ? "sling-" + mode : "sling");
  let starting = false;
  const game = {
    active: () => starting || (!!NK.game && NK.game.active()),
    start(how, opts) {
      if (starting) return;
      starting = true;
      NK.load(PARTS).then(() => {
        NK.game.onExit(gameOver); NK.game.onMode((mode) => route.set(slingHash(mode)));
        // not before the look's own files are in, so the board never shows in another look first
        NK.theme.settled(() => { starting = false; NK.game.start(how, opts); });
      }, () => { starting = false; route.set(""); term.setStatus("the game didn't load, try again"); });
    }
  };
  function startGame(how) {
    const mode = MODES.includes(how) ? how : null;
    game.start(mode ? "terminal" : how, { mode });
    route.set(slingHash(mode));
  }
  function gameOver(why, s) {
    route.set("");
    if (why === "won") { term.run(`echo "orbit sling: all beacons lit in ${s.shots} shots"`, { history: false }); }
    if (why === "next") { startGame("daily"); return; }                        // from the end of the ordinary game
    term.setStatus(why === "won" || s.solved ? "" : `<b>tip</b> — next time just type sling${s.daily ? " daily" : ""}`);
    setTimeout(() => term.setStatus(""), 5000);
    $("#bob").focus({ preventScroll: true });
  }
  term.on("game", startGame);
  route.views.push({
    is: (h) => /^sling(-(classic|wild|daily))?$/.test(h), isOpen: game.active, close() {}, stays: true,
    open: (h) => game.start("terminal", { mode: h.split("-")[1] || null }),
    onKey(e) { if (NK.game && NK.game.onKey(e)) e.preventDefault(); }
  });

  // ---------- buttons and worlds run commands ----------
  document.querySelectorAll("[data-cmd]").forEach((b) => b.addEventListener("click", () => { term.type(b.dataset.cmd); term.focusSoft(); }));
  // Click a world: it bursts into embers first, then the terminal opens on a clean screen.
  let clicked = null, opening = 0;                        // the world's button, which gets the focus back
  sky.on("open", (w) => {
    clicked = document.activeElement;
    sky.ignite(D.worlds.indexOf(w));
    // desktop: the panel opens beside the worlds, so the burst stays in view; phones: let it play first
    clearTimeout(opening);
    const wait = matchMedia("(max-width:760px)").matches ? 700 : 260;
    opening = setTimeout(() => { term.type(`cd ~/universe/${w.id} && ls`); term.focusSoft(); }, wait);
  });
  term.on("close", () => {
    route.sync();
    if (clicked && body.contains(clicked) && clicked.classList.contains("planet")) clicked.focus({ preventScroll: true });
    clicked = null;
  });
  sky.on("hover", (w) => {
    const n = w ? w.projects.length : 0;   // the project count lives here now, not inside the world at rest
    term.setStatus(w ? `<b>${esc(w.name)}</b>${n} project${n === 1 ? "" : "s"} <span class="dim"> · </span>${esc(w.tagline)} <span class="dim"> · </span><span class="k">cd ${esc(w.id)}</span>` : "");
    hero.hint(w);
  });
  term.on("ask", () => hero.hint());
  term.on("cwd", (cwd, w) => { hero.hint(); route.set(w ? w.id : ""); });
  term.on("ran", route.sync);

  // ---------- the pendulum: shake it, and the string snaps into the game ----------
  sky.on("grab", (on) => term.setStatus(on ? "the pendulum · give it a shake…" : ""));
  sky.on("charge", (c) => term.setStatus(`<b>${"▮".repeat(Math.round(c * 6))}${"▯".repeat(6 - Math.round(c * 6))}</b> keep shaking…`));
  sky.on("snap", () => { term.setStatus(""); term.close(); startGame("pendulum"); });

  // ---------- replay: the old output fades, the log empties, and the intro starts at the top of the page ----------
  let fading = 0;
  function replay(style) {
    const log = $("#term-out"), covered = route.views.some((v) => v.isOpen());
    const go = () => {
      log.style.transition = log.style.opacity = "";
      if (!covered) { term.wipe(); clicked = null; }
      body.classList.remove("arriving", "arrived");
      route.set(""); hero.show(false); sky.startIntro(style);
      if (reduced) sky.skipIntro();                        // the finished home page, no show
    };
    clearTimeout(fading); clearTimeout(opening);
    if (covered || reduced || !log.childElementCount) return go();
    log.style.transition = "opacity .15s"; log.style.opacity = "0";
    fading = setTimeout(go, 150);
  }
  $("#btn-replay").addEventListener("click", () => replay());
  term.on("replay", replay);

  // ---------- scrolling ----------
  // Desktop: the universe is a fixed backdrop, so the colon scrolls away from it; keep its thread attached.
  // Phones: the universe scrolls with the page.
  const stacked = matchMedia("(max-width:760px), (max-aspect-ratio:10/11)");
  window.addEventListener("scroll", () => {
    if (!stacked.matches && !game.active()) { sky.measure(); sky.kick(); }
    body.classList.toggle("scrolled", scrollY > 12);
  }, { passive: true });
  // the prompt gets its fade only while it is pinned to the bottom over older output
  const dock = $(".term-dock");
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => dock.classList.toggle("stuck", !e.isIntersecting)).observe($("#term-end"));

  // ---------- coming back: a visit starts at a clean home; links still open what they name ----------
  const AWAY_MS = 30 * 60000;
  try { history.scrollRestoration = "manual"; } catch (_) {}
  // one soft fade for text and worlds together, once the saved look has its files
  function arrive() {
    if (reduced) return;
    body.classList.add("arriving");
    NK.theme.settled(() => requestAnimationFrame(() => body.classList.replace("arriving", "arrived")));
    setTimeout(() => body.classList.remove("arriving", "arrived"), 2200);
  }
  function goHome() {
    if (term.input.value || sky.mode !== "idle" || route.views.some((v) => v.isOpen())) return;
    body.classList.remove("arrived");
    term.reset(); sky.settle(); route.set("");
    arrive();
  }
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= AWAY_MS) { hiddenAt = 0; goHome(); }
  });
  window.addEventListener("pageshow", (e) => { if (e.persisted) goHome(); });

  // ---------- offline ----------
  // sw.js keeps a copy of the site. Secure pages only (https, or localhost while developing), never file://.
  // The path is relative, so the scope is wherever the site lives (/Portfolio/ on GitHub Pages).
  // Not for visitors who ask to save data: the copy would download everything up front.
  const saveData = !!(navigator.connection && navigator.connection.saveData);
  if ("serviceWorker" in navigator && !saveData && (location.protocol === "https:" || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
    const register = () => navigator.serviceWorker.register("sw.js").catch(() => {});
    if (document.readyState === "complete") register(); else window.addEventListener("load", register);
  }

  // ---------- the start of a visit ----------
  sky.init();
  sky.on("ready", () => {
    hero.show(true);
    if (!route.follow() && matchMedia("(pointer:fine) and (min-width:761px)").matches && !document.activeElement.matches("button,a")) term.focus();
  });
  const how = (performance.getEntriesByType("navigation")[0] || {}).type;
  if ((how === "reload" || how === "back_forward") && history.state && history.state.nk) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
  }
  term.input.value = "";
  const short = reduced || store.get("nk.seen") || location.hash;      // no typing: everything where it belongs, faded in as one
  if (short) arrive();
  sky.startIntro();
  if (short) sky.skipIntro();
  if (!location.hash) { scrollTo(0, 0); window.addEventListener("load", () => { if (!location.hash && !term.isOpen()) scrollTo(0, 0); }, { once: true }); }
})();
