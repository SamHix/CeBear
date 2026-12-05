// Unit tests for Twine: the board, tracing words, making boards from a
// seed, scoring, and checking saved rounds.
const test = require("node:test");
const assert = require("node:assert/strict");
const T = require("../games/twine/twine-core.js");

const dict = T.buildDict(require("../data/dict-common.js"), require("../data/dict-extra.js"));

test("twine: the word list loads cleanly", () => {
  assert.ok(dict.words.length > 50000, dict.words.length + " words");
  dict.words.forEach((w) => assert.match(w, /^[a-z]{3,16}$/));
  assert.ok(Object.keys(dict.common).length > 30000);
  assert.equal(new Set(dict.words).size, dict.words.length, "no repeats");
});

test("twine: tiles touch across, up and down, and diagonally", () => {
  assert.equal(T.neighbors(0).length, 3, "corner");
  assert.equal(T.neighbors(1).length, 5, "edge");
  assert.equal(T.neighbors(5).length, 8, "middle");
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
    assert.equal(T.touching(a, b), T.touching(b, a));
    const dr = Math.abs(Math.floor(a / 4) - Math.floor(b / 4));
    const dc = Math.abs((a % 4) - (b % 4));
    assert.equal(T.touching(a, b), a !== b && dr <= 1 && dc <= 1);
  }
});

test("twine: turning the board keeps every tile's neighbors", () => {
  for (let way = 0; way < 8; way++) {
    const seen = new Set();
    for (let i = 0; i < 16; i++) seen.add(T.spot(way, i));
    assert.equal(seen.size, 16, "way " + way + " moves each tile to its own spot");
    for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) {
      assert.equal(T.touching(T.spot(way, a), T.spot(way, b)), T.touching(a, b));
    }
  }
  assert.equal(T.spot(0, 6), 6, "way 0 leaves the board alone");
  assert.equal(T.wayAfter("day:3", 0), 0);
  const ways = [1, 2, 3].map((n) => T.wayAfter("day:3", n));
  assert.equal(new Set(ways).size, 3, "each shuffle looks different");
  ways.forEach((w) => assert.ok(w >= 1 && w <= 7));
  assert.deepEqual([1, 2, 3].map((n) => T.wayAfter("day:3", n)), ways, "the same every time");
});

test("twine: tracing a word uses touching tiles, each once", () => {
  const letters = "catsxxxxxxxxxxxx".split("");
  assert.deepEqual(T.findPath(letters, "cat"), [0, 1, 2]);
  assert.equal(T.findPath(letters, "tac").length, 3);
  assert.equal(T.findPath(letters, "cast"), null, "s and t are in order but a doesn't touch s twice");
  assert.equal(T.findPath(letters, "catc"), null, "a tile can't be used twice");
  assert.equal(T.findPath(letters, "dog"), null);
  assert.equal(T.findPath(letters, ""), null);
  const corner = "axxbxxxxxxxxcxxd".split("");
  assert.equal(T.findPath(corner, "ab"), null, "tiles three apart don't touch");
  const twice = "abaxxxxxxxxxxxxx".split("");
  assert.deepEqual(T.findPath(twice, "aba"), [0, 1, 2], "a repeated letter needs two tiles");
});

test("twine: letters are drawn fairly", () => {
  const rand = T.mulberry32(5);
  for (let k = 0; k < 300; k++) {
    const letters = T.drawLetters(rand);
    assert.equal(letters.length, 16);
    assert.ok(T.fair(letters));
    assert.ok(!letters.includes("q"));
  }
  assert.ok(!T.fair("aaaaeeiiooxxxxtt".split("")), "four of one letter");
  assert.ok(!T.fair("bcdfghlmnprstbcd".split("")), "no vowels");
});

