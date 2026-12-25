// node tests/text.test.js — what is typed is split, matched and marked as it should be (js/lib/text.js).
const assert = require("assert"), T = require("../js/lib/text.js"), same = assert.deepStrictEqual;

same(T.splitCommands("cd x && ls ; pwd"), ["cd x", "ls", "pwd"], "&& and ; separate commands");
same(T.splitCommands('echo "a; b && c" ; ls'), ['echo "a; b && c"', "ls"], "but not inside quotes");
same(T.splitCommands("echo it's fine; ls"), ["echo it's fine", "ls"], "a lone apostrophe is not a quote");
same(T.splitCommands("&&&& ;"), [], "nothing between them, nothing to run");
same(T.tokens('grep "best paper" go'), ["grep", "best paper", "go"]);

assert.strictEqual(T.nearest("whoam", ["help", "whoami", "ls"]), "whoami");
assert.strictEqual(T.nearest("LS", ["ls"]), "ls");
assert.strictEqual(T.nearest("abcdef", ["ls", "cd"]), null, "too far away: no suggestion");

same(T.spans("Google, Go and go", ["go"]), [[8, 10], [15, 17]], "two letters only match as a word");
same(T.spans("Robots, robotics", ["robot"]), [[0, 5], [8, 13]]);
same(T.spans("C++ and c", ["c++"]), [[0, 3]], "typed signs are letters, not a pattern");
assert.strictEqual(T.marked("<b>go</b>", ["go"]), '&lt;b&gt;<mark class="hit">go</mark>&lt;/b&gt;', "text stays text");

assert.strictEqual(T.when("Nov 2025 –"), "since\u0020Nov\u00a02025".replace("\u0020", "\u00a0"));
assert.strictEqual(T.when("– 2025"), "2025");
assert.strictEqual(T.tie("no word left alone"), "no word left\u00a0alone");
console.log("text: all pass");
