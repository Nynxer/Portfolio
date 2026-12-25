/* TERMINAL, grep — finds a word across projects, jobs, skills, highlights and education, and marks the matching worlds.
   Uses lib/, output, shell. */
(function () {
  "use strict";
  const { esc, when, spans, marked } = NK.text;
  const D = NK.data;
  const { files, button, print } = NK.termParts.output;
  const { command, stops } = NK.termParts.shell;

  // everything that can be found: its title, the command that shows it, where it is, and its lines
  const searchable = () => [
    ...D.worlds.flatMap((w) => w.projects.map((p) => ({ title: p.title, cmd: "cat " + p.id, where: w.name, world: w.id, lines: [p.summary, p.tags.join(" · "), p.title] }))),
    ...D.experience.map((e) => ({ title: e.role, cmd: "experience", where: "experience · " + e.org, lines: [e.what, `${e.org} · ${e.where} · ${when(e.when)}`, e.role] })),
    ...D.skills.map((s) => ({ title: s, cmd: "skills", where: "skill", lines: [s] })),
    ...D.person.highlights.map(([a, b]) => ({ title: a, cmd: "whoami", where: "highlights", lines: [b, a] })),
    ...D.education.map((e) => ({ title: e.what, cmd: "experience", where: "education", lines: [`${e.org} · ${when(e.when)}`, e.what] }))
  ];
  const has = (s, term) => spans(s, [term]).length > 0;

  // The matching worlds stay marked until the next command, Esc, or 8 s without the pointer on the results or a world.
  const MARKS_MS = 8000;
  let marks = 0;
  function clearMarks() { if (!marks) return; clearTimeout(marks); marks = 0; NK.sky.highlight([]); }
  function keepMarks() { clearTimeout(marks); marks = setTimeout(clearMarks, MARKS_MS); }
  stops.push(clearMarks);
  document.addEventListener("pointermove", (e) => { if (marks && e.target.closest && e.target.closest(".grep, .planet")) keepMarks(); }, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") clearMarks(); }, true);

  command("grep", "find a word in my projects, jobs and skills", (args) => {
    const terms = args.filter((x) => !x.startsWith("-")).map((x) => x.toLowerCase()).filter(Boolean), q = esc(terms.join(" "));
    const example = (w) => button("grep " + w);
    if (!terms.length) return print(`<span class="dim">usage:</span> grep &lt;word&gt;\n<span class="dim">for example</span> ${["python", "go", "robot"].map(example).join("   ")}`);
    const hits = searchable().filter((it) => terms.every((t) => has(it.lines.join(" "), t)));
    if (!hits.length) {
      const two = D.skills.slice(0, 2).map((s) => example(s.toLowerCase()));
      return print(`<span class="dim">no matches for ${q}. Not one of mine, yet.</span>\n<span class="dim">try</span> ${two.join(` <span class="dim">or</span> `)}`);
    }
    const count = (s) => terms.filter((t) => has(s, t)).length;
    const lit = [...new Set(hits.map((h) => h.world).filter(Boolean))];
    // on phones the worlds have scrolled away, so name them
    const where = lit.length ? `<p class="dim grep-worlds">worlds: ${lit.map((id) => esc(files.worldBy(id).name)).join(", ")}</p>` : "";
    const row = (it) => {                          // the line with the most of the words, unless that is the title itself
      const line = it.lines.reduce((best, l) => (count(l) > count(best) ? l : best), it.lines[0]);
      return `<li><div class="t">${button(it.cmd, it.title)}<span class="dim">${esc(it.where)}</span></div>${line === it.title ? "" : `<p class="s">${marked(line, terms)}</p>`}</li>`;
    };
    print(`<div class="grep"><p class="dim">${hits.length} match${hits.length === 1 ? "" : "es"} for ${q}</p>${where}<ul class="o-list">${hits.map(row).join("")}</ul></div>`);
    if (lit.length) { NK.sky.highlight(lit); keepMarks(); }
  }, { usage: "grep <word>", options: () => D.skills });
})();
