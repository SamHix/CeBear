// Unit tests for Hunch rules and its word list.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const H = require("../games/hunch/hunch-core.js");
const words = require("../games/hunch/words.js");

test("evaluate: plain and repeated letters", () => {
  assert.deepEqual(H.evaluate("crane", "crane"), ["hit", "hit", "hit", "hit", "hit"]);
  assert.deepEqual(H.evaluate("sloth", "blunt"), ["miss", "hit", "miss", "near", "miss"]);
  // Two Ls guessed, one L in the answer (in another spot): only one is marked.
  assert.deepEqual(H.evaluate("llama", "hello").slice(0, 2), ["near", "near"]);
  // Both Ls of HELLO are matched exactly, so the first L of LOLLY is a miss.
  assert.deepEqual(H.evaluate("lolly", "hello"), ["miss", "near", "hit", "hit", "miss"]);
  // The final E is exact, leaving one E for the first E only.
  assert.deepEqual(H.evaluate("eerie", "there"), ["near", "miss", "near", "miss", "hit"]);
  assert.deepEqual(H.evaluate("speed", "abide"), ["miss", "miss", "near", "miss", "near"]);
});

test("keyboard states only improve", () => {
  let k = H.mergeKeyStates({}, "sloth", H.evaluate("sloth", "blunt"));
  assert.equal(k.t, "near");
  k = H.mergeKeyStates(k, "blunt", H.evaluate("blunt", "blunt"));
  assert.equal(k.t, "hit");
  k = H.mergeKeyStates(k, "tatty", H.evaluate("tatty", "blunt"));
  assert.equal(k.t, "hit", "a later miss never downgrades");
  k = H.mergeKeyStates(k, "crane", H.evaluate("crane", "blunt"));
  assert.equal(k.c, "miss");
});

test("status", () => {
  assert.equal(H.statusOf([], "blunt"), "playing");
  assert.equal(H.statusOf(["crane", "blunt"], "blunt"), "won");
  assert.equal(H.statusOf(["a", "b", "c", "d", "e", "f"].map(() => "crane"), "blunt"), "lost");
});

test("hard mode makes found letters stick", () => {
  const g = ["sloth"]; // vs blunt: L hit (2nd), T near
  assert.equal(H.hardModeProblem("crane", g, "blunt", []), "2nd letter must be L");
  assert.equal(H.hardModeProblem("aloud", g, "blunt", []), "Guess must contain T");
  assert.equal(H.hardModeProblem("blunt", g, "blunt", []), "");
  assert.equal(H.hardModeProblem("clout", g, "blunt", [0]), "1st letter must be B", "hints count too");
});

test("hints reveal unknown letters left to right", () => {
  assert.equal(H.nextHint([], "blunt", []), 0);
  assert.equal(H.nextHint(["bxxxx"].map(() => "bloat"), "blunt", []), 2);
  assert.equal(H.nextHint([], "blunt", [0, 1]), 2);
  assert.equal(H.nextHint(["blunt"], "blunt", []), -1);
});

test("saved progress is cleaned", () => {
  const isWord = (w) => w === "crane" || w === "sloth";
  assert.deepEqual(H.cleanProgress({ guesses: ["crane", "sloth"], hints: [1, 1, 9, 2, 3] }, isWord), { guesses: ["crane", "sloth"], hints: [1, 2] });
  assert.deepEqual(H.cleanProgress({ guesses: ["zzzzz"] }, isWord), { guesses: [], hints: [] });
  assert.deepEqual(H.cleanProgress("junk", isWord), { guesses: [], hints: [] });
  assert.deepEqual(H.cleanProgress({ guesses: "crane" }, isWord), { guesses: [], hints: [] });
});

test("share grid has no letters", () => {
  const grid = H.shareGrid(["crane", "blunt"], "blunt", { light: false });
  assert.equal(grid, "⬛⬛⬛🟩⬛\n🟩🟩🟩🟩🟩");
  assert.ok(!/[a-z]/i.test(grid));
  assert.equal(H.shareGrid(["blunt"], "blunt", { colorblind: true }), "🟦🟦🟦🟦🟦");
  assert.equal(H.shareGrid(["sloth"], "blunt", { light: true }), "⬜🟩⬜🟧⬜");
});

test("word list is valid and clean", () => {
  const re = /^[a-z]{5}$/;
  assert.ok(words.answers.length >= 365);
  for (const w of words.answers) assert.ok(re.test(w), w);
  for (const w of words.guesses) assert.ok(re.test(w), w);
  assert.equal(new Set(words.answers).size, words.answers.length);
  const guessSet = new Set(words.guesses);
  for (const w of words.answers) assert.ok(!guessSet.has(w), `${w} in both lists`);
  const read = (f) =>
    fs.readFileSync(path.join(__dirname, "../scripts", f), "utf8")
      .split("\n")
      .flatMap((line) => line.replace(/#.*/, "").trim().split(/\s+/))
      .filter(Boolean);
  const all = new Set([...words.answers, ...words.guesses]);
  for (const w of read("blocked-words.txt")) assert.ok(!all.has(w), `blocked ${w}`);
  const answers = new Set(words.answers);
  for (const w of read("not-answers.txt")) assert.ok(!answers.has(w), `excluded ${w}`);
});

test("comment lines in the word filter files don't block real words", () => {
  const accepted = new Set(words.answers.concat(words.guesses));
  ["guess", "answer", "never", "daily", "still"].forEach((w) => {
    if (w.length === 5) assert.ok(accepted.has(w), w + " should be accepted");
  });
});
