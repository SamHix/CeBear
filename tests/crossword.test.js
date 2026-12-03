// Unit tests for the crossword rules (Nibble and Feast) and their puzzle data.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const X = require("../js/crossword-core.js");
const CLUES = require("../data/clues.js");

const GAMES = [
  { id: "nibble", size: 5 },
  { id: "feast", size: 11 }
].filter((g) => fs.existsSync(path.join(__dirname, "..", "games", g.id, "puzzles.js")));

const MINI = ["#set#", "apart", "ratio", "creep", "#end#"];

test("crossword: parsing numbers squares and lists answers", () => {
  const p = X.parse(MINI);
  assert.equal(p.size, 5);
  assert.deepEqual(p.entries.map((e) => e.num + e.dir[0] + ":" + e.answer), [
    "1a:set", "4a:apart", "6a:ratio", "7a:creep", "8a:end",
    "1d:spare", "2d:eaten", "3d:tried", "4d:arc", "5d:top"
  ]);
  assert.equal(p.numbers[1], 1);
  assert.equal(p.numbers[0], 0, "black square has no number");
  const i = 2 * 5 + 2; // middle square
  assert.deepEqual(p.cellEntries[i].map((k) => p.entries[k].answer), ["ratio", "eaten"]);
});

test("crossword: grid checks catch bad shapes", () => {
  assert.ok(X.isGrid(MINI));
  assert.ok(!X.isGrid(null));
  assert.ok(!X.isGrid(["abc", "def"]), "not square");
  assert.ok(!X.isGrid(["ab#", "def", "ghi"]), "two-letter answer");
  assert.ok(!X.isGrid(["abc", "d1f", "ghi"]), "not a letter");
  assert.ok(!X.isGrid(["abc##", "def##", "ghi##", "##jkl", "##mno"]), "two separate parts");
  assert.ok(!X.isGrid(["#####", "#####", "#####", "#####", "#####"]), "no answers");
});

test("crossword: puzzles need a clue for every answer and no repeats", () => {
  const bank = { set: "a", apart: "b", ratio: "c", creep: "d", end: "e", spare: "f", eaten: "g", tried: "h", arc: "i", top: "j" };
  assert.ok(X.isPuzzle({ grid: MINI }, bank));
  const missing = Object.assign({}, bank);
  delete missing.top;
  assert.ok(!X.isPuzzle({ grid: MINI }, missing));
  assert.ok(X.isPuzzle({ grid: MINI, clues: { top: "Spinning toy" } }, missing), "a puzzle can bring its own clue");
  assert.equal(X.clueFor({ clues: { set: "Own" } }, "set", bank), "Own");
  assert.ok(!X.isPuzzle({ grid: ["abc", "bxb", "cbz"] }, { abc: "x", bxb: "x", cbz: "x" }), "repeated answer");
});

test("crossword: progress cleaning keeps only real letters", () => {
  const p = X.parse(MINI);
  const raw = { letters: Array(25).fill("a"), revealed: [0, 1, 1, 99, "x", 6], hints: 3.7, checks: -2, seconds: 1e9, gaveUp: "yes" };
  const out = X.cleanProgress(raw, p);
  assert.equal(out.letters[0], "", "black squares stay empty");
  assert.deepEqual(out.revealed, [1, 6]);
  assert.equal(out.letters[6], p.solution[6], "revealed squares hold the answer");
  assert.equal(out.hints, 3);
  assert.equal(out.checks, 0);
  assert.equal(out.seconds, X.MAX_SECONDS);
  assert.equal(out.gaveUp, false);
  assert.ok(X.cleanProgress({ letters: ["a"] }, p).letters.every((ch) => ch === ""), "wrong length is dropped");
  assert.equal(X.cleanProgress("junk", p).letters.length, 25);
});

test("crossword: solving, checking, and hints", () => {
  const p = X.parse(MINI);
  const letters = p.solution.slice();
  assert.ok(X.isSolved(letters, p));
  letters[6] = "z";
  assert.ok(!X.isSolved(letters, p));
  assert.ok(X.isFull(letters, p));
  assert.deepEqual(X.wrongCells(letters, p), [6]);
  assert.equal(X.hintCell(letters, p, -1), 6);
  const empty = p.solution.map(() => "");
  assert.equal(X.hintCell(empty, p, 2), p.entries[2].cells[0], "hint prefers the current answer");
  assert.equal(X.hintCell(p.solution, p, 0), -1);
});

