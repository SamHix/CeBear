// Unit tests for Snug: pieces, fitting, clearing, scoring, deals, games,
// replaying saves, and the words around a result.
const test = require("node:test");
const assert = require("node:assert/strict");
const S = require("../games/snug/snug-core.js");

const P = (id) => S.PIECES.find((p) => p.id === id);

// A board from rows of "." and "#".
function board(rows) {
  const b = S.emptyBoard();
  rows.forEach((r, y) => { for (let x = 0; x < r.length; x++) if (r[x] === "#") b[y * 9 + x] = 2; });
  return b;
}

test("snug: the pieces", () => {
  assert.ok(S.PIECES.length >= 30);
  const keys = new Set(S.PIECES.map((p) => p.rows.join("/")));
  assert.equal(keys.size, S.PIECES.length, "no shape twice");
  assert.equal(P("block").size, 9, "a 3 by 3 block is among the big ones");
  assert.equal(P("five-across").w, 5);
  assert.ok(S.PIECES.some((p) => p.tier === "large") && S.PIECES.some((p) => p.tier === "small"));
  assert.equal(S.UNITS.length, 27, "9 rows, 9 columns, 9 boxes");
});

test("snug: fitting and spots", () => {
  const b = board(["#........"]);
  assert.ok(!S.fits(b, P("dot"), 0, 0), "on a filled square");
  assert.ok(S.fits(b, P("dot"), 1, 0));
  assert.ok(!S.fits(b, P("five-across"), 5, 0), "off the right edge");
  assert.ok(!S.fits(b, P("pair-down"), 0, 8), "off the bottom");
  assert.ok(!S.fits(b, P("dot"), -1, 0));
  assert.equal(S.spots(S.emptyBoard(), P("block")).length, 49);
  const full = S.emptyBoard().map(() => 1);
  full[40] = 0;
  assert.ok(S.fitsAnywhere(full, P("dot")));
  assert.ok(!S.fitsAnywhere(full, P("pair-across")));
});

test("snug: full rows, columns, and boxes clear together", () => {
  // Row 0 is full but for its last square; column 8 is full but for its
  // first. One dot at (8, 0) finishes both.
  const rows = ["########."];
  for (let y = 1; y < 9; y++) rows.push("........#");
  const res = S.place(board(rows), P("dot"), 8, 0);
  assert.deepEqual(res.units.map((u) => u.kind + u.n).sort(), ["column8", "row0"]);
  assert.equal(res.cleared.length, 17);
  assert.ok(res.board.every((v) => v === 0), "both lines gone, overlap counted once");
  // A box.
  const box = S.place(board(["##.", "###", "###"]), P("dot"), 2, 0);
  assert.deepEqual(box.units.map((u) => u.kind), ["box"]);
  assert.equal(box.board.filter(Boolean).length, 0);
  assert.equal(S.place(S.emptyBoard(), P("dot"), 9, 0), null);
  assert.deepEqual(S.wouldClear(board(["########."]), P("dot"), 8, 0).map((u) => u.kind), ["row"]);
});

test("snug: points, and the streak multiplier", () => {
  assert.equal(S.points(3, 0, 0), 3);
  assert.equal(S.points(1, 2, 1), 21);
  assert.equal(S.points(4, 1, 3), 34);
});

test("snug: deals repeat for a seed, and the first tray always goes down", () => {
  assert.deepEqual(S.tray("d5", 3), S.tray("d5", 3));
  assert.notDeepEqual([0, 1, 2, 3].map((n) => S.tray("d5", n).join()), [0, 1, 2, 3].map((n) => S.tray("d6", n).join()));
  for (let day = 0; day < 200; day++) assert.ok(S.trayFits(S.emptyBoard(), S.tray(S.dailySeed(day), 0)), "day " + day);
  assert.ok(S.weights(40).large > S.weights(0).large, "big pieces grow more common");
  const rows = [];
  for (let y = 0; y < 9; y++) rows.push(y % 2 ? "#.#.#.#.#" : ".#.#.#.#.");
  const idx = (id) => S.PIECES.indexOf(P(id));
  assert.ok(S.trayFits(board(rows), [idx("dot"), idx("dot"), idx("dot")]));
  assert.ok(!S.trayFits(board(rows), [idx("dot"), idx("square"), idx("dot")]), "a square has nowhere to go");
  const nearlyFull = board(["#########", "#########", "#########", "#########", "#########", "#########", "#########", "#########", "#######.."]);
  assert.ok(S.trayFits(nearlyFull, [idx("dot"), idx("dot"), idx("dot")]), "two dots finish the row, it clears, and the third fits");
});

