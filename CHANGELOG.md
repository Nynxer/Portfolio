# Changelog

## v2.2 (25 Dec 2026)
- Orbit Sling: the stars moved. On every level, and every day, one good shot can now take all three; an ordinary winning shot takes fewer. Stars already collected stay yours
- The stars look the same in the top row as on the board, and one line says what they are for
- The daily level climbs through the week: gentle on Monday, a crowd on Wednesday, odd skies on Friday and Saturday, the big one on Sunday. From Wednesday on the stars lie on a harder way than the usual one
- Snapping the pendulum for the first time starts a level at once. After it, and every time from then on, there is a choice of Classic, Wild Orbits and Daily, and the daily has a way back to it
- Fixed: stars kept the colours of the look before when the look was changed
- Lighter and quicker to start: the first paint no longer waits for the fonts, and commands, simple view, photos and the game are fetched when they are wanted. The photos are a third smaller, dot for dot the same
- The background repaints only the dots that changed
- Under the hood: the few very large files are now many small ones, one job each. `ARCHITECTURE.md` says where to change what
- Fixed: `cat printsmithz` opens the project instead of saying it is a directory

## v2.1 (25 Dec 2026)
Orbit Sling grew up a little.

- `sling` (or snapping the pendulum) now asks first: Classic (one rule: gravity, the five levels as before) or Wild Orbits, ten new levels where every world has a mind of its own. `sling classic`, `sling wild` and `sling daily` skip the question
- Wild Orbits: Automation keeps a schedule, AI & Robotics takes one step of gradient descent after each miss, 3D Printing builds a wall you can bounce off, Tinkering catches you and throws you on, Hackathons pulls in sprints
- Both modes: the last three misses stay as faint trails, three optional stars on every level, a moment of slow motion on a near miss
- A level list, your progress kept, "show me a hint" after six misses and "skip" after ten. A miss costs nothing
- Friday's daily level has one odd rule. The other days are the same levels as before, now with stars. A quiet line counts days in a row
- The game is painted in whichever look you are in, woodblock with its own sky lanterns. World names sit under the worlds, and each level fills as much of the screen as it can
- Phones: drag anywhere to aim, held upright or sideways

Honest limits
- A screen reader is told what happens, but aiming still needs eyes
- Checked in Chromium only, with emulated phones and tablets, not on real devices

## v2.0.5 (25 Dec 2026)
- The worlds and their names drift smoothly again. In v2.0.3 they hopped from pixel to pixel, and their lit side turned in steps

## v2.0.4 (25 Dec 2026)
- Intro: the lines under the name fade in one right after the other, without the long wait in between

## v2.0.3 (24 Dec 2026)
The worlds catch the light.

- At rest each world makes room for its name, and the side towards the flame is a little brighter. The names are set in Space Grotesk, one size
- Point at a world and it fills with fine dots, its symbol a dark gap in the light. The torch goes on past it and throws the symbol behind (where there is room)
- The flame is drawn twice as fine: warm at the bob, cooling into cyan sparks. In `subpixel` it reads orange
- Names of things (projects, view headings) use Space Grotesk too; everything typed stays in the terminal face
- Faint greys and the finished `./hello` are readable, the header buttons are finger-sized, nothing is smaller than 12px
- Fixed an error when resizing or printing the simple view
- Replay (button and command) clears the log and starts the intro at the top, where you can see it

## v2.0.2 (24 Dec 2026)
The photos, redone.

- Sharper (the dots sit on whole pixels), a little brighter in the dark looks, with soft gaps and soft edges
- Inkiniki's screen is drawn with its real menu, two short labels and metro-map lines
- `whoami --really` is readable: "outside" from my face, "inside" from my heart a beat later
- Figures have more room, fit the screen and open large on a click. Inkiniki's turns into the real photo there; photos of me stay dots
- `cat inkiniki` shows the photo right under its title
- They print now, in black on white

