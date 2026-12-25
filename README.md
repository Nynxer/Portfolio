# Nikhil — portfolio (static, zero dependencies)

**Live:** https://nynxer.github.io/Portfolio/ (GitHub Pages, deployed from `main`; `.nojekyll` keeps files served as-is)

Open `index.html` directly, or serve the folder with anything (`python -m http.server`).
No build step, no framework, no requests to anyone else. About 270 KB gzipped, the dot photos and the fonts being the big ones.
Fonts, all self-hosted: JetBrains Mono for everything typed or terminal (and the headline), Space Grotesk 500 for the names of things (worlds, projects, view headings), Doto for the logo.

## What's in it
- A terminal and a dot-matrix universe of five worlds. `help` lists the commands.
- `theme` changes the look: `universe` (default), `woodblock` (sky lanterns, day and night by your clock), `epaper`, `amber`, `phosphor`, `subpixel`.
  The choice is remembered; `?theme=<name>` picks one for a visit, `?wood=day|night` forces the hour.
- `grep <word>` searches projects, jobs and skills and marks the matching worlds. `tour` walks through them in 30 seconds; any key stops it.
- `sling` is a small gravity game: Classic (five levels) or Wild Orbits (ten, each world with its own rule). `sling classic` and `sling wild` go straight in.
- `sling daily` is one Orbit Sling level a day (UTC), the same for everyone, numbered from 1 January 2027 (before that: practice, #0).
- Simple view: one plain page for a quick read or for printing.
- Works offline after the first visit (https and localhost).

## Edit content
- **Everything about you / projects:** `js/data.js`
  - Home lines: `person.about` (two lines), `aboutShort` (phones) and `aboutOpen`. Markup: `**bold**`, `{{accent}}`,
    `[words](command)` is a link that runs the command, `^[SHORT](in full)` an abbreviation. The simple view builds its
    first two lines from `about[0]` and `aboutOpen`; `openTo` is the longer line in `whoami` and `contact`.
  - `featured: 1…3` puts a project under "Selected work"; `short` is its one line under "More projects".
  - Two hand-kept copies need the same edit: the `<noscript>` block and JSON-LD in `index.html`, and `llms.txt`.
  - After any CSS/JS change, bump `VERSION` in `sw.js` and every `?v=` in `index.html` to match, then run `node tests/version.test.js`.
    A new file in `css/` or `js/` also goes in `SHELL` in `sw.js` (the same test checks).
- **Blog:** write notes in `blog/` (it's an Obsidian vault folder), then run
  `node tools/build-blog.mjs` → regenerates `js/posts.js`.
  - Frontmatter: `title`, `date`, `tags`, `summary`, `placeholder: true`, `draft: true` (hidden)
  - Obsidian syntax works: `[[wikilinks]]`, `#tags`, `> [!note] callouts`, `==highlights==`, tasks, tables
  - `blog/templates/post.md` is a starter template (never published)

## Dev vs prod
- **Offline:** `sw.js` keeps one copy per version. Pages and `js/posts.js` come from the network first (3 s, then the copy),
  everything with `?v=` from the copy first. It isn't registered from `file://` or when the browser asks to save data.
  While developing on localhost, tick "Update on reload" in devtools, or you will see cached files.
- **First paint:** the inline script in `index.html` only picks the saved look; `style.css` holds every look's colours, and a look's
  other files are fetched when it is on. Change that script and `tests/version.test.js` prints the new CSP hash.
- **Coming back:** a reload, the back button, or a tab left for half an hour starts at a clean home (command history lasts for
  the visit only; theme, pause and the daily result are remembered). Links still open what they name: only addresses the site
  wrote itself are dropped, and those are marked in `history.state`.
- **Prod** = the live site. **Dev** = `localhost`, a file opened directly, or any URL with `?dev`
  (e.g. https://nynxer.github.io/Portfolio/?dev to preview the real deploy).
- `blog` in `js/data.js`: `"dev"` (shown only in dev, current), `true` (shown everywhere), `false` (never).
- `dev: true` on any world or project in `js/data.js` hides it in prod.
- Dot-matrix photos: put originals in `photos-src/` (git-ignored), list them in
  `tools/dotpic.py`, run `python3 tools/dotpic.py`, then add a `figure` to a project in `js/data.js`:
  `{ photo, labels: [{ title, note, at: [x 0–1, y 0–1], screen }], screen: { title, status, items }, caption }`
  (`screen` draws the device's menu under the label marked `screen: true`; the other options are listed at the top of `js/figure.js`).
  Photos of people stay dots on purpose. A click opens a figure large. To have the real photo of a thing appear there, put the original in `photos-src/`, run
  `python3 tools/dotpic.py --full`, and copy the printed `full: { src, w, h }` line into the figure. It loads only on a click.
  It renders under the project text as a labelled diagram (`js/figure.js`); `person.figure` (photo `me`) shows in `whoami`; `person.really` is the `whoami --really` easter egg.
- When the blog goes live: set `blog: true` and add the Blog line back to `llms.txt`.

## Blog auto-sync
1. In Obsidian, install the **Obsidian Git** plugin and sync your notes into `blog/`.
2. `.github/workflows/github-workflow-blog.yml` rebuilds `js/posts.js` on every push to `blog/**`, and Pages redeploys.

## Files
| file | what |
|---|---|
| `js/data.js` | all the content |
| `js/sky.js` | the canvas: dot grid, fire, worlds, pendulum, intro |
| `js/terminal.js` | the CLI: commands, `grep`, `tour`, completion, history, `sudo rm -rf /` easter egg |
| `js/theme.js` + `css/themes.css` | the theme registry (the plug-in contract is at the top of `theme.js`) and the looks' styles |
| `js/theme-looks.js` | amber, phosphor, epaper and subpixel painters, fetched when one is on |
| `js/theme-woodblock.js` + `css/theme-woodblock.css` | the woodblock theme: land, water and sky lanterns |
| `js/game.js`, `js/sling-*.js` | Orbit Sling (shake / yank the pendulum, or type `sling`): `core` physics and Classic, `wild` the five world rules, `daily` the daily and Friday levels, `draw` the board |
| `js/figure.js` + `js/photos.js` | the dot-matrix photos |
| `js/blog.js` + `js/markdown.js` | Obsidian-style blog reader |
| `js/main.js` | wiring, keyboard, simple view, URL hashes, offline registration |
| `sw.js` + `manifest.webmanifest` + `img/icon.svg` | offline copy |
| `404.html` | standalone "command not found" page for GitHub Pages |
| `tests/` | `for t in tests/*.test.js; do node $t; done`: levels are solvable, the daily generator, version and precache list, the offline worker |

## Deep links
`#/automation` · `#/ai-robotics/pluto` · `#/whoami` · `#/experience` · `#/contact` · `#/blog` · `#/blog/pluto` · `#/blog/tag/go` · `#/simple` · `#/sling` · `#/sling-classic` · `#/sling-wild` · `#/sling-daily`

## Keyboard
`/` focus terminal · type anywhere to start · `tab` complete · `↑` history · `esc` back ·
arrows move between planets · on the pendulum, ← → swings it (shake it for a surprise)