test("twine: boards come from a seed and meet the minimum", () => {
  for (let day = 0; day < 40; day++) {
    const b = T.makeBoard(T.dailySeed(day), dict);
    assert.ok(T.good(b), "day " + day + " has " + b.words.common.length + " words");
    assert.ok(b.words.common.length >= T.MIN_WORDS);
    assert.ok(b.words.common[0].length >= T.MIN_LONGEST);
    assert.deepEqual(T.makeBoard(T.dailySeed(day), dict).letters, b.letters, "repeatable");
    b.words.common.concat(b.words.extra).forEach((w) => {
      assert.ok(dict.known[w] && T.findPath(b.letters, w), w + " is real and on the board");
    });
    b.words.common.forEach((w) => assert.ok(dict.common[w]));
    b.words.extra.forEach((w) => assert.ok(!dict.common[w]));
  }
  assert.notDeepEqual(T.makeBoard("day:1", dict).letters, T.makeBoard("day:2", dict).letters);
});

test("twine: checking a word", () => {
  const b = T.makeBoard(T.dailySeed(0), dict);
  const w = b.words.common[0];
  assert.deepEqual(T.check(w, b, dict, []), { ok: true, word: w, points: T.points(w) });
  assert.equal(T.check(w.toUpperCase(), b, dict, []).ok, true, "case doesn't matter");
  assert.equal(T.check(w, b, dict, [w]).reason, "found");
  assert.equal(T.check("ab", b, dict, []).reason, "short");
  assert.equal(T.check("", b, dict, []).reason, "short");
  assert.equal(T.check("qqq", b, dict, []).reason, "board");
  assert.equal(T.check("a-b", b, dict, []).reason, "board");
  let fake = null;
  for (let a = 0; a < 16 && !fake; a++) for (const c of T.neighbors(a)) for (const d of T.neighbors(c)) {
    const s = b.letters[a] + b.letters[c] + b.letters[d];
    if (d !== a && !dict.known[s]) { fake = s; break; }
  }
  assert.equal(T.check(fake, b, dict, []).reason, "unknown");
});

test("twine: longer words score much more", () => {
  assert.deepEqual(["cat", "cats", "plant", "plants", "planets", "planters", "transplant"].map(T.points), [1, 2, 4, 6, 9, 12, 18]);
  assert.equal(T.points("ab"), 0);
  assert.equal(T.score(["cat", "plant"]), 5);
  assert.equal(T.score([]), 0);
});

test("twine: saved rounds are checked", () => {
  const b = T.makeBoard(T.dailySeed(2), dict);
  const [w1, w2] = b.words.common;
  assert.equal(T.cleanRound(null, b, dict), null);
  assert.deepEqual(T.cleanRound({ found: [w1, "zzzz", 7, w1, w2.toUpperCase()], usedMs: 5000, shuffles: 2 }, b, dict), { seed: b.seed, found: [w1, w2], usedMs: 5000, shuffles: 2, done: false });
  const odd = T.cleanRound({ found: "x", usedMs: "x", shuffles: 9 }, b, dict);
  assert.deepEqual([odd.found, odd.usedMs, odd.shuffles, odd.done], [[], 0, 0, false]);
  assert.equal(T.cleanRound({ usedMs: 999999 }, b, dict).usedMs, T.ROUND_MS);
  assert.equal(T.cleanRound({ usedMs: 999999 }, b, dict).done, true, "out of time means done");
  assert.equal(T.cleanRound({ usedMs: -5, shuffles: 1.5 }, b, dict).usedMs, 0);
  assert.equal(T.cleanRound({ shuffles: 1.5 }, b, dict).shuffles, 0);
});

test("twine: results and a spoiler-free share", () => {
  assert.deepEqual([0, 14, 15, 30, 50, 80, 300].map(T.bucket), [0, 0, 1, 2, 3, 4, 4]);
  assert.equal(T.verdictTitle(100), "Word weaver!");
  assert.equal(T.verdictTitle(0), "A loose thread");
  const row = T.shareRow(["cat", "plant", "planets"]);
  assert.equal(row, "🟪🟩🟨");
  assert.ok(!/[a-z]/i.test(row));
  const many = Array.from({ length: 25 }, () => "cat");
  assert.ok(T.shareRow(many).endsWith(" +5"));
  assert.equal(T.longest(["cat", "plant", "tap"]), "plant");
  assert.equal(T.formatTime(120000), "2:00");
  assert.equal(T.formatTime(65001), "1:06");
  assert.equal(T.formatTime(-1), "0:00");
});
