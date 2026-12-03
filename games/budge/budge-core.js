/*
 * Budge rules, with no page code, so they can be tested in Node.
 *
 * A 6 by 6 lot of cars and trucks. Your car, A, sits in row 3 (row 2
 * counting from 0) and the way out is at the right end of that row.
 * Cars only drive forward and back along their length. One move slides one
 * vehicle any distance, so a puzzle's par is the fewest slides that get A
 * to the way out.
 *
 * A board is 36 characters, row by row: "." for an empty space and a
 * capital letter for each vehicle. A is your car: 2 long, across, in row 2.
 * Every other vehicle is 2 or 3 long, across or up and down.
 *
 * A daily round is three jams, easy, medium, then hard, on one clock.
 * Each hint adds HINT_MS to the time. The score is the total time in
 * seconds, so lower is better.
 *
 * Saved round:
 *   { ids: [3 puzzle ids], at: index of the jam on screen (3 when done),
 *     history: [[vehicle, position], ...] moves on the jam on screen,
 *     hints: hints taken on the jam on screen,
 *     hint: [vehicle, position] the hint showing, or null,
 *     results: [{ moves, hints }] for each jam cleared,
 *     usedMs, between: true while the next jam waits to be opened }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BudgeCore = api;
})(this, function () {
  "use strict";

  var SIZE = 6;
  var CELLS = SIZE * SIZE;
  var EXIT_ROW = 2;
  var GOAL = SIZE - 2;   // A's left end when it reaches the way out
  var ROUND = 3;
  var BANDS = ["easy", "medium", "hard"];
  var HINT_MS = 15000;
  var MAX_MS = (99 * 60 + 59) * 1000;
  var STATE_LIMIT = 400000;
  var MAX_CARS = 20;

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

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function int(n) {
    return typeof n === "number" && isFinite(n) && Math.floor(n) === n;
  }

  // ---------- Reading a board ----------

  // { cars: [{ id, across, len, line, pos }], start: [pos, ...] } or null.
  // line is the row of a car that goes across, or the column of one that
  // goes up and down; pos is where its top or left end sits along it.
  // A is always first.
  function parse(text) {
    if (typeof text !== "string" || text.length !== CELLS || !/^[.A-Z]+$/.test(text)) return null;
    var spots = {};
    for (var i = 0; i < CELLS; i++) {
      var ch = text[i];
      if (ch !== ".") (spots[ch] = spots[ch] || []).push(i);
    }
    if (!spots.A) return null;
    var ids = Object.keys(spots).sort();
    if (ids.length > MAX_CARS) return null;
    var cars = [];
    for (var k = 0; k < ids.length; k++) {
      var list = spots[ids[k]];
      var len = list.length;
      if (len < 2 || len > 3) return null;
      var r0 = Math.floor(list[0] / SIZE);
      var c0 = list[0] % SIZE;
      var across = list[1] === list[0] + 1;
      var step = across ? 1 : SIZE;
      for (var j = 1; j < len; j++) {
        if (list[j] !== list[0] + j * step) return null;
      }
      if (across && Math.floor(list[len - 1] / SIZE) !== r0) return null;
      cars.push({ id: ids[k], across: across, len: len, line: across ? r0 : c0, pos: across ? c0 : r0 });
    }
    var a = cars[0];
    if (!a.across || a.len !== 2 || a.line !== EXIT_ROW) return null;
    return { cars: cars, start: cars.map(function (c) { return c.pos; }) };
  }

  // The squares a car covers with its end at pos.
  function cellsOf(car, pos) {
    var out = [];
    for (var j = 0; j < car.len; j++) {
      out.push(car.across ? car.line * SIZE + pos + j : (pos + j) * SIZE + car.line);
    }
    return out;
  }

  function grid(cars, state) {
    var g = new Array(CELLS);
    for (var i = 0; i < CELLS; i++) g[i] = -1;
    for (var c = 0; c < cars.length; c++) {
      var cells = cellsOf(cars[c], state[c]);
      for (var j = 0; j < cells.length; j++) g[cells[j]] = c;
    }
    return g;
  }

  function toBoard(cars, state) {
    var g = grid(cars, state);
    var out = "";
    for (var i = 0; i < CELLS; i++) out += g[i] === -1 ? "." : cars[g[i]].id;
    return out;
  }

  // A number for a state: each position is a digit from 0 to 4 in base 5,
  // which stays exact for up to MAX_CARS vehicles.
  function key(state) {
    var k = 0;
    for (var i = state.length - 1; i >= 0; i--) k = k * 5 + state[i];
    return k;
  }

  // ---------- Moving ----------

  // How far car c can go: { min, max } positions for its end.
  function reach(cars, state, c, g) {
    g = g || grid(cars, state);
    var car = cars[c];
    var pos = state[c];
    var at = function (p) { return car.across ? car.line * SIZE + p : p * SIZE + car.line; };
    var min = pos;
    while (min > 0 && g[at(min - 1)] === -1) min--;
    var max = pos;
    while (max + car.len < SIZE && g[at(max + car.len)] === -1) max++;
    return { min: min, max: max };
  }

  // Every move from a state, as [car, new position].
  function moves(cars, state) {
    var g = grid(cars, state);
    var out = [];
    for (var c = 0; c < cars.length; c++) {
      var r = reach(cars, state, c, g);
      for (var p = r.min; p <= r.max; p++) if (p !== state[c]) out.push([c, p]);
    }
    return out;
  }

  function legal(cars, state, move) {
    if (!Array.isArray(move) || move.length !== 2 || !int(move[0]) || !int(move[1])) return false;
    var c = move[0];
    if (c < 0 || c >= cars.length || move[1] === state[c]) return false;
    var r = reach(cars, state, c);
    return move[1] >= r.min && move[1] <= r.max;
  }

  function apply(state, move) {
    var next = state.slice();
    next[move[0]] = move[1];
    return next;
  }

  function solved(state) {
    return state[0] === GOAL;
  }

  // ---------- Solving ----------

  // The fewest moves from a state to the way out, by breadth-first
  // search: { moves, path: [moves], states } or null when there's no way
  // out (or the search passes the limit).
  function solve(cars, start, limit) {
    limit = limit || STATE_LIMIT;
    var startKey = key(start);
    if (solved(start)) return { moves: 0, path: [], states: 1 };
    var prev = new Map();
    prev.set(startKey, null);
    var queue = [start];
    var head = 0;
    while (head < queue.length) {
      var state = queue[head++];
      var sk = key(state);
      var list = moves(cars, state);
      for (var i = 0; i < list.length; i++) {
        var next = apply(state, list[i]);
        var nk = key(next);
        if (prev.has(nk)) continue;
        prev.set(nk, [sk, list[i]]);
        if (solved(next)) {
          var path = [];
          var k = nk;
          while (prev.get(k)) {
            path.unshift(prev.get(k)[1]);
            k = prev.get(k)[0];
          }
          return { moves: path.length, path: path, states: prev.size };
        }
        if (prev.size > limit) return null;
        queue.push(next);
      }
    }
    return null;
  }

  // The first move of a shortest way out, or null.
  function hint(cars, state) {
    var res = solve(cars, state);
    return res && res.path.length ? res.path[0] : null;
  }

  // ---------- The puzzle bank ----------

  // bank: { all: [ids], byId: {}, bands: { easy: [ids], ... } }.
  // Puzzles that don't read cleanly are skipped.
  function loadBank(data) {
    var bank = { all: [], byId: {}, bands: { easy: [], medium: [], hard: [] } };
    (data && Array.isArray(data.puzzles) ? data.puzzles : []).forEach(function (p) {
      if (!p || typeof p.id !== "string" || bank.byId[p.id] || BANDS.indexOf(p.band) === -1 || !int(p.moves) || p.moves < 1) return;
      var parsed = parse(p.board);
      if (!parsed || solved(parsed.start)) return;
      bank.byId[p.id] = { id: p.id, band: p.band, board: p.board, par: p.moves, cars: parsed.cars, start: parsed.start };
      bank.all.push(p.id);
      bank.bands[p.band].push(p.id);
    });
    return bank;
  }

  function usable(bank) {
    return BANDS.every(function (b) { return bank.bands[b].length > 0; });
  }

  // Each day takes the next puzzle from every band, in an order shuffled
  // once per cycle, so no puzzle comes back until its band has run out.
  function dailyIds(bank, day) {
    return BANDS.map(function (band) {
      var list = bank.bands[band];
      var cycle = Math.floor(day / list.length);
      var order = shuffle(list, mulberry32(hash("budge:" + band + ":" + cycle)));
      return order[mod(day, list.length)];
    });
  }

  // Practice runs through every band in its own shuffled order from a
  // random seed; set n is the nth puzzle of each.
  function practiceIds(bank, seed, n) {
    return BANDS.map(function (band) {
      var list = bank.bands[band];
      var order = shuffle(list, mulberry32(hash("budge:p:" + seed + ":" + band)));
      return order[mod(n, list.length)];
    });
  }

  function practiceSets(bank) {
    return Math.min.apply(null, BANDS.map(function (b) { return bank.bands[b].length; }));
  }

  // ---------- Rounds ----------

  function freshRound(ids) {
    return { ids: ids.slice(), at: 0, history: [], hints: 0, hint: null, results: [], usedMs: 0, between: false };
  }

  function current(round, bank) {
    return round.at < ROUND ? bank.byId[round.ids[round.at]] : null;
  }

  // The state of the jam on screen, after its moves so far.
  function stateOf(round, bank) {
    var p = current(round, bank);
    if (!p) return null;
    return round.history.reduce(apply, p.start.slice());
  }

  // Counts the jam on screen as cleared and moves on to the next one.
  function clear(round) {
    round.results.push({ moves: round.history.length, hints: round.hints });
    round.at++;
    round.history = [];
    round.hints = 0;
    round.hint = null;
    round.between = round.at < ROUND;
  }

  // Plays a move on the jam on screen. Sliding the same vehicle again
  // straight after joins the last move, so one slide counts once however
  // it's made: in one drag or square by square from the keyboard.
  // Returns "illegal", "moved", or "cleared".
  function play(round, bank, move) {
    var p = current(round, bank);
    if (!p || round.between) return "illegal";
    var state = stateOf(round, bank);
    if (!legal(p.cars, state, move)) return "illegal";
    var last = round.history[round.history.length - 1];
    if (last && last[0] === move[0]) {
      var before = round.history.slice(0, -1).reduce(apply, p.start.slice());
      if (before[move[0]] === move[1]) round.history.pop();
      else last[1] = move[1];
    } else {
      round.history.push([move[0], move[1]]);
    }
    round.hint = null;
    if (solved(apply(state, move))) {
      clear(round);
      return "cleared";
    }
    return "moved";
  }

  function undo(round) {
    if (done(round) || round.between || !round.history.length) return false;
    round.history.pop();
    round.hint = null;
    return true;
  }

  // The hint for the jam on screen. Asking again before moving shows the
  // same hint without counting another one.
  function takeHint(round, bank) {
    var p = current(round, bank);
    if (!p || round.between) return null;
    var state = stateOf(round, bank);
    if (round.hint && legal(p.cars, state, round.hint)) return round.hint;
    var move = hint(p.cars, state);
    if (!move) return null;
    round.hints++;
    round.hint = move;
    return move;
  }

  function done(round) {
    return round.at >= ROUND;
  }

  // A saved round, checked move by move against its puzzles, or null.
  function cleanRound(raw, bank, ids) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.ids) || raw.ids.length !== ROUND) return null;
    for (var i = 0; i < ROUND; i++) {
      if (!bank.byId[raw.ids[i]] || (ids && raw.ids[i] !== ids[i])) return null;
    }
    var round = freshRound(raw.ids);
    round.usedMs = typeof raw.usedMs === "number" && isFinite(raw.usedMs) ? Math.max(0, Math.min(MAX_MS, Math.round(raw.usedMs))) : 0;
    var at = int(raw.at) ? Math.max(0, Math.min(ROUND, raw.at)) : 0;
    var results = Array.isArray(raw.results) ? raw.results : [];
    for (var j = 0; j < at; j++) {
      var r = results[j];
      var par = bank.byId[round.ids[j]].par;
      if (!r || !int(r.moves) || r.moves < par || r.moves > 9999 || !int(r.hints) || r.hints < 0 || r.hints > 999) break;
      round.results.push({ moves: r.moves, hints: r.hints });
    }
    round.at = round.results.length;
    if (done(round)) return round;
    round.hints = int(raw.hints) && raw.hints >= 0 && raw.hints <= 999 ? raw.hints : 0;
    var p = current(round, bank);
    var state = p.start.slice();
    var history = Array.isArray(raw.history) ? raw.history : [];
    for (var m = 0; m < history.length && m < 9999; m++) {
      if (!legal(p.cars, state, history[m])) break;
      state = apply(state, history[m]);
      round.history.push([history[m][0], history[m][1]]);
      if (solved(state)) {
        clear(round);
        return round;
      }
    }
    if (Array.isArray(raw.hint) && round.hints > 0 && legal(p.cars, state, raw.hint)) round.hint = [raw.hint[0], raw.hint[1]];
    round.between = raw.between === true && round.at > 0 && round.history.length === 0;
    return round;
  }

  // ---------- Results ----------

  function totalHints(round) {
    return round.results.reduce(function (n, r) { return n + r.hints; }, 0) + (done(round) ? 0 : round.hints);
  }

  // Whole seconds, counting each hint.
  function seconds(round) {
    return Math.floor((Math.min(MAX_MS, round.usedMs) + totalHints(round) * HINT_MS) / 1000);
  }

  function formatTime(sec) {
    var s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
  }

  var LIMITS = [180, 300, 480, 720];

  function bucket(sec) {
    for (var i = 0; i < LIMITS.length; i++) if (sec < LIMITS[i]) return i;
    return LIMITS.length;
  }

  function verdictTitle(sec) {
    return sec < 180 ? "Clear roads!" : sec < 300 ? "Smooth driving" : sec < 480 ? "Through the jam" : sec < 720 ? "Out at last" : "Home safe";
  }

  // Green for par, yellow for a few extra moves, orange for more.
  function mark(moves, par) {
    return moves <= par ? "🟩" : moves <= par + Math.max(2, Math.ceil(par / 4)) ? "🟨" : "🟧";
  }

  function shareLines(round, bank) {
    return round.results.map(function (r, i) {
      var p = bank.byId[round.ids[i]];
      var line = mark(r.moves, p.par) + " " + r.moves + (r.moves === 1 ? " move" : " moves") + ", par " + p.par;
      if (r.hints) line += ", " + r.hints + (r.hints === 1 ? " hint" : " hints");
      return line;
    });
  }

  return {
    SIZE: SIZE,
    CELLS: CELLS,
    EXIT_ROW: EXIT_ROW,
    GOAL: GOAL,
    ROUND: ROUND,
    BANDS: BANDS,
    HINT_MS: HINT_MS,
    MAX_MS: MAX_MS,
    MAX_CARS: MAX_CARS,
    LIMITS: LIMITS,
    hash: hash,
    mulberry32: mulberry32,
    shuffle: shuffle,
    parse: parse,
    cellsOf: cellsOf,
    grid: grid,
    toBoard: toBoard,
    key: key,
    reach: reach,
    moves: moves,
    legal: legal,
    apply: apply,
    solved: solved,
    solve: solve,
    hint: hint,
    loadBank: loadBank,
    usable: usable,
    dailyIds: dailyIds,
    practiceIds: practiceIds,
    practiceSets: practiceSets,
    freshRound: freshRound,
    current: current,
    stateOf: stateOf,
    clear: clear,
    play: play,
    undo: undo,
    takeHint: takeHint,
    done: done,
    cleanRound: cleanRound,
    totalHints: totalHints,
    seconds: seconds,
    formatTime: formatTime,
    bucket: bucket,
    verdictTitle: verdictTitle,
    mark: mark,
    shareLines: shareLines
  };
});
