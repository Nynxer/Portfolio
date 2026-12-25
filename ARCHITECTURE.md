# How it is put together

Plain scripts that share one name, `NK`. No build step, no modules, no framework: it has to work opened straight from disk.
`index.html` lists what every visit needs, in order. Everything else is fetched by `NK.load()` when it is first wanted.

## Who does what
| folder | job | offers |
|---|---|---|
| `js/data.js` | all the words, worlds, projects, links | `NK.data` |
| `js/lib/` | `page` the browser: find, remember, load · `text` splitting, searching, dates (pure) | `NK.page` `NK.load` `NK.text` |
| `js/look/` | `theme` the list of looks · `looks` four painters · `woodblock*` the fifth | `NK.theme` |
| `js/sky/` | the canvas, in this order: `core` shared state and colours · `stage` where things are · `fire` heat, ripples, embers · `worlds` · `shadow` · `grid` · `pendulum` and threads · `arrivals` · `intro` · `sky` the frame loop | `NK.sky` |
| `js/terminal/` | `files` the pretend file system (pure) · `output` the log · `shell` running commands · `terminal` the prompt · later `commands` `grep` `tour` `egg` | `NK.term` |
| `js/site/` | `hero` the words · `route` the address and the keyboard · `simple` the plain page · `main` ties the parts together | `NK.hero` `NK.route` `NK.simple` |
| `js/figure/`, `js/photos.js` | photos as dots with labels | `NK.figure` |
| `js/game/` | Orbit Sling: `core` `wild` `days` `daily` are pure, `draw` paints · `saves` shared state · `board` `hud` `chooser` `result` `levels` `flight` `input` · `game` | `NK.game` |
| `js/blog/`, `js/posts.js` | the notes, only while `blog` is on | `NK.blog` |
| `css/` | `fonts` `base` (colours of every look) `home` `terminal` `screens` · fetched with their part: `simple` `game` `looks` `woodblock` `blog` | |

## Who knows whom
```
data, lib  <-  look  <-  sky  <-  terminal  <-  site
                          ^  game, figure and blog are fetched by site and terminal
```
- An arrow is the only direction a file may reach. Inside a folder, a file uses only the ones before it; its first lines say which.
- The sky, the terminal and the game don't know each other's insides. They call out (`sky.on("open")`, `term.on("cwd")`,
  `route.views`) and `js/site/main.js` decides what happens. One exception: while the game is on, the sky's loop calls
  `NK.game.tick` and `NK.game.draw`.
- What changes and is shared lives in one place per folder: `S` in `sky/core.js`, `T` in `terminal/output.js`, `G` in `game/saves.js`.

## To change …
| what | edit |
|---|---|
| words, a project, a link | one entry in `js/data.js` (the copies for no-script and robots: see the README) |
| a world | one entry in `js/data.js`; from the sixth on also a place for it, a line in `RING` and `RING_STILL` (`js/sky/stage.js`) and in `PHONE_SIZE` and the slots below it |
| a command | one `command()` in `js/terminal/commands.js`; tab, `help <name>` and "did you mean" follow. `HELP` lists the ones worth showing |
| a look | its colours in `css/base.css`, a `stub()` line in `js/look/theme.js`, its painter in `js/look/looks.js` (the contract is at the top) |
| a game level | one entry in `LEVELS` in `js/game/core.js` or `wild.js`; `tests/wild.test.js` says whether it can be solved. (Saved progress is counted by position: a different number of levels starts it afresh) |
| the intro | the list in `buildBeats()`, `js/sky/intro.js` |
| a full-screen view or a new kind of link | one entry in `route.views`, `js/site/main.js` |
| the font | `css/fonts.css`, `FONTS` in `sw.js`, the preload in `index.html` |

## Rules
1. One job per file, said in its first lines: what it does, what it uses, what it offers.
2. A new file goes in `SHELL` in `sw.js`, or `tests/version.test.js` fails. If every visit needs it, also in `index.html`.
3. After any change: `node tools/release.mjs <version>`, then `for t in tests/*.test.js; do node $t; done`.
4. In the frame loop: no reading of layout, and no painting of what has not changed (`grid.js` keeps a picture and repaints the
   dots that differ).
5. Photos of people exist only as coarse dots. Never a finer grid, never the original.
