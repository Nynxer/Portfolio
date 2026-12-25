/* GAME, result — a solved daily: it is stored, the streak counted, and the card shown, with a result to copy.
   Uses saves, hud. Offers dayHit(stars), showDay(), shareText(), copy(). */
(function () {
  "use strict";
  const G = NK.gameParts.state;
  const { count, DY, hudMsg, loadStreak, saveDay, STREAK, write } = NK.gameParts.saves;
  const { announce, plural, refreshActs, say, setDone, setHud } = NK.gameParts.hud;

  // ---------- daily result ----------
  function dayHit(got) {
    const run = G.day, fun = G.saved ? G.shots : 0;
    G.marks[G.marks.length - 1] = true;
    if (!G.saved) {
      G.saved = saveDay(got);
      write(STREAK, DY.streakAfter(loadStreak(), G.day.key));
    }
    say(`Beacon lit${G.shots === 1 ? " first try" : ""}.`);
    setHud(); refreshActs();
    clearTimeout(G.later);
    G.later = setTimeout(() => { if (G.on && G.day === run && G.st === "solved") showDay(fun); }, 1200);
  }
  const untilNext = () => {
    const m = Math.max(1, Math.ceil((86400000 - (Date.now() % 86400000)) / 60000));
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  };
  function shareText(r) {
    const link = document.querySelector('link[rel="canonical"]'), sp = "✨".repeat(count(r.sp));
    return `Orbit Sling #${G.day.n} · ${plural(r.marks.length, "shot")}\n${[...r.marks].map((m) => (m === "1" ? "🟠" : "⚫")).join("")}${sp ? " " + sp : ""}\n${link ? link.href : location.origin + location.pathname}#/sling-daily`;
  }
  function copy(text) {
    const old = () => {                                  // plain http and older browsers have no clipboard API
      const t = document.createElement("textarea"); t.value = text; t.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(t); t.select();
      let ok = false; try { ok = document.execCommand("copy"); } catch (_) {} t.remove(); return ok ? Promise.resolve() : Promise.reject();
    };
    return navigator.clipboard ? navigator.clipboard.writeText(text).catch(old) : old();
  }
  function showDay(funShots) {
    G.st = "card"; G.comet = null; G.msgT = 0;
    const r = G.saved, n = r.marks.length, sp = count(r.sp), streak = DY.streakNow(loadStreak(), G.day.key);
    setDone(true);
    G.shots = funShots || n; setHud(); refreshActs();
    hudMsg.classList.add("card");
    hudMsg.innerHTML = `<b>Orbit Sling #${G.day.n} · ${plural(n, "shot")}</b>` +
      `<span class="sq" role="img" aria-label="${n - 1} missed, then a hit">${[...r.marks].map((m) => `<i class="${m === "1" ? "hit" : ""}"></i>`).join("")}</span>` +
      `<span class="sparks" role="img" aria-label="${sp} of 3 stars">${[0, 1, 2].map((i) => `<i class="${i < sp ? "kept" : ""}"></i>`).join("")}</span>` +
      (streak >= 2 ? `<span class="dim">${streak} days in a row</span>` : "") +
      (funShots ? `<span class="dim">this one, for fun: ${plural(funShots, "shot")}</span>` : "") +
      `<span class="dim">Next one in <span data-next>${untilNext()}</span></span>` +
      `<button type="button" class="pill" data-g="copy">Copy result</button>` +
      `<span><button type="button" class="run" data-g="fun">play again for fun</button> · <button type="button" class="run" data-g="menu">modes</button> · <button type="button" class="run" data-g="quit">quit</button></span>`;
    announce(`Orbit Sling ${G.day.n}, solved in ${plural(n, "shot")}, ${sp} of 3 stars.`);
    clearInterval(G.copiedT);
    G.copiedT = setInterval(() => { const el = hudMsg.querySelector("[data-next]"); if (el) el.textContent = untilNext(); }, 15000);
  }

  NK.gameParts.result = { showDay, dayHit, shareText, copy };
})();
