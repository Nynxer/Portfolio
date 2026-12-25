/* SITE, simple view — what a recruiter with 30 seconds needs first: one plain page, also the one that gets printed. Everything
   comes from js/data.js; `featured` there picks the selected work and its order.
   Uses lib/, site/hero (markup), the terminal (figures). Offers NK.simple: show(on), isOpen(), onToggle(f). */
window.NK = window.NK || {};

NK.simple = (function () {
  "use strict";
  const { esc, when } = NK.text, { $ } = NK.page, { markup } = NK.hero;
  const D = NK.data, el = $("#simple");
  let opener = null, told = () => {};

  function build() {
    const P = D.person, L = D.links, about = P.about[0].replace(/\*\*/g, "");
    const ext = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${label}</a>`;
    const plinks = (p) => [p.paper && ext(p.paper, "paper ↗"), p.repo && ext(p.repo, "repo ↗"), p.demo && ext(p.demo, "demo ↗")].filter(Boolean).join(" ");
    const all = D.worlds.flatMap((w) => w.projects.map((p) => ({ p, w })));
    const top = all.filter((x) => x.p.featured).sort((a, b) => a.p.featured - b.p.featured);
    const rest = all.filter((x) => !x.p.featured);
    const first = (s) => (s.match(/^[\s\S]*?\.(?=\s|$)/) || [s])[0];
    const row = (title, meta) => `<div class="s-row"><h3>${esc(title)}</h3><span class="s-meta">${esc(meta)}</span></div>`;
    el.innerHTML = `<div class="simple-in">
      <div class="simple-top"><button type="button" class="pill ghost" id="simple-back">← <span>Back to universe</span></button><button type="button" class="pill ghost" id="simple-print">Print</button></div>
      <header class="s-head">
        <div>
          <h1>${esc(P.name)}</h1>
          <p class="s-line"><span class="s-wide">${esc(about)}</span><span class="s-narrow">${markup(about.replace("AI & Engineering Systems", "^[AIES](AI & Engineering Systems)"))}</span></p>
          ${P.aboutOpen ? `<p class="s-line">${markup(P.aboutOpen.replace(/^\[(.+)\]\([^)]*\)$/, "$1"))}</p>` : ""}
          <div class="links">${["email", "github", "linkedin", "resume"].map((k) => `<a href="${esc(L[k].url)}"${k === "email" ? "" : ' target="_blank" rel="noopener"'}>${esc(k === "email" ? L[k].label : { github: "GitHub", linkedin: "LinkedIn", resume: "Résumé ↗" }[k])}</a>`).join("")}</div>
        </div>
        ${P.figure ? `<div class="s-me"><canvas class="dotfig" role="img" data-fig="@figure" data-bare="${esc(P.name)}, as a dot-matrix photo"></canvas></div>` : ""}
      </header>
      <ul class="o-hl s-hl">${P.highlights.slice(0, 3).map(([a, b]) => `<li><b>${esc(a)}</b> · ${esc(b)}</li>`).join("")}</ul>
      <h2>Selected work</h2>
      <ul>${top.map(({ p, w }) => `<li class="p s-top"><h3>${esc(p.title)} ${plinks(p)}</h3><p>${esc(p.summary)}</p>${p.figure ? `<div class="s-fig"><canvas class="dotfig" role="img" data-fig="${esc(w.id + "/" + p.id)}"></canvas></div>` : ""}<p class="g">${p.tags.map(esc).join(" · ")}</p></li>`).join("")}</ul>
      <h2>Experience</h2>
      <ul>${D.experience.map((e) => `<li class="p">${row(`${e.role} · ${e.org}`, `${when(e.when)} · ${e.where}`)}<p>${esc(e.what)}</p></li>`).join("")}</ul>
      <h2>More projects</h2>
      <ul>${rest.map(({ p }) => `<li class="s-more"><h3>${esc(p.title)} ${plinks(p)}</h3><p>${esc(p.short || first(p.summary))}</p></li>`).join("")}</ul>
      <h2>Education</h2>
      <ul>${D.education.map((e) => `<li class="p">${row(e.what, when(e.when))}<p>${esc(e.org)}</p></li>`).join("")}</ul>
      <h2>Skills</h2>
      <p>${D.skills.map(esc).join(" · ")}</p>
      ${P.languages ? `<h2>Languages</h2>
      <p>${esc(P.languages)}</p>` : ""}
      ${NK.blogOn ? `<h2>Writing</h2>
      <ul id="s-notes"></ul>` : ""}
      <p class="dim" style="margin-top:56px;font-size:12px">Prefer typing? Press <span class="kbd">esc</span> and use the terminal.</p>
    </div>`;
    if (NK.blogOn) NK.load(["js/posts.js"]).then(() => {
      $("#s-notes").innerHTML = NK.posts.map((p) => `<li class="p"><h3><a href="#/blog/${esc(p.slug)}">${esc(p.title)}</a></h3><p>${esc(p.summary)}</p></li>`).join("");
    }, () => {});
    // no word left alone on a last line: tie the last two together
    el.querySelectorAll("p, li, h3").forEach((para) => {
      const walk = document.createTreeWalker(para, NodeFilter.SHOW_TEXT), nodes = [];
      while (walk.nextNode()) nodes.push(walk.currentNode);
      for (let i = nodes.length - 1; i >= 0; i--) {
        const t = nodes[i].textContent.replace(/\s+$/, ""), at = t.lastIndexOf(" ");
        if (at > 0) { nodes[i].textContent = t.slice(0, at) + "\u00a0" + nodes[i].textContent.slice(at + 1); break; }
      }
    });
    $("#simple-back").addEventListener("click", () => show(false));
    $("#simple-print").addEventListener("click", () => window.print());   // a listener, not onclick="": the CSP blocks inline handlers
  }

  function show(on) {
    if (on === !el.hidden) return;
    if (on) {
      if (!el.innerHTML) build();
      opener = document.activeElement;
    }
    el.hidden = !on;
    document.body.style.overflow = on ? "hidden" : "";
    told(on);                                      // main.js: the page behind goes still and out of reach
    if (on) {
      el.scrollTop = 0; el.focus();
      NK.term.drawFigures(el);                     // once it is visible, so the figures can measure their column
    } else (opener && opener.focus ? opener : $("#btn-simple")).focus({ preventScroll: true });
  }
  return { show, isOpen: () => !el.hidden, onToggle: (f) => (told = f) };
})();
