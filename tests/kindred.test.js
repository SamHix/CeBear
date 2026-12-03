// Unit tests for Kindred: the bundled vectors, ranking, guesses, and hints.
const test = require("node:test");
const assert = require("node:assert/strict");
const K = require("../games/kindred/kindred-core.js");
const RAW = require("../games/kindred/vectors.js");
const ANSWERS = require("../games/kindred/answers.js");

const model = K.load(RAW);

test("kindred: vectors load and the vocabulary is the right size", () => {
  assert.ok(model, "vectors.js loads");
  assert.ok(model.words.length >= 1500 && model.words.length <= 3100, model.words.length + " words");
  assert.equal(new Set(model.words).size, model.words.length, "no repeated words");
  model.words.forEach((w) => assert.match(w, /^[a-z]+$/));
});

test("kindred: bad vector data is refused", () => {
  assert.equal(K.load(null), null);
  assert.equal(K.load({ dims: 2, words: "a b", data: "AAA=" }), null, "wrong length");
  assert.equal(K.load({ dims: 0, words: "a", data: "" }), null);
});

test("kindred: at least 30 answers, all known and different", () => {
  assert.ok(ANSWERS.length >= 30);
  assert.equal(new Set(ANSWERS).size, ANSWERS.length);
  ANSWERS.forEach((a) => assert.ok(K.has(model, a), a));
});

test("kindred: ranking puts the answer first and gives every word one rank", () => {
  const info = K.rankAll(model, "piano");
  assert.equal(info.ranks[model.index.piano], 1);
  assert.equal(new Set(info.ranks).size, model.words.length);
  assert.equal(info.order[0], model.index.piano);
  assert.ok(info.ranks[model.index.guitar] < info.ranks[model.index.tax], "guitar is closer to piano than tax");
});

test("kindred: guesses are tidied, plurals fall back to the singular", () => {
  assert.deepEqual(K.readGuess(model, "  Piano "), { word: "piano" });
  assert.deepEqual(K.readGuess(model, "pianos"), { word: "piano", from: "pianos" });
  assert.equal(K.readGuess(model, "").error, "empty");
  assert.equal(K.readGuess(model, "ice cream").error, "letters");
  assert.equal(K.readGuess(model, "zzqx").error, "unknown");
});

test("kindred: hints are closer than the best guess and never the answer", () => {
  const info = K.rankAll(model, "castle");
  const far = info.order[2000];
  const h = K.hintWord(info, [far]);
  assert.ok(info.ranks[h] < 2000 && info.ranks[h] > 1);
  const near = info.order[1]; // rank 2
  assert.equal(K.hintWord(info, [near]), -1, "nothing between rank 2 and the answer");
  const h2 = K.hintWord(info, []);
  assert.ok(info.ranks[h2] > 1 && info.ranks[h2] <= K.GREEN);
});

test("kindred: bands and bars", () => {
  assert.equal(K.band(1), "close");
  assert.equal(K.band(K.GREEN), "close");
  assert.equal(K.band(K.GREEN + 1), "warm");
  assert.equal(K.band(K.YELLOW + 1), "far");
  assert.equal(K.barSize(1, 3000), 1);
  assert.ok(K.barSize(10, 3000) > K.barSize(100, 3000));
  assert.ok(K.barSize(3000, 3000) > 0);
});

test("kindred: progress cleaning keeps known, unique words", () => {
  const out = K.cleanProgress({ guesses: ["piano", "piano", "zzqx", 5, "tree"], hints: ["tree", "guitar"], gaveUp: "yes" }, model);
  assert.deepEqual(out.guesses.map((i) => model.words[i]), ["piano", "tree"]);
  assert.deepEqual(out.hints.map((i) => model.words[i]), ["guitar"]);
  assert.equal(out.gaveUp, false);
  assert.deepEqual(K.cleanProgress("junk", model).guesses, []);
});
