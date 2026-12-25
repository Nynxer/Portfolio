/* ==========================================================================
   TERMINAL — the primary interface. Familiar commands (ls, cd, cat, open,
   help, clear…), tab completion, history, clickable output. Every GUI
   action is routed through here so visitors see the command it ran.
   ========================================================================== */
window.NK = window.NK || {};

NK.term = (function () {
  "use strict";
  const D = NK.data;
  const $ = (s) => document.querySelector(s);
  const term = $("#term"), out = $("#term-out"), form = $("#term-form"), input = $("#term-input");
  const ghost = $("#term-ghost"), psCwd = $("#ps-cwd"), title = $("#term-title"), status = $("#term-status");
  const toggle = $("#term-toggle"), toggleLbl = $("#term-toggle-lbl"), chipsEl = $("#chips");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const hooks = {};
  // Dates as read aloud, never split over two lines: "Nov 2025 –" is "since Nov 2025", "– 2025" is "2025".
  const when = NK.when = (w) => w.replace(/^(.*\S)\s*–$/, "since $1").replace(/^–\s*/, "").replace(/ /g, "\u00a0").replace(/–/g, "–\u2060");   // a dash may break a line even before a hard space
  const tie = (s) => s.replace(/ (\S+)$/, "\u00a0$1");              // no word left alone on a last line
  const V = (document.currentScript && new URL(document.currentScript.src).search) || "";   // "?v=2.1"

  // ---------- filesystem built from data ----------
  const worlds = D.worlds;
  const BLOG = !!NK.blogOn;
  const posts = () => (BLOG && NK.posts) || [];
  const postBy = (q) => { q = String(q || "").toLowerCase().replace(/\.md$/, ""); return posts().find((p) => p.slug === q || p.title.toLowerCase() === q); };
  // No prototype on the lookup tables (FILES, C, the `open` map): typing "constructor" or "__proto__" must not find Object's own members.
  const FILES = Object.assign(Object.create(null), {
    "about.txt": "whoami", "contact.txt": "contact", "experience.txt": "experience",
    "skills.txt": "skills", "resume.pdf": "resume"
  });
  let cwd = [];                                   // [] = ~, ["universe"], ["universe", worldId]
  const pathStr = (p) => "~" + (p.length ? "/" + p.join("/") : "");
  const worldBy = (q) => {
    q = String(q || "").toLowerCase().replace(/\/$/, "");
    return worlds.find((w) => w.id === q || w.name.toLowerCase() === q || (w.aliases || []).includes(q));
  };
  const projBy = (q, w) => {
    q = String(q || "").toLowerCase().replace(/\.md$/, "");
    const pool = w ? w.projects.map((p) => [p, w]) : worlds.flatMap((W) => W.projects.map((p) => [p, W]));
    return pool.find(([p]) => p.id === q || p.title.toLowerCase() === q || p.title.toLowerCase().split(" —")[0] === q) || null;
  };

  // resolve a path → {kind:'home'|'universe'|'world'|'project'|'file', path, world?, project?, cmd?}
  function resolve(arg) {
    if (arg == null || arg === "" || arg === "~" || arg === "/" || arg === "~/") return { kind: "home", path: [] };
    let parts = arg.startsWith("~") || arg.startsWith("/") ? [] : cwd.slice();
    for (const seg of arg.replace(/^~\/?|^\//, "").split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") { parts.pop(); continue; }
      parts.push(seg);
    }
    const [a, b, c] = parts;
    if (parts.length === 0) return { kind: "home", path: [] };
    if (a === "blog" && BLOG) {
      if (!b) return { kind: "blog", path: ["blog"] };
      const po = postBy(b); if (!po || parts.length > 2) return null;
      return { kind: "post", path: ["blog", po.slug + ".md"], post: po };
    }
    if (a === "universe") {
      if (!b) return { kind: "universe", path: ["universe"] };
      const w = worldBy(b); if (!w) return null;
      if (!c) return { kind: "world", path: ["universe", w.id], world: w };
      const pr = projBy(c, w); if (!pr || parts.length > 3) return null;
      return { kind: "project", path: ["universe", w.id, pr[0].id + ".md"], world: w, project: pr[0] };
    }
    if (parts.length === 1 && FILES[a]) return { kind: "file", path: [a], cmd: FILES[a] };
    if (parts.length === 1 && FILES[a + ".txt"]) return { kind: "file", path: [a + ".txt"], cmd: FILES[a + ".txt"] };
    return null;
  }
  // friendly fallback: `cd developer` or `cat tasky` from anywhere
  function resolveLoose(arg) {
    const r = resolve(arg); if (r) return r;
    const name = String(arg || "").replace(/^.*\//, "");
    const w = worldBy(name); if (w) return { kind: "world", path: ["universe", w.id], world: w };
    const pr = projBy(name); if (pr) return { kind: "project", path: ["universe", pr[1].id, pr[0].id + ".md"], world: pr[1], project: pr[0] };
    const po = postBy(name); if (po) return { kind: "post", path: ["blog", po.slug + ".md"], post: po };
    if (BLOG && /^blogs?$|^posts?$|^notes$/.test(name)) return { kind: "blog", path: ["blog"] };
    return null;
  }
  function childrenOf(path) {
    if (!path.length) return [{ n: "universe/", dir: true }, ...(BLOG ? [{ n: "blog/", dir: true }] : []), ...Object.keys(FILES).map((n) => ({ n }))];
    if (path.length === 1 && path[0] === "blog") return posts().map((p) => ({ n: p.slug + ".md" }));
    if (path.length === 1 && path[0] === "universe") return worlds.map((w) => ({ n: w.id + "/", dir: true }));
    if (path.length === 2) { const w = worldBy(path[1]); return w ? w.projects.map((p) => ({ n: p.id + ".md" })) : []; }
    return [];
  }

  // ---------- output helpers ----------
  const R = (cmd, label, cls) => `<button type="button" class="run${cls ? " " + cls : ""}" data-run="${esc(cmd)}">${esc(label == null ? cmd : label)}</button>`;
  const F = (fill, label) => `<button type="button" class="run" data-fill="${esc(fill)}">${esc(label)}</button>`;
  // one prompt everywhere (hero, input, echoed lines): nikhil@universe:~/path$
  const PS = () => `<span class="p-user">nikhil@universe</span><span class="p-dim">:</span><span class="c-path">${esc(pathStr(cwd))}</span><span class="p-dim">$</span> `;
  // After a click or tap: focus the prompt only where there is a mouse, so phones don't pop the on-screen keyboard.
  const focusSoft = () => { if (matchMedia("(pointer:fine)").matches && (!phone.matches || asking())) input.focus({ preventScroll: true }); };
  // Phones keep one row at the bottom: the chips and a >_ button, which swaps the row for the prompt. (CSS; wide screens ignore it.)
  const phone = matchMedia("(max-width:760px)"), dock = $(".term-dock"), askBtn = $("#term-open"), shutBtn = $("#term-shut");
  const asking = () => dock.classList.contains("asking");
  function ask(on) {
    if (asking() === on) return;
    dock.classList.toggle("asking", on); askBtn.setAttribute("aria-expanded", String(on));
    if (on) hooks.ask && hooks.ask();                  // the field has a width now: the placeholder can be measured
  }
  function focusInput() { ask(true); input.focus({ preventScroll: true }); updateGhost(); }
  function shut() { input.value = ""; updateGhost(); ask(false); input.blur(); askBtn.focus({ preventScroll: true }); }
  const openTo = (s) => { const m = String(s).match(/^([^:]{1,20}:)(.*)$/); return m ? `<span class="spice">${esc(m[1])}</span><span class="w">${esc(m[2])}</span>` : `<span class="w">${esc(s)}</span>`; };
  const A = (url, label) => `<a href="${esc(url)}" target="${url.startsWith("mailto:") ? "_self" : "_blank"}" rel="noopener">${esc(label)}</a>`;
  // Focus: only the latest command and its output are at full strength. Older blocks dim; hover one, or tab into it, to read it again.
  let grp = 0;
  function dimOld() { grp++; for (const el of out.children) { el.classList.add("old"); el.classList.remove("fadein", "peek"); } }
  function print(html, cls) {
    const p = document.createElement(/<(ul|div|dl|h\d)/.test(html) ? "div" : "p");
    p.className = "ln" + (cls ? " " + cls : ""); p.dataset.g = grp;
    p.innerHTML = html;
    out.appendChild(p);
    if (html.includes("dotfig")) drawFigs(p);
    follow();
    return p;
  }

  // figures: a labelled dot-matrix photo in the output (js/figure.js).
  // data-fig="world/project" for a project, "@key" for D.person[key] (whoami's photo, the easter egg)
  const figTag = (ref) => `<canvas class="dotfig" role="img" data-fig="${esc(ref)}"></canvas>`;
  // js/figure.js + js/photos.js (~95 KB gzipped) are fetched only when the first figure is shown
  let photos = null;   // null = not asked yet, "loading", "ok", "failed"
  function loadPhotos() {
    if (photos) return;
    photos = "loading";
    const load = (src, done) => { const s = document.createElement("script"); s.src = src; s.onload = done; s.onerror = () => { photos = "failed"; document.dispatchEvent(new Event("nk:photos")); }; document.head.appendChild(s); };
    load("js/figure.js" + V, () => load("js/photos.js" + V, () => { photos = "ok"; document.dispatchEvent(new Event("nk:photos")); }));
  }
  function drawFigs(root) {
    root.querySelectorAll("canvas.dotfig:not([data-done])").forEach((c) => {
      if (!NK.figure || !NK.photos) {
        if (photos === "failed") { c.remove(); return; }
        loadPhotos(); document.addEventListener("nk:photos", () => drawFigs(root), { once: true }); return;
      }
      const ref = c.dataset.fig, [wid, pid] = ref.split("/"), w = worldBy(wid), pr = w && w.projects.find((q) => q.id === pid);
      // photos of people stay dots on purpose: a person's figure never gets a real photo behind it (`full`)
      const me = ref[0] === "@" && D.person[ref.slice(1)];
      const fig = ref[0] === "@" ? me && Object.assign({}, me, { full: null }) : pr && pr.figure;
      c.dataset.done = "1";
      const bare = c.dataset.bare, inLog = out.contains(c);      // data-bare="alt text": the photo alone, no caption
      // in the log a figure also has to fit on screen: at most 56% of what shows between the header and the prompt
      const wide = () => Math.min(640, (c.parentElement || out).clientWidth || 360);
      const tall = inLog ? () => 0.56 * (innerHeight - headerSpace() - dock.offsetHeight - 28) : 0;
      if (!fig || !NK.figure.render(c, bare ? { photo: fig.photo, alt: bare } : fig, wide, tall)) c.remove();
      if (inLog) follow();
    });
  }
  // CLI scrolling: the page scrolls down so the newest command sits just under the header,
  // showing as much of its output as fits (or simply the bottom, when everything fits).
  let lastCmd = null, followRaf = 0;
  const headerSpace = () => (matchMedia("(max-width:760px)").matches ? 76 : 96);
  // a resized window: if the newest output has a figure, bring it back into view (it has just resized itself)
  window.addEventListener("resize", () => { if (lastCmd && out.querySelector(`[data-g="${grp}"] .dotfig`)) requestAnimationFrame(follow); });
  function follow() {
    cancelAnimationFrame(followRaf);
    followRaf = requestAnimationFrame(() => {
      const max = document.documentElement.scrollHeight - innerHeight;
      if (!lastCmd || !lastCmd.isConnected) return;       // nothing was run yet: don't move
      let top = lastCmd.getBoundingClientRect().top + scrollY - headerSpace();
      top = Math.max(0, Math.min(top, max));
      // already there: still say so, or a smooth scroll that is on its way elsewhere (clear, back to top) carries the page off
      window.scrollTo({ top, behavior: reduced || Math.abs(top - scrollY) <= 2 ? "auto" : "smooth" });
    });
  }
  const text = (s, cls) => print(esc(s), cls);

  // ---------- commands ----------
  const C = Object.create(null);
  const def = (names, desc, run, opts) => { names.split(" ").forEach((n, i) => (C[n] = { name: names.split(" ")[0], desc, run, alias: i > 0, ...(opts || {}) })); };

  def("help ? man", "list commands (help <cmd> for one)", (a) => {
    if (a[0] && C[a[0]]) { const c = C[a[0]]; text(`${c.name} — ${c.desc}${c.usage ? "\nusage: " + c.usage : ""}`); return; }
    const main = [["ls universe", "see my projects"], ["cd <world>", "step into a world"], ["cat <project>", "read one project"], ["grep <word>", "find a skill"], ["tour", "30-second walk"], ["theme", "change the look"], ["whoami", "about me + highlights"], ["blog", "notes & build logs"], ["contact", "email, GitHub, LinkedIn"], ["resume", "open my résumé"]].filter(([c]) => BLOG || c !== "blog");
    // never more than nine rows: past that the fun ones join the dim "also:" line
    const fun = main.length > 9 ? main.splice(main.findIndex(([c]) => c === "tour"), 2).map(([c]) => c) : [];
    print(`<div class="help-grid">${main.map(([c, d]) => `<span>${c.includes("<") ? F(c.split(" ")[0] + " ", c) : R(c)}</span><span class="d">${esc(d)}</span>`).join("")}</div>`);
    print(`<span class="dim">also:</span> ${fun.concat(["tree", "experience", "skills", "simple", "motion", "history", "clear"]).map((c) => R(c)).join("  ")}`);
    print(`<span class="dim">everything here is clickable ·</span> <span class="kbd">tab</span> <span class="dim">completes ·</span> <span class="kbd">esc</span> <span class="dim">goes back</span>`);
  });

  def("ls dir ll", "list worlds, projects and files", (a) => {
    const arg = a.filter((x) => !x.startsWith("-"))[0];
    const r = arg ? resolveLoose(arg) : { kind: cwd.length === 0 ? "home" : cwd[0] === "blog" ? "blog" : cwd.length === 1 ? "universe" : "world", path: cwd, world: worldBy(cwd[1]) };
    if (!r) return text(`ls: cannot access '${arg}': No such file or directory`, "err");
    if (r.kind === "home") {
      print(childrenOf([]).map((c) => (c.dir ? R("ls " + c.n.slice(0, -1), c.n) : R("cat " + c.n, c.n))).join("    "));
    } else if (r.kind === "universe") {
      print(`<ul class="o-list">${worlds.map((w, i) => `<li><div class="t"><span class="n">${String(i + 1).padStart(2, "0")}</span>${R("cd " + w.id + " && ls", w.name)}</div><p class="s">${esc(w.tagline)} <span class="dim">${w.projects.length} project${w.projects.length === 1 ? "" : "s"}</span></p></li>`).join("")}</ul>`);
    } else if (r.kind === "world") {
      listWorld(r.world);
    } else if (r.kind === "blog") {
      listBlog();
    } else if (r.kind === "post") {
      print(R("cat blog/" + r.post.slug, r.post.slug + ".md"));
    } else if (r.kind === "project") {
      print(R("cat " + r.path.slice(-1)[0], r.path.slice(-1)[0]));
    } else text(r.path[0]);
  }, { usage: "ls [path]", complete: "path" });

  function listBlog() {
    const ps = posts();
    print(`<p class="o-kicker">blog · written in obsidian</p><h2 class="o-title">Notes & build logs</h2>`);
    print(`<ul class="o-list">${ps.map((p, i) => `<li><div class="t"><span class="n">${String(i + 1).padStart(2, "0")}</span>${R("cat blog/" + p.slug, p.title)}</div><p class="s">${esc(p.summary)}</p><p class="g">${esc(p.date)} · ${p.tags.map((t) => "#" + esc(t)).join(" ")}${p.placeholder ? ' · <span class="am">placeholder</span>' : ""}</p></li>`).join("")}</ul>`);
    print(`<div class="o-actions">${R("blog", "open the blog →")}</div>`);
  }

  function listWorld(w) {
    const n = w.projects.length;
    print(`<p class="o-kicker hl">${String(n).padStart(2, "0")} project${n === 1 ? "" : "s"}</p><h2 class="o-display">${esc(w.name)}</h2><p class="o-body">${esc(w.tagline)} ${esc(w.desc)}</p>`);
    print(`<ul class="o-rows">${w.projects.map((p, i) => `<li><span class="n">${String(i + 1).padStart(2, "0")}</span><div>${R("cat " + p.id, p.title)}<p>${esc(p.summary)}</p></div><span class="g">${p.tags.map(esc).join(" · ")}</span></li>`).join("")}</ul>`);
    const next = worlds[(worlds.indexOf(w) + 1) % worlds.length];
    print(`<div class="o-actions">${R("cd ..", "← all worlds")}${R("cd ../" + next.id + " && ls", "next: " + next.name + " →")}</div>`);
  }

  def("cd", "move into a world (cd developer, cd .., cd ~)", (a, last) => {
    const arg = a[0];
    const r = arg == null ? { kind: "home", path: [] } : resolveLoose(arg);
    if (!r) return text(`cd: no such world or directory: ${arg}  — try ${"ls ~/universe"}`, "err");
    if (r.kind === "project" || r.kind === "file" || r.kind === "post") return text(`cd: not a directory: ${arg} (use cat)`, "err");
    setCwd(r.path);
    // a world on its own shows its projects, like a click does; with more on the line (`cd x && ls`) that part does the talking
    if (r.kind === "world" && last) listWorld(r.world);
  }, { usage: "cd <world>", complete: "dir" });

  def("pwd", "print working directory", () => text("/home/nikhil" + pathStr(cwd).slice(1)));

  def("cat less more", "read a project or file", (a) => {
    if (!a[0]) return text("cat: which file? try " + "ls", "err");
    const r = resolveLoose(a[0]);
    if (!r) return text(`cat: ${a[0]}: No such file`, "err");
    if (r.kind === "file") return run(r.cmd, { echo: false });
    if (r.kind === "post") { text(`opening ${r.post.title} …`, "dim"); hooks.blog && hooks.blog(r.post.slug); return; }
    if (r.kind !== "project") return text(`cat: ${a[0]}: Is a directory — try cd ${a[0]}`, "err");
    const { project: p, world: w } = r;
    print(`<p class="o-kicker">${esc(w.name)} / ${esc(p.id)}.md</p><h2 class="o-title">${esc(p.title)}</h2>${p.figure ? figTag(w.id + "/" + p.id) : ""}<p class="o-body">${esc(p.summary)}</p><p class="o-list g" style="margin:8px 0 0">${p.tags.map(esc).join(" · ")}</p>`);
    const links = [];
    if (p.paper) links.push(A(p.paper, "read the paper ↗"));
    if (p.repo) links.push(A(p.repo, "source ↗"));
    if (p.demo) links.push(A(p.demo, "demo ↗"));
    print(`<div class="o-actions">${links.join("")}${R("cd ~/universe/" + w.id + " && ls", "← " + w.name)}</div>`);
  }, { usage: "cat <file>", complete: "file" });

  def("open xdg-open start", "open a link: resume, github, linkedin, email", (a) => {
    const k = String(a[0] || "").toLowerCase().replace(/\.(pdf|txt|md)$/, "");
    const map = Object.assign(Object.create(null), { resume: "resume", cv: "resume", github: "github", gh: "github", linkedin: "linkedin", email: "email", mail: "email" });
    if (map[k]) { const l = D.links[map[k]]; text(`opening ${l.label} …`, "dim"); window.open(l.url, map[k] === "email" ? "_self" : "_blank", "noopener"); return; }
    if (!a[0]) return text("open: what? try open resume", "err");
    const r = resolveLoose(a[0]);
    if (r && r.kind === "project") return run("cat " + r.project.id, { echo: false });
    if (r && r.kind === "world") return run("cd " + r.world.id + " && ls", { echo: false });
    text(`open: can't find '${a[0]}'`, "err");
  }, { usage: "open <thing>", complete: "open" });

  def("blog notes posts read", "read my notes (Obsidian-style)", (a) => {
    if (!BLOG) return text("blog: still being written, check back soon", "dim");
    const po = a[0] ? postBy(a[0].replace(/^blog\//, "")) : null;
    if (a[0] && !po) return text(`blog: no note called '${a[0]}' — try ls blog`, "err");
    text(po ? `opening ${po.title} …` : "opening the blog — esc to come back", "dim");
    hooks.blog && hooks.blog(po ? po.slug : null);
  }, { usage: "blog [note]", complete: "post" });

  def("tree", "everything at once", () => {
    const lines = ["~", "├── universe/"];
    worlds.forEach((w, i) => {
      const last = i === worlds.length - 1;
      lines.push(`│   ${last ? "└──" : "├──"} ${R("cd " + w.id, w.id + "/")}`);
      w.projects.forEach((p, j) => lines.push(`│   ${last ? "    " : "│   "}${j === w.projects.length - 1 ? "└──" : "├──"} ${R("cat " + p.id, p.id + ".md")}`));
    });
    const fs = Object.keys(FILES);
    fs.forEach((f, i) => lines.push(`${i === fs.length - 1 ? "└──" : "├──"} ${R("cat " + f, f)}`));
    print(lines.join("\n"));
  });

  def("whoami about", "who is Nikhil?", (a) => {
    if (a.some((x) => /^(-r|--?real(ly)?|real(ly)?)$/i.test(x))) return really();
    const P = D.person;
    print(`<h2 class="o-title">${esc(P.name)}</h2><p class="o-kicker" style="margin-top:4px">${esc(P.role)} · ${esc(P.location)}</p>${P.figure ? figTag("@figure") : ""}<p class="o-body">${esc(P.bio[0])} ${esc(P.bio[1])}</p>${P.openTo ? `<p class="o-body">${openTo(P.openTo)}</p>` : ""}${P.languages ? `<p class="o-body dim">speaks ${esc(P.languages)}</p>` : ""}`);
    print(`<ul class="o-hl">${P.highlights.map(([a, b]) => `<li><b>${esc(a)}</b> — ${esc(b)}</li>`).join("")}</ul>`);
    print(`<div class="o-actions">${R("ls universe", "projects")}${R("experience")}${R("contact")}${A(D.links.resume.url, "résumé ↗")}</div>`);
  });
  // easter egg: whoami --really / "who am i really"
  function really() {
    const fig = D.person.really;
    print(`<p class="o-kicker">whoami --really</p>${fig ? figTag("@really") : `<p class="o-body">still me.</p>`}`);
  }
  def("who", "", (a) => (/real/i.test(a.join(" ")) ? really() : run("whoami", { echo: false })), { hidden: true });

  def("experience exp work", "where I've worked and studied", () => {
    print(`<ul class="o-list xp">${D.experience.map((e) => `<li><div class="t"><span class="w">${esc(tie(e.role))}</span><span class="dim">${esc(tie(e.org))}\u00a0·\u00a0${esc(when(e.when))}</span></div><p class="s" style="margin-left:0">${esc(tie(e.what))}</p></li>`).join("")}</ul>`);
    print(`<p class="o-kicker" style="margin-top:14px">education</p>` + D.education.map((e) => `<p class="ln"><span class="w">${esc(tie(e.what))}</span>\u00a0<span class="dim">·\u00a0${esc(tie(e.org.replace(/ — /g, "\u00a0—\u2060\u00a0")))}\u00a0·\u00a0${esc(when(e.when))}</span></p>`).join(""));
  });

  def("skills stack", "tools I actually use", () => print(`<span class="w">${D.skills.map(esc).join(" · ")}</span>\n<span class="dim">see them in use →</span> ${R("tree")}`));

  def("contact", "how to reach me", () => {
    const L = D.links;
    print(`<dl class="kv"><dt>email</dt><dd>${A(L.email.url, L.email.label)}</dd><dt>github</dt><dd>${A(L.github.url, L.github.label)}</dd><dt>linkedin</dt><dd>${A(L.linkedin.url, L.linkedin.label)}</dd><dt>resume</dt><dd>${A(L.resume.url, L.resume.label)}</dd></dl>${D.person.openTo ? `<p class="o-body">${openTo(D.person.openTo)}</p>` : ""}`);
  });
  def("resume cv", "open my résumé (PDF)", () => run("open resume", { echo: false }));
  def("github gh", "open GitHub", () => run("open github", { echo: false }));
  def("linkedin", "open LinkedIn", () => run("open linkedin", { echo: false }));
  def("email mail", "write me an email", () => run("open email", { echo: false }));
  def("ping", "", () => text(navigator.onLine ? "64 bytes from nikhil: still here" : "offline, but still here"), { hidden: true });
  def("cq", "calling any station", () => {
    text("CQ CQ CQ, this is Nikhil, listening.");
    print(`<span class="dim">no licence yet, just a HAM radio workshop, so email gets through faster:</span> ${A(D.links.email.url, D.links.email.label)} <span class="dim">· 73</span>`);
  });

  def("hire", "start an email about a role", () => {
    const subject = "Thesis / internship opportunity (via your portfolio)";
    text(`opening an email to ${D.links.email.label} …`, "dim");
    if (D.person.openTo) text(D.person.openTo, "dim");
    window.open(`${D.links.email.url}?subject=${encodeURIComponent(subject)}`, "_self", "noopener");
  });

  def("theme themes", "change the look", (a) => {
    const T = NK.theme, name = String(a[0] || "").toLowerCase();
    if (!name) {
      print(`<ul class="th-list">${T.list().map((t) => `<li><span class="th-sw" aria-hidden="true">${t.swatch.map((c) => `<i style="background:${esc(c)}"></i>`).join("")}</span><span>${R("theme " + t.name, t.name)}</span><span class="d">${esc(t.desc)}</span><span class="on">${t.name === T.get() ? "on" : ""}</span></li>`).join("")}</ul>`);
      return;
    }
    if (!T.set(name)) return text(`theme: no look called '${a[0]}', try theme`, "err");
    text(`theme: ${name}`, "dim");
  }, { usage: "theme [name]" });

  def("clear cls", "clear the screen (ctrl+l)", () => { out.innerHTML = ""; lastCmd = null; window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" }); });
  def("history", "commands you've run", () => text(hist.map((h, i) => `${String(i + 1).padStart(4)}  ${h}`).join("\n") || "(empty)"));
  def("echo", "print text", (a) => text(a.join(" ")));
  def("date", "print the date", () => text(new Date().toString()));
  def("simple gui plain", "plain, scrollable page (no motion)", () => { text("opening simple view — esc to come back", "dim"); hooks.simple && hooks.simple(true); });
  def("motion pause", "motion on|off — pause the animation", (a) => {
    const want = a[0] === "on" ? true : a[0] === "off" ? false : !NK.sky.motion;
    hooks.motion && hooks.motion(want); text(`motion ${want ? "on" : "off"}`, "dim");
  }, { usage: "motion [on|off]" });
  def("replay", "replay the intro (replay classic for the earlier one)", (a) => { hooks.replay && hooks.replay(a[0]); });
  def("exit close quit q", "close the terminal", () => { close(); });

  // ---------- grep: find a word across projects, experience, skills, highlights and education ----------
  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // Where the words occur in s, as [start, end]. One or two letters must be a whole word, so `grep go` doesn't find
  // "Google". (The character before is checked by hand: lookbehind is a syntax error before Safari 16.4.)
  function spans(s, terms) {
    const re = new RegExp(terms.map((t) => reEsc(t) + (t.length < 3 ? "(?![a-z0-9+])" : "")).join("|"), "gi"), found = [];
    for (let m; (m = re.exec(s)); ) {
      if (m[0].length < 3 && m.index && /[a-z0-9]/i.test(s[m.index - 1])) re.lastIndex = m.index + 1;
      else found.push([m.index, re.lastIndex]);
    }
    return found;
  }
  const has = (s, t) => spans(s, [t]).length > 0;
  function marked(s, terms) {
    let html = "", at = 0;
    for (const [from, to] of spans(s, terms)) { html += esc(s.slice(at, from)) + `<mark class="hit">${esc(s.slice(from, to))}</mark>`; at = to; }
    return html + esc(s.slice(at));
  }
  function searchable() {
    return [
      ...worlds.flatMap((w) => w.projects.map((p) => ({ title: p.title, cmd: "cat " + p.id, where: w.name, world: w.id, lines: [p.summary, p.tags.join(" · "), p.title] }))),
      ...D.experience.map((e) => ({ title: e.role, cmd: "experience", where: "experience · " + e.org, lines: [e.what, `${e.org} · ${e.where} · ${when(e.when)}`, e.role] })),
      ...D.skills.map((s) => ({ title: s, cmd: "skills", where: "skill", lines: [s] })),
      ...D.person.highlights.map(([a, b]) => ({ title: a, cmd: "whoami", where: "highlights", lines: [b, a] })),
      ...D.education.map((e) => ({ title: e.what, cmd: "experience", where: "education", lines: [`${e.org} · ${when(e.when)}`, e.what] }))
    ];
  }
  // the matching worlds stay marked until the next command, Esc, or 8 s without the pointer on the results or a world
  let markT = 0;
  function clearMarks() { if (!markT) return; clearTimeout(markT); markT = 0; NK.sky.highlight([]); }
  function armMarks() { clearTimeout(markT); markT = setTimeout(clearMarks, 8000); }
  document.addEventListener("pointermove", (e) => { if (markT && e.target.closest && e.target.closest(".grep, .planet")) armMarks(); }, { passive: true });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") clearMarks(); }, true);

  def("grep", "find a word in my projects, jobs and skills", (a) => {
    const terms = a.filter((x) => !x.startsWith("-")).map((x) => x.toLowerCase()).filter(Boolean);
    const eg = (w) => R("grep " + w);
    if (!terms.length) return print(`<span class="dim">usage:</span> grep &lt;word&gt;\n<span class="dim">for example</span> ${["python", "go", "robot"].map(eg).join("   ")}`);
    const hits = searchable().filter((it) => terms.every((t) => has(it.lines.join(" "), t)));
    const q = terms.join(" ");
    if (!hits.length) {
      const two = D.skills.slice(0, 2).map((s) => s.toLowerCase());
      return print(`<span class="dim">no matches for ${esc(q)}. Not one of mine, yet.</span>\n<span class="dim">try</span> ${two.map(eg).join(" <span class=\"dim\">or</span> ")}`);
    }
    const count = (s) => terms.filter((t) => has(s, t)).length;
    const lit = [...new Set(hits.map((h) => h.world).filter(Boolean))];
    // on phones the worlds have scrolled away, so name them
    const where = lit.length ? `<p class="dim grep-worlds">worlds: ${lit.map((id) => esc(worldBy(id).name)).join(", ")}</p>` : "";
    print(`<div class="grep"><p class="dim">${hits.length} match${hits.length === 1 ? "" : "es"} for ${esc(q)}</p>${where}<ul class="o-list">${hits.map((it) => {
      const line = it.lines.reduce((best, l) => (count(l) > count(best) ? l : best), it.lines[0]);
      return `<li><div class="t">${R(it.cmd, it.title)}<span class="dim">${esc(it.where)}</span></div>${line === it.title ? "" : `<p class="s">${marked(line, terms)}</p>`}</li>`;
    }).join("")}</ul></div>`);
    if (lit.length) { NK.sky.highlight(lit); armMarks(); }
  }, { usage: "grep <word>", complete: "skill" });

  // ---------- tour: 30 seconds, hands free ----------
  // each world: the pendulum swings over, then its line appears and stays as long as it takes to read, then a breath
  const ARRIVE_MS = 750, STEP_MIN = 3200, BREATH_MS = 400;
  let tourState = null;
  const tourEnd = () => print(`That's the map. Try ${R("grep python")}, or click a world.`);
  // where the worlds sit under the hero (phones, tablets held upright) the caption can reach up over the lower ones:
  // bring the current world into view
  const stacked = () => matchMedia("(max-width:760px), (max-aspect-ratio:10/11)").matches;
  function reveal(el) {
    if (!stacked()) return;
    const name = el.querySelector(".name") || el;
    const over = name.getBoundingClientRect().bottom + scrollY + 12 - (innerHeight - $(".term-dock").offsetHeight);   // 12: the name clears the bar, drift and all
    window.scrollTo({ top: Math.max(0, over), behavior: "smooth" });
  }
  function tour() {
    if (tourState || NK.sky.mode !== "idle") return;
    if (reduced) {
      print(worlds.map((w) => `<span class="w">${esc(w.name)}</span>  <span class="dim">${esc(w.tagline)}</span>`).join("\n"));
      return tourEnd();
    }
    close();
    cancelAnimationFrame(followRaf); lastCmd = null;            // stay at the top: the worlds are the show
    const sky = NK.sky, cap = document.createElement("div");
    cap.className = "tour-cap";
    cap.innerHTML = `<p role="status"></p><span class="tour-dots" aria-hidden="true">${worlds.map(() => "<i></i>").join("")}</span><span class="tour-stop" aria-hidden="true">tap to stop</span>`;
    form.after(cap);                       // under the prompt, where the status line rests: the prompt doesn't move
    document.body.classList.add("staged", "touring");
    input.blur(); sky.setHover(-1); sky.regrow();
    const hint = input.placeholder;
    input.placeholder = matchMedia("(pointer:coarse)").matches ? "tap to stop" : "any key to stop";
    const dots = cap.querySelectorAll("i"), line = cap.querySelector("p");
    let i = 0;
    const step = () => {
      if (i >= worlds.length) { stopTour(); tourEnd(); return; }
      const w = worlds[i], n = i++;
      const then = (ms, f) => (tourState.timer = setTimeout(f, ms));
      dots.forEach((d, k) => d.classList.toggle("on", k === n));
      cap.classList.add("hush");
      sky.aim(n); reveal(sky.planets[n].el);
      then(ARRIVE_MS, () => {
        line.innerHTML = `<b>${esc(w.name)}</b> <span class="tl">${esc(w.tagline)}</span>`;
        cap.classList.remove("hush"); sky.pin(n);
        then(Math.max(STEP_MIN, sky.readMs(`${w.name} ${w.tagline}`)), () => { cap.classList.add("hush"); sky.pin(-1); then(BREATH_MS, step); });
      });
    };
    // any key, click or tap ends it, and does nothing else
    const onKey = (e) => {
      if (["Shift", "Control", "Alt", "Meta"].includes(e.key) || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); e.stopImmediatePropagation(); stopTour();
    };
    const onPoint = (e) => {
      const eat = (c) => { c.preventDefault(); c.stopImmediatePropagation(); };
      window.addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", eat, true), 600);
      e.stopImmediatePropagation(); stopTour();
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPoint, true);
    tourState = { cap, onKey, onPoint, hint, timer: 0 };
    step();
  }
  function stopTour() {
    if (!tourState) return;
    const s = tourState; tourState = null;
    clearTimeout(s.timer);
    window.removeEventListener("keydown", s.onKey, true);
    window.removeEventListener("pointerdown", s.onPoint, true);
    s.cap.remove(); input.placeholder = s.hint;
    if (scrollY > 0 && stacked()) window.scrollTo({ top: 0, behavior: "smooth" });
    document.body.classList.remove("staged", "touring");
    NK.sky.pin(-1); NK.sky.aim(-1); NK.sky.kick();
    focusSoft();
  }
  def("tour", "30-second walk through the worlds", tour);

  // hidden
  def("sling play game", "", (a) => {
    close();
    if (NK.sky.mode !== "idle") return;
    const mode = String(a[0]).toLowerCase();
    hooks.game && hooks.game(["classic", "wild", "daily"].includes(mode) ? mode : "terminal");
  }, { hidden: true });
  def("hello hi hey", "", () => print(`hey, I'm Nikhil. Type ${R("help")} or click a planet.`), { hidden: true });
  def("rm rmdir mv", "", () => text("rm: permission denied — the universe is read-only.", "err"), { hidden: true });
  def("vim vi nano emacs", "", () => text("read-only universe. (and yes, :q works here too)", "dim"), { hidden: true });
  def(":q :wq", "", () => close(), { hidden: true });
  def("sudo", "", (a) => {
    const line = a.join(" ");
    if (/^rm\s+-(rf|fr|r\s*-f)\s+(\/|~|\/\*|~\/universe|universe)\/?\*?\s*$/.test(line) || /^rm\s+-rf\s+--no-preserve-root/.test(line)) return egg();
    text(`[sudo] password for visitor: ········\nnikhil is not in the sudoers file. This incident will be reported.`, "err");
  }, { hidden: true });

  // ---------- EASTER EGG: sudo rm -rf / ----------
  let eggRunning = false;
  // Stage mode: the terminal steps aside (collapses to its prompt) so the effect is
  // visible; each line is echoed in the caption above the prompt, then it reopens.
  function egg() {
    if (eggRunning) return; eggRunning = true;
    const sky = NK.sky, hero = document.querySelector(".hero");
    const say = (msg, cls) => { text(msg, cls); setStatus(`<span class="${cls === "ok" ? "k" : "hot-t"}">${esc(msg)}</span>`); };
    text("[sudo] password for visitor: ········", "dim");
    setTimeout(() => {
      close(); document.body.classList.add("staged"); input.disabled = true;
      say("well… you asked for it.", "err");
      let i = 0;
      const iv = setInterval(() => {
        if (i < worlds.length) { say(`removed '~/universe/${worlds[i].id}/'`, "err"); sky.burst(i); i++; return; }
        clearInterval(iv);
        hero.style.transition = "opacity .8s"; hero.style.opacity = ".08";
        setTimeout(() => say("kernel panic — not syncing: universe not found", "err"), 600);
        setTimeout(() => {
          say("…just kidding. restoring from backup: git stash pop ✓", "ok");
          sky.regrow(); hero.style.opacity = "";
        }, 2400);
        setTimeout(() => {
          document.body.classList.remove("staged"); input.disabled = false; eggRunning = false;
          setStatus("");
          text("achievement unlocked: root of all evil. (psst — the pendulum is also a toy.)", "dim");
          open(); focusSoft();
        }, 4200);
      }, 420);
    }, 500);
  }

  // ---------- state + chrome ----------
  function setCwd(p) {
    const prevW = cwd[1] ? worlds.findIndex((w) => w.id === cwd[1]) : -1;
    cwd = p.slice();
    const w = cwd[1] ? worldBy(cwd[1]) : null, wi = w ? worlds.indexOf(w) : -1;
    if (prevW >= 0 && prevW !== wi) NK.sky.regrow(prevW);
    if (wi >= 0 && wi !== prevW) NK.sky.burst(wi);
    // inside a world the middle of the path is wrapped, so a narrow prompt can drop it (~/automation$) and leave room to type
    psCwd.innerHTML = cwd.length === 2 ? `~/<span class="p-mid">${esc(cwd[0])}/</span>${esc(cwd[1])}` : esc(pathStr(cwd));
    title.textContent = pathStr(cwd);
    renderChips();
    hooks.cwd && hooks.cwd(cwd, w);
  }
  function renderChips() {
    let list;
    if (cwd[0] === "blog") {
      list = [["cd ..", "← back"], ...posts().slice(0, 2).map((p) => ["cat " + p.slug, p.slug]), ["blog", "open blog", 1]];
    } else if (cwd.length === 2) {
      const w = worldBy(cwd[1]), next = worlds[(worlds.indexOf(w) + 1) % worlds.length];
      list = [["cd ..", "← back"], ...w.projects.slice(0, 2).map((p) => ["cat " + p.id, "cat " + p.id]), ["cd ../" + next.id + " && ls", "next world →"]];
    } else if (matchMedia("(max-width:760px)").matches) {
      list = [["ls universe", "projects", 1], ["tour", "tour"], ["whoami", "about"], ["blog", "blog"], ["simple", "simple"]].filter(([c]) => BLOG || c !== "blog");
    } else {
      list = [["ls universe", "projects", 1], ["tour", "tour"], ["whoami", "about"], ["simple", "simple"]];
    }
    chipsEl.innerHTML = list.map(([c, l, h]) => `<button type="button" class="chip${h ? " hl" : ""}" data-type="${esc(c)}" title="runs: ${esc(c)}">${esc(l)}</button>`).join("");
  }

  // There is no window to open or close any more: the log is always part of the page.
  // "open" = the session has output; "close" = scroll back up to ./hello (the log is kept, like scrollback).
  function open() { term.classList.add("open"); }
  function close() {
    if (scrollY > 0) window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    if (cwd.length === 2) setCwd([]);
    hooks.close && hooks.close();
  }
  const isOpen = () => scrollY > 40;

  // ---------- run ----------
  const hist = (() => { try { localStorage.removeItem("nk.hist"); } catch (_) {}   // it used to be kept for good
    try { const h = JSON.parse(sessionStorage.getItem("nk.hist") || "[]"); return Array.isArray(h) ? h.filter((x) => typeof x === "string").slice(-60) : []; } catch (_) { return []; } })();
  let hi = hist.length;
  function tokenize(s) { return (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^["']|["']$/g, "")); }
  // "a && b ; c" → ["a", "b", "c"], but not inside quotes: echo "a; b" stays one command
  function splitCmds(line) {
    const parts = []; let cur = "", q = "";
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === q) q = ""; cur += ch; continue; }
      if ((ch === '"' || ch === "'") && line.indexOf(ch, i + 1) !== -1) { q = ch; cur += ch; continue; }
      if (ch === ";") { parts.push(cur); cur = ""; continue; }
      if (ch === "&" && line[i + 1] === "&") { parts.push(cur); cur = ""; i++; continue; }
      cur += ch;
    }
    parts.push(cur);
    return parts.map((s) => s.trim());
  }

  function run(line, opts) {
    opts = opts || {};
    line = String(line).trim();
    if (!line) return;
    stopTour(); clearMarks();
    if (opts.echo !== false) {
      dimOld();
      const p = print(`${PS()}${esc(line)}`, "cmd");
      open();
      if (opts.history !== false) { if (hist[hist.length - 1] !== line) hist.push(line); if (hist.length > 60) hist.shift(); hi = hist.length; try { sessionStorage.setItem("nk.hist", JSON.stringify(hist)); } catch (_) {} }
      lastCmd = p; follow();
    }
    const parts = splitCmds(line).filter(Boolean);
    for (const [n, part] of parts.entries()) {
      const [cmd, ...args] = tokenize(part);
      if (!cmd) continue;
      const c = C[cmd.toLowerCase()];
      if (c) { c.run(args, n === parts.length - 1); continue; }
      // natural-language-ish fallbacks for non-technical visitors
      const low = part.toLowerCase();
      const r = resolveLoose(low) || resolveLoose(cmd);
      if (r && r.kind === "world") { run(`cd ${r.world.id} && ls`, { echo: false }); continue; }
      if (r && r.kind === "project") { run(`cat ${r.project.id}`, { echo: false }); continue; }
      if (/project|work|portfolio/.test(low)) { run("ls universe", { echo: false }); continue; }
      if (/about|who/.test(low)) { run("whoami", { echo: false }); continue; }
      if (/contact|hire|reach/.test(low)) { run("contact", { echo: false }); continue; }
      const sug = suggest(cmd);
      print(`<span class="err">command not found: ${esc(cmd)}</span>${sug ? ` — did you mean ${R(sug)}?` : ""} <span class="dim">type</span> ${R("help")}`);
    }
    updateGhost();
    hooks.ran && hooks.ran();                       // the address follows what is shown (main.js)
  }

  function lev(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function suggest(cmd) {
    let best = null, bd = 3;
    Object.keys(C).filter((k) => !C[k].hidden).forEach((k) => { const d = lev(cmd.toLowerCase(), k); if (d < bd) { bd = d; best = k; } });
    return best;
  }

  // GUI → CLI: the command types itself at the end of the log, then its output fades in.
  // The log persists like a real terminal (`clear` or ctrl+L wipes it); the newest command scrolls to the top.
  let typing = null;
  function type(cmd) {
    stopTour(); clearMarks();
    if (typing) { clearTimeout(typing); typing = null; const c = out.querySelector(".tcur"); if (c) c.remove(); }
    input.value = ""; updateGhost();
    dimOld();
    const line = print(`${PS()}<span class="typed"></span><span class="tcur" aria-hidden="true"></span>`, "cmd");
    lastCmd = line; open();
    if (hist[hist.length - 1] !== cmd) { hist.push(cmd); if (hist.length > 60) hist.shift(); }
    hi = hist.length; try { sessionStorage.setItem("nk.hist", JSON.stringify(hist)); } catch (_) {}
    const span = line.querySelector(".typed");
    const done = () => {
      typing = null; span.textContent = cmd;
      const c = line.querySelector(".tcur"); if (c) c.remove();
      const from = out.children.length;
      run(cmd, { echo: false });
      [...out.children].slice(from).forEach((el) => el.classList.add("fadein"));
    };
    if (reduced) return done();
    let i = 0;
    const tick = () => { span.textContent = cmd.slice(0, ++i); if (i < cmd.length) typing = setTimeout(tick, 14); else typing = setTimeout(done, 110); };
    typing = setTimeout(tick, 60);
  }

  // ---------- completion ----------
  function candidates(val) {
    const toks = val.split(/\s+/);
    if (toks.length <= 1) return Object.keys(C).filter((k) => !C[k].hidden && !C[k].alias && k.startsWith(toks[0].toLowerCase())).map((k) => k + " ");
    const cmd = C[toks[0].toLowerCase()];
    const cur = toks[toks.length - 1], head = toks.slice(0, -1).join(" ") + " ";
    let pool = [];
    const dirPart = cur.includes("/") ? cur.slice(0, cur.lastIndexOf("/") + 1) : "";
    const base = dirPart ? resolve(dirPart) : { path: cwd };
    if (base) pool = childrenOf(base.path).map((c) => dirPart + c.n);
    if (!dirPart && cwd.length === 0) pool = pool.concat(worlds.map((w) => w.id + "/"));       // cd developer from ~
    if (cmd && cmd.complete === "open") pool = ["resume", "github", "linkedin", "email"];
    if (cmd && cmd.complete === "post") pool = posts().map((p) => p.slug);
    if (cmd && cmd.complete === "dir") pool = pool.filter((p) => p.endsWith("/")).concat(["..", "~"]);
    if (cmd && cmd.name === "motion") pool = ["on", "off"];
    if (cmd && cmd.name === "replay") pool = ["carve", "classic"];
    if (cmd && cmd.name === "theme") pool = NK.theme.list().map((t) => t.name);
    if (cmd && cmd.complete === "skill") pool = D.skills;
    if (cmd && cmd.name === "sling") pool = ["classic", "wild", "daily"];
    if (cmd && cmd.name === "help") pool = Object.keys(C).filter((k) => !C[k].hidden && !C[k].alias);
    return [...new Set(pool)].filter((p) => p.toLowerCase().startsWith(cur.toLowerCase())).map((p) => head + p);
  }
  // Block cursor: the browser's own caret is hidden (caret-color in the CSS) and this block sits at the typing position.
  function placeCur() {
    const el = placeCur.el || (placeCur.el = document.querySelector(".term-cur"));
    if (!el) return;
    const m = placeCur.m || (placeCur.m = document.createElement("canvas").getContext("2d")), cs = getComputedStyle(input);
    m.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const w = m.measureText("0").width || 8.4, i = input.selectionDirection === "backward" ? input.selectionStart : input.selectionEnd;
    el.style.transform = `translateX(${(i * w - input.scrollLeft + 2).toFixed(1)}px)`;      // 2px clear of the last character
  }
  function updateGhost() {
    placeCur();
    const v = input.value;
    term.classList.toggle("typing", !!v);
    if (!v || document.activeElement !== input) { ghost.innerHTML = ""; return; }
    const c = candidates(v)[0];
    ghost.innerHTML = c && c.toLowerCase().startsWith(v.toLowerCase()) && c !== v ? `<span class="typed">${esc(v)}</span>${esc(c.slice(v.length))}` : "";
  }
  function complete() {
    const v = input.value, c = candidates(v);
    if (!c.length) return;
    if (c.length === 1) { input.value = c[0]; updateGhost(); return; }
    // common prefix, then show options
    let pre = c[0];
    for (const s of c) while (!s.toLowerCase().startsWith(pre.toLowerCase())) pre = pre.slice(0, -1);
    if (pre.length > v.length) { input.value = pre; updateGhost(); return; }
    lastCmd = print(`<span class="dim">${c.map((s) => esc(s.split(/\s+/).filter(Boolean).pop())).join("   ")}</span>`); open(); follow();
  }

  // ---------- events ----------
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const v = input.value; input.value = ""; ghost.innerHTML = ""; placeCur();
    if (phone.matches) { input.blur(); ask(false); }      // the log takes the screen back, the chips return
    if (!v.trim()) { if (!isOpen()) run("help"); return; }
    run(v);
  });
  input.addEventListener("input", updateGhost);
  input.addEventListener("focus", updateGhost);
  input.addEventListener("blur", () => {
    ghost.innerHTML = "";
    setTimeout(() => { if (!input.value.trim() && !form.contains(document.activeElement)) ask(false); }, 0);   // left empty: back to the chips
  });
  input.addEventListener("keydown", (e) => { if (e.key === "Escape" && phone.matches) { e.preventDefault(); e.stopPropagation(); shut(); } });
  form.querySelectorAll("button").forEach((b) => b.addEventListener("pointerdown", (e) => e.preventDefault()));   // ↵ and × keep the keyboard up
  askBtn.addEventListener("click", focusInput);
  shutBtn.addEventListener("click", shut);
  phone.addEventListener("change", renderChips);
  input.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && input.value) { e.preventDefault(); complete(); }
    else if (e.key === "ArrowRight" && ghost.textContent && input.selectionStart === input.value.length) { e.preventDefault(); complete(); }
    else if (e.key === "ArrowUp") { if (hist.length) { e.preventDefault(); hi = Math.max(0, hi - 1); input.value = hist[hi] || ""; updateGhost(); } }
    else if (e.key === "ArrowDown") { e.preventDefault(); hi = Math.min(hist.length, hi + 1); input.value = hist[hi] || ""; updateGhost(); }
    else if (e.key === "l" && e.ctrlKey) { e.preventDefault(); run("clear", { echo: false }); }
    else if (e.key === "c" && e.ctrlKey && !window.getSelection().toString()) { e.preventDefault(); print(`${PS()}${esc(input.value)}^C`, "cmd"); input.value = ""; updateGhost(); }
  });
  const peek = (e, on) => { const l = e.target.closest && e.target.closest(".ln.old"); if (l) out.querySelectorAll(`.ln[data-g="${l.dataset.g}"]`).forEach((x) => x.classList.toggle("peek", on)); };
  out.addEventListener("mouseover", (e) => peek(e, true)); out.addEventListener("mouseout", (e) => peek(e, false));
  out.addEventListener("focusin", (e) => peek(e, true)); out.addEventListener("focusout", (e) => peek(e, false));
  ["input", "keyup", "click", "focus", "blur", "select"].forEach((ev) => input.addEventListener(ev, placeCur));
  input.addEventListener("keydown", () => requestAnimationFrame(placeCur));
  document.addEventListener("selectionchange", () => { if (document.activeElement === input) placeCur(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeCur);
  out.addEventListener("click", (e) => {
    const f = e.target.closest("[data-fill]");
    if (f) { input.value = f.dataset.fill; focusInput(); return; }
    const b = e.target.closest("[data-run]"); if (!b) return;
    type(b.dataset.run);
    focusSoft();
  });
  chipsEl.addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (b) type(b.dataset.type); });
  toggle.addEventListener("click", () => {
    if (isOpen()) close();
    else { if (!out.children.length) run("help"); open(); input.focus({ preventScroll: true }); }
  });

  const DEFAULT_STATUS = `<span class="kbd">tab</span> complete <span class="kbd">↑</span> history <span class="kbd">esc</span> back to top`;
  // The keyboard tips are the idle status. At rest (top of the page, nothing typed) they are hidden by the CSS; a real message always shows.
  // Idle, the slot holds two things and the CSS shows one: the resting line on the home screen, the keyboard tips once you type or scroll.
  let rest = "";
  function setStatus(html) { status.innerHTML = html || `<span class="st-rest">${rest}</span><span class="st-tips">${DEFAULT_STATUS}</span>`; status.classList.toggle("idle", !html); }
  function setRest(html) { rest = html; setStatus(""); }
  setStatus("");
  status.addEventListener("click", (e) => { const b = e.target.closest("[data-run]"); if (b) { type(b.dataset.run); focusSoft(); } });

  // A clean log (the replay): no output, ~, top of the page at once. What you've typed, now or before, stays.
  function wipe() {
    stopTour(); clearMarks();
    if (typing) { clearTimeout(typing); typing = null; input.value = ""; updateGhost(); }   // a command typing itself goes too
    cancelAnimationFrame(followRaf); lastCmd = null;
    out.innerHTML = "";
    if (cwd.length) setCwd([]);
    term.classList.remove("open"); setStatus("");
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  // A clean home, for someone coming back after a while: the prompt is empty too.
  function reset() {
    wipe();
    input.value = ""; updateGhost(); ask(false); input.blur();
  }

  renderChips();
  return {
    reset, wipe,
    run, type, open, close, isOpen, drawFigs, focus: focusInput, focusSoft, input, setStatus, setRest,
    get cwd() { return cwd.slice(); }, on: (k, f) => (hooks[k] = f), resolveLoose
  };
})();
