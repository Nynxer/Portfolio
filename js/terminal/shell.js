/* TERMINAL, shell — runs what is typed or clicked: the list of commands (`command()` adds one), finding the right one, typing
   a clicked command out, the history, where we are (cwd), the chips and the status line.
   Uses lib/, output. Offers NK.termParts.shell. Others are told of things through `hooks` (set with NK.term.on in js/site/):
   cwd, close, ran, ask, simple, motion, replay, blog, game. */
(function () {
  "use strict";
  const { esc, splitCommands, tokens, nearest } = NK.text, { $, reduced, firstSign } = NK.page;
  const T = NK.termParts.state;
  const { out, dock, phone, files, button, prompt, dimOld, print, follow, stopFollowing, toTop } = NK.termParts.output;
  const term = $("#term"), input = $("#term-input"), status = $("#term-status"), chips = $("#chips"), askBtn = $("#term-open");
  const worlds = NK.data.worlds;
  const hooks = {}, tell = (name, ...a) => hooks[name] && hooks[name](...a);

  // ---------- the commands (js/terminal/commands.js, grep.js, tour.js and egg.js fill the list) ----------
  // command("name other names", "what it does", run(args, last), { usage, hidden, options }): `options()` lists what tab completes
  // after it, or is "path", "dir" (worlds and folders) or "file". `last`: nothing else follows on the same line.
  const commands = Object.create(null);           // no prototype: typing "constructor" must not find Object's own members
  function command(names, desc, run, opts) {
    const [name, ...others] = names.split(" ");
    for (const n of [name, ...others]) commands[n] = Object.assign({ name, desc, run, alias: n !== name }, opts);
  }
  // The commands themselves are fetched at the visitor's first sign of life, so they never hold up the headline. Until they are in,
  // whatever is typed, clicked or linked to waits its turn.
  let ready = false, coming = null;
  function fetchCommands() {
    coming = coming || NK.load(["js/terminal/commands.js", "js/terminal/grep.js", "js/terminal/tour.js", "js/terminal/egg.js"])
      .then(() => { ready = true; tell("typed"); }, (e) => { coming = null; throw e; });
    return coming;
  }
  firstSign(() => fetchCommands().catch(() => {}));

  // Things under way that stop as soon as another command comes (the tour, grep's marks) register here.
  const stops = [];
  const interrupt = () => stops.forEach((stop) => stop());

  // Not a command, but the meaning is clear: for visitors who don't speak shell.
  const MEANINGS = [[/project|work|portfolio/, "ls universe"], [/about|who/, "whoami"], [/contact|hire|reach/, "contact"]];
  function guess(line, cmd) {
    const low = line.toLowerCase(), r = files.find(low, T.cwd) || files.find(cmd, T.cwd);
    if (r && r.kind === "world") return `cd ${r.world.id} && ls`;
    if (r && r.kind === "project") return `cat ${r.project.id}`;
    return (MEANINGS.find(([re]) => re.test(low)) || [])[1];
  }
  const visible = () => Object.keys(commands).filter((k) => !commands[k].hidden);

  // ---------- run ----------
  function run(line, { echo = true, history = true } = {}) {
    line = String(line).trim();
    if (!line) return;
    if (!ready) { fetchCommands().then(() => run(line, { echo, history }), () => print("the commands didn't load, try again", "err")); return; }
    interrupt();
    if (echo) {
      dimOld();
      T.lastCmd = print(`${prompt()}${esc(line)}`, "cmd");
      open();
      if (history) remember(line);
      follow();
    }
    const parts = splitCommands(line);
    parts.forEach((part, n) => {
      const [cmd, ...args] = tokens(part);
      if (!cmd) return;
      const c = commands[cmd.toLowerCase()], meant = !c && guess(part, cmd);
      if (c) c.run(args, n === parts.length - 1);
      else if (meant) run(meant, { echo: false });
      else {
        const near = nearest(cmd, visible());
        print(`<span class="err">command not found: ${esc(cmd)}</span>${near ? ` — did you mean ${button(near)}?` : ""} <span class="dim">type</span> ${button("help")}`);
      }
    });
    tell("typed");
    tell("ran");                       // the address follows what is shown (js/site/route.js)
  }

  // GUI → CLI: the command types itself at the end of the log, then its output fades in.
  // The log persists like a real terminal (`clear` or ctrl+L wipes it); the newest command scrolls to the top.
  let typing = 0;
  function stopTyping() {
    if (!typing) return false;
    clearTimeout(typing); typing = 0;
    return true;
  }
  function type(cmd) {
    interrupt();
    if (stopTyping()) { const c = out.querySelector(".tcur"); if (c) c.remove(); }
    input.value = ""; tell("typed");
    dimOld();
    const line = print(`${prompt()}<span class="typed"></span><span class="tcur" aria-hidden="true"></span>`, "cmd");
    T.lastCmd = line; open();
    remember(cmd);
    const span = line.querySelector(".typed");
    const done = () => {
      typing = 0; span.textContent = cmd;
      const c = line.querySelector(".tcur"); if (c) c.remove();
      const from = out.children.length;
      run(cmd, { echo: false });
      [...out.children].slice(from).forEach((el) => el.classList.add("fadein"));
    };
    if (reduced) return done();
    let i = 0;
    const tick = () => { span.textContent = cmd.slice(0, ++i); typing = i < cmd.length ? setTimeout(tick, 14) : setTimeout(done, 110); };
    typing = setTimeout(tick, 60);
  }

  // ---------- history: for this visit only ----------
  const KEY = "nk.hist", MOST = 60;
  const past = (() => {
    try { localStorage.removeItem(KEY); } catch (_) {}            // it used to be kept for good
    try { const h = JSON.parse(sessionStorage.getItem(KEY) || "[]"); return Array.isArray(h) ? h.filter((x) => typeof x === "string").slice(-MOST) : []; } catch (_) { return []; }
  })();
  let at = past.length;                                           // where ↑ and ↓ are
  function remember(line) {
    if (past[past.length - 1] !== line) past.push(line);
    if (past.length > MOST) past.shift();
    at = past.length;
    try { sessionStorage.setItem(KEY, JSON.stringify(past)); } catch (_) {}
  }
  const step = (by) => { at = Math.max(0, Math.min(past.length, at + by)); return past[at] || ""; };

  // ---------- where we are ----------
  const cwdEl = $("#ps-cwd"), title = $("#term-title");
  const here = () => (T.cwd[1] ? files.worldBy(T.cwd[1]) : null);        // the world we are in
  function setCwd(path) {
    const was = here(); T.cwd = path.slice();
    const w = here();
    if (was && was !== w) NK.sky.regrow(worlds.indexOf(was));
    if (w && w !== was) NK.sky.burst(worlds.indexOf(w));
    // inside a world the middle of the path is wrapped, so a narrow prompt can drop it (~/automation$) and leave room to type
    cwdEl.innerHTML = T.cwd.length === 2 ? `~/<span class="p-mid">${esc(T.cwd[0])}/</span>${esc(T.cwd[1])}` : esc(files.pathOf(T.cwd));
    title.textContent = files.pathOf(T.cwd);
    renderChips();
    tell("cwd", T.cwd, w);
  }
  const nextWorld = (w) => worlds[(worlds.indexOf(w) + 1) % worlds.length];

  // ---------- chips: suggested commands, [command, label, highlighted] ----------
  function chipList() {
    if (T.cwd[0] === "blog") return [["cd ..", "← back"], ...(NK.posts || []).slice(0, 2).map((p) => ["cat " + p.slug, p.slug]), ["blog", "open blog", 1]];
    if (T.cwd.length === 2) { const w = here(); return [["cd ..", "← back"], ...w.projects.slice(0, 2).map((p) => ["cat " + p.id, "cat " + p.id]), ["cd ../" + nextWorld(w).id + " && ls", "next world →"]]; }
    return [["ls universe", "projects", 1], ["tour", "tour"], ["whoami", "about"], ...(NK.blogOn && phone.matches ? [["blog", "blog"]] : []), ["simple", "simple"]];
  }
  function renderChips() {
    chips.innerHTML = chipList().map(([c, l, h]) => `<button type="button" class="chip${h ? " hl" : ""}" data-type="${esc(c)}" title="runs: ${esc(c)}">${esc(l)}</button>`).join("");
  }
  phone.addEventListener("change", renderChips);

  // ---------- the prompt on phones: one row of chips and a >_ button, which swaps the row for the prompt (wide screens ignore it) ----------
  const asking = () => dock.classList.contains("asking");
  function ask(on) {
    if (asking() === on) return;
    dock.classList.toggle("asking", on); askBtn.setAttribute("aria-expanded", String(on));
    if (on) tell("ask");                  // the field has a width now: the placeholder can be measured
  }
  function focus() { ask(true); input.focus({ preventScroll: true }); tell("typed"); }
  // After a click or tap: focus the prompt only where there is a mouse, so phones don't pop the on-screen keyboard.
  const focusSoft = () => { if (matchMedia("(pointer:fine)").matches && (!phone.matches || asking())) input.focus({ preventScroll: true }); };

  // ---------- the status line ----------
  // Idle, the slot holds two things and the CSS shows one: the resting line on the home screen, the keyboard tips once you type or
  // scroll. A real message always shows.
  const TIPS = `<span class="kbd">tab</span> complete <span class="kbd">↑</span> history <span class="kbd">esc</span> back to top`;
  let rest = "";
  function setStatus(html) { status.innerHTML = html || `<span class="st-rest">${rest}</span><span class="st-tips">${TIPS}</span>`; status.classList.toggle("idle", !html); }
  function setRest(html) { rest = html; setStatus(""); }

  // ---------- open, close, start over ----------
  // There is no window to open or close: the log is always part of the page. "open" = the session has output;
  // "close" = scroll back up to ./hello (the log is kept, like scrollback).
  function open() { term.classList.add("open"); }
  const isOpen = () => scrollY > 40;
  function close() {
    if (scrollY > 0) toTop();
    if (T.cwd.length === 2) setCwd([]);
    tell("close");
  }
  // A clean log (the replay): no output, ~, top of the page at once. What you've typed, now or before, stays.
  function wipe() {
    interrupt();
    if (stopTyping()) { input.value = ""; tell("typed"); }        // a command typing itself goes too
    stopFollowing();
    out.innerHTML = "";
    if (T.cwd.length) setCwd([]);
    term.classList.remove("open"); setStatus("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  // A clean home, for someone coming back after a while: the prompt is empty too.
  function reset() {
    wipe();
    input.value = ""; tell("typed"); ask(false); input.blur();
  }

  setStatus("");
  renderChips();
  NK.termParts.shell = {
    hooks, tell, commands, command, stops, run, type, past, step, here, setCwd, nextWorld, ask, focus, focusSoft, setStatus, setRest, open, isOpen, close, wipe, reset
  };
})();
