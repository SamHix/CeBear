// Unit tests for Meander: themes, board building, judging, and progress.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mulberry32, hashString } = require("../js/core.js");
const M = require("../games/meander/meander-core.js");
const THEMES = require("../games/meander/puzzles.js");
const DICT = new Set(require("../data/dict-common.js").concat(require("../data/dict-extra.js")));

function crosses(paths) {
  const seen = {};
  for (const p of paths) {
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1], b = p[i];
      const ra = Math.floor(a / M.COLS), ca = a % M.COLS, rb = Math.floor(b / M.COLS), cb = b % M.COLS;
      if (ra === rb || ca === cb) continue;
      const square = Math.min(ra, rb) * M.COLS + Math.min(ca, cb);
      const slash = (ra < rb) === (ca < cb) ? 1 : 2;
      if (seen[square] && seen[square] !== slash) return true;
      seen[square] = slash;
    }
  }
  return false;
}

test("meander: at least 30 themes, each filling the board exactly", () => {
  assert.ok(THEMES.length >= 30);
  const spans = new Set();
  THEMES.forEach((t) => {
    assert.ok(M.isTheme(t), t.span);
    assert.ok(!spans.has(t.span), "repeated theme " + t.span);
    spans.add(t.span);
  });
});

test("meander: theme checks catch bad data", () => {
  const good = THEMES[0];
  assert.ok(!M.isTheme(null));
  assert.ok(!M.isTheme({ ...good, clue: " " }));
  assert.ok(!M.isTheme({ ...good, span: "abc" }), "span too short to cross");
  assert.ok(!M.isTheme({ ...good, words: good.words.slice(1) }), "letters don't add up");
  assert.ok(!M.isTheme({ ...good, words: good.words.slice(0, -1).concat(good.words[0]) }), "repeated word");
  assert.ok(!M.isTheme({ ...good, words: ["ab1d"].concat(good.words.slice(1)) }), "not letters");
});

test("meander: every theme builds valid boards from many seeds", () => {
  THEMES.forEach((t) => {
    const words = [t.span].concat(t.words);
    for (let s = 0; s < 6; s++) {
      const b = M.build(t, mulberry32(hashString(t.span) + s * 104729));
      assert.ok(b, t.span + " seed " + s);
      assert.equal(b.letters.length, M.CELLS);
      const used = new Set();
      b.paths.forEach((path, i) => {
        assert.ok(M.isChain(path), t.span);
        assert.equal(M.wordAt(b.letters, path), words[i]);
        path.forEach((c) => { assert.ok(!used.has(c), "shared cell"); used.add(c); });
      });
      assert.equal(used.size, M.CELLS);
      assert.ok(M.touchesBothSides(b.paths[0]), "span must cross the board");
      assert.ok(!crosses(b.paths), "paths cross in " + t.span);
    }
  });
});

test("meander: the same seed always gives the same board", () => {
  const a = M.build(THEMES[3], mulberry32(42));
  const b = M.build(THEMES[3], mulberry32(42));
  assert.deepEqual(a, b);
});

test("meander: judging traced words", () => {
  const t = THEMES[0];
  const words = [t.span].concat(t.words);
  const b = M.build(t, mulberry32(7));
  assert.deepEqual(M.judge(b, words, b.paths[2], DICT), { kind: "theme", index: 2 });
  assert.deepEqual(M.judge(b, words, b.paths[0].slice().reverse(), DICT).kind, "unknown", "backward is a different word");
  assert.equal(M.judge(b, words, b.paths[1].slice(0, 3), DICT).kind, "short");
});

test("meander: chains must touch and not repeat", () => {
  assert.ok(M.isChain([0, 1, 7, 14]));
  assert.ok(!M.isChain([0, 2]), "gap");
  assert.ok(!M.isChain([0, 1, 0]), "repeat");
  assert.ok(!M.isChain([5, 6]), "row wrap is not touching");
  assert.ok(!M.isChain([]));
});

test("meander: progress cleaning drops junk", () => {
  const t = THEMES[1];
  const words = [t.span].concat(t.words);
  const b = M.build(t, mulberry32(3));
  const out = M.cleanProgress({ found: [1, 1, 99, "x", 0], extras: ["zzzz", 5, "read", "read", words[2]], hinted: [0, 2, 2, 40], gaveUp: "yes" }, words, b, DICT);
  assert.deepEqual(out.found, [1, 0]);
  assert.deepEqual(out.extras, ["read"]);
  assert.deepEqual(out.hinted, [2]);
  assert.equal(out.gaveUp, false);
  assert.deepEqual(M.cleanProgress("nope", words, b, DICT).found, []);
});

test("meander: hints come every three other words and skip the span", () => {
  assert.equal(M.hintsEarned(2), 0);
  assert.equal(M.hintsEarned(3), 1);
  assert.equal(M.hintsEarned(7), 2);
  const words = ["span", "aaaa", "bbbb", "cccc"];
  assert.equal(M.nextHint(words, [], []), 1);
  assert.equal(M.nextHint(words, [1], [2]), 3);
  assert.equal(M.nextHint(words, [1, 2, 3], []), -1);
});
