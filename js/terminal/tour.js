/* TERMINAL, tour — 30 seconds, hands free: the pendulum swings over to each world, then its line appears and stays as long as it
   takes to read, then a breath. Any key, click or tap ends it, and does nothing else.
   Uses lib/, output, shell. */
(function () {
  "use strict";
  const { esc } = NK.text, { $, reduced, touch } = NK.page;
  const worlds = NK.data.worlds;
  const { button, print, stopFollowing } = NK.termParts.output;
  const { command, stops, close, focusSoft } = NK.termParts.shell;
  const input = $("#term-input"), body = document.body;
  const ARRIVE_MS = 750, STEP_MIN_MS = 3200, BREATH_MS = 400;

  let now = null;               // the tour under way: { cap, hint, timer }
  const goodbye = () => print(`That's the map. Try ${button("grep python")}, or click a world.`);

  // where the worlds sit under the hero (phones, tablets held upright) the caption can reach up over the lower ones:
  // bring the current world into view
  const stacked = () => matchMedia("(max-width:760px), (max-aspect-ratio:10/11)").matches;
  function reveal(el) {
    if (!stacked()) return;
    const name = el.querySelector(".name") || el;
    const over = name.getBoundingClientRect().bottom + scrollY + 12 - (innerHeight - $(".term-dock").offsetHeight);   // 12: the name clears the bar, drift and all
    window.scrollTo({ top: Math.max(0, over), behavior: "smooth" });
  }
  function caption() {
    const cap = document.createElement("div");
    cap.className = "tour-cap";
    cap.innerHTML = `<p role="status"></p><span class="tour-dots" aria-hidden="true">${worlds.map(() => "<i></i>").join("")}</span><span class="tour-stop" aria-hidden="true">tap to stop</span>`;
    $("#term-form").after(cap);                       // under the prompt, where the status line rests: the prompt doesn't move
    return cap;
  }

  function start() {
    if (now || NK.sky.mode !== "idle") return;
    if (reduced) {
      print(worlds.map((w) => `<span class="w">${esc(w.name)}</span>  <span class="dim">${esc(w.tagline)}</span>`).join("\n"));
      return goodbye();
    }
    close();
    stopFollowing();                                  // stay at the top: the worlds are the show
    now = { cap: caption(), hint: input.placeholder, timer: 0 };
    body.classList.add("staged", "touring");
    input.blur(); NK.sky.setHover(-1); NK.sky.regrow();
    input.placeholder = touch() ? "tap to stop" : "any key to stop";
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPoint, true);
    visit(0);
  }
  function visit(n) {
    if (n >= worlds.length) { stop(); goodbye(); return; }
    const sky = NK.sky, w = worlds[n], { cap } = now;
    const then = (ms, f) => (now.timer = setTimeout(f, ms));
    cap.querySelectorAll("i").forEach((dot, k) => dot.classList.toggle("on", k === n));
    cap.classList.add("hush");
    sky.aim(n); reveal(sky.planets[n].el);
    then(ARRIVE_MS, () => {
      cap.querySelector("p").innerHTML = `<b>${esc(w.name)}</b> <span class="tl">${esc(w.tagline)}</span>`;
      cap.classList.remove("hush"); sky.pin(n);
      then(Math.max(STEP_MIN_MS, sky.readMs(`${w.name} ${w.tagline}`)), () => { cap.classList.add("hush"); sky.pin(-1); then(BREATH_MS, () => visit(n + 1)); });
    });
  }
  function onKey(e) {
    if (["Shift", "Control", "Alt", "Meta"].includes(e.key) || e.ctrlKey || e.metaKey) return;
    e.preventDefault(); e.stopImmediatePropagation(); stop();
  }
  function onPoint(e) {
    const eat = (c) => { c.preventDefault(); c.stopImmediatePropagation(); };
    window.addEventListener("click", eat, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", eat, true), 600);
    e.stopImmediatePropagation(); stop();
  }
  function stop() {
    if (!now) return;
    const { cap, hint, timer } = now; now = null;
    clearTimeout(timer);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("pointerdown", onPoint, true);
    cap.remove(); input.placeholder = hint;
    if (scrollY > 0 && stacked()) window.scrollTo({ top: 0, behavior: "smooth" });
    body.classList.remove("staged", "touring");
    NK.sky.pin(-1); NK.sky.aim(-1); NK.sky.kick();
    focusSoft();
  }

  stops.push(stop);
  command("tour", "30-second walk through the worlds", start);
})();
