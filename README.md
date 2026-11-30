# Nikhil — portfolio (static, zero dependencies)

**Live:** https://nynxer.github.io/Portfolio/ (GitHub Pages, deployed from `main`; `.nojekyll` keeps files served as-is)

Open `index.html` directly, or serve the folder with anything (`python -m http.server`).
No build step, no framework, no network requests. ~230 KB total, 57 KB of it the font.

## Edit content
- **Everything about you / projects:** `js/data.js`
  - Two hand-kept copies need the same edit: the `<noscript>` block and JSON-LD in `index.html`, and `llms.txt`.
  - After any CSS/JS change, bump `?v=` on every link in `index.html`.
- **Blog:** write notes in `blog/` (it's an Obsidian vault folder), then run
  `node tools/build-blog.mjs` → regenerates `js/posts.js`.
  - Frontmatter: `title`, `date`, `tags`, `summary`, `placeholder: true`, `draft: true` (hidden)
  - Obsidian syntax works: `[[wikilinks]]`, `#tags`, `> [!note] callouts`, `==highlights==`, tasks, tables
  - `blog/templates/post.md` is a starter template (never published)

## Dev vs prod
- **Prod** = the live site. **Dev** = `localhost`, a file opened directly, or any URL with `?dev`
  (e.g. https://nynxer.github.io/Portfolio/?dev to preview the real deploy).
- `blog` in `js/data.js`: `"dev"` (shown only in dev, current), `true` (shown everywhere), `false` (never).
- `dev: true` on any world or project in `js/data.js` hides it in prod.
- Dot-matrix photos: put originals in `photos-src/` (git-ignored), list them in
  `tools/dotpic.py`, run `python3 tools/dotpic.py`, then add a `figure` to a project in `js/data.js`:
  `{ photo, labels: [[text, x 0–1, y 0–1], …], inset: { photo, label }, caption }`.
  It renders under the project text as a labelled diagram (`js/figure.js`); `person.figure` (photo `me`) shows in `whoami`; `person.really` is the `whoami --really` easter egg.
- When the blog goes live: set `blog: true` and add the Blog line back to `llms.txt`.

## Blog auto-sync
1. In Obsidian, install the **Obsidian Git** plugin and sync your notes into `blog/`.
2. `.github/workflows/github-workflow-blog.yml` rebuilds `js/posts.js` on every push to `blog/**`, and Pages redeploys.

## Files
| file | what |
|---|---|
| `js/sky.js` | dot-matrix canvas: grid, fire, planets, pendulum, intro |
| `js/terminal.js` | the CLI: commands, completion, history, `sudo rm -rf /` easter egg |
| `js/game.js` + `js/sling-core.js` | Orbit Sling (shake / yank the pendulum, or type `sling`) |
| `js/blog.js` + `js/markdown.js` | Obsidian-style blog reader |
| `js/main.js` | wiring, keyboard, simple view, URL hashes |
| `404.html` | standalone "command not found" page for GitHub Pages |
| `tests/sling.test.js` | `node tests/sling.test.js` checks every game level is solvable |

## Deep links
`#/automation` · `#/ai-robotics/pluto` · `#/blog` · `#/blog/pluto` · `#/blog/tag/go` · `#/simple` · `#/sling`

## Keyboard
`/` focus terminal · type anywhere to start · `tab` complete · `↑` history · `esc` back ·
arrows move between planets · on the pendulum, ← → swings it (shake it for a surprise)
