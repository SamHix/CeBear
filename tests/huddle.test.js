// Unit tests for Huddle rules and its puzzle bank.
const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../games/huddle/huddle-core.js");
const PUZZLES = require("../games/huddle/puzzles.js");

const P = PUZZLES[0];
const G = P.groups.map((g) => g.words);

test("bank has at least 30 well-formed puzzles", () => {
  assert.ok(PUZZLES.length >= 30, "only " + PUZZLES.length);
  PUZZLES.forEach((p, i) => {
    assert.deepEqual(H.validatePuzzle(p), [], "puzzle " + (i + 1));
  });
});

test("no two puzzles share the same group of words", () => {
  const seen = new Map();
  PUZZLES.forEach((p, i) => {
    p.groups.forEach((g) => {
      const key = g.words.slice().sort().join("|");
      assert.ok(!seen.has(key), "puzzle " + (i + 1) + " repeats a group from puzzle " + seen.get(key));
      seen.set(key, i + 1);
    });
  });
});

test("validatePuzzle catches mistakes", () => {
  assert.ok(H.validatePuzzle({ groups: [] }).length);
  const dup = { groups: P.groups.map((g) => ({ name: g.name, words: g.words.slice() })) };
  dup.groups[1].words[0] = dup.groups[0].words[0];
  assert.ok(H.validatePuzzle(dup).some((m) => m.startsWith("duplicate word")));
  const lower = { groups: P.groups.map((g) => ({ name: g.name, words: g.words.slice() })) };
  lower.groups[2].words[3] = "lower";
  assert.ok(H.validatePuzzle(lower).length);
});

test("checkGuess: correct, one away, and off", () => {
  assert.deepEqual(H.checkGuess(P, G[2].slice().reverse()), { group: 2, oneAway: false });
  assert.deepEqual(H.checkGuess(P, G[0].slice(0, 3).concat(G[1][0])), { group: -1, oneAway: true });
  assert.deepEqual(H.checkGuess(P, [G[0][0], G[0][1], G[1][0], G[1][1]]), { group: -1, oneAway: false });
});

test("replay: win, loss, and in progress", () => {
  const wrong = (n) => [G[0][0], G[0][1], G[1][n], G[1][(n + 1) % 4]];
  assert.equal(H.replay(P, [G[3], G[0], G[1], G[2]]).status, "won");
  assert.deepEqual(H.replay(P, [G[3], G[0]]).solved, [3, 0]);
  const lost = H.replay(P, [wrong(0), G[1], wrong(1), wrong(2), wrong(3)]);
  assert.equal(lost.status, "lost");
  assert.equal(lost.mistakes, 4);
  const going = H.replay(P, [wrong(0), wrong(1), wrong(2), G[0]]);
  assert.equal(going.status, "playing");
  assert.equal(going.mistakes, 3);
});

test("cleanProgress drops bad, repeated, and late guesses", () => {
  const wrong = [G[0][0], G[0][1], G[1][0], G[1][1]];
  const raw = {
    guesses: [
      wrong,
      wrong.slice().reverse(),          // same guess in another order
      ["NOPE", G[0][1], G[0][2], G[0][3]], // unknown word
      [G[0][0], G[0][0], G[0][1], G[0][2]], // repeated word
      G[0],
      [G[0][0], G[1][1], G[1][2], G[1][3]], // uses a solved word
      G[1], G[2], G[3],
      wrong                               // after the win
    ],
    hints: [0, 0, 7, 1.5, 3, 2],
    order: "nonsense"
  };
  const out = H.cleanProgress(raw, P);
  assert.equal(out.guesses.length, 5);
  assert.equal(H.replay(P, out.guesses).status, "won");
  assert.deepEqual(out.hints, [0, 3]);
  assert.equal(out.order, null);
  assert.deepEqual(H.cleanProgress(null, P), { guesses: [], hints: [], order: null });
  assert.deepEqual(H.cleanProgress("junk", P).guesses, []);
});

test("cleanProgress keeps a valid tile order only", () => {
  const words = H.allWords(P);
  const order = words.slice().reverse();
  assert.deepEqual(H.cleanProgress({ order }, P).order, order);
  assert.equal(H.cleanProgress({ order: words.slice(1).concat("EXTRA") }, P).order, null);
});

test("hints go easiest first and skip solved groups", () => {
  assert.equal(H.nextHint(P, [], []), 0);
  assert.equal(H.nextHint(P, [0], []), 1);
  assert.equal(H.nextHint(P, [0], [1]), 2);
  assert.equal(H.nextHint(P, [0, 1, 2, 3], []), -1);
});

test("share rows show colors only, never words", () => {
  const text = H.shareRows(P, [[G[0][0], G[1][0], G[0][1], G[0][2]], G[0]]);
  const lines = text.split("\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[1], H.SQUARES[0].repeat(4));
  H.allWords(P).forEach((w) => assert.ok(!text.includes(w)));
});
