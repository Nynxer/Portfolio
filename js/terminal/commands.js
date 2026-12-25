/* TERMINAL, commands — what each command prints or does. One call to command() is all a new one needs: tab completion,
   "did you mean" and `help <name>` follow by themselves; give it a line in HELP or ALSO to have `help` list it.
   Uses lib/, output, shell. Offers nothing: the list lives in the shell. (`grep`, `tour`, `sudo rm -rf /` have files of their own.) */
(function () {
  "use strict";
  const { esc, when, tie } = NK.text;
  const D = NK.data, P = D.person, worlds = D.worlds, L = D.links, BLOG = NK.blogOn;
  const T = NK.termParts.state;
  const { out, files, button, filler, link, figure, print, say, stopFollowing, toTop } = NK.termParts.output;
  const { command, commands, run, past, setCwd, nextWorld, close, tell } = NK.termParts.shell;

  const posts = () => (BLOG && NK.posts) || [];
  const find = (arg) => files.find(arg, T.cwd);
  const number = (n) => String(n).padStart(2, "0");
  const projects = (n) => `project${n === 1 ? "" : "s"}`;
  const quiet = (line) => run(line, { echo: false });              // one command standing in for another
  const hidden = { hidden: true };

  // ---------- help ----------
  const HELP = [                                                    // <like this>: a click starts the command and you finish it
    ["ls universe", "see my projects"], ["cd <world>", "step into a world"], ["cat <project>", "read one project"], ["grep <word>", "find a skill"],
    ["tour", "30-second walk"], ["theme", "change the look"], ["whoami", "about me + highlights"], ...(BLOG ? [["blog", "notes & build logs"]] : []),
    ["contact", "email, GitHub, LinkedIn"], ["resume", "open my résumé"]
  ];
  const ALSO = ["tree", "experience", "skills", "simple", "motion", "history", "clear"];
  command("help ? man", "list commands (help <cmd> for one)", ([name]) => {
    const c = name && commands[name];
    if (c) return say(`${c.name} — ${c.desc}${c.usage ? "\nusage: " + c.usage : ""}`);
    // never more than nine rows: past that the fun ones join the dim "also:" line
    const main = HELP.slice(), fun = main.length > 9 ? main.splice(main.findIndex(([x]) => x === "tour"), 2).map(([x]) => x) : [];
    print(`<div class="help-grid">${main.map(([x, d]) => `<span>${x.includes("<") ? filler(x.split(" ")[0] + " ", x) : button(x)}</span><span class="d">${esc(d)}</span>`).join("")}</div>`);
    print(`<span class="dim">also:</span> ${fun.concat(ALSO).map((x) => button(x)).join("  ")}`);
    print(`<span class="dim">everything here is clickable ·</span> <span class="kbd">tab</span> <span class="dim">completes ·</span> <span class="kbd">esc</span> <span class="dim">goes back</span>`);
  }, { options: () => Object.keys(commands).filter((k) => !commands[k].hidden && !commands[k].alias) });

  // ---------- moving about and reading ----------
  const LIST = {                                                    // what `ls` prints for each kind of place
    home: () => print(files.childrenOf([]).map((c) => (c.dir ? button("ls " + c.n.slice(0, -1), c.n) : button("cat " + c.n, c.n))).join("    ")),
    universe: () => print(`<ul class="o-list">${worlds.map((w, i) => `<li><div class="t"><span class="n">${number(i + 1)}</span>${button("cd " + w.id + " && ls", w.name)}</div><p class="s">${esc(w.tagline)} <span class="dim">${w.projects.length} ${projects(w.projects.length)}</span></p></li>`).join("")}</ul>`),
    world: (r) => listWorld(r.world),
    blog: listBlog,
    post: (r) => print(button("cat blog/" + r.post.slug, r.post.slug + ".md")),
    project: (r) => print(button("cat " + r.path[2], r.path[2])),
    file: (r) => say(r.path[0])
  };
  function listWorld(w) {
    const n = w.projects.length, next = nextWorld(w);
    print(`<p class="o-kicker hl">${number(n)} ${projects(n)}</p><h2 class="o-display">${esc(w.name)}</h2><p class="o-body">${esc(w.tagline)} ${esc(w.desc)}</p>`);
    print(`<ul class="o-rows">${w.projects.map((p, i) => `<li><span class="n">${number(i + 1)}</span><div>${button("cat " + p.id, p.title)}<p>${esc(p.summary)}</p></div><span class="g">${p.tags.map(esc).join(" · ")}</span></li>`).join("")}</ul>`);
    print(`<div class="o-actions">${button("cd ..", "← all worlds")}${button("cd ../" + next.id + " && ls", "next: " + next.name + " →")}</div>`);
  }
  function listBlog() {
    print(`<p class="o-kicker">blog · written in obsidian</p><h2 class="o-title">Notes & build logs</h2>`);
    print(`<ul class="o-list">${posts().map((p, i) => `<li><div class="t"><span class="n">${number(i + 1)}</span>${button("cat blog/" + p.slug, p.title)}</div><p class="s">${esc(p.summary)}</p><p class="g">${esc(p.date)} · ${p.tags.map((t) => "#" + esc(t)).join(" ")}${p.placeholder ? ' · <span class="am">placeholder</span>' : ""}</p></li>`).join("")}</ul>`);
    print(`<div class="o-actions">${button("blog", "open the blog →")}</div>`);
  }
  command("ls dir ll", "list worlds, projects and files", (args) => {
    const arg = args.find((x) => !x.startsWith("-")), r = find(arg || files.pathOf(T.cwd));
    if (!r) return say(`ls: cannot access '${arg}': No such file or directory`, "err");
    LIST[r.kind](r);
  }, { usage: "ls [path]", options: "path" });

  command("cd", "move into a world (cd developer, cd .., cd ~)", ([arg], last) => {
    const r = find(arg);
    if (!r) return say(`cd: no such world or directory: ${arg}  — try ls ~/universe`, "err");
    if (["project", "file", "post"].includes(r.kind)) return say(`cd: not a directory: ${arg} (use cat)`, "err");
    setCwd(r.path);
    // a world on its own shows its projects, like a click does; with more on the line (`cd x && ls`) that part does the talking
    if (r.kind === "world" && last) listWorld(r.world);
  }, { usage: "cd <world>", options: "dir" });

  command("pwd", "print working directory", () => say("/home/nikhil" + files.pathOf(T.cwd).slice(1)));

  command("cat less more", "read a project or file", ([arg]) => {
    if (!arg) return say("cat: which file? try ls", "err");
    const r = files.find(arg, T.cwd, true);
    if (!r) return say(`cat: ${arg}: No such file`, "err");
    if (r.kind === "file") return quiet(r.cmd);
    if (r.kind === "post") { say(`opening ${r.post.title} …`, "dim"); tell("blog", r.post.slug); return; }
    if (r.kind !== "project") return say(`cat: ${arg}: Is a directory — try cd ${arg}`, "err");
    const { project: p, world: w } = r;
    print(`<p class="o-kicker">${esc(w.name)} / ${esc(p.id)}.md</p><h2 class="o-title">${esc(p.title)}</h2>${p.figure ? figure(w.id + "/" + p.id) : ""}<p class="o-body">${esc(p.summary)}</p><p class="o-list g" style="margin:8px 0 0">${p.tags.map(esc).join(" · ")}</p>`);
    const links = [[p.paper, "read the paper ↗"], [p.repo, "source ↗"], [p.demo, "demo ↗"]].filter(([url]) => url).map(([url, label]) => link(url, label));
    print(`<div class="o-actions">${links.join("")}${button("cd ~/universe/" + w.id + " && ls", "← " + w.name)}</div>`);
  }, { usage: "cat <file>", options: "file" });

  const LINKS = Object.assign(Object.create(null), { resume: "resume", cv: "resume", github: "github", gh: "github", linkedin: "linkedin", email: "email", mail: "email" });
  command("open xdg-open start", "open a link: resume, github, linkedin, email", ([arg]) => {
    if (!arg) return say("open: what? try open resume", "err");
    const key = LINKS[arg.toLowerCase().replace(/\.(pdf|txt|md)$/, "")], r = !key && find(arg);
    if (key) { say(`opening ${L[key].label} …`, "dim"); window.open(L[key].url, key === "email" ? "_self" : "_blank", "noopener"); return; }
    if (r && r.kind === "project") return quiet("cat " + r.project.id);
    if (r && r.kind === "world") return quiet("cd " + r.world.id + " && ls");
    say(`open: can't find '${arg}'`, "err");
  }, { usage: "open <thing>", options: () => ["resume", "github", "linkedin", "email"] });

  command("blog notes posts read", "read my notes (Obsidian-style)", ([arg]) => {
    if (!BLOG) return say("blog: still being written, check back soon", "dim");
    const po = arg ? files.postBy(arg.replace(/^blog\//, "")) : null;
    if (arg && !po) return say(`blog: no note called '${arg}' — try ls blog`, "err");
    say(po ? `opening ${po.title} …` : "opening the blog — esc to come back", "dim");
    tell("blog", po ? po.slug : null);
  }, { usage: "blog [note]", options: () => posts().map((p) => p.slug) });

  command("tree", "everything at once", () => {
    const lines = ["~", "├── universe/"], branch = (last) => (last ? "└──" : "├──");
    worlds.forEach((w, i) => {
      const last = i === worlds.length - 1;
      lines.push(`│   ${branch(last)} ${button("cd " + w.id, w.id + "/")}`);
      w.projects.forEach((p, j) => lines.push(`│   ${last ? "    " : "│   "}${branch(j === w.projects.length - 1)} ${button("cat " + p.id, p.id + ".md")}`));
    });
    const pages = Object.keys(files.PAGES);
    pages.forEach((f, i) => lines.push(`${branch(i === pages.length - 1)} ${button("cat " + f, f)}`));
    print(lines.join("\n"));
  });

  // ---------- about me ----------
  // "Open to: …": the part before the colon in the accent colour
  const openTo = (s) => { const m = s.match(/^([^:]{1,20}:)(.*)$/); return `<p class="o-body">${m ? `<span class="spice">${esc(m[1])}</span><span class="w">${esc(m[2])}</span>` : `<span class="w">${esc(s)}</span>`}</p>`; };
  command("whoami about", "who is Nikhil?", (args) => {
    if (args.some((x) => /^(-r|--?real(ly)?|real(ly)?)$/i.test(x))) return really();
    print(`<h2 class="o-title">${esc(P.name)}</h2><p class="o-kicker" style="margin-top:4px">${esc(P.role)} · ${esc(P.location)}</p>${P.figure ? figure("@figure") : ""}<p class="o-body">${esc(P.bio[0])} ${esc(P.bio[1])}</p>${P.openTo ? openTo(P.openTo) : ""}${P.languages ? `<p class="o-body dim">speaks ${esc(P.languages)}</p>` : ""}`);
    print(`<ul class="o-hl">${P.highlights.map(([a, b]) => `<li><b>${esc(a)}</b> — ${esc(b)}</li>`).join("")}</ul>`);
    print(`<div class="o-actions">${button("ls universe", "projects")}${button("experience")}${button("contact")}${link(L.resume.url, "résumé ↗")}</div>`);
  });
  const really = () => print(`<p class="o-kicker">whoami --really</p>${P.really ? figure("@really") : `<p class="o-body">still me.</p>`}`);      // easter egg
  command("who", "", (args) => (/real/i.test(args.join(" ")) ? really() : quiet("whoami")), hidden);

  command("experience exp work", "where I've worked and studied", () => {
    print(`<ul class="o-list xp">${D.experience.map((e) => `<li><div class="t"><span class="w">${esc(tie(e.role))}</span><span class="dim">${esc(tie(e.org))}\u00a0·\u00a0${esc(when(e.when))}</span></div><p class="s" style="margin-left:0">${esc(tie(e.what))}</p></li>`).join("")}</ul>`);
    print(`<p class="o-kicker" style="margin-top:14px">education</p>` + D.education.map((e) => `<p class="ln"><span class="w">${esc(tie(e.what))}</span>\u00a0<span class="dim">·\u00a0${esc(tie(e.org.replace(/ — /g, "\u00a0—\u2060\u00a0")))}\u00a0·\u00a0${esc(when(e.when))}</span></p>`).join(""));
  });
  command("skills stack", "tools I actually use", () => print(`<span class="w">${D.skills.map(esc).join(" · ")}</span>\n<span class="dim">see them in use →</span> ${button("tree")}`));

  // ---------- getting in touch ----------
  command("contact", "how to reach me", () => {
    const rows = ["email", "github", "linkedin", "resume"].map((k) => `<dt>${k}</dt><dd>${link(L[k].url, L[k].label)}</dd>`).join("");
    print(`<dl class="kv">${rows}</dl>${P.openTo ? openTo(P.openTo) : ""}`);
  });
  command("resume cv", "open my résumé (PDF)", () => quiet("open resume"));
  command("github gh", "open GitHub", () => quiet("open github"));
  command("linkedin", "open LinkedIn", () => quiet("open linkedin"));
  command("email mail", "write me an email", () => quiet("open email"));
  command("hire", "start an email about a role", () => {
    say(`opening an email to ${L.email.label} …`, "dim");
    if (P.openTo) say(P.openTo, "dim");
    window.open(`${L.email.url}?subject=${encodeURIComponent("Thesis / internship opportunity (via your portfolio)")}`, "_self", "noopener");
  });
  command("ping", "", () => say(navigator.onLine ? "64 bytes from nikhil: still here" : "offline, but still here"), hidden);
  command("cq", "calling any station", () => {
    say("CQ CQ CQ, this is Nikhil, listening.");
    print(`<span class="dim">no licence yet, just a HAM radio workshop, so email gets through faster:</span> ${link(L.email.url, L.email.label)} <span class="dim">· 73</span>`);
  });

  // ---------- the page ----------
  command("theme themes", "change the look", ([arg]) => {
    const name = String(arg || "").toLowerCase(), look = NK.theme;
    if (!name) return void print(`<ul class="th-list">${look.list().map((t) => `<li><span class="th-sw" aria-hidden="true">${t.swatch.map((c) => `<i style="background:${esc(c)}"></i>`).join("")}</span><span>${button("theme " + t.name, t.name)}</span><span class="d">${esc(t.desc)}</span><span class="on">${t.name === look.get() ? "on" : ""}</span></li>`).join("")}</ul>`);
    if (!look.set(name)) return say(`theme: no look called '${arg}', try theme`, "err");
    say(`theme: ${name}`, "dim");
  }, { usage: "theme [name]", options: () => NK.theme.list().map((t) => t.name) });
  command("simple gui plain", "plain, scrollable page (no motion)", () => { say("opening simple view — esc to come back", "dim"); tell("simple", true); });
  command("motion pause", "motion on|off — pause the animation", ([arg]) => {
    const want = arg === "on" ? true : arg === "off" ? false : !NK.sky.motion;
    tell("motion", want); say(`motion ${want ? "on" : "off"}`, "dim");
  }, { usage: "motion [on|off]", options: () => ["on", "off"] });
  command("replay", "replay the intro (replay classic for the earlier one)", ([style]) => tell("replay", style), { options: () => ["carve", "classic"] });
  command("sling play game", "", ([mode]) => {
    close();
    if (NK.sky.mode !== "idle") return;
    mode = String(mode).toLowerCase();
    tell("game", ["classic", "wild", "daily"].includes(mode) ? mode : "terminal");
  }, { hidden: true, options: () => ["classic", "wild", "daily"] });
  command("clear cls", "clear the screen (ctrl+l)", () => { out.innerHTML = ""; stopFollowing(); toTop(); });
  command("exit close quit q", "close the terminal", close);

  // ---------- shell manners ----------
  command("history", "commands you've run", () => say(past.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join("\n") || "(empty)"));
  command("echo", "print text", (args) => say(args.join(" ")));
  command("date", "print the date", () => say(new Date().toString()));
  command("hello hi hey", "", () => print(`hey, I'm Nikhil. Type ${button("help")} or click a planet.`), hidden);
  command("rm rmdir mv", "", () => say("rm: permission denied — the universe is read-only.", "err"), hidden);
  command("vim vi nano emacs", "", () => say("read-only universe. (and yes, :q works here too)", "dim"), hidden);
  command(":q :wq", "", close, hidden);
})();
