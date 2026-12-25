/* GAME, hud — the words and buttons round the board: the top line, the stars, the message, the level dots, the row of buttons, and
   what a screen reader hears.
   Uses saves, board. Offers say(), announce(), setHud(), levelDots(), refreshActs() … */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const {
    count, hud, hudActs, hudHelp, hudLevels, hudMsg, hudPick, hudSparks, hudSr, hudTop, kept, MODES, nextIndex, phone,
    touch
  } = NK.gameParts.saves;
  const { moving } = NK.gameParts.board;

  // ---------- words ----------
  const nm = (w) => NK.data.worlds[w].name;
  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  function announce(text) { hudSr.textContent = ""; hudSr.textContent = text; }
  function say(text, ms, quiet) { hudMsg.classList.remove("card"); hudMsg.textContent = text; G.msgT = ms ? performance.now() + ms : 0; if (!quiet && text) announce(text); }
  const levelName = () => (G.day ? (G.day.n ? "Daily" : "Practice") : G.lvl.name);

  function setHud() {
    if (G.st === "menu") { hudTop.textContent = "Orbit sling"; return; }
    hudTop.innerHTML = G.day
      ? `Orbit sling <b>#${G.day.n}</b> · ${levelName()} · shots <b>${G.shots}</b>`
      : `<span class="hud-mode">${MODES[G.mode].name} · </span><b>${G.idx + 1}</b>/${MODES[G.mode].levels.length} · ${G.lvl.name} · shots <b>${G.shots}</b>`;
    const have = kept(), now = G.comet ? G.comet.sp : 0;
    hudSparks.innerHTML = [0, 1, 2].map((i) => `<i class="${have & (1 << i) ? "kept" : now & (1 << i) ? "got" : ""}"></i>`).join("");
    hudSparks.setAttribute("aria-label", `Stars: ${count(have)} of 3 kept${now & ~have ? `, ${count(now & ~have)} picked up this flight` : ""}`);
    hudHelp.textContent = touch()
      ? "drag back anywhere to aim, let go to launch"
      : "drag back to aim, or ← → aim · ↑ ↓ power · space launch · r clear · esc quit";
  }
  function levelDots() {
    if (G.day || !G.mode || G.st === "menu") { hudLevels.textContent = ""; hudPick.hidden = true; hudLevels.hidden = true; return; }
    const m = G.save[G.mode], levels = MODES[G.mode].levels;
    hudPick.hidden = false;
    hudPick.textContent = "levels";
    hudLevels.hidden = phone.matches && hudPick.getAttribute("aria-expanded") !== "true";
    hudLevels.innerHTML = levels.map((l, i) => {
      const open = i <= m.reached || m.done[i], cls = [m.done[i] ? "done" : "", i === G.idx ? "here" : "", open ? "" : "locked"].join(" ").trim();
      const what = `Level ${i + 1}, ${l.name}${m.done[i] ? ", solved" : open ? "" : ", not reached yet"}${m.sp[i] ? `, ${count(m.sp[i])} of 3 stars` : ""}`;
      return `<button type="button" class="${cls}" data-lv="${i}" aria-label="${what}"${i === G.idx ? ' aria-current="step"' : ""}${open ? "" : " disabled"}><i></i></button>`;
    }).join("");
  }
  function picker(show) {                               // phones: the level dots open under a button
    hudPick.setAttribute("aria-expanded", String(show)); hudLevels.hidden = !show;
    hud.classList.toggle("picking", show);
  }
  function actions(list) {
    hudActs.innerHTML = list.map(([g, label, key, primary]) =>
      `<button type="button" class="pill${primary ? "" : " ghost"}" data-g="${g}">${label}${key && !touch() ? ` <span class="kbd">${key}</span>` : ""}</button>`).join("");
    hud.classList.toggle("has-acts", !!list.length);
  }
  // the quiet row of buttons at the bottom: only what makes sense right now
  function refreshActs() {
    if (G.st === "menu" || G.st === "card" || G.st === "loading") return actions([]);
    if (G.st === "solved" && G.warm) return actions([["menu", "what next?", "n", true], ["again", "again", "r"]]);
    if (G.st === "solved") return actions(G.day ? [] : [["next", nextLabel(), "n", true], ["again", "again", "r"], ["menu", "modes", "m"]]);
    if (G.st === "won") return actions(G.day ? [] : [["restart", "play again", "", true], ["daily", "today's level"], ["quit", "back to universe"]]);
    const list = [];
    if (G.misses >= 6 && !G.hint) list.push(["hint", G.hintJob ? "looking…" : "show me a hint", "h"]);
    if (G.misses >= 10 && !G.day && G.idx < MODES[G.mode].levels.length - 1) list.push(["skip", "skip", "s"]);
    if (moving()) list.push(["pause", G.paused ? "resume" : "pause", "p"]);
    list.push(["menu", "modes", "m"]);
    actions(list);
  }
  const nextLabel = () => (nextIndex() == null ? "see the total" : "next level");
  // while the result card is up, the aiming help and the world names step out of its way
  function setDone(v) { hud.classList.toggle("done", v); document.body.classList.toggle("done", v); if (!v) clearInterval(G.copiedT); }

  NK.gameParts.hud = { plural, announce, say, setHud, levelDots, actions, setDone, refreshActs, levelName, nm, picker };
})();
