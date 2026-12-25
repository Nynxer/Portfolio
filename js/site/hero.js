/* SITE, hero — the words beside the worlds: the lines about me, "Open to", and the hint in the empty prompt.
   Uses lib/, the terminal. Offers NK.hero: markup(line) (the small markup of js/data.js as HTML), hint(world) (sets the prompt's
   placeholder), show(on) (the lines fade in). */
window.NK = window.NK || {};

NK.hero = (function () {
  "use strict";
  const { esc } = NK.text, { $, touch } = NK.page;
  const D = NK.data, P = D.person, term = NK.term, note = $("#bio");

  // about-line markup (see data.js): **bold**, {{accent}}, ^[SHORT](in full), [words](command)
  const markup = (l) => esc(l)
    .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
    .replace(/\{\{(.+?)\}\}/g, '<span class="spice">$1</span>')
    .replace(/\^\[(.+?)\]\((.+?)\)/g, '<abbr title="$2">$1</abbr>')
    .replace(/\[(.+?)\]\((.+?)\)/g, '<button type="button" class="run quiet" data-run="$2">$1</button>');
  const lines = (arr, cls) => arr.map((l, i) => `<span class="bio-l ${cls}${i ? " d1" : ""}">${markup(l)}</span>`).join("");
  const openTo = P.aboutOpen ? markup(P.aboutOpen) : "";
  note.innerHTML = `<span class="bio-in">${lines(P.about, "bio-long") + lines(P.aboutShort || P.about, "bio-short")}${openTo ? `<span class="bio-l bio-open d2">${openTo}</span>` : ""}</span>`;
  term.setRest(openTo);                 // wide screens: the same line rests in the status slot under the prompt
  term.runs(note);
  $("#skip-hint").textContent = touch() ? "tap to skip" : "press any key to skip";
  $("#nav-resume").href = D.links.resume.url;
  const spoken = `${P.intro.join(" ")}, ${P.sparkLine}:`;
  $("#hello-sr").textContent = spoken; $("#hello").setAttribute("aria-label", spoken);

  // ---------- the one hint at rest, in the empty prompt ----------
  const atHome = () => (!touch() ? "click a world, or type tour" : innerWidth < 360 ? "tap a world, or type" : "tap a world, or type help");
  // inside a world: the first project and the way back; a narrow prompt keeps the longest version that fits
  const ruler = document.createElement("canvas").getContext("2d");
  function inWorld(w) {
    const first = w.projects[0].id, cs = getComputedStyle(term.input), room = term.input.clientWidth - 14;   // 12px text-indent + a little air
    ruler.font = `${cs.fontSize} ${cs.fontFamily}`;
    return [`cat ${first}, or cd ..`, `cat ${first}`, "or cd .."].find((s) => ruler.measureText(s).width <= room) || "cd ..";
  }
  // over: the world pointed at, if any
  function hint(over) {
    const w = D.worlds.find((x) => x.id === term.cwd[1]);
    term.input.placeholder = over ? `cd ${over.id}` : w ? inWorld(w) : atHome();
  }
  hint();
  window.addEventListener("resize", () => hint());

  return { markup, hint, show: (on) => note.classList.toggle("on", on) };
})();
