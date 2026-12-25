/* TERMINAL, files — the pretend file system behind ls, cd and cat, made from js/data.js: ~/universe/<world>/<project>.md,
   ~/blog/<note>.md and a few .txt files. Paths are arrays: [] is ~, ["universe", "automation"] is a world.
   Pure: makeFiles(data, posts) needs no page, so tests/files.test.js can run it in node.
   Offers resolve(path, cwd), find(name, cwd) (forgiving), childrenOf(path), worldBy(name), postBy(name), pathOf(path), PAGES. */
(function (root) {
  "use strict";
  // posts() lists the blog notes, or is null while there is no blog
  function makeFiles(data, posts) {
    const worlds = data.worlds, BLOG = !!posts, notes = () => (BLOG && posts()) || [];
    // file → the command that shows it. No prototype on the lookup tables: typing "constructor" must not find Object's own members.
    const PAGES = Object.assign(Object.create(null), {
      "about.txt": "whoami", "contact.txt": "contact", "experience.txt": "experience",
      "skills.txt": "skills", "resume.pdf": "resume"
    });
    const lower = (q, ending) => String(q || "").toLowerCase().replace(ending, "");
    const pathOf = (path) => "~" + (path.length ? "/" + path.join("/") : "");
    const postBy = (q) => { q = lower(q, /\.md$/); return notes().find((p) => p.slug === q || p.title.toLowerCase() === q); };
    const worldBy = (q) => { q = lower(q, /\/$/); return worlds.find((w) => w.id === q || w.name.toLowerCase() === q || (w.aliases || []).includes(q)); };
    // [project, its world], looked for in one world or in all of them
    function projectBy(q, w) {
      q = lower(q, /\.md$/);
      const pool = w ? w.projects.map((p) => [p, w]) : worlds.flatMap((W) => W.projects.map((p) => [p, W]));
      return pool.find(([p]) => p.id === q || p.title.toLowerCase() === q || p.title.toLowerCase().split(" —")[0] === q) || null;
    }

    // what a path leads to: { kind, path, and world, project, post or cmd }
    const home = () => ({ kind: "home", path: [] });
    const aWorld = (w) => ({ kind: "world", path: ["universe", w.id], world: w });
    const aProject = ([p, w]) => ({ kind: "project", path: ["universe", w.id, p.id + ".md"], world: w, project: p });
    const aPost = (p) => ({ kind: "post", path: ["blog", p.slug + ".md"], post: p });
    const aPage = (f) => ({ kind: "file", path: [f], cmd: PAGES[f] });

    // exactly this path, or null
    function resolve(arg, cwd) {
      if (arg == null || arg === "" || arg === "~" || arg === "/" || arg === "~/") return home();
      const parts = arg.startsWith("~") || arg.startsWith("/") ? [] : cwd.slice();
      for (const seg of arg.replace(/^~\/?|^\//, "").split("/")) {
        if (!seg || seg === ".") continue;
        if (seg === "..") parts.pop(); else parts.push(seg);
      }
      const [a, b, c] = parts;
      if (!parts.length) return home();
      if (a === "blog" && BLOG) {
        if (!b) return { kind: "blog", path: ["blog"] };
        const po = postBy(b);
        return po && parts.length === 2 ? aPost(po) : null;
      }
      if (a === "universe") {
        if (!b) return { kind: "universe", path: ["universe"] };
        const w = worldBy(b);
        if (!w || !c) return w ? aWorld(w) : null;
        const pr = projectBy(c, w);
        return pr && parts.length === 3 ? aProject(pr) : null;
      }
      if (parts.length > 1) return null;
      return PAGES[a] ? aPage(a) : PAGES[a + ".txt"] ? aPage(a + ".txt") : null;
    }
    // the same, but a bare name works from anywhere: `cd developer`, `cat tasky`. A name that is both a world's and a project's
    // (`printsmithz`) means the world, unless `reading`: `cat` wants something to read.
    function find(arg, cwd, reading) {
      const r = resolve(arg, cwd);
      if (r) return r;
      const name = String(arg || "").replace(/^.*\//, "");
      const w = worldBy(name), pr = projectBy(name);
      if (w && !(reading && pr)) return aWorld(w);
      if (pr) return aProject(pr);
      const po = postBy(name); if (po) return aPost(po);
      return BLOG && /^blogs?$|^posts?$|^notes$/.test(name) ? { kind: "blog", path: ["blog"] } : null;
    }
    // what `ls` shows there: [{ n: name, dir }]
    function childrenOf(path) {
      if (!path.length) return [{ n: "universe/", dir: true }, ...(BLOG ? [{ n: "blog/", dir: true }] : []), ...Object.keys(PAGES).map((n) => ({ n }))];
      if (path.length === 1 && path[0] === "blog") return notes().map((p) => ({ n: p.slug + ".md" }));
      if (path.length === 1 && path[0] === "universe") return worlds.map((w) => ({ n: w.id + "/", dir: true }));
      const w = path.length === 2 && worldBy(path[1]);
      return w ? w.projects.map((p) => ({ n: p.id + ".md" })) : [];
    }
    return { PAGES, pathOf, postBy, worldBy, projectBy, resolve, find, childrenOf };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = makeFiles;
  else { root.NK = root.NK || {}; root.NK.makeFiles = makeFiles; }
})(typeof window !== "undefined" ? window : globalThis);
