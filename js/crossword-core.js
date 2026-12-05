/*
 * Crossword rules shared by Nibble and Feast, with no page code, so they
 * can be tested in Node.
 *
 * A puzzle is a square grid written as rows of lowercase letters, with "#"
 * for a black square:
 *
 *   { grid: ["#set#", "apart", "ratio", "creep", "#end#"] }
 *
 * Every run of two or more white squares, across or down, is an answer,
 * and each answer needs a clue. Clues come from the shared clue bank
 * (data/clues.js); a puzzle can give its own clue for an answer with an
 * optional `clues` object, e.g. { grid: [...], clues: { set: "Ready, ___, go" } }.
 *
 * Progress is a list of letters, one per square ("" for empty or black).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CrosswordCore = api;
})(this, function () {
  "use strict";

  var MIN_ANSWER = 3;   // shortest answer a puzzle may hold
  var MAX_SECONDS = 359999;

  function isLetter(ch) {
    return typeof ch === "string" && ch.length === 1 && ch >= "a" && ch <= "z";
  }

  // Shape checks only: square, letters or "#", and every white square in
  // an across answer and a down answer at least MIN_ANSWER long.
  function isGrid(rows) {
    if (!Array.isArray(rows) || rows.length < MIN_ANSWER || rows.length > 21) return false;
    var n = rows.length;
    for (var r = 0; r < n; r++) {
      if (typeof rows[r] !== "string" || rows[r].length !== n) return false;
      for (var c = 0; c < n; c++) if (rows[r][c] !== "#" && !isLetter(rows[r][c])) return false;
    }
    var p = parse(rows);
    if (!p.entries.length) return false;
    for (var i = 0; i < p.entries.length; i++) if (p.entries[i].cells.length < MIN_ANSWER) return false;
    for (var k = 0; k < n * n; k++) {
      if (p.solution[k] && (p.cellEntries[k][0] < 0 || p.cellEntries[k][1] < 0)) return false;
    }
    return connected(p);
  }

  function connected(p) {
    var n = p.size, start = -1, whites = 0;
    for (var i = 0; i < n * n; i++) if (p.solution[i]) { whites++; if (start < 0) start = i; }
    if (start < 0) return false;
    var seen = {}, stack = [start], count = 0;
    seen[start] = true;
    while (stack.length) {
      var at = stack.pop();
      count++;
      var r = Math.floor(at / n), c = at % n;
      [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]].forEach(function (rc) {
        var rr = rc[0], cc = rc[1], j = rr * n + cc;
        if (rr >= 0 && cc >= 0 && rr < n && cc < n && p.solution[j] && !seen[j]) {
          seen[j] = true;
          stack.push(j);
        }
      });
    }
    return count === whites;
  }

  // Grid rows -> squares, numbers, and answers in clue order.
  //   solution     letter per square, "" for black
  //   numbers      clue number per square, 0 for none
  //   entries      [{ dir: "across"|"down", num, cells, answer }], across first
  //   cellEntries  per square: [across entry index, down entry index], -1 for none
  function parse(rows) {
    var n = rows.length;
    var solution = [], numbers = [], cellEntries = [];
    var i, r, c;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
      solution.push(rows[r][c] === "#" ? "" : rows[r][c]);
      numbers.push(0);
      cellEntries.push([-1, -1]);
    }
    var white = function (rr, cc) { return rr >= 0 && cc >= 0 && rr < n && cc < n && !!solution[rr * n + cc]; };
    var across = [], down = [], num = 0;
    for (r = 0; r < n; r++) for (c = 0; c < n; c++) {
      if (!white(r, c)) continue;
      var startsAcross = !white(r, c - 1) && white(r, c + 1);
      var startsDown = !white(r - 1, c) && white(r + 1, c);
      if (!startsAcross && !startsDown) continue;
      num++;
      numbers[r * n + c] = num;
      if (startsAcross) {
        var a = [];
        for (var k = c; white(r, k); k++) a.push(r * n + k);
        across.push({ dir: "across", num: num, cells: a });
      }
      if (startsDown) {
        var d = [];
        for (var m = r; white(m, c); m++) d.push(m * n + c);
        down.push({ dir: "down", num: num, cells: d });
      }
    }
    var entries = across.concat(down);
    entries.forEach(function (e, idx) {
      e.answer = e.cells.map(function (x) { return solution[x]; }).join("");
      e.cells.forEach(function (x) { cellEntries[x][e.dir === "across" ? 0 : 1] = idx; });
    });
    return { size: n, solution: solution, numbers: numbers, entries: entries, cellEntries: cellEntries };
  }

  function clueFor(puzzle, answer, bank) {
    var own = puzzle && puzzle.clues && typeof puzzle.clues === "object" ? puzzle.clues[answer] : null;
    if (typeof own === "string" && own.trim()) return own;
    var shared = bank && Object.prototype.hasOwnProperty.call(bank, answer) ? bank[answer] : null;
    return typeof shared === "string" && shared.trim() ? shared : null;
  }

  // A usable puzzle: a good grid, a clue for every answer, no answer twice.
  function isPuzzle(puzzle, bank) {
    if (!puzzle || typeof puzzle !== "object" || !isGrid(puzzle.grid)) return false;
    var p = parse(puzzle.grid), seen = {};
    for (var i = 0; i < p.entries.length; i++) {
      var a = p.entries[i].answer;
      if (seen[a] || !clueFor(puzzle, a, bank)) return false;
      seen[a] = true;
    }
    return true;
  }

  // Saved progress, cleaned against the parsed puzzle.
  function cleanProgress(raw, p) {
    var total = p.size * p.size;
    var out = { letters: [], revealed: [], hints: 0, checks: 0, seconds: 0, gaveUp: false };
    var src = raw && typeof raw === "object" && Array.isArray(raw.letters) && raw.letters.length === total ? raw.letters : null;
    for (var i = 0; i < total; i++) {
      var ch = src && p.solution[i] && isLetter(src[i]) ? src[i] : "";
      out.letters.push(ch);
    }
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.revealed)) {
      raw.revealed.forEach(function (x) {
        if (typeof x === "number" && x % 1 === 0 && x >= 0 && x < total && p.solution[x] && out.revealed.indexOf(x) === -1) out.revealed.push(x);
      });
    }
    // Revealed squares always hold their answer.
    out.revealed.forEach(function (x) { out.letters[x] = p.solution[x]; });
    out.hints = count(raw.hints, total);
    out.checks = count(raw.checks, 9999);
    out.seconds = count(raw.seconds, MAX_SECONDS);
    out.gaveUp = raw.gaveUp === true;
    return out;
  }

  function count(v, max) {
    return typeof v === "number" && isFinite(v) && v >= 0 ? Math.min(Math.floor(v), max) : 0;
  }

  function isSolved(letters, p) {
    for (var i = 0; i < p.solution.length; i++) if (p.solution[i] && letters[i] !== p.solution[i]) return false;
    return true;
  }

  function isFull(letters, p) {
    for (var i = 0; i < p.solution.length; i++) if (p.solution[i] && !letters[i]) return false;
    return true;
  }

  // Squares holding a letter that isn't the answer.
  function wrongCells(letters, p) {
    var out = [];
    for (var i = 0; i < p.solution.length; i++) if (p.solution[i] && letters[i] && letters[i] !== p.solution[i]) out.push(i);
    return out;
  }

  // The square a hint should fill: the first wrong or empty square of the
  // given entry, else of the first entry that isn't right yet.
  function hintCell(letters, p, entryIndex) {
    var pick = function (e) {
      for (var k = 0; k < e.cells.length; k++) if (letters[e.cells[k]] !== p.solution[e.cells[k]]) return e.cells[k];
      return -1;
    };
    if (entryIndex >= 0 && entryIndex < p.entries.length) {
      var own = pick(p.entries[entryIndex]);
      if (own >= 0) return own;
    }
    for (var i = 0; i < p.entries.length; i++) {
      var x = pick(p.entries[i]);
      if (x >= 0) return x;
    }
    return -1;
  }

  // Where the cursor goes after a letter is typed into `cell` of an entry.
  // Returns { entry, cell }; the entry changes when the cursor moves on to
  // another answer.
  //   skipFilled   jump over squares that already hold a letter (default on)
  //   autoAdvance  when the answer is complete, move to the next answer that
  //                still has an empty square (default on)
  // Once every square is full the cursor never leaves the answer, so the
  // player isn't sent round the grid while they look for a mistake.
  function afterTyping(letters, p, entryIndex, cell, options) {
    var opts = options || {};
    var skipFilled = opts.skipFilled !== false;
    var autoAdvance = opts.autoAdvance !== false;
    var e = p.entries[entryIndex];
    var at = e.cells.indexOf(cell);
    var stay = { entry: entryIndex, cell: at + 1 < e.cells.length ? e.cells[at + 1] : cell };
    var moveOn = function () {
      if (!autoAdvance || isFull(letters, p)) return stay;
      var next = nextEntry(letters, p, entryIndex, 1);
      return { entry: next, cell: firstOpen(letters, p.entries[next]) };
    };
    if (!skipFilled) return at + 1 < e.cells.length ? stay : moveOn();
    // The next empty square after this one, then any earlier one.
    for (var step = 1; step < e.cells.length; step++) {
      var j = e.cells[(at + step) % e.cells.length];
      if (!letters[j]) return { entry: entryIndex, cell: j };
    }
    return moveOn();
  }

  // Where Backspace goes from an empty square: the square before it in the
  // same answer, or the last square of the previous answer. The very first
  // square of the first answer stays put.
  function stepBack(p, entryIndex, cell) {
    var e = p.entries[entryIndex];
    var at = e.cells.indexOf(cell);
    if (at > 0) return { entry: entryIndex, cell: e.cells[at - 1] };
    if (entryIndex === 0) return { entry: 0, cell: cell };
    var prev = p.entries[entryIndex - 1];
    return { entry: entryIndex - 1, cell: prev.cells[prev.cells.length - 1] };
  }

  function entryHasGap(letters, e) {
    return e.cells.some(function (x) { return !letters[x]; });
  }

  // The next (delta 1) or previous (delta -1) entry, across then down,
  // skipping entries that are already filled when any are still open.
  function nextEntry(letters, p, entryIndex, delta) {
    var n = p.entries.length;
    var open = p.entries.some(function (e) { return entryHasGap(letters, e); });
    for (var step = 1; step <= n; step++) {
      var j = ((entryIndex + delta * step) % n + n) % n;
      if (!open || entryHasGap(letters, p.entries[j])) return j;
    }
    return entryIndex;
  }

  // First empty square of an entry, or its first square.
  function firstOpen(letters, e) {
    for (var k = 0; k < e.cells.length; k++) if (!letters[e.cells[k]]) return e.cells[k];
    return e.cells[0];
  }

  // The nearest white square from `cell` in a direction (dr, dc), jumping
  // over black squares; -1 if there's none.
  function moveFrom(p, cell, dr, dc) {
    var n = p.size, r = Math.floor(cell / n) + dr, c = cell % n + dc;
    while (r >= 0 && c >= 0 && r < n && c < n) {
      if (p.solution[r * n + c]) return r * n + c;
      r += dr;
      c += dc;
    }
    return -1;
  }

  return {
    MIN_ANSWER: MIN_ANSWER,
    MAX_SECONDS: MAX_SECONDS,
    isGrid: isGrid,
    parse: parse,
    clueFor: clueFor,
    isPuzzle: isPuzzle,
    cleanProgress: cleanProgress,
    isSolved: isSolved,
    isFull: isFull,
    wrongCells: wrongCells,
    hintCell: hintCell,
    afterTyping: afterTyping,
    stepBack: stepBack,
    nextEntry: nextEntry,
    firstOpen: firstOpen,
    moveFrom: moveFrom
  };
});
