/* ==========================================================================
   MAIN — wires sky, terminal, game, simple view, keyboard and URL hash.
   Deep links: #/automation  #/ai-robotics/pluto  #/whoami  #simple  #sling
   ========================================================================== */
(function () {
  "use strict";
  const D = NK.data, sky = NK.sky, term = NK.term;
  // Orbit Sling (js/sling-*.js + js/game.js) is fetched the first time it is played; this stands in for it until then.
  const V = (document.currentScript && new URL(document.currentScript.src).search) || "";
  const script = (src) => new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = src + V; s.onload = ok; s.onerror = () => { s.remove(); no(); };
    document.head.appendChild(s);
  });
  let onExit = null, onMode = null, loading = null, starting = false;
  const PARTS = ["js/sling-core.js", "js/sling-wild.js", "js/sling-daily.js", "js/sling-draw.js", "js/game.js"];
  const game = {
    active: () => starting || (!!NK.game && NK.game.active()),
    onKey: (e) => !!NK.game && NK.game.onKey(e),
    onExit: (f) => (onExit = f),
    onMode: (f) => (onMode = f),
    start(how, opts) {
      // not before the look's own files are in, so the board never shows in another look first
      if (NK.game) return NK.theme.settled(() => NK.game.start(how, opts));
      if (starting) return;
      starting = true;
      loading = loading || PARTS.reduce((p, src) => p.then(() => script(src)), Promise.resolve()).then(() => { NK.game.onExit(onExit); NK.game.onMode(onMode); });
      loading.then(() => NK.theme.settled(() => { starting = false; NK.game.start(how, opts); }),
        () => { starting = false; loading = null; setHash(""); term.setStatus("the game didn't load, try again"); });
    }
  };
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const note = $("#bio");
  // about-line markup (see data.js): **bold**, {{accent}}, [words](command)
  const bioText = (l) => esc(l)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\{\{(.+?)\}\}/g, '<span class="spice">$1</span>')
    .replace(/\^\[(.+?)\]\((.+?)\)/g, '<abbr title="$2">$1</abbr>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<button type="button" class="run quiet" data-run="$2">$1</button>');
  const bioLines = (arr, cls) => arr.map((l, i) => `<span class="bio-l ${cls}${i ? " d1" : ""}">${bioText(l)}</span>`).join("");
  const openLine = D.person.aboutOpen ? bioText(D.person.aboutOpen) : "";
  note.innerHTML = `<span class="bio-in">${bioLines(D.person.about, "bio-long") + bioLines(D.person.aboutShort || D.person.about, "bio-short")}${openLine ? `<span class="bio-l bio-open d2">${openLine}</span>` : ""}</span>`;
  term.setRest(openLine);                 // wide screens: the same line rests in the status slot under the prompt
  note.addEventListener("click", (e) => { const b = e.target.closest("[data-run]"); if (b) { term.type(b.dataset.run); term.focusSoft(); } });
  $("#skip-hint").textContent = matchMedia("(pointer:coarse)").matches ? "tap to skip" : "press any key to skip";
  $("#nav-resume").href = D.links.resume.url;
  $("#hello-sr").textContent = `${D.person.intro.join(" ")}, ${D.person.sparkLine}:`;
  document.getElementById("hello").setAttribute("aria-label", $("#hello-sr").textContent);

  // ---------- motion ----------
  const btnMotion = $("#btn-motion");
  function setMotion(on) {
    sky.setMotion(on);
    btnMotion.setAttribute("aria-pressed", String(!on));
    btnMotion.classList.toggle("paused", !on);
    btnMotion.querySelector(".lbl").textContent = on ? "Pause motion" : "Play motion";
    btnMotion.title = on ? "Pause motion" : "Resume motion";
    store.set("nk.motion", on ? "1" : "0");
  }
  btnMotion.addEventListener("click", () => setMotion(!sky.motion));
  const savedMotion = store.get("nk.motion");
  setMotion(savedMotion ? savedMotion === "1" : !reduced);

  // ---------- simple view ----------
  const simple = $("#simple");
  let simpleOpener = null;
  // While a full-screen layer (simple view, blog) is open, the page behind it is inert: Tab and screen readers stay in the layer.
  const behind = [$(".skip"), $(".top"), $("#universe"), $("#session")];
  const setBehind = (on) => behind.forEach((el) => { if (el) el.inert = on; });
  // Simple view: what a recruiter with 30 seconds needs first. Featured projects (and their order) come from `featured` in data.js.
  function renderSimple() {
    const P = D.person, L = D.links;
    const ext = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
    const plinks = (p) => [p.paper && ext(p.paper, "paper ↗"), p.repo && ext(p.repo, "repo ↗"), p.demo && ext(p.demo, "demo ↗")].filter(Boolean).join(" ");
    const all = D.worlds.flatMap((w) => w.projects.map((p) => ({ p, w })));
    const top = all.filter((x) => x.p.featured).sort((a, b) => a.p.featured - b.p.featured);
    const rest = all.filter((x) => !x.p.featured);
    const first = (s) => (s.match(/^[\s\S]*?\.(?=\s|$)/) || [s])[0];
    const row = (title, meta) => `<div class="s-row"><h3>${esc(title)}</h3><span class="s-meta">${esc(meta)}</span></div>`;
    simple.innerHTML = `<div class="simple-in">
      <div class="simple-top"><button type="button" class="pill ghost" id="simple-back">← <span>Back to universe</span></button><button type="button" class="pill ghost" id="simple-print">Print</button></div>
      <header class="s-head">
        <div>
          <h1>${esc(P.name)}</h1>
          <p class="s-line"><span class="s-wide">${esc(P.about[0].replace(/\*\*/g, ""))}</span><span class="s-narrow">${bioText(P.about[0].replace(/\*\*/g, "").replace("AI & Engineering Systems", "^[AIES](AI & Engineering Systems)"))}</span></p>
          ${P.aboutOpen ? `<p class="s-line">${bioText(P.aboutOpen.replace(/^\[(.+)\]\([^)]*\)$/, "$1"))}</p>` : ""}
          <div class="links">${["email", "github", "linkedin", "resume"].map((k) => `<a href="${esc(L[k].url)}"${k === "email" ? "" : ' target="_blank" rel="noopener"'}>${esc(k === "email" ? L[k].label : { github: "GitHub", linkedin: "LinkedIn", resume: "Résumé ↗" }[k])}</a>`).join("")}</div>
        </div>
        ${P.figure ? `<div class="s-me"><canvas class="dotfig" role="img" data-fig="@figure" data-bare="${esc(P.name)}, as a dot-matrix photo"></canvas></div>` : ""}
      </header>
      <ul class="o-hl s-hl">${P.highlights.slice(0, 3).map(([a, b]) => `<li><b>${esc(a)}</b> · ${esc(b)}</li>`).join("")}</ul>
      <h2>Selected work</h2>
      <ul>${top.map(({ p, w }) => `<li class="p s-top"><h3>${esc(p.title)} ${plinks(p)}</h3><p>${esc(p.summary)}</p>${p.figure ? `<div class="s-fig"><canvas class="dotfig" role="img" data-fig="${esc(w.id + "/" + p.id)}"></canvas></div>` : ""}<p class="g">${p.tags.map(esc).join(" · ")}</p></li>`).join("")}</ul>
      <h2>Experience</h2>
      <ul>${D.experience.map((e) => `<li class="p">${row(`${e.role} · ${e.org}`, `${NK.when(e.when)} · ${e.where}`)}<p>${esc(e.what)}</p></li>`).join("")}</ul>
      <h2>More projects</h2>
      <ul>${rest.map(({ p }) => `<li class="s-more"><h3>${esc(p.title)} ${plinks(p)}</h3><p>${esc(p.short || first(p.summary))}</p></li>`).join("")}</ul>
      <h2>Education</h2>
      <ul>${D.education.map((e) => `<li class="p">${row(e.what, NK.when(e.when))}<p>${esc(e.org)}</p></li>`).join("")}</ul>
      <h2>Skills</h2>
      <p>${D.skills.map(esc).join(" · ")}</p>
      ${P.languages ? `<h2>Languages</h2>
      <p>${esc(P.languages)}</p>` : ""}
      ${NK.blogOn ? `<h2>Writing</h2>
      <ul>${(NK.posts || []).map((p) => `<li class="p"><h3><a href="#/blog/${esc(p.slug)}">${esc(p.title)}</a></h3><p>${esc(p.summary)}</p></li>`).join("")}</ul>` : ""}
      <p class="dim" style="margin-top:56px;font-size:12px">Prefer typing? Press <span class="kbd">esc</span> and use the terminal.</p>
    </div>`;
    // no word left alone on a last line: tie the last two together
    simple.querySelectorAll("p, li, h3").forEach((el) => {
      const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
      while (walk.nextNode()) nodes.push(walk.currentNode);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const t = nodes[i].textContent.replace(/\s+$/, ""), at = t.lastIndexOf(" ");
        if (at > 0) { nodes[i].textContent = t.slice(0, at) + "\u00a0" + nodes[i].textContent.slice(at + 1); break; }
      }
    });
    $("#simple-back").addEventListener("click", () => showSimple(false));
    $("#simple-print").addEventListener("click", () => window.print());   // a listener, not onclick="": the CSP blocks inline handlers
  }
  function showSimple(on) {
    if (on) {
      if (!simple.innerHTML) renderSimple();
      simpleOpener = document.activeElement;
      simple.hidden = false; body.style.overflow = "hidden"; setBehind(true);
      sky.setMotion(false);
      simple.scrollTop = 0; simple.focus();
      term.drawFigs(simple);                       // once it is visible, so the figures can measure their column
      setHash("simple");
    } else {
      if (simple.hidden) return;
      simple.hidden = true; body.style.overflow = ""; setBehind(false);
      sky.setMotion(store.get("nk.motion") !== "0" && !(reduced && !store.get("nk.motion")));
      syncHash();
      (simpleOpener && simpleOpener.focus ? simpleOpener : $("#btn-simple")).focus({ preventScroll: true });
    }
  }
  $("#btn-simple").addEventListener("click", () => showSimple(true));

  // ---------- nav + planets route through the terminal ----------
  if (NK.blogOn) document.querySelectorAll('[data-cmd="blog"]').forEach((b) => (b.hidden = false));
  document.querySelectorAll("[data-cmd]").forEach((b) => b.addEventListener("click", () => { term.type(b.dataset.cmd); term.focusSoft(); }));
  let planetOpener = null, openT = 0;
  // Click a world: it bursts into embers first, then the terminal opens on a clean screen.
  sky.on("open", (w) => {
    planetOpener = document.activeElement;
    sky.ignite(D.worlds.indexOf(w));
    // desktop: the panel opens beside the worlds, so the burst stays in view; phones: let it play first
    clearTimeout(openT);
    const wait = matchMedia("(max-width:760px)").matches ? 700 : 260;
    openT = setTimeout(() => { term.type(`cd ~/universe/${w.id} && ls`); term.focusSoft(); }, wait);
  });
  sky.on("hover", (w) => {
    const n = w ? w.projects.length : 0;   // the project count lives here now, not inside the world at rest
    term.setStatus(w ? `<b>${esc(w.name)}</b>${n} project${n === 1 ? "" : "s"} <span class="dim"> · </span>${esc(w.tagline)} <span class="dim"> · </span><span class="k">cd ${esc(w.id)}</span>` : "");
    const i = term.input;
    i.placeholder = w ? `cd ${w.id}` : defaultPH();
  });
  // the one hint at rest: it replaces the two "#" lines that used to sit above the prompt
  const homePH = () => (!matchMedia("(pointer:coarse)").matches ? "click a world, or type tour" : innerWidth < 360 ? "tap a world, or type" : "tap a world, or type help");
  // inside a world: the first project and the way back; a narrow prompt keeps the longest version that fits
  const measurer = document.createElement("canvas").getContext("2d");
  function defaultPH() {
    const cwd = term.cwd, w = cwd.length === 2 && D.worlds.find((x) => x.id === cwd[1]);
    if (!w) return homePH();
    const first = w.projects[0].id, tries = [`cat ${first}, or cd ..`, `cat ${first}`, "or cd .."];
    const cs = getComputedStyle(term.input), room = term.input.clientWidth - 14;   // 12px text-indent + a little air
    measurer.font = `${cs.fontSize} ${cs.fontFamily}`;
    return tries.find((s) => measurer.measureText(s).width <= room) || "cd ..";
  }
  const setPH = () => (term.input.placeholder = defaultPH());
  setPH();
  window.addEventListener("resize", setPH);

  // pendulum feedback + the hidden game
  sky.on("grab", (on) => term.setStatus(on ? "the pendulum · give it a shake…" : ""));
  sky.on("charge", (c) => term.setStatus(`<b>${"▮".repeat(Math.round(c * 6))}${"▯".repeat(6 - Math.round(c * 6))}</b> keep shaking…`));
  sky.on("snap", () => { term.setStatus(""); term.close(); game.start("pendulum"); setHash("sling"); });
  game.onExit((why, s) => {
    setHash("");
    if (why === "won") { term.run(`echo "orbit sling: all beacons lit in ${s.shots} shots"`, { history: false }); }
    if (why === "next") { startGame("daily"); return; }                        // from the end of the ordinary game
    term.setStatus(why === "won" || s.solved ? "" : `<b>tip</b> — next time just type sling${s.daily ? " daily" : ""}`);
    setTimeout(() => term.setStatus(""), 5000);
    $("#bob").focus({ preventScroll: true });
  });

  term.on("simple", showSimple);
  term.on("ask", setPH);
  // Zen mode: while the terminal is open the universe dims and holds still
  const storedMotion = () => (store.get("nk.motion") ? store.get("nk.motion") === "1" : !reduced);
  term.on("zen", (on) => sky.setMotion(on ? false : storedMotion()));
  term.on("motion", setMotion);
  term.on("replay", replay);
  // blog (Obsidian-style vault)
  const blog = NK.blog;
  const openBlog = (target) => { blog.open(target); setBehind(true); sky.setMotion(false); };
  term.on("blog", (slug) => { term.close(); openBlog(slug); });
  blog.onRoute((r) => setHash(r));
  blog.onClose(() => { setBehind(false); setTimeout(syncHash, 0); sky.setMotion(store.get("nk.motion") !== "0" && !(reduced && !store.get("nk.motion"))); });
  // "classic", "wild" or "daily" go straight in; anything else opens the chooser
  const slingHash = (mode) => (mode ? "sling-" + mode : "sling");
  function startGame(how) {
    const mode = ["classic", "wild", "daily"].includes(how) ? how : null;
    game.start(mode ? "terminal" : how, { mode });
    setHash(slingHash(mode));
  }
  game.onMode((mode) => setHash(slingHash(mode)));
  term.on("game", startGame);
  term.on("cwd", (cwd, w) => { setPH(); setHash(w ? w.id : ""); });
  term.on("close", () => { syncHash(); if (planetOpener && document.body.contains(planetOpener) && planetOpener.classList.contains("planet")) { planetOpener.focus({ preventScroll: true }); } planetOpener = null; });
  // The button and the `replay` command: the old output fades, the log empties, and the intro starts at the top of the page.
  let replayT = 0;
  function replay(style) {
    const log = $("#term-out"), busy = game.active() || !simple.hidden;
    const go = () => {
      log.style.transition = log.style.opacity = "";
      if (!busy) { term.wipe(); planetOpener = null; }
      body.classList.remove("arriving", "arrived");
      setHash(""); note.classList.remove("on"); sky.startIntro(style);
      if (reduced) sky.skipIntro();                        // the finished home page, no show
    };
    clearTimeout(replayT); clearTimeout(openT);
    if (busy || reduced || !log.childElementCount) return go();
    log.style.transition = "opacity .15s"; log.style.opacity = "0";
    replayT = setTimeout(go, 150);
  }
  $("#btn-replay").addEventListener("click", () => replay());

  // ---------- keyboard: keyboard-first, mouse optional ----------
  const typingTarget = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
  document.addEventListener("keydown", (e) => {
    if (sky.mode === "intro") {
      if (["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      sky.skipIntro();                                     // and the key still counts: typing lands in the prompt
      if (e.key === " ") e.preventDefault();
    }
    const a = document.activeElement;
    if (game.active()) { if (game.onKey(e)) e.preventDefault(); return; }
    if (!simple.hidden) { if (e.key === "Escape") { e.preventDefault(); showSimple(false); } return; }
    if (blog.isOpen()) { if (e.key === "Escape" && !typingTarget(a)) { e.preventDefault(); blog.close(); } else if (e.key === "Escape") a.blur(); return; }

    if (e.key === "Escape") {
      if (typingTarget(a) && a.value) { a.value = ""; a.dispatchEvent(new Event("input")); return; }
      if (term.isOpen()) { e.preventDefault(); term.close(); if (a === term.input && !planetOpener) a.blur(); return; }
      if (a === term.input) a.blur();
      return;
    }
    if (typingTarget(a) || e.ctrlKey || e.metaKey || e.altKey) return;

    // planets: arrow keys move between worlds
    if (a && a.classList.contains("planet") && e.key.startsWith("Arrow")) {
      const ps = [...document.querySelectorAll(".planet")], i = ps.indexOf(a);
      const d = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : -1;
      ps[(i + d + ps.length) % ps.length].focus(); e.preventDefault(); return;
    }
    if (e.key === "/" || e.key === "`" || e.key === ":") { e.preventDefault(); term.focus(); return; }
    // type-to-start: any printable key goes to the terminal
    if (e.key.length === 1 && e.key !== " " && !(a && a.id === "bob")) {
      term.focus();          // the keypress lands in the input naturally
    }
  });

  // intro skip by pointer too
  document.addEventListener("pointerdown", () => { if (sky.mode === "intro") sky.skipIntro(); }, true);
  // CLI scrolling. Desktop: the universe is a fixed backdrop, so once the hero scrolls away the pendulum is
  // put away (it hangs from the colon) and re-hangs at the top. Phones: the universe scrolls with the page.
  const phone = matchMedia("(max-width:760px), (max-aspect-ratio:10/11)");
  let wasScrolled = false;
  const onScroll = () => {
    if (!phone.matches && !game.active()) { sky.measure(); sky.kick(); }      // desktop: the universe is fixed, the colon scrolls; keep its thread attached
    const s = scrollY > 12;
    if (s === wasScrolled) return;
    wasScrolled = s; body.classList.toggle("scrolled", s);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  // the prompt gets its fade only while it is pinned to the bottom over older output
  const dock = $(".term-dock");
  if ("IntersectionObserver" in window) new IntersectionObserver(([e]) => dock.classList.toggle("stuck", !e.isIntersecting)).observe($("#term-end"));

  // ---------- URL hash (deep links; works from file:// too) ----------
  // A hash the site writes by itself is marked in history.state, so a later reload or "back" can drop it. One the visitor
  // came with (typed, clicked, pasted) stays unmarked, also while opening it rewrites it.
  let hashLock = false, routing = false;
  function setHash(h) {
    hashLock = true;
    const url = h ? "#/" + h : location.pathname + location.search;
    const state = !h ? null : location.hash === url ? history.state : routing ? null : { nk: 1 };
    try { history.replaceState(state, "", url); } catch (_) {}
    setTimeout(() => (hashLock = false), 0);
  }
  // Deep links only navigate: the simple view, the game, the blog, a world, a project, or one of a few read-only pages.
  // The hash is never run as a command, so a crafted link can't print text in my name, clear the screen or open the mail app.
  const LINKABLE = ["whoami", "about", "contact", "experience", "skills", "help", "tree"];
  function route() {
    routing = true;
    try { return follow(); } finally { routing = false; }
  }
  // after a command or closing a view, the address says what is on screen: the world we are in, or nothing
  function syncHash() {
    if (routing || game.active() || !simple.hidden || blog.isOpen()) return;
    const c = term.cwd;
    setHash(c.length === 2 ? c[1] : "");
  }
  term.on("ran", syncHash);
  function follow() {
    if (hashLock) return false;
    let h = "";
    try { h = decodeURIComponent(location.hash.replace(/^#\/?/, "")); } catch (_) { return false; }   // a stray "%" in a link
    if (!h) return false;
    if (game.active() || sky.mode !== "idle") return false;                  // not in the middle of the game, the intro or the easter egg
    if (h === "simple") { showSimple(true); return true; }
    if (!simple.hidden) showSimple(false);
    if ((h === "blog" || h.startsWith("blog/")) && !NK.blogOn) { setHash(""); return false; }
    if (h === "blog" || h.startsWith("blog/")) {
      const rest = h.slice(5);
      openBlog(rest.startsWith("tag/") ? { tag: rest.slice(4) } : rest || null);
      return true;
    }
    if (blog.isOpen()) blog.close();
    const sling = /^sling(?:-(classic|wild|daily))?$/.exec(h);
    if (sling) { game.start("terminal", { mode: sling[1] || null }); return true; }
    const parts = h.split("/");
    const r = parts.length <= 2 && parts.every((x) => /^[\w.& -]{1,40}$/.test(x)) ? term.resolveLoose(parts.length === 2 ? `~/universe/${parts[0]}/${parts[1]}` : parts[0]) : null;
    if (r && r.kind === "project") { term.run(`cd ~/universe/${r.world.id} && cat ${r.project.id}`); setHash(r.world.id + "/" + r.project.id); return true; }
    if (r && r.kind === "world") { term.run(`cd ${r.world.id} && ls`); return true; }
    if (parts.length === 1 && LINKABLE.includes(parts[0])) { term.run(parts[0]); return true; }
    setHash("");                                                              // unknown link: just the home page
    return false;
  }
  window.addEventListener("hashchange", route);

  // ---------- coming back ----------
  // A visit starts at a clean home. Links still open what they name.
  try { history.scrollRestoration = "manual"; } catch (_) {}
  // one soft fade for text and worlds together, once the saved look has its files
  function arrive() {
    if (reduced) return;
    body.classList.add("arriving");
    NK.theme.settled(() => requestAnimationFrame(() => body.classList.replace("arriving", "arrived")));
    setTimeout(() => body.classList.remove("arriving", "arrived"), 2200);
  }
  function goHome() {
    if (term.input.value || game.active() || !simple.hidden || blog.isOpen() || sky.mode !== "idle") return;
    body.classList.remove("arrived");
    term.reset(); sky.settle(); setHash("");
    arrive();
  }
  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt >= 30 * 60000) { hiddenAt = 0; goHome(); }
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

  // ---------- boot ----------
  sky.init();
  sky.on("ready", () => {
    note.classList.add("on");
    if (!route() && matchMedia("(pointer:fine) and (min-width:761px)").matches && !document.activeElement.matches("button,a")) term.focus();
  });
  const how = (performance.getEntriesByType("navigation")[0] || {}).type;
  if ((how === "reload" || how === "back_forward") && history.state && history.state.nk) {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (_) {}
  }
  term.input.value = "";
  const seen = store.get("nk.seen");
  if (reduced || seen || location.hash) {                 // no typing: everything where it belongs, faded in as one
    arrive(); sky.startIntro(); sky.skipIntro();
  } else sky.startIntro();
  if (!location.hash) { scrollTo(0, 0); window.addEventListener("load", () => { if (!location.hash && !term.isOpen()) scrollTo(0, 0); }, { once: true }); }
})();
