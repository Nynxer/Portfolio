/* TEXT — the small readers and writers of text: splitting a typed line, finding words, spelling suggestions, dates.
   Pure: no page, no state, so tests/text.test.js can run it in node.
   Offers splitCommands(line), tokens(command), nearest(word, list), spans(text, terms), marked(text, terms), when(period), tie(text), esc(text). */
(function (root) {
  "use strict";
  const ENTITIES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ENTITIES[c]);

  // Dates as read aloud, never split over two lines: "Nov 2025 –" is "since Nov 2025", "– 2025" is "2025".
  const when = (w) => w.replace(/^(.*\S)\s*–$/, "since $1").replace(/^–\s*/, "").replace(/ /g, "\u00a0").replace(/–/g, "–\u2060");   // a dash may break a line even before a hard space
  const tie = (s) => s.replace(/ (\S+)$/, "\u00a0$1");              // no word left alone on a last line

  // ---------- a typed line ----------
  // "a && b ; c" → ["a", "b", "c"], but not inside quotes: echo "a; b" stays one command
  function splitCommands(line) {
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
    return parts.map((s) => s.trim()).filter(Boolean);
  }
  // `grep "best paper"` → ["grep", "best paper"]
  const tokens = (s) => (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map((t) => t.replace(/^["']|["']$/g, ""));

  // ---------- did you mean … ----------
  // how many letters must change to turn a into b (Levenshtein)
  function distance(a, b) {
    const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
    for (let j = 1; j <= n; j++) d[0][j] = j;
    for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  // the word of the list closest to this one, at most `most` letters away; null if none is
  function nearest(word, list, most = 2) {
    let best = null, least = most + 1;
    for (const w of list) { const d = distance(word.toLowerCase(), w); if (d < least) { least = d; best = w; } }
    return best;
  }

  // ---------- finding words ----------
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
  // s as HTML, with the words marked
  function marked(s, terms) {
    let html = "", at = 0;
    for (const [from, to] of spans(s, terms)) { html += esc(s.slice(at, from)) + `<mark class="hit">${esc(s.slice(from, to))}</mark>`; at = to; }
    return html + esc(s.slice(at));
  }

  const api = { esc, when, tie, splitCommands, tokens, distance, nearest, spans, marked };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else { root.NK = root.NK || {}; root.NK.text = api; }
})(typeof window !== "undefined" ? window : globalThis);
