/* GAME, input — buttons, dragging back to aim, and the keys.
   Uses saves, board, hud, chooser, result, levels, flight. Offers listen(on), onKey(e). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const { DEFAULT_AIM, hud, hudLevels, hudMenu, hudMsg, hudPick, phone, sky } = NK.gameParts.saves;
  const { moving, toVirtualVec } = NK.gameParts.board;
  const { announce, picker, refreshActs, say, setDone, setHud } = NK.gameParts.hud;
  const { menu } = NK.gameParts.chooser;
  const { copy, shareText } = NK.gameParts.result;
  const { begin, loadLevel, next, open, skip } = NK.gameParts.levels;
  const { launch, startHint } = NK.gameParts.flight;

  // ---------- buttons ----------
  function act(g, el) {
    if (g === "copy") copy(shareText(G.saved)).then(() => { el.textContent = "Copied"; announce("Copied."); }, () => (el.textContent = "Copy failed"));
    else if (g === "fun") { setDone(false); say("", 0); if (document.activeElement) document.activeElement.blur(); G.marks = []; begin(); }
    else if (g === "quit") G.stop("quit");
    else if (g === "next") next();
    else if (g === "again") loadLevel(G.idx);
    else if (g === "restart") { G.tally = {}; loadLevel(0); }
    else if (g === "daily") open("daily");
    else if (g === "hint") startHint();
    else if (g === "skip") skip();
    else if (g === "menu") menu();
    else if (g === "pause") togglePause();
  }
  function togglePause() {
    if (!moving() || (G.st !== "aim" && G.st !== "fly")) return;
    G.paused = !G.paused;
    if (G.paused) say("Paused.", 0);
    else if (hudMsg.textContent === "Paused.") say("", 0);
    refreshActs();
  }
  function onClick(e) {
    const b = e.target.closest("button");
    if (!b || !G.on) return;
    if (b.dataset.mode) return open(b.dataset.mode);
    if (b.dataset.g) return act(b.dataset.g, b);
    if (b.dataset.lv != null) { b.blur(); return loadLevel(+b.dataset.lv); }
    if (b === hudPick) {
      const show = hudPick.getAttribute("aria-expanded") !== "true";
      picker(show);
    }
  }

  // ---------- input ----------
  function pDown(e) {
    if (!G.on || G.st !== "aim" || e.target.closest("button, .hud-levels, .hud-msg.card")) return;
    e.preventDefault();
    if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur();
    if (phone.matches && !hudLevels.hidden) picker(false);
    G.drag = { x: e.clientX, y: e.clientY, moved: false };
    document.body.classList.add("aiming");
  }
  function pMove(e) {
    if (!G.drag) return;
    const dx = G.drag.x - e.clientX, dy = G.drag.y - e.clientY; // pull back → shoot forward
    if (Math.hypot(dx, dy) < 8) return;
    G.drag.moved = true;
    const [vx, vy] = toVirtualVec(dx, dy);
    G.angle = Math.atan2(vy, vx);
    G.power = Math.max(0.05, Math.min(1, Math.hypot(dx, dy) / Math.max(120, Math.min(sky.size.W, sky.size.H) * 0.32)));
    sky.kick();
  }
  function pCancel() { G.drag = null; document.body.classList.remove("aiming"); }      // the browser took the touch (a system gesture): drop the aim, don't launch
  function pUp() {
    if (!G.drag) return;
    document.body.classList.remove("aiming");
    const moved = G.drag.moved; G.drag = null;
    if (moved) launch();
  }

  function onKey(e) {
    if (!G.on) return false;
    const k = e.key, onButton = !!(e.target && e.target.closest && e.target.closest("button"));
    if (k === "Escape") { G.stop("quit"); return true; }
    if (e.ctrlKey || e.metaKey || e.altKey) return false;      // browser shortcuts (ctrl+R to reload) are not game keys
    if (k === "Tab" || ((k === "Enter" || k === " ") && onButton)) return false;   // a focused button presses itself
    if (G.st === "menu") {
      const picks = [...hudMenu.querySelectorAll(".pick")], at = picks.indexOf(document.activeElement);
      if (k === "1" || k === "2" || k === "3") picks[+k - 1].focus();
      else if (k === "ArrowLeft" || k === "ArrowRight" || k === "ArrowUp" || k === "ArrowDown") picks[at < 0 ? 0 : (at + (k === "ArrowRight" || k === "ArrowDown" ? 1 : 2)) % 3].focus();
      else if (k === "Enter") picks[at < 0 ? 0 : at].click();
      else return false;
      return true;
    }
    if (G.st === "loading" || G.st === "card") return false;
    const letter = k.length === 1 ? k.toLowerCase() : "";
    if (letter === "m") { menu(); return true; }
    if (G.st === "solved" || G.st === "won") {
      if (G.day) return false;
      if (letter === "r") { loadLevel(G.idx); return true; }
      if (G.warm && (letter === "n" || k === "Enter" || k === " ")) { menu(); return true; }
      if (G.st === "solved" && (letter === "n" || k === "Enter" || k === " ")) { next(); return true; }
      return false;
    }
    if (letter === "r") {
      if (G.st === "fly") { G.st = "aim"; G.comet = null; G.trail = []; setHud(); say("Cleared.", 1000); }
      else { G.angle = DEFAULT_AIM.angle; G.power = DEFAULT_AIM.power; G.ghosts = []; say("Cleared.", 1000); }
      return true;
    }
    if (letter === "p") { togglePause(); return true; }
    if (letter === "h") { startHint(); return true; }
    if (letter === "s") { skip(); return true; }
    if (G.st !== "aim") return ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", " "].includes(k);
    const fine = e.shiftKey ? 0.25 : 1;
    if (k === "ArrowLeft") G.angle -= 0.035 * fine;
    else if (k === "ArrowRight") G.angle += 0.035 * fine;
    else if (k === "ArrowUp") G.power = Math.min(1, G.power + 0.04 * fine);
    else if (k === "ArrowDown") G.power = Math.max(0.05, G.power - 0.04 * fine);
    else if (k === " " || k === "Enter") launch();
    else return false;
    if (k.startsWith("Arrow")) {                        // for screen readers: where the sling points now
      const deg = Math.round((G.angle * 180) / Math.PI);
      announce(`Aim ${Math.abs(deg)} degrees ${deg > 0 ? "down" : "up"}, power ${Math.round(G.power * 100)} percent.`);
    }
    sky.kick();
    return true;
  }

  // only while the game is on
  function listen(yes) {
    const [win, box] = yes ? [window.addEventListener, hud.addEventListener] : [window.removeEventListener, hud.removeEventListener];
    for (const [type, f] of [["pointerdown", pDown], ["pointermove", pMove], ["pointerup", pUp], ["pointercancel", pCancel]]) win.call(window, type, f, true);
    box.call(hud, "click", onClick);
  }

  NK.gameParts.input = { listen, onKey };
})();