## v2.0.1 (24 Dec 2026)
The intro says one thing at a time.

- While there is something to read, everything else holds still; when there is nothing, the motion runs fast. The name, then each fact for as long as it takes to read, then the swing line, then the worlds, named one by one, then the prompt, and "Open to" last
- No ripple crosses the text any more
- If you are already ahead of it (over the worlds, scrolling, tabbing on) it plays faster and hands over the prompt. Any key or tap still skips, and what you type is kept
- `tour` lets the pendulum arrive before the caption, and pauses between worlds
- The sky lanterns rise into place one by one

## v2.0 (24 Dec 2026)
A calmer home, a few things to play with, other looks, and it works offline.

Home
- Two short lines under the name, and "Open to" resting under the prompt. The intro is quicker and text no longer moves once it is on screen
- Header: Projects, Experience, About. Contact lives in the terminal and behind the icons
- Phones: the five worlds ring the pendulum, one row of buttons at the bottom, `>_` opens the prompt
- `cd <world>` now lists what's in it
- New link preview image

Simple view
- Reordered for a 30-second read: who, what I'm after, selected work, experience, then the rest. Photo at the top, prints cleanly

New in the terminal
- `grep <word>` finds a skill and marks the worlds that have it
- `tour` walks through the five worlds, any key stops it
- `sling daily`: one level a day, the same for everyone, with a result you can copy
- `theme`: `woodblock` (sky lanterns over a printed landscape, day and night), `epaper` (four greys, like Inkiniki), `amber`, `phosphor` and `subpixel`. The default look is unchanged

Offline
- The site opens without a connection after one visit. A new release shows on the next visit online; blog notes are always fetched fresh when there is a network
- Nothing is stored for visitors whose browser asks to save data

Coming back
- A reload, the back button or a tab left for half an hour now starts at a clean home instead of reopening the last world, with one soft fade instead of the typed intro
- The address no longer keeps saying where you were once you have left. Shared links open as before
- Command history lasts for the visit only
- A first visit no longer downloads the other looks or the game; they are fetched when first used

Fixes
- Phones: a command could leave the page at the top instead of at its output
- Older Safari (before 16.4) would have stopped on two bits of pattern matching
- If the scripts fail to load, the terminal no longer stays hidden

Honest limits
- The offline copy downloads the photos too, whether or not you ever look at them
- Themes other than the default have been checked in Chromium, not yet in Safari or Firefox

## v1.12 (30 Nov 2026): zen home screen
One thing holds the eye at a time. Nothing was removed; the secondary text now appears when you reach for it.
- The two `#` hint lines above the prompt are gone; the prompt's placeholder carries the hint ("click a world, or type help")
- The keyboard tips (tab, ↑, esc) are hidden at rest and fade in once you type or scroll into the log
- Worlds show only their name; the project count moved to the status line you get when you hover or focus a world
- `./hello` dims once the intro has run, so the headline leads
- Touch: only the first chip is outlined, the rest are plain
- Header and both bio lines are unchanged
- New link preview image

## v1.11.2 (30 Nov 2026): QA and security pass
Security
- Links can no longer run terminal commands. A `#/…` link used to be typed into the terminal as-is, so a crafted link could print text as if I'd written it (`#/clear && echo …`), open the visitor's mail app (`#/hire`) or pop the résumé tab. Links now only navigate: a world, a project, `whoami`, `contact`, `experience`, `skills`, `help`, `tree`, the simple view, the game, the blog. Anything else opens the home page
- Blog markdown: an address that starts with a control character is checked the way a browser reads it (it could have slipped a `javascript:` link past the filter; the CSP also blocks those)

