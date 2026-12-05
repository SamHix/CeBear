/*
 * Meander rules and board builder, with no page code, so they can be tested
 * in Node.
 *
 * A puzzle is a theme: a clue, a "span" word that reaches from one side of
 * the board to the other, and theme words. Together they use exactly 48
 * letters, which fill a board 6 columns wide and 8 rows tall. Each word
 * sits on a path of touching cells (sideways or diagonally), paths never
 * share a cell, and two paths never cross on a diagonal.
 *
 * Boards are built from the theme with a seeded random generator, so the
 * same theme and seed always give the same board, and adding a theme only
 * needs a clue and words.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MeanderCore = api;
})(this, function () {
  "use strict";

  var COLS = 6;
  var ROWS = 8;
  var CELLS = COLS * ROWS;
  var MIN_LEN = 4;          // shortest word that counts toward hints
  var WORDS_PER_HINT = 3;   // other words needed to earn a hint

  var NEIGHBORS = [];
  (function () {
    for (var i = 0; i < CELLS; i++) {
      var r = Math.floor(i / COLS), c = i % COLS, list = [];
      for (var dr = -1; dr <= 1; dr++) {
        for (var dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          var rr = r + dr, cc = c + dc;
          if (rr >= 0 && rr < ROWS && cc >= 0 && cc < COLS) list.push(rr * COLS + cc);
        }
      }
      NEIGHBORS.push(list);
    }
  })();

  function rowOf(i) { return Math.floor(i / COLS); }
  function colOf(i) { return i % COLS; }

  function adjacent(a, b) {
    return a !== b && Math.abs(rowOf(a) - rowOf(b)) <= 1 && Math.abs(colOf(a) - colOf(b)) <= 1;
  }

  // ---------- Themes ----------

  function cleanWord(w) {
    return typeof w === "string" ? w.toLowerCase().replace(/[^a-z]/g, "") : "";
  }

  /*
   * True when a theme can fill the board: a clue, a span word of at least
   * six letters (wide enough to cross the board), at least three theme
   * words of four letters or more, no repeats, and 48 letters in all.
   */
  function isTheme(t) {
    if (!t || typeof t !== "object" || typeof t.clue !== "string" || !t.clue.trim()) return false;
    var span = cleanWord(t.span);
    if (span.length < COLS || span.length > 14 || span !== String(t.span).toLowerCase()) return false;
    if (!Array.isArray(t.words) || t.words.length < 3) return false;
    var seen = {};
    seen[span] = true;
    var total = span.length;
    for (var i = 0; i < t.words.length; i++) {
      var w = t.words[i];
      if (typeof w !== "string" || cleanWord(w) !== w.toLowerCase() || w.length < MIN_LEN || w.length > 12 || seen[w.toLowerCase()]) return false;
      seen[w.toLowerCase()] = true;
      total += w.length;
    }
    return total === CELLS;
  }

  // ---------- Building a board ----------

  // Diagonal steps are stored per 2x2 square so crossings can be spotted.
  function diagKey(a, b) {
    var r = Math.min(rowOf(a), rowOf(b)), c = Math.min(colOf(a), colOf(b));
    var down = (rowOf(a) < rowOf(b)) === (colOf(a) < colOf(b)); // "\" when true
    return { square: r * COLS + c, slash: down ? 1 : 2 };
  }

  function isDiagonal(a, b) {
    return rowOf(a) !== rowOf(b) && colOf(a) !== colOf(b);
  }

  // Sizes reachable as a sum of some of the lengths (bit n set = n is reachable).
  function subsetSums(lengths) {
    var reach = [true];
    for (var i = 1; i <= CELLS; i++) reach.push(false);
    lengths.forEach(function (n) {
      for (var s = CELLS; s >= n; s--) if (reach[s - n]) reach[s] = true;
    });
    return reach;
  }

  /*
   * Every empty region must be fillable by some of the words still to
   * place, or the board can't be finished.
   */
  function regionsOk(owner, lengths) {
    var reach = subsetSums(lengths);
    var seen = [];
    for (var i = 0; i < CELLS; i++) seen.push(false);
    for (var s = 0; s < CELLS; s++) {
      if (owner[s] !== -1 || seen[s]) continue;
      var stack = [s], size = 0;
      seen[s] = true;
      while (stack.length) {
        var x = stack.pop();
        size++;
        var nb = NEIGHBORS[x];
        for (var k = 0; k < nb.length; k++) {
          var y = nb[k];
          if (owner[y] === -1 && !seen[y]) { seen[y] = true; stack.push(y); }
        }
      }
      if (!reach[size]) return false;
    }
    return true;
  }

  function shuffled(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function Builder(rand) {
    this.rand = rand;
    this.owner = [];
    for (var i = 0; i < CELLS; i++) this.owner.push(-1);
    this.diags = {};
    this.budget = 0;
  }

  Builder.prototype.canStep = function (a, b) {
    if (this.owner[b] !== -1) return false;
    if (!isDiagonal(a, b)) return true;
    var d = diagKey(a, b);
    var other = this.diags[d.square];
    return !other || other === d.slash;
  };

  Builder.prototype.mark = function (path, id) {
    for (var i = 0; i < path.length; i++) {
      this.owner[path[i]] = id;
      if (i && isDiagonal(path[i - 1], path[i])) {
        var d = diagKey(path[i - 1], path[i]);
        this.diags[d.square] = d.slash;
      }
    }
  };

  Builder.prototype.unmark = function (path) {
    for (var i = 0; i < path.length; i++) {
      this.owner[path[i]] = -1;
      if (i && isDiagonal(path[i - 1], path[i])) delete this.diags[diagKey(path[i - 1], path[i]).square];
    }
  };

  // Walks of `len` cells from `start`, tried in random order; calls
  // visit(path) for each and stops when visit returns true.
  Builder.prototype.walks = function (start, len, visit) {
    var self = this;
    var path = [start];
    var used = {};
    used[start] = true;
    var tempDiags = [];
    function step() {
      if (--self.budget < 0) return false;
      if (path.length === len) return visit(path.slice());
      var last = path[path.length - 1];
      var options = shuffled(NEIGHBORS[last], self.rand);
      for (var k = 0; k < options.length; k++) {
        var next = options[k];
        if (used[next] || !self.canStep(last, next)) continue;
        // a diagonal in this walk also blocks a crossing within the walk
        var d = isDiagonal(last, next) ? diagKey(last, next) : null;
        if (d && tempDiags.some(function (t) { return t.square === d.square && t.slash !== d.slash; })) continue;
        used[next] = true;
        path.push(next);
        if (d) tempDiags.push(d);
        if (step()) return true;
        if (d) tempDiags.pop();
        path.pop();
        used[next] = false;
      }
      return false;
    }
    return step();
  };

  function touchesBothSides(path) {
    var left = false, right = false, top = false, bottom = false;
    path.forEach(function (i) {
      if (colOf(i) === 0) left = true;
      if (colOf(i) === COLS - 1) right = true;
      if (rowOf(i) === 0) top = true;
      if (rowOf(i) === ROWS - 1) bottom = true;
    });
    return (left && right) || (top && bottom);
  }

  // The empty cell with the fewest empty neighbors: the hardest to cover.
  Builder.prototype.tightestCell = function () {
    var best = -1, bestN = 99;
    for (var i = 0; i < CELLS; i++) {
      if (this.owner[i] !== -1) continue;
      var n = 0;
      var nb = NEIGHBORS[i];
      for (var k = 0; k < nb.length; k++) if (this.owner[nb[k]] === -1) n++;
      if (n < bestN) { best = i; bestN = n; }
    }
    return best;
  };

  /*
   * Places the remaining words. Each step starts a word at the tightest
   * empty cell (the one with the fewest empty neighbors), which keeps the
   * search small. Paths are flipped at random afterwards.
   */
  Builder.prototype.fill = function (words, placed) {
    var self = this;
    var left = [];
    for (var i = 0; i < words.length; i++) if (!placed[i]) left.push(i);
    if (!left.length) return true;
    var cell = this.tightestCell();
    var order = shuffled(left, this.rand);
    for (var k = 0; k < order.length; k++) {
      var w = order[k];
      var len = words[w].length;
      var ok = this.walks(cell, len, function (path) {
        self.mark(path, w);
        placed[w] = path;
        var lengths = [];
        for (var j = 0; j < words.length; j++) if (!placed[j]) lengths.push(words[j].length);
        if (regionsOk(self.owner, lengths) && self.fill(words, placed)) return true;
        placed[w] = null;
        self.unmark(path);
        return false;
      });
      if (ok) return true;
      if (this.budget < 0) return false;
    }
    return false;
  };

  /*
   * Builds a board for a theme. Returns { letters: 48-char string,
   * paths: [[cells] for the span, then each theme word in order] },
   * or null if no board was found within the effort limit.
   */
  function build(theme, rand) {
    if (!isTheme(theme)) return null;
    var span = theme.span.toLowerCase();
    var words = [span].concat(theme.words.map(function (w) { return w.toLowerCase(); }));
    for (var attempt = 0; attempt < 200; attempt++) {
      var b = new Builder(rand);
      b.budget = 4000;
      var spanPath = null;
      var edgeCells = [];
      for (var i = 0; i < CELLS; i++) if (colOf(i) === 0 || rowOf(i) === 0) edgeCells.push(i);
      var start = edgeCells[Math.floor(rand() * edgeCells.length)];
      var lengths = words.slice(1).map(function (w) { return w.length; });
      b.walks(start, span.length, function (path) {
        if (!touchesBothSides(path)) return false;
        b.mark(path, 0);
        if (regionsOk(b.owner, lengths)) { spanPath = path; return true; }
        b.unmark(path);
        return false;
      });
      if (!spanPath) continue;
      var placed = [spanPath];
      for (var j = 1; j < words.length; j++) placed.push(null);
      b.budget = 6000;
      if (!b.fill(words, placed)) continue;
      // Each word is written along its path. Flipping some paths makes the
      // words start at either end, so the tightest cells aren't always
      // first letters.
      var letters = [];
      for (var c = 0; c < CELLS; c++) letters.push("");
      var paths = placed.map(function (path, idx) {
        var p = rand() < 0.5 ? path.slice().reverse() : path;
        for (var q = 0; q < p.length; q++) letters[p[q]] = words[idx][q];
        return p;
      });
      return { letters: letters.join(""), paths: paths };
    }
    return null;
  }

  // ---------- Playing ----------

  // True when cells form one connected, non-repeating chain.
  function isChain(cells) {
    if (!Array.isArray(cells) || !cells.length) return false;
    var seen = {};
    for (var i = 0; i < cells.length; i++) {
      var c = cells[i];
      if (c !== Math.floor(c) || c < 0 || c >= CELLS || seen[c]) return false;
      seen[c] = true;
      if (i && !adjacent(cells[i - 1], c)) return false;
    }
    return true;
  }

  function wordAt(letters, cells) {
    return cells.map(function (c) { return letters[c]; }).join("");
  }

  function sameCells(a, b) {
    if (a.length !== b.length) return false;
    var s = a.slice().sort(function (x, y) { return x - y; });
    var t = b.slice().sort(function (x, y) { return x - y; });
    return s.every(function (v, i) { return v === t[i]; });
  }

  /*
   * Checks a traced chain against a board. Returns one of:
   *   { kind: "theme", index }   a theme word on its own cells (0 = span)
   *   { kind: "elsewhere" }      a theme word traced through other cells
   *   { kind: "word", word }     another real word (counts toward hints)
   *   { kind: "short" }          fewer than four letters
   *   { kind: "unknown" }        not a word we know
   */
  function judge(board, words, cells, dict) {
    var w = wordAt(board.letters, cells);
    for (var i = 0; i < words.length; i++) {
      if (w === words[i]) {
        return sameCells(cells, board.paths[i]) ? { kind: "theme", index: i } : { kind: "elsewhere" };
      }
    }
    if (w.length < MIN_LEN) return { kind: "short" };
    if (dict.has(w)) return { kind: "word", word: w };
    return { kind: "unknown" };
  }

  /*
   * Rebuilds trustworthy progress: found theme word indexes, other words
   * found, hints used (word indexes revealed), and whether the player
   * gave up.
   */
  function cleanProgress(raw, words, board, dict) {
    var out = { found: [], extras: [], hinted: [], gaveUp: false };
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw.found)) {
      raw.found.forEach(function (i) {
        if (i === Math.floor(i) && i >= 0 && i < words.length && out.found.indexOf(i) === -1) out.found.push(i);
      });
    }
    if (Array.isArray(raw.extras)) {
      raw.extras.forEach(function (w) {
        if (typeof w === "string" && w.length >= MIN_LEN && dict.has(w) && words.indexOf(w) === -1 && out.extras.indexOf(w) === -1) out.extras.push(w);
      });
    }
    if (Array.isArray(raw.hinted)) {
      raw.hinted.forEach(function (i) {
        if (i === Math.floor(i) && i > 0 && i < words.length && out.hinted.indexOf(i) === -1) out.hinted.push(i);
      });
    }
    out.gaveUp = raw.gaveUp === true;
    return out;
  }

  // Hints earned so far, and how many other words toward the next one.
  function hintsEarned(extraCount) {
    return Math.floor(extraCount / WORDS_PER_HINT);
  }

  // The next word a hint should reveal: an unfound theme word (not the span).
  function nextHint(words, found, hinted) {
    for (var i = 1; i < words.length; i++) {
      if (found.indexOf(i) === -1 && hinted.indexOf(i) === -1) return i;
    }
    return -1;
  }

  return {
    COLS: COLS,
    ROWS: ROWS,
    CELLS: CELLS,
    MIN_LEN: MIN_LEN,
    WORDS_PER_HINT: WORDS_PER_HINT,
    adjacent: adjacent,
    isTheme: isTheme,
    build: build,
    touchesBothSides: touchesBothSides,
    isChain: isChain,
    wordAt: wordAt,
    judge: judge,
    cleanProgress: cleanProgress,
    hintsEarned: hintsEarned,
    nextHint: nextHint
  };
});
