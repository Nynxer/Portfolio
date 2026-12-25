/* SITE, route — getting about: the address (what is on screen shows after the #, and a link opens what it names) and the keyboard.
   #/automation  #/ai-robotics/pluto  #/whoami  #/simple  #/blog/pluto  #/sling-wild
   A hash the site writes by itself is marked in history.state, so a later reload or "back" can drop it. One the visitor came with
   (typed, clicked, pasted) stays unmarked, also while opening it rewrites it.
   Keyboard first, mouse optional: any key skips the intro, a letter starts typing in the prompt, / focuses it, arrows walk between
   the worlds, esc goes back. While a full-screen view is open the keys are its own.
   Uses the terminal, sky. Offers NK.route: set(hash), sync(), follow(), and views (main.js puts simple, blog and sling there). */
window.NK = window.NK || {};

NK.route = (function () {
  "use strict";
  const { term, sky } = NK;
  // Full-screen views: { is(hash), open(hash), isOpen(), close(), onKey(e, typing), stays }. `stays`: a link can't take you out of it.
  const views = [];
  let locked = false, following = false;

  function set(h) {
    locked = true;
    const url = h ? "#/" + h : location.pathname + location.search;
    const state = !h ? null : location.hash === url ? history.state : following ? null : { nk: 1 };
    try { history.replaceState(state, "", url); } catch (_) {}
    setTimeout(() => (locked = false), 0);
  }
  // after a command or closing a view, the address says what is on screen: the world we are in, or nothing
  function sync() {
    if (following || views.some((v) => v.isOpen())) return;
    set(term.cwd.length === 2 ? term.cwd[1] : "");
  }

  // Links only navigate: a view, a world, a project, or one of a few read-only pages. The hash is never run as a command, so a
  // crafted link can't print text in my name, clear the screen or open the mail app.
  const PAGES = ["whoami", "about", "contact", "experience", "skills", "help", "tree"];
  function read() {
    try { return decodeURIComponent(location.hash.replace(/^#\/?/, "")); } catch (_) { return ""; }   // a stray "%" in a link
  }
  function openLink() {
    const h = read(), view = views.find((v) => v.is(h));
    if (locked || !h || sky.mode !== "idle" || views.some((v) => v.stays && v.isOpen())) return false;                    // not in the middle of the game, the intro or the easter egg
    views.forEach((v) => { if (v !== view && v.isOpen()) v.close(); });
    if (view) { view.open(h); return true; }
    const parts = h.split("/"), safe = parts.length <= 2 && parts.every((x) => /^[\w.& -]{1,40}$/.test(x));
    const r = safe ? term.find(parts.length === 2 ? `~/universe/${parts[0]}/${parts[1]}` : parts[0]) : null;
    if (r && r.kind === "project") { term.run(`cd ~/universe/${r.world.id} && cat ${r.project.id}`); set(r.world.id + "/" + r.project.id); return true; }
    if (r && r.kind === "world") { term.run(`cd ${r.world.id} && ls`); return true; }
    if (parts.length === 1 && PAGES.includes(h)) { term.run(h); return true; }
    set("");                                                                  // unknown link: just the home page
    return false;
  }
  function follow() {
    following = true;
    try { return openLink(); } finally { following = false; }
  }
  window.addEventListener("hashchange", follow);

  // ---------- keyboard ----------
  const isField = (el) => el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable);
  const MODIFIERS = ["Shift", "Control", "Alt", "Meta"];

  document.addEventListener("keydown", (e) => {
    if (sky.mode === "intro") {
      if (MODIFIERS.includes(e.key) || e.key === "Tab") return;
      sky.skipIntro();                                     // and the key still counts: typing lands in the prompt
      if (e.key === " ") e.preventDefault();
    }
    const at = document.activeElement, view = views.find((v) => v.isOpen());
    if (view) return view.onKey(e, isField(at));
    if (e.key === "Escape") return back(e, at);
    if (isField(at) || e.ctrlKey || e.metaKey || e.altKey) return;
    if (at && at.classList.contains("planet") && e.key.startsWith("Arrow")) { e.preventDefault(); return nextWorld(at, e.key); }
    if (["/", "`", ":"].includes(e.key)) { e.preventDefault(); return term.focus(); }
    // type-to-start: any printable key goes to the terminal
    if (e.key.length === 1 && e.key !== " " && !(at && at.id === "bob")) term.focus();          // the keypress lands in the input naturally
  });
  // esc: first empty what is typed, then scroll home, then leave the prompt
  function back(e, at) {
    if (isField(at) && at.value) { at.value = ""; at.dispatchEvent(new Event("input")); return; }
    if (term.isOpen()) { e.preventDefault(); term.close(); }
    if (at === term.input) at.blur();
  }
  function nextWorld(at, key) {
    const all = [...document.querySelectorAll(".planet")], by = key === "ArrowRight" || key === "ArrowDown" ? 1 : -1;
    all[(all.indexOf(at) + by + all.length) % all.length].focus();
  }
  // the intro is skipped by pointer too
  document.addEventListener("pointerdown", () => { if (sky.mode === "intro") sky.skipIntro(); }, true);

  return { set, sync, follow, views };
})();