Fixes
- Simple view: the Print button did nothing (its inline `onclick` was blocked by the site's own Content Security Policy)
- Terminal: typing `constructor` or `__proto__` (also `open constructor`, `help constructor`, `cat constructor`) crashed the command or printed nonsense; in dev mode `#/blog/constructor` crashed the blog
- Phones and small screens: inside a world the prompt left 4 to 12 characters to type in (none at all on a phone held sideways). A narrow prompt now drops the user name, then the middle of the path (`~/ai-robotics$`)
- A link to a project (`#/ai-robotics/pluto`) kept only the world in the address bar
- `echo "a; b"` was split at the semicolon inside the quotes
- Orbit Sling: Ctrl+R (reload) was swallowed as "restart"; a touch the browser cancels no longer leaves the aim stuck
- Simple view and blog: Tab could reach the hidden page behind them; it is now inert while they are open
- Link preview: a leftover second `twitter:card` tag overrode the large-image one
- Saved history that isn't a list no longer breaks the terminal
- Housekeeping: removed a stray Python cache file from the repo, `sitemap.xml` date, a misplaced comment in `js/data.js`

## v1.11.1 (30 Nov 2026)
- Fix (phones): tapping "esc quit" in Orbit Sling opened the simple view (or the résumé) instead of leaving the game. The hidden header's buttons were still tappable and sat on top of the quit button; they're now switched off while the game runs, and the quit button sits above the header

## v1.11 (30 Nov 2026)
- Photos are live: the dot-matrix figures (Inkiniki, `whoami`, the easter egg) now show on the live site, not just in dev mode. `js/figure.js` and `js/photos.js` (~95 KB gzipped) are fetched only when the first figure is shown; if they fail, the text shows without the photo
- `whoami` shows a big dot-matrix photo (Oudegracht, Utrecht) under the name, drawn like the Inkiniki figure: full colour, about 150 dots wide, background kept and faded at the edges, with a caption
- The photo no longer forms in the background dots at the hub, and the pendulum stays put while you read `whoami`
- Easter egg: `whoami --really` (or `who am i really`) shows the tiger photo, captioned "outside :D · inside (°□°;)"
- Link preview: `img/og.png` (1200×630 hero screenshot) as `og:image`, so LinkedIn and others show a card
- `tools/dotpic.py`: keeps grids whose original isn't on this machine, and `vignette:x,y` moves the fade's centre

## v1.10 (25 Nov 2026)
- New copy for the worlds, from the CV: Automation (was Developer), AI & Robotics, 3D Printing, Tinkering (was Curious Builder), Hackathons. Old names still work in `cd` and links
- Real projects in the worlds: Motorola job scheduler and audit automation, Dhruva drafting scripts, attendance system, BEL PDF summariser, Inkiniki written up properly
- Pluto links to the IEEE paper (terminal, simple view, no-JS page, llms.txt)
- `dev: true` on a world or project hides it on the live site; the abandoned Go projects and Home NAS are marked
- Dev mode only: dot-matrix photos for `whoami` and Inkiniki (`tools/dotpic.py` builds `js/photos.js`; prod never downloads it). On wide screens the photo forms in the background dots at the hub, behind the worlds (clicks pass through), and the pendulum is put away; the next command, Esc or a click on a world clears it. On phones it sits inline, left of the name, like neofetch
- Experience: Mercor from Nov 2025, PrintSmithz and Dhruva added; skills match the CV; languages line in `whoami`
- Projects without a repo no longer show a generic "more on github" link
- While a photo shows, the orbit holds, the worlds shrink a little and step back, and the photo is sized to the free middle with a gap round it (never under a world); if there's no room it sits inline instead
- Fix: world labels scale with their circle and no longer spill out of the smaller ones
- Project figures (dev mode): `cat inkiniki` shows the device in hand as a dot-matrix photo, with dotted leader lines to the parts, an inset of the real menu screen and a one-line caption. Phones get numbered pins and a legend. Set up once in `js/figure.js`, so any project can have one
- Hidden command: `cq`

## v1.9.3 (25 Nov 2026)
- Dev / prod: the blog is hidden on the live site until the posts are real (`blog: "dev"` in `js/data.js`). It shows in dev mode: on localhost, from a file opened directly, or with `?dev` on the URL. In prod the Blog nav button, `blog/` in `ls`, the help and chip entries, the simple view's Writing section and `#/blog` links are gone; `blog` replies that it's still being written

## v1.9.2 (10 Nov 2026)
- The pin the pendulum hangs from is in the accent colour, matching the colon

## v1.9.1 (10 Nov 2026)
- Fix: the orbit no longer starts and brakes again when a world bursts. It holds still from the click, stays still while a world is open, and picks up gently when it closes; the turning and each world's drift now ease together
- Fix: a mouse click's focus no longer keeps a world lit; keyboard focus still does
- The colon is in the accent colour, and its spark turns orange on the way to the hub; one or two dots at the core of the flame carry the accent
- The cursor sits clear of the text: 2 px in the prompt, more beside the headline

## v1.9 (10 Nov 2026)
- Desktop: the worlds revolve slowly round the pendulum (about four minutes a turn), unevenly spaced and each with a little wander; slightly larger and brighter at the front, with a few pixels of parallax against the mouse. The orbit holds still while a world is hovered or open
- Birth: the loops are clearly different sizes again, so the cut rings are concentric; discs spiral outward into orbit and no longer fall (phones unchanged)
- The beam now comes from the pendulum's flame; clicking a world sends an ember from the flame to it before it bursts
- Terminal: older output dims to about a third, so only the latest command is in focus; hover or tab into a block to read it again
- Cursor: a thin column of square dots with a phosphor-style blink
- A third colour (hot magenta) on the interface only: cursor, hovered links, bullets, the "Open to:" label, selection. `accent` in `js/data.js` switches it to lime or violet

## v1.8 (10 Nov 2026)
- Layout: the colon's spark swings across to a hub at the centre of the worlds and the pendulum hangs there. The worlds sit in a ring round it, cut at the hub and flung outward; a faint thread links the colon to the hub. Text stays left, worlds right
- Desktop: the pendulum and worlds stay in view while the terminal log scrolls
- Phones: worlds in a 3 + 2 grid with the symbol inside each circle and the name under it; the prompt and chips are a solid bar at the bottom; the "#" hint lines are hidden; short phones scroll instead of overlapping
- Cursor: one thin bar everywhere (headline, idle prompt, while typing)
- Orbit Sling on phones: the sling is at the bottom and shoots upward, the page is locked while playing, the help text sits at the top
- `replay classic` now plays around the hub, since the worlds' places changed

## v1.7 (10 Nov 2026)
- New intro ("carve"): the pendulum winds up and loops around the colon in shrinking, quickening circles; the dots inside each loop light up, the disc comes loose, falls, and a thread from the colon slings it to its place. The threads stay as a faint web (desktop) and one pulse runs along them when the last world lands
- The earlier intro is kept: `replay classic` in the terminal, or `intro: "classic"` in `js/data.js`. `introOrder` picks big-first or small-first loops
- One block cursor everywhere: it follows the typing position in the prompt and is drawn in dots beside the headline
- The visitor's own mouse pointer is back; the dot grid glows under it instead. The dot-matrix pointer images remain behind `class="cur-custom"` on `<html>`
- Smoother planets: 12 shimmer steps instead of 5, eased regrow, full frame rate while the mouse moves
- Fix: the typing caret no longer lingers over the colon while the worlds are born

## v1.6 (10 Nov 2026)
- Security: a Content Security Policy (scripts run only from this site); blog links and images accept only http(s), mailto, # and relative addresses; the blog workflow's Actions are pinned to commit IDs
- Fix: a link with a stray `%` in its hash no longer breaks the page
- Phones: tapping a world, a nav button or a link in the output no longer opens the on-screen keyboard
- Search: JSON-LD (Person, WebSite), `robots.txt`, `sitemap.xml`, and `llms.txt` (plain-text summary for AI agents)
- Without JavaScript the page now shows highlights, experience, education and projects
- New command: `hire` starts an email with the subject filled in

## v1.5 (24 Sep 2026)
- Fix: with the OS "reduce motion" setting on, the bio lines popped in and the pendulum froze after the intro. The lines now glide apart (480ms, soft fade) and the pendulum swings and settles

## v1.4 (24 Sep 2026)
- The left side is one real CLI session: `./hello` → its output → the log → the prompt. Commands append and the page scrolls down; the hero scrolls up like old output. Esc scrolls back to the top (scrollback is kept), `clear` wipes it
- The prompt follows the output and pins to the bottom once the output is taller than the screen; it fades what's under it only while pinned
- Desktop: the universe is a fixed backdrop and the worlds stay clickable while you scroll; the pendulum is put away once the hero scrolls off and re-hangs at the top. Phones and portrait tablets: the universe is the first screen and scrolls away with the page
- The i's lamp is off at rest and strikes like a neon tube (white-hot core, tight halo, brief flicker) only while a world is hovered, when the bat-signal fires from it
- Bio slide rebuilt: the name and swing line are moved by sky.js in the same frame that draws the pendulum, so the bob stays locked to the colon (measured: an even ease-out, no skipped frames)

## v1.3 (24 Sep 2026)
- Persistent terminal: commands append to one log (like a real shell, `clear` wipes it). The log opens exactly where the hero sits, so the first line lands where `./hello` was and the prompt never moves. Crossfade only, no sliding panel; the header stays lit
- The pendulum is put away while the log is on screen and re-hangs when you press Esc
- The dot of the "i" is now a real lamp (glowing square measured onto Doto's glyph) and the bat-signal beam starts from it, slightly brighter
- Smoother bio reveal: lines rise in with transform/opacity only (no clip-path), and the canvas runs at 60fps while the swing line slides, so the bob no longer lags the text
- Cache-busting `?v=` on every CSS/JS link so GitHub Pages never mixes new HTML with old scripts

## v1.2 (24 Sep 2026)
- New logo: "Ni" in Doto (square dot-matrix, weight 900), with a glowing orange "i" that is also the lamp for the torch beam
- Pause/play and replay buttons moved next to the logo; GitHub, LinkedIn and email icons in the header
- Seamless terminal: the prompt is the same `nikhil@universe:~$` session as the hero, with no pill or window chrome. Opening it scrolls the hero away and the output takes its place
- Mobile: header fits at 360px ("simple view" becomes a chip), `~$` short prompt, solid bottom sheet, planets shrink instead of sliding under the prompt, compact layout for phones held sideways
- Content: Mercor (Dec 2025 –) as current work, Motorola end date, "open to" line, better title and link-preview tags, 404 page

## v1.1 — checkpoint (24 Sep 2026)
Static, zero-dependency rebuild of the portfolio (replaces the old Next.js/Three.js app).

- Dot-matrix universe, ported from mockup 2a: 10-step cyan→ember fire, bob flame, diffused bat-signal beam from the logo lamp, rim-weighted planets
- Intro: typed headline → flint sparks while "swing…" types → colon ignites (shockwave + embers) → pendulum loops birth 5 worlds (dotted ring → wander → settle)
- Bio lines (pin + location/study, ex-Motorola) open like doors between the name and "my curiosity swings between :"
- Terminal-first UI: ls/cd/cat/open/whoami/contact/resume/blog…, tab completion, history, clickable output; GUI clicks type the real command on a clean screen
- Reading panel grows up from the prompt on the hero's left edge; worlds stay visible and clickable; bottom sheet on phones
- Clicking a world bursts it into embers; Esc rebuilds it
- Easter eggs: `sudo rm -rf /` (stage mode), Orbit Sling game (shake/yank the pendulum, or `sling`)
- Obsidian-style blog (blog/*.md → tools/build-blog.mjs → js/posts.js)
- Simple view for recruiters, keyboard-first, reduced-motion aware, JetBrains Mono inlined, dot-matrix cursor
