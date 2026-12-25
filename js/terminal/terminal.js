/* TERMINAL — the terminal as the rest of the site knows it: the prompt with its keys, tab completion (shown faintly behind what you
   type) and block caret, and the clicks and taps. Every button on the page runs a command through here, so visitors see the command
   it ran. The parts, each using only the ones before it:
     files · output · shell · terminal, and at the visitor's first sign of life commands · grep · tour · egg
   Uses lib/, files, output, shell. Offers NK.term. */
NK.term = (function () {
  "use strict";
  const { esc } = NK.text, { $ } = NK.page;
  const T = NK.termParts.state, worlds = NK.data.worlds;
  const { out, phone, files, prompt, print, drawFigures, follow } = NK.termParts.output;
  const { commands, hooks, run, type, past, step, ask, focus, focusSoft, setStatus, setRest, open, isOpen, close, wipe, reset } = NK.termParts.shell;
  const form = $("#term-form"), input = $("#term-input"), term = $("#term"), cursor = $(".term-cur"), ghost = $("#term-ghost"), askBtn = $("#term-open"), shutBtn = $("#term-shut");
  // ---------- tab completion ----------
  // every way the line could go on
  function candidates(line) {
    const words = line.split(/\s+/);
    if (words.length <= 1) return Object.keys(commands).filter((k) => !commands[k].hidden && !commands[k].alias && k.startsWith(words[0].toLowerCase())).map((k) => k + " ");
    const cur = words[words.length - 1], head = words.slice(0, -1).join(" ") + " ";
    const { options } = commands[words[0].toLowerCase()] || {};
    const pool = typeof options === "function" ? options() : paths(cur, options === "dir");
    return [...new Set(pool)].filter((p) => p.toLowerCase().startsWith(cur.toLowerCase())).map((p) => head + p);
  }
  function paths(cur, dirsOnly) {
    const dir = cur.slice(0, cur.lastIndexOf("/") + 1), base = dir ? files.resolve(dir, T.cwd) : { path: T.cwd };
    const list = base ? files.childrenOf(base.path).map((c) => dir + c.n) : [];
    if (!dir && !T.cwd.length) list.push(...worlds.map((w) => w.id + "/"));       // cd developer from ~
    return dirsOnly ? list.filter((p) => p.endsWith("/")).concat("..", "~") : list;
  }

  function complete() {
    const v = input.value, all = candidates(v);
    if (!all.length) return;
    // what they all start with, then show the options
    let same = all[0];
    for (const s of all) while (!s.toLowerCase().startsWith(same.toLowerCase())) same = same.slice(0, -1);
    if (all.length === 1 || same.length > v.length) { input.value = same; refresh(); return; }
    T.lastCmd = print(`<span class="dim">${all.map((s) => esc(s.split(/\s+/).filter(Boolean).pop())).join("   ")}</span>`);
    open(); follow();
  }

  const ruler = document.createElement("canvas").getContext("2d");
  function placeCursor() {
    if (!cursor) return;
    const cs = getComputedStyle(input);
    ruler.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const w = ruler.measureText("0").width || 8.4, i = input.selectionDirection === "backward" ? input.selectionStart : input.selectionEnd;
    cursor.style.transform = `translateX(${(i * w - input.scrollLeft + 2).toFixed(1)}px)`;      // 2px clear of the last character
  }
  function refresh() {
    placeCursor();
    const v = input.value;
    term.classList.toggle("typing", !!v);
    const next = v && document.activeElement === input ? candidates(v)[0] : "";
    ghost.innerHTML = next && next.toLowerCase().startsWith(v.toLowerCase()) && next !== v ? `<span class="typed">${esc(v)}</span>${esc(next.slice(v.length))}` : "";
  }

  hooks.typed = refresh;
  input.addEventListener("input", refresh);
  input.addEventListener("focus", refresh);
  input.addEventListener("blur", () => { ghost.innerHTML = ""; });
  for (const ev of ["input", "keyup", "click", "focus", "blur", "select"]) input.addEventListener(ev, placeCursor);
  input.addEventListener("keydown", () => requestAnimationFrame(placeCursor));
  document.addEventListener("selectionchange", () => { if (document.activeElement === input) placeCursor(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeCursor);

  const put = (line) => { input.value = line; refresh(); };

  // ---------- the prompt ----------
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value; put("");
    if (phone.matches) { input.blur(); ask(false); }      // the log takes the screen back, the chips return
    if (v.trim()) run(v); else if (!isOpen()) run("help");
  });
  const atEnd = () => ghost.textContent && input.selectionStart === input.value.length;
  function onKey(e) {
    if (e.ctrlKey && e.key === "l") return run("clear", { echo: false }), true;
    if (e.ctrlKey && e.key === "c" && !window.getSelection().toString()) return print(`${prompt()}${esc(input.value)}^C`, "cmd"), put(""), true;
    if ((e.key === "Tab" && input.value) || (e.key === "ArrowRight" && atEnd())) return complete(), true;
    if (e.key === "ArrowUp" && past.length) return put(step(-1)), true;
    if (e.key === "ArrowDown") return put(step(1)), true;
    return false;
  }
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && phone.matches) { e.preventDefault(); e.stopPropagation(); shut(); }
    else if (onKey(e)) e.preventDefault();
  });

  // ---------- phones: the chips and >_ make way for the prompt ----------
  function shut() { put(""); ask(false); input.blur(); askBtn.focus({ preventScroll: true }); }
  input.addEventListener("blur", () => {
    setTimeout(() => { if (!input.value.trim() && !form.contains(document.activeElement)) ask(false); }, 0);   // left empty: back to the chips
  });
  form.querySelectorAll("button").forEach((b) => b.addEventListener("pointerdown", (e) => e.preventDefault()));   // ↵ and × keep the keyboard up
  askBtn.addEventListener("click", focus);
  shutBtn.addEventListener("click", shut);

  // ---------- clicks: data-run and data-type run a command, data-fill starts one ----------
  const runs = (el) => el.addEventListener("click", (e) => { const b = e.target.closest("[data-run]"); if (b) { type(b.dataset.run); focusSoft(); } });
  runs(out); runs($("#term-status"));
  out.addEventListener("click", (e) => { const f = e.target.closest("[data-fill]"); if (f) { input.value = f.dataset.fill; focus(); } });
  $("#chips").addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (b) type(b.dataset.type); });
  $("#term-toggle").addEventListener("click", () => {
    if (isOpen()) return close();
    if (!out.children.length) run("help");
    open(); input.focus({ preventScroll: true });
  });

  return {
    run, type, reset, wipe, open, close, isOpen, focus, focusSoft, input, setStatus, setRest, runs, drawFigures,
    get cwd() { return T.cwd.slice(); }, find: (arg) => files.find(arg, T.cwd), on: (name, f) => (hooks[name] = f)
  };
})();
