/*
 * Snug rules, with no page code, so they can be tested in Node.
 *
 * A 9 by 9 board split into nine 3 by 3 boxes, and a tray of three
 * pieces. Put each piece anywhere it fits (pieces don't turn). When a row,
 * a column, or a box is full, it clears. Once all three pieces are down, a
 * new tray comes. The game ends when no piece left in the tray fits.
 *
 * Scoring: 1 point for each square you put down. Each row, column, or box
 * cleared scores 10 times your streak, where the streak is how many moves
 * in a row (this one included) have cleared something.
 *
 * Trays come from a seed alone, never from the board, so everyone playing
 * the same day gets the same pieces in the same order. Big pieces turn up
 * more often as the game goes on.
 *
 * A game is saved as its seed and its moves, and rebuilt by replaying
 * them, so a saved score can't be wrong. history is a string of three
 * characters per move: tray slot (0-2), column (0-8), row (0-8), giving
 * where the piece's top-left corner (of its bounding box) goes.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SnugCore = api;
})(this, function () {
  "use strict";

  var SIZE = 9;
  var TRAY = 3;
  var LINE_POINTS = 10;
  var MAX_MOVES = 3000;

  // The pieces, drawn as rows ("#" filled). Each turn is its own piece.
  // tier says how often it's dealt: small, medium, or large.
  var SHAPES = [
    ["dot", "small", ["#"]],
    ["pair-across", "small", ["##"]],
    ["pair-down", "small", ["#", "#"]],
    ["three-across", "small", ["###"]],
    ["three-down", "small", ["#", "#", "#"]],
    ["corner-a", "small", ["##", "#."]],
    ["corner-b", "small", ["##", ".#"]],
    ["corner-c", "small", ["#.", "##"]],
    ["corner-d", "small", [".#", "##"]],
    ["four-across", "medium", ["####"]],
    ["four-down", "medium", ["#", "#", "#", "#"]],
    ["square", "medium", ["##", "##"]],
    ["tee-down", "medium", ["###", ".#."]],
    ["tee-up", "medium", [".#.", "###"]],
    ["tee-right", "medium", ["#.", "##", "#."]],
    ["tee-left", "medium", [".#", "##", ".#"]],
    ["step-across-a", "medium", ["##.", ".##"]],
    ["step-across-b", "medium", [".##", "##."]],
    ["step-down-a", "medium", ["#.", "##", ".#"]],
    ["step-down-b", "medium", [".#", "##", "#."]],
    ["hook-a", "medium", ["#.", "#.", "##"]],
    ["hook-b", "medium", [".#", ".#", "##"]],
    ["hook-c", "medium", ["##", "#.", "#."]],
    ["hook-d", "medium", ["##", ".#", ".#"]],
    ["hook-e", "medium", ["###", "#.."]],
    ["hook-f", "medium", ["###", "..#"]],
    ["hook-g", "medium", ["#..", "###"]],
    ["hook-h", "medium", ["..#", "###"]],
    ["five-across", "large", ["#####"]],
    ["five-down", "large", ["#", "#", "#", "#", "#"]],
    ["block", "large", ["###", "###", "###"]],
    ["slab-across", "large", ["###", "###"]],
    ["slab-down", "large", ["##", "##", "##"]],
    ["big-corner-a", "large", ["###", "#..", "#.."]],
    ["big-corner-b", "large", ["###", "..#", "..#"]],
    ["big-corner-c", "large", ["#..", "#..", "###"]],
    ["big-corner-d", "large", ["..#", "..#", "###"]],
    ["plus", "large", [".#.", "###", ".#."]]
  ];

  var PIECES = SHAPES.map(function (s, i) {
    var cells = [];
    s[2].forEach(function (row, y) {
      for (var x = 0; x < row.length; x++) if (row[x] === "#") cells.push([x, y]);
    });
    return { index: i, id: s[0], tier: s[1], rows: s[2], cells: cells, w: s[2][0].length, h: s[2].length, size: cells.length };
  });

  // Every row, column, and box, as lists of squares.
  var UNITS = (function () {
    var units = [];
    for (var r = 0; r < SIZE; r++) {
      var row = [];
      for (var c = 0; c < SIZE; c++) row.push(r * SIZE + c);
      units.push({ kind: "row", n: r, cells: row });
    }
    for (var c2 = 0; c2 < SIZE; c2++) {
      var col = [];
      for (var r2 = 0; r2 < SIZE; r2++) col.push(r2 * SIZE + c2);
      units.push({ kind: "column", n: c2, cells: col });
    }
    for (var b = 0; b < SIZE; b++) {
      var box = [];
      var bx = (b % 3) * 3;
      var by = Math.floor(b / 3) * 3;
      for (var i = 0; i < 9; i++) box.push((by + Math.floor(i / 3)) * SIZE + bx + (i % 3));
      units.push({ kind: "box", n: b, cells: box });
    }
    return units;
  })();

  // Same seeded helpers as js/core.js, kept here so this file stands alone.
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ---------- Trays ----------

  // How likely each size is in tray n: large pieces grow from rare to
  // common over the first 40 trays.
  function weights(n) {
    var large = Math.min(4, 0.6 + n * 0.085);
    return { small: 3, medium: 4, large: large };
  }

  function pickPiece(rand, n) {
    var w = weights(n);
    var total = 0;
    PIECES.forEach(function (p) { total += w[p.tier]; });
    var roll = rand() * total;
    for (var i = 0; i < PIECES.length; i++) {
      roll -= w[PIECES[i].tier];
      if (roll < 0) return i;
    }
    return PIECES.length - 1;
  }

  // The three pieces (indexes into PIECES) of tray n for a seed. The first
  // tray is checked to go down whole on the empty board, and redealt if
  // it wouldn't (with these pieces it always does).
  function tray(seed, n) {
    for (var tryNo = 0; ; tryNo++) {
      var rand = mulberry32(hash("snug:" + seed + ":" + n + ":" + tryNo));
      var out = [pickPiece(rand, n), pickPiece(rand, n), pickPiece(rand, n)];
      if (n > 0 || tryNo >= 50 || trayFits(emptyBoard(), out)) return out;
    }
  }

  function dailySeed(day) {
    return "d" + day;
  }

  // ---------- The board ----------

  // A board is an array of 81: 0 empty, or 1-3 for the size of the piece
  // that filled the square (for drawing).
  function emptyBoard() {
    var b = [];
    for (var i = 0; i < SIZE * SIZE; i++) b.push(0);
    return b;
  }

  function fits(board, piece, x, y) {
    if (x < 0 || y < 0 || x + piece.w > SIZE || y + piece.h > SIZE) return false;
    for (var i = 0; i < piece.cells.length; i++) {
      if (board[(y + piece.cells[i][1]) * SIZE + x + piece.cells[i][0]]) return false;
    }
    return true;
  }

  function spots(board, piece) {
    var out = [];
    for (var y = 0; y + piece.h <= SIZE; y++) {
      for (var x = 0; x + piece.w <= SIZE; x++) if (fits(board, piece, x, y)) out.push([x, y]);
    }
    return out;
  }

  function fitsAnywhere(board, piece) {
    for (var y = 0; y + piece.h <= SIZE; y++) {
      for (var x = 0; x + piece.w <= SIZE; x++) if (fits(board, piece, x, y)) return true;
    }
    return false;
  }

  var TIER_MARK = { small: 1, medium: 2, large: 3 };

  // Puts a piece down and clears what's full. Returns { board, placed:
  // [squares], units: [full units], cleared: [squares emptied] }, or null
  // if it doesn't fit.
  function place(board, piece, x, y) {
    if (!fits(board, piece, x, y)) return null;
    var next = board.slice();
    var placed = piece.cells.map(function (c) {
      var sq = (y + c[1]) * SIZE + x + c[0];
      next[sq] = TIER_MARK[piece.tier];
      return sq;
    });
    var full = UNITS.filter(function (u) { return u.cells.every(function (sq) { return next[sq]; }); });
    var gone = {};
    full.forEach(function (u) { u.cells.forEach(function (sq) { gone[sq] = true; }); });
    var cleared = Object.keys(gone).map(Number).sort(function (a, b) { return a - b; });
    cleared.forEach(function (sq) { next[sq] = 0; });
    return { board: next, placed: placed, units: full, cleared: cleared };
  }

  // Can all of these pieces go down, one after another, in some order?
  function trayFits(board, pieces) {
    if (!pieces.length) return true;
    for (var i = 0; i < pieces.length; i++) {
      var piece = PIECES[pieces[i]];
      var rest = pieces.slice(0, i).concat(pieces.slice(i + 1));
      var list = spots(board, piece);
      for (var k = 0; k < list.length; k++) {
        if (trayFits(place(board, piece, list[k][0], list[k][1]).board, rest)) return true;
      }
    }
    return false;
  }

  function points(placed, units, streak) {
    return placed + units * LINE_POINTS * streak;
  }

  // ---------- Games ----------

  function newGame(seed) {
    var g = { seed: seed, board: emptyBoard(), n: 0, tray: tray(seed, 0), used: [false, false, false], history: "", score: 0, streak: 0, bestStreak: 0, lines: 0, moves: 0, over: false };
    return g;
  }

  // The pieces still in the tray, as slot numbers.
  function openSlots(g) {
    var out = [];
    for (var s = 0; s < TRAY; s++) if (!g.used[s]) out.push(s);
    return out;
  }

  function stuck(g) {
    return openSlots(g).every(function (s) { return !fitsAnywhere(g.board, PIECES[g.tray[s]]); });
  }

  // Puts the piece in a slot down at x, y. Returns null if it can't go
  // there, or { placed, units, cleared, gained, streak, newTray, over }.
  function play(g, slot, x, y) {
    if (g.over || !(slot >= 0 && slot < TRAY) || g.used[slot] || g.moves >= MAX_MOVES) return null;
    var piece = PIECES[g.tray[slot]];
    var res = place(g.board, piece, x, y);
    if (!res) return null;
    g.board = res.board;
    g.used[slot] = true;
    g.streak = res.units.length ? g.streak + 1 : 0;
    g.bestStreak = Math.max(g.bestStreak, g.streak);
    var gained = points(res.placed.length, res.units.length, g.streak);
    g.score += gained;
    g.lines += res.units.length;
    g.moves++;
    g.history += String(slot) + x + y;
    var newTray = false;
    if (g.used.every(Boolean)) {
      g.n++;
      g.tray = tray(g.seed, g.n);
      g.used = [false, false, false];
      newTray = true;
    }
    g.over = stuck(g);
    return { piece: piece, placed: res.placed, units: res.units, cleared: res.cleared, gained: gained, streak: g.streak, newTray: newTray, over: g.over };
  }

  // Rebuilds a game from a seed and saved moves, stopping at the first
  // move that can't be made.
  function replay(seed, history) {
    var g = newGame(seed);
    g.over = stuck(g);
    var h = typeof history === "string" ? history : "";
    for (var i = 0; i + 2 < h.length && !g.over; i += 3) {
      var slot = h.charCodeAt(i) - 48;
      var x = h.charCodeAt(i + 1) - 48;
      var y = h.charCodeAt(i + 2) - 48;
      if (!(slot >= 0 && slot <= 2 && x >= 0 && x <= 8 && y >= 0 && y <= 8)) break;
      if (!play(g, slot, x, y)) break;
    }
    return g;
  }

  // Which rows, columns, and boxes would clear with a piece at x, y.
  function wouldClear(board, piece, x, y) {
    var res = place(board, piece, x, y);
    return res ? res.units : [];
  }

  // ---------- Results ----------

  var LIMITS = [150, 400, 800, 1500];

  function bucket(score) {
    for (var i = 0; i < LIMITS.length; i++) if (score < LIMITS[i]) return i;
    return LIMITS.length;
  }

  function formatScore(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  function verdictTitle(score) {
    return score >= 1500 ? "Packed to the edges!" : score >= 800 ? "Snug as can be" : score >= 400 ? "Neatly stacked" : score >= 150 ? "Room to grow" : "A tight squeeze";
  }

  function shareLines(g) {
    return [
      "📏 " + g.lines + (g.lines === 1 ? " clear" : " clears") + ", best streak ×" + Math.max(1, g.bestStreak),
      "🧱 " + g.moves + (g.moves === 1 ? " piece" : " pieces") + " placed"
    ];
  }

  // A plain description of a piece, for screen readers.
  function describe(piece) {
    var rows = piece.rows.length;
    var cols = piece.w;
    var lineName = piece.size === 1 ? "a single square" :
      (rows === 1 ? piece.size + " squares in a row across" : cols === 1 ? piece.size + " squares in a column" : null);
    if (lineName) return lineName;
    var full = piece.size === rows * cols;
    if (full) return "a solid block, " + cols + " across and " + rows + " down";
    var lines = piece.rows.map(function (r) {
      return r.split("").map(function (ch) { return ch === "#" ? "filled" : "empty"; }).join(" ");
    });
    return piece.size + " squares, " + cols + " across and " + rows + " down: " + lines.join("; ");
  }

  return {
    SIZE: SIZE,
    TRAY: TRAY,
    LINE_POINTS: LINE_POINTS,
    MAX_MOVES: MAX_MOVES,
    PIECES: PIECES,
    UNITS: UNITS,
    LIMITS: LIMITS,
    hash: hash,
    mulberry32: mulberry32,
    weights: weights,
    tray: tray,
    dailySeed: dailySeed,
    emptyBoard: emptyBoard,
    fits: fits,
    spots: spots,
    fitsAnywhere: fitsAnywhere,
    place: place,
    trayFits: trayFits,
    points: points,
    newGame: newGame,
    openSlots: openSlots,
    stuck: stuck,
    play: play,
    replay: replay,
    wouldClear: wouldClear,
    bucket: bucket,
    formatScore: formatScore,
    verdictTitle: verdictTitle,
    shareLines: shareLines,
    describe: describe
  };
});
