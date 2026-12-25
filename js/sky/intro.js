/* SKY, intro — the opening, as a queue of beats with one voice at a time: while there are words to read everything else holds
   still, and when there is nothing to read the motion may run fast. A beat starts only when the one before it has finished,
   on a clock that advances with the frames, so a slow device or a hidden tab never piles them on top of each other.
   Uses core, stage, fire, pendulum, arrivals. Offers startIntro(style), introTick(ms), hurry(), finishIntro(skipped), readMs(text). */
(function () {
  "use strict";
  const S = NK.skyParts.state;
  const {
    $, anchor, bobEl, clamp, colonEl, cuts, D, easeIO, easeOut, emit, fuse, holes, kick, pend, pivot, RGB, rings,
    sparks, web
  } = NK.skyParts.core;
  const { measure, textBox } = NK.skyParts.stage;
  const { douse, ring, spark } = NK.skyParts.fire;
  const { fusePt } = NK.skyParts.pendulum;
  const { NAME_GAP, planArrival } = NK.skyParts.arrivals;

  // ---------- intro ----------
  const typedEls = () => [$("#ty-cmd"), $("#ty-0"), $("#ty-1"), $("#ty-2")];
  const caret = $("#caret");

  function placeCaret(el) {
    const u = caret.parentElement.getBoundingClientRect();
    let x, y, h;
    const fs = parseFloat(getComputedStyle(el).fontSize);
    const tn = el.firstChild;
    if (tn && tn.length) {
      const r = document.createRange(); r.setStart(tn, tn.length); r.setEnd(tn, tn.length);
      const rr = r.getClientRects(); const b = rr[rr.length - 1] || r.getBoundingClientRect();
      x = b.right; y = b.top + b.height / 2;
    } else { const b = el.getBoundingClientRect(); x = b.left; y = b.top + b.height / 2; }
    h = fs * 0.82;
    caret.style.height = h + "px"; const cp = Math.max(4.5, fs * 0.058), cd = Math.max(3, cp * 0.62);   // a thin column of dots at the dot-matrix pitch (two columns beside the big headline)
    caret.style.setProperty("--cp", cp.toFixed(2) + "px"); caret.style.setProperty("--cd", cd.toFixed(2) + "px");
    caret.style.width = (fs > 28 ? cp + cd : cd).toFixed(2) + "px";
    caret.style.transform = `translate(${x - u.left + Math.max(3, fs * 0.08)}px, ${y - u.top - h / 2}px)`;
  }
  const NAME_AFTER = 0.65, AHEAD = 2.5;
  // how long a line needs: about 170 ms a word and a little to find it
  const readMs = (s) => 250 + 170 * String(s).split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const wait = (ms, go) => ({ go, tick: (e) => e >= ms });
  const say = (ms, go) => Object.assign(wait(ms, go), { says: true });   // a beat that puts new words on screen
  const APART = 320;                          // real time between two of those, however the frames fall
  function typeBeat(el, txt, per) {
    let n = 0;
    return {
      says: true,
      go: () => { caret.classList.add("on"); caret.classList.remove("idle"); placeCaret(el); },
      tick: (e) => {
        const k = Math.min(txt.length, 1 + Math.floor(e / per));
        if (k !== n) { n = k; el.textContent = txt.slice(0, k); placeCaret(el); }
        return e >= txt.length * per;
      }
    };
  }
  // the headline types itself in its own letters: on a slow line the first beat waits for them, but not for ever
  const FONT_MS = 1500, fontIn = () => !document.fonts || document.fonts.check('500 40px "JetBrains Mono"');
  function buildBeats() {
    const P = D.person, els = typedEls(), beats = [{ tick: (e) => e >= 60 && (fontIn() || e >= FONT_MS) }];
    if (els[0].offsetParent) beats.push(typeBeat(els[0], "./hello", 24), wait(210));      // phones leave ./hello out
    beats.push(typeBeat(els[1], P.intro[0], 22), wait(200, () => caret.classList.add("idle")),
      typeBeat(els[2], P.intro[1], 52), wait(150, () => caret.classList.add("idle")));    // slower: the name is the point
    // the facts fade in one right after the other, then a breath to take them in (on phones "Open to" is one of them)
    const facts = [...document.querySelectorAll(".bio-l")].filter((l) => l.offsetParent);
    facts.forEach((line, k) => beats.push(say(k < facts.length - 1 ? 350 : 900, () => { caret.classList.remove("on", "idle"); line.classList.add("up"); })));
    beats.push(typeBeat(els[3], P.sparkLine, 22));                                        // hands the eye from left to right
    beats[beats.length - 1].first = () => document.body.classList.add("facts-up");
    beats.push(wait(200, () => { colonEl.classList.add("on"); measure(); caret.classList.add("idle"); }));
    beats.push(sparkBeat(), dropBeat(), worldsBeat());
    beats.push(wait(150, () => { web.pulse = S.t; ring(pivot.x, pivot.y, 620, 14, 0.2, 1.0); }));
    beats.push(say(480, () => document.body.classList.remove("intro")));                 // the prompt
    const status = document.querySelector(".term-status");
    if (status && status.offsetParent !== null) beats.push(say(250, () => document.body.classList.add("invite")));   // "Open to", last and alone
    return beats;
  }
  // the colon catches and its lower dot swings across to the hub, paying out a thread
  function sparkBeat() {
    const DUR = 420;
    return {
      go: () => {
        caret.classList.remove("on", "idle");           // "idle" too: its blink kept the caret showing over the colon
        colonEl.classList.add("swinging");
        pend.visible = true; pend.leaping = true; pend.x = anchor.x; pend.y = anchor.y;
      },
      tick: (e) => {
        fuse.q = easeIO(clamp(e / DUR, 0, 1));
        const [x, y] = fusePt(fuse.q);
        pend.x = x; pend.y = y;
        return e >= DUR;
      }
    };
  }
  function dropBeat() {
    return {
      go: () => { pend.leaping = false; fuse.q = 1; ring(pivot.x, pivot.y, 700, 12, 0.55, 1.1, true); spark(pivot.x, pivot.y, 12, 140, RGB.ember); },
      tick: (e) => { pend.x = pivot.x; pend.y = pivot.y + pend.L * easeOut(clamp(e / 180, 0, 1)); return e >= 180; }
    };
  }
  // The worlds: cut loose (or born, or risen) quicker and quicker, then named one by one in the same order, never two at once.
  function worldsBeat() {
    let motionTick, order, named = 0, lastName = -NAME_GAP, saidAt = 0, after = NAME_AFTER;
    return {
      go: () => {
        const plan = planArrival();
        order = plan.order; motionTick = plan.tick; if (plan.after) after = plan.after;
      },
      tick: (e) => {
        motionTick(e);
        const p = S.planets[order[named]];
        if (p && p.born && (S.t - p.bornAt >= after || !p.fly) && e - lastName >= NAME_GAP && performance.now() - saidAt >= APART / S.intro.rate) {
          p.el.classList.add("named"); lastName = e; saidAt = performance.now(); named++;
        }
        return named >= order.length && e - lastName >= 200;                 // the last discs finish settling on their own
      }
    };
  }

  function startIntro(style) {
    S.introStyle = style === "classic" || style === "carve" ? style : D.intro === "classic" ? "classic" : "carve";
    S.mode = "intro";
    document.body.classList.add("intro"); document.body.classList.remove("bio-on", "facts-up", "invite", "playing");
    S.intro = { beats: null, n: 0, e: 0, rate: 1, box: null, said: -APART };
    cuts.length = 0; holes.length = 0; web.pulse = -9; pend.spinning = false; pend.leaping = false; fuse.q = 0;
    typedEls().forEach((e) => (e.textContent = ""));
    document.querySelectorAll(".bio-l").forEach((l) => l.classList.remove("up"));
    colonEl.classList.remove("on", "swinging");
    S.planets.forEach((p) => { p.born = false; p.scale = 0; p.fly = null; p.gone = false; p.thr = 0; p.hot = 0; p.form = 1; p.el.classList.remove("born", "gone", "named"); });
    pend.visible = false; pend.scripted = true; bobEl.classList.remove("on");
    caret.classList.add("on"); caret.classList.remove("idle");
    S.heat.fill(0); douse(); rings.length = 0; sparks.length = 0;
    placeCaret(typedEls().find((e) => e.offsetParent) || typedEls()[0]);
    kick();
  }

  function introTick(ms) {
    document.body.classList.add("playing");             // only an intro that is really playing offers to be skipped
    if (!S.intro.beats) S.intro.beats = buildBeats();
    if (S.intro.said === 0) S.intro.said = performance.now();   // timed from the frame after, when the words are on screen
    const b = S.intro.beats[S.intro.n];
    if (!b.on) {
      if (b.says) {                             // after a stall the clock jumps: the words still come one by one
        if (performance.now() - S.intro.said < APART / S.intro.rate) return;
        S.intro.said = 0;
      }
      b.on = true; if (b.first) b.first(); if (b.go) b.go(); S.intro.box = textBox();
    }
    S.intro.e += ms;
    if (!b.tick(S.intro.e)) return;
    S.intro.n++; S.intro.e = 0;
    if (S.intro.n >= S.intro.beats.length) finishIntro(false);
  }
  // The visitor is ahead of us (over the worlds, scrolling, tabbing on): play the rest faster and hand over the prompt.
  function hurry() {
    if (S.mode !== "intro" || !S.intro || S.intro.rate > 1 || !S.intro.beats) return;
    S.intro.rate = AHEAD;
    document.body.classList.remove("intro");
  }

  function finishIntro(skipped) {
    const P = D.person, els = typedEls();
    els[0].textContent = "./hello"; els[1].textContent = P.intro[0]; els[2].textContent = P.intro[1]; els[3].textContent = P.sparkLine;
    colonEl.classList.add("on", "swinging");
    caret.classList.remove("on", "idle");
    measure();
    S.planets.forEach((p) => {
      if (!p.born) { p.born = true; p.el.classList.add("born"); }
      if (skipped) { p.fly = null; p.x = p.sx; p.y = p.sy; p.scale = 1; p.form = 1; p.hot = 0; }
    });
    if (skipped) { cuts.length = 0; holes.length = 0; web.pulse = -9; }
    pend.spinning = false; pend.leaping = false; fuse.q = 1;
    // always leave the bob moving: with motion paused (or reduced motion) the loop sleeps as soon as the bob is
    // still, which froze it mid-air; a push lets it swing and settle naturally (motion off damps it to rest)
    if (pend.scripted || skipped) { pend.scripted = false; pend.x = pivot.x; pend.y = pivot.y + pend.L; pend.vx = pend.L * (S.motion ? 1.2 : 1.6); pend.vy = 0; }
    pend.visible = true; bobEl.classList.add("on");
    S.intro = null; S.mode = "idle";
    document.body.classList.remove("intro", "playing", "facts-up", "invite");
    document.body.classList.add("bio-on");
    try { localStorage.setItem("nk.seen", "1"); } catch (_) {}
    emit("ready", skipped);
    kick();
  }

  NK.skyParts.intro = { introTick, hurry, readMs, startIntro, finishIntro };
})();
