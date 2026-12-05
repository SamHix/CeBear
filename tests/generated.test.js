// Unit tests for the generated games: Honeypot, Ringside, Ninefold, Mosaic.
const test = require("node:test");
const assert = require("node:assert/strict");
const { mulberry32 } = require("../js/core.js");
const COMMON = require("../data/dict-common.js");
const EXTRA = require("../data/dict-extra.js");
const Honeypot = require("../games/honeypot/honeypot-core.js");
const HoneypotBank = require("../games/honeypot/puzzles.js");
const Ringside = require("../games/ringside/ringside-core.js");
const RingsideBank = require("../games/ringside/puzzles.js");
const Ninefold = require("../games/ninefold/ninefold-core.js");
const NinefoldBank = require("../games/ninefold/puzzles.js");
const Mosaic = require("../games/mosaic/mosaic-core.js");
const MosaicBank = require("../games/mosaic/puzzles.js");

// ---------- Dictionary ----------

test("dictionaries are clean, sorted, and separate", () => {
  const re = /^[a-z]{3,15}$/;
  assert.ok(COMMON.length > 30000 && EXTRA.length > 10000);
  COMMON.forEach((w) => assert.ok(re.test(w), w));
  EXTRA.forEach((w) => assert.ok(re.test(w), w));
  const common = new Set(COMMON);
  EXTRA.forEach((w) => assert.ok(!common.has(w), "in both lists: " + w));
  for (const w of ["damn", "hell", "weer", "rarer", "nearest"]) assert.ok(!common.has(w), w + " should not be a required answer");
});

// ---------- Honeypot ----------

test("honeypot: fitting, scoring, and full pots", () => {
  const L = "tabcdeg";
  assert.ok(Honeypot.fits("tact", L));
  assert.ok(!Honeypot.fits("cab", L), "too short");
  assert.ok(!Honeypot.fits("cabbed", L), "no center letter");
  assert.ok(!Honeypot.fits("taxed", L), "x is not a letter");
  assert.equal(Honeypot.score("tact", L), 1);
  assert.equal(Honeypot.score("tacit".replace("i", "e"), L), 5);
  assert.ok(Honeypot.isFullPot("gabcdet", L));
  assert.equal(Honeypot.score("gabcdet", L), 7 + 7);
});

test("honeypot: ranks run from Cub to Legend", () => {
  const t = Honeypot.thresholds(200);
  assert.equal(t[0], 0);
  assert.equal(t[Honeypot.WIN_RANK], 100);
  assert.equal(t[t.length - 1], 200);
  assert.equal(Honeypot.rankIndex(0, 200), 0);
  assert.equal(Honeypot.rankIndex(100, 200), Honeypot.WIN_RANK);
  assert.equal(Honeypot.rankIndex(199, 200), Honeypot.RANKS.length - 2);
  assert.equal(Honeypot.rankIndex(200, 200), Honeypot.RANKS.length - 1);
});

test("honeypot: checks give clear messages", () => {
  const L = HoneypotBank[0];
  const A = Honeypot.answers(L, COMMON);
  const set = new Set(A);
  assert.match(Honeypot.check("ab", L, set, []).message, /Too short/);
  assert.equal(Honeypot.check(A[0], L, set, [A[0]]).message, "Already found");
  assert.ok(Honeypot.check(A[0], L, set, []).ok);
  assert.equal(Honeypot.check(L[0].repeat(4), L, set, []).message, "Not in our word list");
});

test("honeypot: every banked puzzle is playable", () => {
  assert.ok(HoneypotBank.length >= 30);
  const seen = new Set();
  HoneypotBank.forEach((L) => {
    assert.ok(Honeypot.isPuzzle(L), L);
    const key = L.split("").sort().join("");
    assert.ok(!seen.has(key), "repeat letters " + L);
    seen.add(key);
    const A = Honeypot.answers(L, COMMON);
    assert.ok(A.length >= Honeypot.MIN_WORDS && A.length <= Honeypot.MAX_WORDS, L + " has " + A.length);
    assert.ok(A.some((w) => Honeypot.isFullPot(w, L)), L + " has no full pot");
  });
});

