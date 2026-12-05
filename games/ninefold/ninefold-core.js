/*
 * Ninefold rules, with no page code, so they can be tested in Node and used
 * by the puzzle build script.
 *
 * A grid is an 81-character string read row by row; "0" is an empty cell.
 * Every puzzle has exactly one solution. Difficulty is judged by how a
 * person would solve it:
 *   easy    solvable using only cells with one possible digit
 *   medium  also needs "only place in its row, column, or box" reasoning
 *   hard    those two steps alone get stuck; deeper reasoning is needed
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.NinefoldCore = api;
})(this, function () {
  "use strict";

  var LEVELS = ["easy", "medium", "hard"];
  var MAX_MISTAKES = 3;
  var MAX_HINTS = 3;
  // Clue counts each level aims for.
  var TARGET_GIVENS = { easy: 38, medium: 31, hard: 25 };

  // Precomputed peers: for each cell, the 20 cells sharing a row, column, or box.
  var ROW = [], COL = [], BOX = [], PEERS = [], UNITS = [];
  (function () {
    var i, r, c;
    for (i = 0; i < 81; i++) {
      ROW[i] = Math.floor(i / 9);
      COL[i] = i % 9;
      BOX[i] = Math.floor(ROW[i] / 3) * 3 + Math.floor(COL[i] / 3);
    }
    for (i = 0; i < 81; i++) {
      var p = [];
      for (var j = 0; j < 81; j++) {
        if (j !== i && (ROW[j] === ROW[i] || COL[j] === COL[i] || BOX[j] === BOX[i])) p.push(j);
      }
      PEERS[i] = p;
    }
    for (r = 0; r < 9; r++) {
      var row = [], col = [], box = [];
      var br = Math.floor(r / 3) * 3, bc = (r % 3) * 3; // box r's top-left corner
      for (c = 0; c < 9; c++) {
        row.push(r * 9 + c);
        col.push(c * 9 + r);
        box.push((br + Math.floor(c / 3)) * 9 + bc + (c % 3));
      }
      UNITS.push(row, col, box);
    }
  })();

  function toCells(grid) {
    var out = [];
    for (var i = 0; i < 81; i++) out.push(grid.charCodeAt(i) - 48);
    return out;
  }

  function isGrid(grid) {
    return typeof grid === "string" && /^[0-9]{81}$/.test(grid);
  }

  // Bit mask of digits (bits 1-9) a cell could still take.
  function candidates(cells, i) {
    var used = 0;
    var p = PEERS[i];
    for (var k = 0; k < p.length; k++) used |= 1 << cells[p[k]];
    return ~used & 0x3FE;
  }

  function bitCount(m) {
    var n = 0;
    while (m) { m &= m - 1; n++; }
    return n;
  }

  // True when no filled digit repeats in a row, column, or box.
  function consistent(cells) {
    for (var i = 0; i < 81; i++) {
      if (!cells[i]) continue;
      var p = PEERS[i];
      for (var k = 0; k < p.length; k++) if (cells[p[k]] === cells[i]) return false;
    }
    return true;
  }

  /*
   * Counts solutions, stopping at `limit`. When `rand` is given, digits are
   * tried in random order (used to build random full grids). `out` receives
   * the first solution found.
   */
  function search(cells, limit, rand, out) {
    var best = -1, bestMask = 0, bestCount = 10;
    for (var i = 0; i < 81; i++) {
      if (cells[i]) continue;
      var m = candidates(cells, i);
      var n = bitCount(m);
      if (n === 0) return 0;
      if (n < bestCount) {
        best = i; bestMask = m; bestCount = n;
        if (n === 1) break;
      }
    }
    if (best === -1) {
      if (out && !out.length) for (var k = 0; k < 81; k++) out.push(cells[k]);
      return 1;
    }
    var digits = [];
    for (var d = 1; d <= 9; d++) if (bestMask & (1 << d)) digits.push(d);
    if (rand) {
      for (var a = digits.length - 1; a > 0; a--) {
        var b = Math.floor(rand() * (a + 1));
        var t = digits[a]; digits[a] = digits[b]; digits[b] = t;
      }
    }
    var total = 0;
    for (var x = 0; x < digits.length; x++) {
      cells[best] = digits[x];
      total += search(cells, limit - total, rand, out);
      cells[best] = 0;
      if (total >= limit) break;
    }
    return total;
  }

  function countSolutions(grid, limit) {
    var cells = toCells(grid);
    if (!consistent(cells)) return 0;
    return search(cells, limit || 2, null, null);
  }

  function solve(grid) {
    var cells = toCells(grid);
    if (!consistent(cells)) return null;
    var out = [];
    return search(cells, 1, null, out) ? out.join("") : null;
  }

  function fullGrid(rand) {
    var cells = [];
    for (var i = 0; i < 81; i++) cells.push(0);
    var out = [];
    search(cells, 1, rand, out);
    return out.join("");
  }

  /*
   * Solves like a person, using only the allowed steps. Returns how far it
   * got: { solved, steps } where steps counts placements.
   *   naked  a cell with exactly one possible digit
   *   hidden the only cell in a row, column, or box that can take a digit
   */
  function logicSolve(grid, allowHidden) {
    var cells = toCells(grid);
    var steps = 0;
    var progress = true;
    while (progress) {
      progress = false;
      for (var i = 0; i < 81; i++) {
        if (cells[i]) continue;
        var m = candidates(cells, i);
        if (bitCount(m) === 1) {
          cells[i] = Math.log2(m);
          steps++;
          progress = true;
        }
      }
      if (progress || !allowHidden) continue;
      for (var u = 0; u < UNITS.length && !progress; u++) {
        var unit = UNITS[u];
        for (var d = 1; d <= 9 && !progress; d++) {
          var spot = -1, count = 0, present = false;
          for (var k = 0; k < 9; k++) {
            var c = unit[k];
            if (cells[c] === d) { present = true; break; }
            if (!cells[c] && candidates(cells, c) & (1 << d)) { spot = c; count++; }
          }
          if (!present && count === 1) {
            cells[spot] = d;
            steps++;
            progress = true;
          }
        }
      }
    }
    return { solved: cells.indexOf(0) === -1, steps: steps };
  }

  // Which level a puzzle reads as.
  function grade(grid) {
    if (logicSolve(grid, false).solved) return "easy";
    if (logicSolve(grid, true).solved) return "medium";
    return "hard";
  }

  function givens(grid) {
    var n = 0;
    for (var i = 0; i < 81; i++) if (grid[i] !== "0") n++;
    return n;
  }

  /*
   * Makes a puzzle of the given level. Starts from a random full grid and
   * takes away cells in mirrored pairs while the answer stays unique, until
   * the clue count reaches the level's target. Returns
   * { puzzle, solution } or null if this attempt didn't land on the level.
   */
  function tryMake(level, rand) {
    var solution = fullGrid(rand);
    var cells = toCells(solution);
    var order = [];
    for (var i = 0; i <= 40; i++) order.push(i);
    for (var a = order.length - 1; a > 0; a--) {
      var b = Math.floor(rand() * (a + 1));
      var t = order[a]; order[a] = order[b]; order[b] = t;
    }
    var target = TARGET_GIVENS[level];
    var count = 81;
    for (var k = 0; k < order.length && count > target; k++) {
      var x = order[k];
      var y = 80 - x;
      var keepX = cells[x], keepY = cells[y];
      cells[x] = 0;
      cells[y] = 0;
      var removed = x === y ? 1 : 2;
      var grid = cells.join("");
      var ok = search(toCells(grid), 2, null, null) === 1;
      if (ok && level !== "hard") ok = grade(grid) !== "hard" && (level === "medium" || grade(grid) === "easy");
      if (ok) {
        count -= removed;
      } else {
        cells[x] = keepX;
        cells[y] = keepY;
      }
    }
    var puzzle = cells.join("");
    if (grade(puzzle) !== level) return null;
    if (level !== "hard" && count > target + 3) return null;
    return { puzzle: puzzle, solution: solution };
  }

  function generate(level, rand) {
    for (var attempt = 0; attempt < 60; attempt++) {
      var made = tryMake(level, rand);
      if (made) return made;
    }
    return null;
  }

  /*
   * The cell a hint should fill: one a person could find next (a cell with
   * one possible digit, else a hidden single), else any empty cell.
   * entries is the current grid as an array of digits (0 = empty).
   */
  function hintCell(entries, solution) {
    // Only count correct entries; wrong ones would mislead the search.
    var cells = entries.map(function (v, i) { return v && v === solution.charCodeAt(i) - 48 ? v : 0; });
    var i;
    for (i = 0; i < 81; i++) {
      if (!cells[i] && bitCount(candidates(cells, i)) === 1) return i;
    }
    for (var u = 0; u < UNITS.length; u++) {
      for (var d = 1; d <= 9; d++) {
        var spot = -1, count = 0, present = false;
        for (var k = 0; k < 9; k++) {
          var c = UNITS[u][k];
          if (cells[c] === d) { present = true; break; }
          if (!cells[c] && candidates(cells, c) & (1 << d)) { spot = c; count++; }
        }
        if (!present && count === 1) return spot;
      }
    }
    for (i = 0; i < 81; i++) if (!cells[i]) return i;
    return -1;
  }

  /*
   * Rebuilds trustworthy progress. entries: 81 digits, given cells forced to
   * their clue; notes: 81 bit masks (bits 1-9); mistakes, hints, seconds.
   */
  function cleanProgress(raw, puzzle) {
    var out = { entries: toCells(puzzle), notes: [], mistakes: 0, hints: [], seconds: 0 };
    var i;
    for (i = 0; i < 81; i++) out.notes.push(0);
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.entries) && raw.entries.length === 81) {
      for (i = 0; i < 81; i++) {
        var v = raw.entries[i];
        if (puzzle[i] === "0" && v === Math.floor(v) && v >= 0 && v <= 9) out.entries[i] = v;
      }
    }
    if (Array.isArray(raw.notes) && raw.notes.length === 81) {
      for (i = 0; i < 81; i++) {
        var n = raw.notes[i];
        if (puzzle[i] === "0" && !out.entries[i] && n === Math.floor(n) && n >= 0) out.notes[i] = n & 0x3FE;
      }
    }
    if (raw.mistakes === Math.floor(raw.mistakes) && raw.mistakes >= 0) out.mistakes = Math.min(raw.mistakes, MAX_MISTAKES);
    if (Array.isArray(raw.hints)) {
      raw.hints.forEach(function (h) {
        if (out.hints.length < MAX_HINTS && h === Math.floor(h) && h >= 0 && h < 81 && puzzle[h] === "0" && out.hints.indexOf(h) === -1) out.hints.push(h);
      });
    }
    if (typeof raw.seconds === "number" && isFinite(raw.seconds) && raw.seconds >= 0) out.seconds = Math.min(Math.floor(raw.seconds), 359999);
    return out;
  }

  function isComplete(entries, solution) {
    for (var i = 0; i < 81; i++) if (entries[i] !== solution.charCodeAt(i) - 48) return false;
    return true;
  }

  // Digits 1-9 that already appear nine times correctly.
  function finishedDigits(entries, solution) {
    var counts = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (var i = 0; i < 81; i++) {
      if (entries[i] && entries[i] === solution.charCodeAt(i) - 48) counts[entries[i]]++;
    }
    return counts.map(function (c) { return c === 9; });
  }

  return {
    LEVELS: LEVELS,
    MAX_MISTAKES: MAX_MISTAKES,
    MAX_HINTS: MAX_HINTS,
    TARGET_GIVENS: TARGET_GIVENS,
    ROW: ROW,
    COL: COL,
    BOX: BOX,
    PEERS: PEERS,
    isGrid: isGrid,
    toCells: toCells,
    candidates: candidates,
    consistent: consistent,
    countSolutions: countSolutions,
    solve: solve,
    fullGrid: fullGrid,
    logicSolve: logicSolve,
    grade: grade,
    givens: givens,
    generate: generate,
    hintCell: hintCell,
    cleanProgress: cleanProgress,
    isComplete: isComplete,
    finishedDigits: finishedDigits
  };
});
