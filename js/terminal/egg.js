/* TERMINAL, egg — what `sudo` does, and the easter egg behind `sudo rm -rf /`: the terminal steps aside (collapses to its prompt)
   so the effect is visible; each line is echoed in the caption above the prompt, then it reopens.
   Uses lib/, output, shell. */
(function () {
  "use strict";
  const { esc } = NK.text, { $ } = NK.page;
  const worlds = NK.data.worlds;
  const { say } = NK.termParts.output;
  const { command, close, open, focusSoft, setStatus } = NK.termParts.shell;
  let running = false;

  function deleteEverything() {
    if (running) return;
    running = true;
    const sky = NK.sky, hero = $(".hero"), input = $("#term-input"), stage = document.body.classList;
    const tell = (msg, cls) => { say(msg, cls); setStatus(`<span class="${cls === "ok" ? "k" : "hot-t"}">${esc(msg)}</span>`); };
    const panic = () => {
      hero.style.transition = "opacity .8s"; hero.style.opacity = ".08";
      setTimeout(() => tell("kernel panic — not syncing: universe not found", "err"), 600);
      setTimeout(() => { tell("…just kidding. restoring from backup: git stash pop ✓", "ok"); sky.regrow(); hero.style.opacity = ""; }, 2400);
      setTimeout(() => {
        stage.remove("staged"); input.disabled = false; running = false;
        setStatus("");
        say("achievement unlocked: root of all evil. (psst — the pendulum is also a toy.)", "dim");
        open(); focusSoft();
      }, 4200);
    };
    say("[sudo] password for visitor: ········", "dim");
    setTimeout(() => {
      close(); stage.add("staged"); input.disabled = true;
      tell("well… you asked for it.", "err");
      let i = 0;
      const each = setInterval(() => {
        if (i >= worlds.length) { clearInterval(each); return panic(); }
        tell(`removed '~/universe/${worlds[i].id}/'`, "err"); sky.burst(i++);
      }, 420);
    }, 500);
  }

  const EVERYTHING = /^rm\s+-(rf|fr|r\s*-f)\s+(\/|~|\/\*|~\/universe|universe)\/?\*?\s*$|^rm\s+-rf\s+--no-preserve-root/;
  command("sudo", "", (args) => {
    if (EVERYTHING.test(args.join(" "))) return deleteEverything();
    say(`[sudo] password for visitor: ········\nnikhil is not in the sudoers file. This incident will be reported.`, "err");
  }, { hidden: true });
})();