test("honeypot: generator and progress cleaning", () => {
  const made = Honeypot.generate(COMMON, mulberry32(9));
  assert.ok(made && Honeypot.isPuzzle(made.letters));
  const A = Honeypot.answers(made.letters, COMMON);
  const clean = Honeypot.cleanProgress({ found: [A[0], A[0], "zzzz", 4], hints: [A[1], A[2], A[3], A[4]], ended: "yes" }, new Set(A));
  assert.deepEqual(clean.found, [A[0]]);
  assert.equal(clean.hints.length, Honeypot.MAX_HINTS);
  assert.equal(clean.ended, false);
  assert.equal(Honeypot.nextHint(["abcde", "abcd", "abce"], ["abcd"], []), "abce");
});

// ---------- Ringside ----------

const RP = { sides: ["abc", "def", "ghi", "jkl"] };
const RDICT = new Set(["adg", "gad", "dab", "badge", "jade", "ejal"]);

test("ringside: sides, tracing, and chaining", () => {
  assert.ok(Ringside.isPuzzle(RP));
  assert.ok(!Ringside.isPuzzle({ sides: ["abc", "def", "ghi", "jka"] }), "repeated letter");
  assert.ok(Ringside.canFollow(RP, "a", "d"));
  assert.ok(!Ringside.canFollow(RP, "a", "b"), "same side");
  assert.ok(!Ringside.canFollow(RP, "a", "z"), "not on the board");
  assert.equal(Ringside.wordProblem(RP, [], "ad", RDICT), "Words need at least three letters");
  assert.match(Ringside.wordProblem(RP, [], "abd", RDICT), /different sides/);
  assert.equal(Ringside.wordProblem(RP, [], "dag", RDICT), "Not in our word list");
  assert.equal(Ringside.wordProblem(RP, ["adg"], "dab", RDICT), "Start with G");
  assert.equal(Ringside.wordProblem(RP, ["adg"], "gad", RDICT), "");
});

test("ringside: solved only when every letter is used", () => {
  assert.ok(!Ringside.isSolved(RP, ["adg"]));
  assert.ok(Ringside.isSolved(RP, ["adgjbehkcfil"]));
});

test("ringside: progress keeps only a valid chain", () => {
  const out = Ringside.cleanProgress({ words: ["adg", "gad", "abd", "dab"], hints: ["gad", "nope"] }, RP, RDICT);
  // "abd" breaks the chain (it should start with D), so nothing after it counts.
  assert.deepEqual(out.words, ["adg", "gad"]);
  assert.deepEqual(out.hints, ["gad"]);
});

test("ringside: hints cover the most new letters", () => {
  const list = ["gad", "gaf", "gadjeb"].filter((w) => Ringside.traceable(RP, w));
  assert.equal(Ringside.bestHint(RP, list, ["adg"]), "gadjeb");
});

test("ringside: every banked puzzle has a working two-word solution", () => {
  assert.ok(RingsideBank.length >= 30);
  const dict = new Set(COMMON.concat(EXTRA));
  RingsideBank.forEach((p) => {
    assert.ok(Ringside.isPuzzle(p), JSON.stringify(p));
    assert.equal(p.solution.length, 2);
    assert.equal(Ringside.wordProblem(p, [], p.solution[0], dict), "");
    assert.equal(Ringside.wordProblem(p, [p.solution[0]], p.solution[1], dict), "");
    assert.ok(Ringside.isSolved(p, p.solution));
    assert.ok(Ringside.playable(p, COMMON).length >= Ringside.MIN_PLAYABLE);
  });
});

test("ringside: generator makes valid boards", () => {
  const p = Ringside.generate(COMMON, mulberry32(4));
  assert.ok(Ringside.isPuzzle(p) && Ringside.isSolved(p, p.solution));
  assert.ok(p.solution.every((w) => Ringside.traceable(p, w)));
});

// ---------- Ninefold ----------

test("ninefold: solver and uniqueness", () => {
  const grid = NinefoldBank.easy[0];
  const sol = Ninefold.solve(grid);
  assert.ok(sol && Ninefold.isGrid(sol) && sol.indexOf("0") === -1);
  for (let i = 0; i < 81; i++) if (grid[i] !== "0") assert.equal(sol[i], grid[i]);
  assert.equal(Ninefold.countSolutions(grid, 2), 1);
  assert.equal(Ninefold.countSolutions("0".repeat(81), 2), 2, "an empty grid has many solutions");
  assert.equal(Ninefold.countSolutions("11" + "0".repeat(79), 2), 0, "a clash has none");
});