test("snug: a game: placing, streaks, new trays", () => {
  const g = S.newGame("t1");
  const first = g.tray.slice();
  assert.equal(S.play(g, 0, 9, 9), null, "off the board");
  assert.equal(S.play(g, 5, 0, 0), null, "no such slot");
  const a = S.play(g, 0, 0, 0);
  assert.ok(a);
  assert.equal(g.moves, 1);
  assert.equal(g.score, S.PIECES[first[0]].size);
  assert.equal(S.play(g, 0, 4, 4), null, "a used slot");
  assert.deepEqual(S.openSlots(g), [1, 2]);
  S.play(g, 1, ...S.spots(g.board, S.PIECES[first[1]])[0]);
  const c = S.play(g, 2, ...S.spots(g.board, S.PIECES[first[2]])[0]);
  assert.ok(c.newTray);
  assert.equal(g.n, 1);
  assert.deepEqual(g.tray, S.tray("t1", 1));
  assert.deepEqual(g.used, [false, false, false]);
  assert.equal(g.history.length, 9);

  // Streaks: clear twice in a row, then not.
  const h = S.newGame("t1");
  h.board = board(["########."]);
  h.tray = [S.PIECES.indexOf(P("dot")), S.PIECES.indexOf(P("dot")), S.PIECES.indexOf(P("dot"))];
  let r = S.play(h, 0, 8, 0);
  assert.equal(r.streak, 1);
  assert.equal(r.gained, 1 + 10);
  h.board = board(["", "########."]);
  r = S.play(h, 1, 8, 1);
  assert.equal(r.streak, 2);
  assert.equal(r.gained, 1 + 20, "the second clear in a row counts double");
  r = S.play(h, 2, 0, 5);
  assert.equal(r.streak, 0);
  assert.equal(h.bestStreak, 2);
  assert.equal(h.lines, 2);
});

test("snug: the game ends when nothing in the tray fits", () => {
  const g = S.newGame("t2");
  const rows = [];
  for (let y = 0; y < 9; y++) rows.push(y % 2 ? "#.#.#.#.#" : ".#.#.#.#.");
  g.board = board(rows);
  g.tray = [S.PIECES.indexOf(P("pair-across")), S.PIECES.indexOf(P("pair-down")), S.PIECES.indexOf(P("square"))];
  assert.ok(S.stuck(g));
  g.tray[0] = S.PIECES.indexOf(P("dot"));
  assert.ok(!S.stuck(g));
  const r = S.play(g, 0, 0, 0);
  assert.ok(r.over, "the dot went down and nothing else fits");
  assert.ok(g.over);
  assert.equal(S.play(g, 1, 0, 0), null, "nothing moves once it's over");
});

test("snug: saved games replay, stopping at a bad move", () => {
  const g = S.newGame("t3");
  for (let k = 0; k < 12 && !g.over; k++) {
    const s = S.openSlots(g)[0];
    const spot = S.spots(g.board, S.PIECES[g.tray[s]])[0];
    S.play(g, s, spot[0], spot[1]);
  }
  const back = S.replay("t3", g.history);
  assert.equal(back.score, g.score);
  assert.equal(back.board.join(""), g.board.join(""));
  assert.equal(back.history, g.history);
  assert.equal(S.replay("t3", g.history + "0").moves, g.moves, "a partial move is ignored");
  assert.equal(S.replay("t3", g.history.slice(0, 6) + "x99" + g.history.slice(9)).moves, 2, "stops at the first unreadable move");
  assert.equal(S.replay("t3", null).moves, 0);
  assert.equal(S.replay("t3", "000000").moves, 1, "the same slot twice can't be played");
});

test("snug: scores, buckets, descriptions, and the share", () => {
  assert.equal(S.formatScore(1240), "1,240");
  assert.equal(S.formatScore(87), "87");
  assert.deepEqual([0, 149, 150, 399, 400, 799, 800, 1499, 1500, 9000].map(S.bucket), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  assert.equal(S.verdictTitle(2000), "Packed to the edges!");
  assert.equal(S.describe(P("dot")), "a single square");
  assert.equal(S.describe(P("four-across")), "4 squares in a row across");
  assert.equal(S.describe(P("three-down")), "3 squares in a column");
  assert.equal(S.describe(P("block")), "a solid block, 3 across and 3 down");
  assert.equal(S.describe(P("corner-a")), "3 squares, 2 across and 2 down: filled filled; filled empty");
  const g = S.newGame("t4");
  g.lines = 1;
  g.moves = 12;
  g.bestStreak = 0;
  assert.deepEqual(S.shareLines(g), ["📏 1 clear, best streak ×1", "🧱 12 pieces placed"]);
});