test("crossword: moving after typing and between answers", () => {
  const p = X.parse(MINI);
  const letters = p.solution.map(() => "");
  const apart = p.entries[1];
  const at = (entry, cell) => ({ entry, cell });
  letters[apart.cells[0]] = "a";
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[0]), at(1, apart.cells[1]));
  letters[apart.cells[2]] = "a";
  letters[apart.cells[1]] = "p";
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[1]), at(1, apart.cells[3]), "skips filled squares");
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[1], { skipFilled: false }), at(1, apart.cells[2]), "can stop on filled squares");
  letters[apart.cells[4]] = "t";
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[4]), at(1, apart.cells[3]), "goes back for an earlier gap");
  apart.cells.forEach((c) => (letters[c] = "x"));
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[4]), at(2, p.entries[2].cells[0]),
    "a finished answer moves on to the next open one");
  letters[p.entries[2].cells[0]] = "r";
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[4]), at(2, p.entries[2].cells[1]), "lands on the first empty square of a part-filled answer");
  letters[p.entries[2].cells[0]] = "";
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[4], { autoAdvance: false }), at(1, apart.cells[4]), "stays put without auto-advance");
  assert.deepEqual(X.afterTyping(letters, p, 1, apart.cells[2], { autoAdvance: false }), at(1, apart.cells[3]), "steps on inside a full answer");

  // Across runs out, so the next open answer is a Down one; Down wraps to Across.
  const across = p.solution.map((ch, i) => (ch && p.entries.slice(0, 5).some((e) => e.cells.includes(i)) ? ch : ""));
  const lastAcross = p.entries[4];
  const downOnly = across.slice();
  p.entries.forEach((e, k) => { if (k !== 9) e.cells.forEach((c) => (downOnly[c] = downOnly[c] || "x")); });
  downOnly[p.entries[9].cells[0]] = "";
  assert.equal(X.afterTyping(downOnly, p, 4, lastAcross.cells[2]).entry, 9, "after the last Across, the next open Down");
  const wrap = p.solution.map(() => "x");
  wrap[p.entries[0].cells[1]] = "";
  assert.deepEqual(X.afterTyping(wrap, p, 9, p.entries[9].cells[2]), at(0, p.entries[0].cells[1]), "after the last Down, back to Across");

  const full = p.solution.slice();
  full[apart.cells[0]] = "z";
  assert.deepEqual(X.afterTyping(full, p, 1, apart.cells[4]), at(1, apart.cells[4]), "a full grid never moves on");

  assert.deepEqual(X.stepBack(p, 1, apart.cells[2]), at(1, apart.cells[1]));
  assert.deepEqual(X.stepBack(p, 1, apart.cells[0]), at(0, p.entries[0].cells[2]), "Backspace crosses into the previous answer");
  assert.deepEqual(X.stepBack(p, 0, p.entries[0].cells[0]), at(0, p.entries[0].cells[0]), "the first square stays put");

  assert.equal(X.nextEntry(letters, p, 0, 1), 2, "skips a full answer");
  assert.equal(X.nextEntry(letters, p, 0, -1), 9, "wraps backwards");
  assert.equal(X.moveFrom(p, 1, 0, -1), -1, "nothing left of 1 Across");
  assert.equal(X.moveFrom(p, 0 + 5, -1, 0), -1);
  assert.equal(X.moveFrom(p, 3, 0, 1), -1);
  assert.equal(X.moveFrom(p, 5, 0, 1), 6);
  assert.equal(X.firstOpen(letters, p.entries[0]), p.entries[0].cells[0]);
});

test("crossword: clue bank is clean", () => {
  const words = Object.keys(CLUES);
  assert.ok(words.length > 0);
  words.forEach((w) => {
    assert.match(w, /^[a-z]+$/, w);
    const c = CLUES[w];
    assert.ok(typeof c === "string" && c.trim().length > 1, w);
    assert.ok(!new RegExp("\\b" + w + "\\b", "i").test(c), "clue gives away " + w + ": " + c);
  });
});

GAMES.forEach((g) => {
  test(`${g.id}: at least 30 puzzles, all valid and different`, () => {
    const puzzles = require(`../games/${g.id}/puzzles.js`);
    assert.ok(puzzles.length >= 30, `${puzzles.length} puzzles`);
    const seen = new Set();
    puzzles.forEach((pz, k) => {
      assert.ok(X.isPuzzle(pz, CLUES), `${g.id} puzzle ${k}: ` + X.parse(pz.grid).entries.filter((e) => !X.clueFor(pz, e.answer, CLUES)).map((e) => e.answer).join(" "));
      assert.equal(pz.grid.length, g.size, `${g.id} puzzle ${k} size`);
      const key = pz.grid.join("");
      assert.ok(!seen.has(key), `${g.id} puzzle ${k} repeats`);
      seen.add(key);
    });
  });
});