test("ninefold: every banked puzzle is unique and graded right", () => {
  Ninefold.LEVELS.forEach((level) => {
    assert.ok(NinefoldBank[level].length >= 30, level);
    NinefoldBank[level].forEach((g) => {
      assert.ok(Ninefold.isGrid(g));
      assert.equal(Ninefold.countSolutions(g, 2), 1);
      assert.equal(Ninefold.grade(g), level);
    });
  });
});

test("ninefold: hints point at a cell a person could fill", () => {
  const grid = NinefoldBank.medium[3];
  const sol = Ninefold.solve(grid);
  const cell = Ninefold.hintCell(Ninefold.toCells(grid), sol);
  assert.ok(cell >= 0 && grid[cell] === "0");
});

test("ninefold: progress cleaning keeps clues and drops junk", () => {
  const grid = NinefoldBank.easy[1];
  const given = grid.indexOf("0") === 0 ? grid.search(/[1-9]/) : 0;
  const entries = Ninefold.toCells(grid);
  entries[given] = 0; // tries to erase a clue
  const blank = grid.indexOf("0");
  entries[blank] = 12; // out of range
  const out = Ninefold.cleanProgress({ entries, notes: "x", mistakes: 9, hints: [blank, blank, given], seconds: -5 }, grid);
  assert.equal(out.entries[given], grid.charCodeAt(given) - 48);
  assert.equal(out.entries[blank], 0);
  assert.equal(out.mistakes, Ninefold.MAX_MISTAKES);
  assert.deepEqual(out.hints, [blank]);
  assert.equal(out.seconds, 0);
});

// ---------- Mosaic ----------

test("mosaic: boards are balanced, matches clear shared layers", () => {
  const tiles = Mosaic.generate(mulberry32(2));
  assert.ok(Mosaic.isBoard(tiles) && Mosaic.balanced(tiles));
  const pair = Mosaic.bestPair(tiles);
  const shared = Mosaic.shared(tiles[pair[0]], tiles[pair[1]]);
  const res = Mosaic.play(tiles, pair[0], pair[1]);
  assert.deepEqual(res.cleared, shared);
  shared.forEach((l) => {
    assert.equal(res.tiles[pair[0]][l], "-");
    assert.equal(res.tiles[pair[1]][l], "-");
  });
  assert.ok(Mosaic.balanced(res.tiles));
  assert.deepEqual(Mosaic.play(["012", "340"].concat(tiles.slice(2)), 0, 1).cleared, [], "nothing shared is a miss");
});

test("mosaic: playing the best pair repeatedly always clears the board", () => {
  MosaicBank.forEach((s, n) => {
    let tiles = s.match(/.{3}/g);
    assert.equal(tiles.length, Mosaic.TILES);
    assert.ok(Mosaic.balanced(tiles), "board " + n);
    let moves = 0;
    while (!Mosaic.isWon(tiles)) {
      const pair = Mosaic.bestPair(tiles);
      assert.ok(pair, "stuck on board " + n);
      tiles = Mosaic.play(tiles, pair[0], pair[1]).tiles;
      assert.ok(++moves <= 45);
    }
  });
});

test("mosaic: progress must come from the start board", () => {
  const start = MosaicBank[0].match(/.{3}/g);
  const pair = Mosaic.bestPair(start);
  const after = Mosaic.play(start, pair[0], pair[1]).tiles;
  assert.deepEqual(Mosaic.cleanProgress({ tiles: after, misses: 1, matches: 1, hints: 0 }, start).tiles, after);
  const forged = after.slice();
  forged[0] = forged[0] === "000" ? "111" : "000";
  assert.deepEqual(Mosaic.cleanProgress({ tiles: forged }, start).tiles, start);
  assert.equal(Mosaic.cleanProgress({ misses: 99 }, start).misses, Mosaic.HEARTS);
  const allGone = start.map(() => "---");
  assert.deepEqual(Mosaic.cleanProgress({ tiles: allGone, matches: 0 }, start).tiles, start, "cleared layers need matches to explain them");
  assert.deepEqual(Mosaic.cleanProgress({ tiles: after, matches: 0 }, start).tiles, start);
});
