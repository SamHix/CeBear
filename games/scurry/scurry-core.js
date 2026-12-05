/*
 * Scurry rules, with no page code, so they can be tested in Node.
 *
 * A maze of corridors with coins in it, and a chaser. You take one step
 * at a time. After every second step of yours, the chaser takes one step
 * along a shortest path toward you (when two ways are equally short it
 * prefers up, then right, then down, then left). Pick up every coin
 * without getting caught. You're caught if you step onto the chaser or it
 * steps onto you. Picking up the last coin wins at once, before the
 * chaser moves. Par is the fewest steps that win.
 *
 * A level is rows of text, the outer wall included:
 *   "#" wall   "." floor   "P" you   "C" the chaser   "o" a coin
 *
 * A daily round is three mazes, easy, medium, then hard. The score is the
 * total number of steps over par, plus one for each hint; lower is better.
 *
 * Saved round:
 *   { at, history: "UDLR..." steps on the maze on screen (the last one
 *     may be the step that got you caught), hints, hint, catches: times
 *     caught on the maze on screen, results: [{ moves, hints, catches }],
 *     between }
 * plus ids (daily) or seed (practice), which the page checks.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.ScurryCore = api;
})(this, function () {
  "use strict";

  var ROUND = 3;
  var BANDS = ["easy", "medium", "hard"];
  var DIRS = { U: [0, -1], R: [1, 0], D: [0, 1], L: [-1, 0] };
  var ORDER = ["U", "R", "D", "L"];
  var NAMES = { U: "up", D: "down", L: "left", R: "right" };
  var MAX_COINS = 7;

  // How each band's mazes are made. cells is the maze size in rooms (the
  // tile grid is 2 * cells + 1 across), loops the share of inner walls
  // knocked through so there are ways around the chaser, min and max the
  // range par must land in, and detour how many steps, at least, the chaser
  // must add to the shortest walk through the coins.
  var SPECS = {
    easy: { cells: 4, coins: 3, loops: 0.22, min: 12, max: 22, detour: 2 },
    medium: { cells: 5, coins: 4, loops: 0.2, min: 20, max: 34, detour: 2 },
    hard: { cells: 6, coins: 5, loops: 0.18, min: 28, max: 48, detour: 4 }
  };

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

  // ---------- Reading a level ----------

  // { w, h, cells, start, chaser, coins: [squares], rows, nav } or null.
  // nav holds the floor squares, their neighbors, and the chaser's next
  // step from any square toward any other.
  function parse(rows) {
    if (!Array.isArray(rows) || rows.length < 5 || rows.length > 21) return null;
    var w = typeof rows[0] === "string" ? rows[0].length : 0;
    var h = rows.length;
    if (w < 5 || w > 21) return null;
    var cells = [];
    for (var r = 0; r < h; r++) {
      if (typeof rows[r] !== "string" || rows[r].length !== w || !/^[#.PCo]+$/.test(rows[r])) return null;
      for (var c = 0; c < w; c++) cells.push(rows[r][c]);
    }
    var start = -1;
    var chaser = -1;
    var coins = [];
    for (var i = 0; i < cells.length; i++) {
      var x = i % w;
      var y = Math.floor(i / w);
      var edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      var ch = cells[i];
      if (edge && ch !== "#") return null;
      if (ch === "P") {
        if (start !== -1) return null;
        start = i;
      } else if (ch === "C") {
        if (chaser !== -1) return null;
        chaser = i;
      } else if (ch === "o") {
        coins.push(i);
      }
    }
    if (start === -1 || chaser === -1 || coins.length < 1 || coins.length > MAX_COINS) return null;
    var level = { w: w, h: h, cells: cells, start: start, chaser: chaser, coins: coins, rows: rows.slice() };
    level.nav = navigate(level);
    // Everything must be reachable from your start.
    var reach = level.nav.dist[level.nav.index[start]];
    if (level.nav.index[chaser] === undefined || reach[level.nav.index[chaser]] < 0) return null;
    for (var k = 0; k < coins.length; k++) if (reach[level.nav.index[coins[k]]] < 0) return null;
    return level;
  }

  function open(level, sq) {
    return level.cells[sq] !== undefined && level.cells[sq] !== "#";
  }

  // Floor squares as 0..F-1, with neighbors in ORDER and, for the chaser,
  // the next square from a toward b on a shortest path (a itself when
  // a === b or b can't be reached).
  function navigate(level) {
    var floor = [];
    var index = {};
    for (var i = 0; i < level.cells.length; i++) {
      if (open(level, i)) {
        index[i] = floor.length;
        floor.push(i);
      }
    }
    var F = floor.length;
    var nbr = [];
    for (var f = 0; f < F; f++) {
      var list = [];
      for (var k = 0; k < ORDER.length; k++) {
        var v = DIRS[ORDER[k]];
        var to = floor[f] + v[0] + v[1] * level.w;
        list.push(open(level, to) ? index[to] : -1);
      }
      nbr.push(list);
    }
    // dist[b][a]: steps from a to b, found by searching out from each b.
    var dist = [];
    for (var b = 0; b < F; b++) {
      var d = new Int16Array(F).fill(-1);
      d[b] = 0;
      var queue = [b];
      for (var head = 0; head < queue.length; head++) {
        var cur = queue[head];
        for (var n = 0; n < 4; n++) {
          var nx = nbr[cur][n];
          if (nx >= 0 && d[nx] < 0) {
            d[nx] = d[cur] + 1;
            queue.push(nx);
          }
        }
      }
      dist.push(d);
    }
    var next = new Int16Array(F * F);
    for (var a = 0; a < F; a++) {
      for (var t = 0; t < F; t++) {
        var best = a;
        var here = dist[t][a];
        if (here > 0) {
          for (var m = 0; m < 4; m++) {
            var s = nbr[a][m];
            if (s >= 0 && dist[t][s] === here - 1) {
              best = s;
              break;
            }
          }
        }
        next[a * F + t] = best;
      }
    }
    return { floor: floor, index: index, nbr: nbr, dist: dist, next: next, F: F };
  }

  // ---------- Stepping ----------

  function startState(level) {
    var nav = level.nav;
    return { p: nav.index[level.start], c: nav.index[level.chaser], left: (1 << level.coins.length) - 1, n: 0, caught: false, won: false };
  }

  function coinAt(level, f) {
    var sq = level.nav.floor[f];
    return level.coins.indexOf(sq);
  }

  // One step in direction d. Returns the new state with moved: false when
  // a wall is in the way, plus picked (coin number or -1) and chased (the
  // chaser moved this turn).
  function step(level, st, d) {
    var k = ORDER.indexOf(d);
    var nav = level.nav;
    if (k < 0 || st.caught || st.won) return { moved: false };
    var to = nav.nbr[st.p][k];
    if (to < 0) return { moved: false };
    var out = { p: to, c: st.c, left: st.left, n: st.n + 1, caught: false, won: false, moved: true, picked: -1, chased: false };
    if (to === st.c) {
      out.caught = true;
      return out;
    }
    var coin = coinAt(level, to);
    if (coin >= 0 && (st.left & (1 << coin))) {
      out.left = st.left & ~(1 << coin);
      out.picked = coin;
      if (!out.left) {
        out.won = true;
        return out;
      }
    }
    if (out.n % 2 === 0) {
      out.c = nav.next[st.c * nav.F + to];
      out.chased = true;
      if (out.c === to) out.caught = true;
    }
    return out;
  }

  // Where a string of steps leaves you. Steps into walls are skipped;
  // nothing counts after a catch or a win.
  function replay(level, history) {
    var st = startState(level);
    for (var i = 0; i < history.length && !st.caught && !st.won; i++) {
      var r = step(level, st, history[i]);
      if (r.moved) st = r;
    }
    return st;
  }

  // Does the chaser move after your next step?
  function chaserNext(st) {
    return (st.n + 1) % 2 === 0;
  }

  // ---------- Solving ----------

  // The fewest steps that pick up every coin without being caught, from a
  // state: { moves, path: "UDLR..." } or null. Searches every combination
  // of your square, the chaser's square, coins left, and turn.
  function solve(level, st) {
    st = st || startState(level);
    if (st.caught) return null;
    if (st.won) return { moves: 0, path: "" };
    var nav = level.nav;
    var F = nav.F;
    var M = 1 << level.coins.length;
    var size = F * F * M * 2;
    var code = function (s) { return ((s.p * F + s.c) * M + s.left) * 2 + (s.n % 2); };
    var parent = new Int32Array(size).fill(-1);
    var how = new Int8Array(size);
    var first = code(st);
    parent[first] = first;
    var queue = new Int32Array(size);
    var states = [];
    var tail = 0;
    queue[tail++] = first;
    states[first] = st;
    for (var head = 0; head < tail; head++) {
      var at = queue[head];
      var cur = states[at];
      states[at] = undefined;
      for (var k = 0; k < 4; k++) {
        var r = step(level, cur, ORDER[k]);
        if (!r.moved || r.caught) continue;
        if (r.won) {
          var path = ORDER[k];
          var back = at;
          while (back !== first) {
            path = ORDER[how[back]] + path;
            back = parent[back];
          }
          return { moves: path.length, path: path };
        }
        var nc = code(r);
        if (parent[nc] !== -1) continue;
        parent[nc] = at;
        how[nc] = k;
        states[nc] = { p: r.p, c: r.c, left: r.left, n: r.n, caught: false, won: false };
        queue[tail++] = nc;
      }
    }
    return null;
  }

  function hint(level, st) {
    var res = solve(level, st);
    return res && res.path ? res.path[0] : "";
  }

  // The fewest steps if there were no chaser: a walk through every coin.
  function freeWalk(level) {
    var nav = level.nav;
    var pts = [nav.index[level.start]].concat(level.coins.map(function (c) { return nav.index[c]; }));
    var n = level.coins.length;
    var best = Infinity;
    (function walk(from, left, sum) {
      if (sum >= best) return;
      if (!left) {
        best = sum;
        return;
      }
      for (var i = 0; i < n; i++) {
        if (left & (1 << i)) walk(i + 1, left & ~(1 << i), sum + nav.dist[pts[i + 1]][pts[from]]);
      }
    })(0, (1 << n) - 1, 0);
    return best;
  }

  // ---------- Making mazes ----------

  // A maze of n by n rooms on a (2n + 1)-square tile grid: a random
  // spanning tree (so every room connects), then a share of the remaining
  // inner walls knocked through to make loops.
  function maze(n, loops, rand) {
    var w = 2 * n + 1;
    var cells = new Array(w * w).fill("#");
    var seen = new Array(n * n).fill(false);
    var stack = [Math.floor(rand() * n * n)];
    seen[stack[0]] = true;
    cells[tile(stack[0], n, w)] = ".";
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var cx = cur % n;
      var cy = Math.floor(cur / n);
      var opts = [];
      if (cy > 0 && !seen[cur - n]) opts.push(cur - n);
      if (cx < n - 1 && !seen[cur + 1]) opts.push(cur + 1);
      if (cy < n - 1 && !seen[cur + n]) opts.push(cur + n);
      if (cx > 0 && !seen[cur - 1]) opts.push(cur - 1);
      if (!opts.length) {
        stack.pop();
        continue;
      }
      var nx = opts[Math.floor(rand() * opts.length)];
      seen[nx] = true;
      cells[tile(nx, n, w)] = ".";
      cells[(tile(cur, n, w) + tile(nx, n, w)) / 2] = ".";
      stack.push(nx);
    }
    // Knock through walls between two rooms.
    for (var y = 1; y < w - 1; y++) {
      for (var x = 1; x < w - 1; x++) {
        var i = y * w + x;
        if (cells[i] !== "#" || (x % 2) === (y % 2)) continue;
        if (rand() < loops) cells[i] = ".";
      }
    }
    return cells;
  }

  function tile(room, n, w) {
    return (2 * Math.floor(room / n) + 1) * w + 2 * (room % n) + 1;
  }

  function toRows(cells, w) {
    var rows = [];
    for (var y = 0; y < cells.length / w; y++) rows.push(cells.slice(y * w, y * w + w).join(""));
    return rows;
  }

  // A maze for a band from a random source, always solvable: { rows, par }.
  // The chaser has to matter: par must be at least `detour` steps longer
  // than the shortest walk through the coins with no chaser at all. Each
  // try places you, the chaser, and the coins on room squares, so every
  // par is even.
  function generate(band, rand, tries) {
    var spec = SPECS[band];
    var w = 2 * spec.cells + 1;
    tries = tries || 400;
    var fallback = null;
    for (var t = 0; t < tries; t++) {
      var cells = maze(spec.cells, spec.loops, rand);
      var rooms = [];
      for (var r = 0; r < spec.cells * spec.cells; r++) rooms.push(tile(r, spec.cells, w));
      var spots = shuffle(rooms, rand).slice(0, spec.coins + 2);
      var grid = cells.slice();
      grid[spots[0]] = "P";
      grid[spots[1]] = "C";
      for (var k = 0; k < spec.coins; k++) grid[spots[k + 2]] = "o";
      var level = parse(toRows(grid, w));
      if (!level) continue;
      // The chaser starts at least 4 steps away.
      if (level.nav.dist[level.nav.index[level.chaser]][level.nav.index[level.start]] < 4) continue;
      var res = solve(level);
      if (!res) continue;
      var plain = freeWalk(level);
      var got = { rows: level.rows, par: res.moves };
      if (res.moves >= spec.min && res.moves <= spec.max && res.moves - plain >= spec.detour) return got;
      if (!fallback && res.moves >= spec.min && res.moves <= spec.max) fallback = got;
    }
    if (fallback) return fallback;
    // Never reached in practice: a maze far from the chaser, always solvable.
    var safe = maze(spec.cells, spec.loops, rand);
    safe[tile(0, spec.cells, w)] = "P";
    safe[tile(spec.cells * spec.cells - 1, spec.cells, w)] = "C";
    safe[tile(1, spec.cells, w)] = "o";
    var rows = toRows(safe, w);
    return { rows: rows, par: solve(parse(rows)).moves };
  }

  // ---------- The level bank ----------

  function loadBank(data) {
    var bank = { all: [], byId: {}, bands: { easy: [], medium: [], hard: [] } };
    (data && Array.isArray(data.levels) ? data.levels : []).forEach(function (l) {
      if (!l || typeof l.id !== "string" || bank.byId[l.id] || BANDS.indexOf(l.band) === -1 || !int(l.par) || l.par < 1) return;
      var level = parse(l.rows);
      if (!level) return;
      level.id = l.id;
      level.band = l.band;
      level.par = l.par;
      bank.byId[l.id] = level;
      bank.all.push(l.id);
      bank.bands[l.band].push(l.id);
    });
    return bank;
  }

  function usable(bank) {
    return BANDS.every(function (b) { return bank.bands[b].length > 0; });
  }

  function dailyIds(bank, day) {
    return BANDS.map(function (band) {
      var list = bank.bands[band];
      var cycle = Math.floor(day / list.length);
      var order = shuffle(list, mulberry32(hash("scurry:" + band + ":" + cycle)));
      return order[mod(day, list.length)];
    });
  }

  function practiceLevels(seed) {
    return BANDS.map(function (band, i) {
      var made = generate(band, mulberry32(hash("scurry:p:" + seed + ":" + i)));
      var level = parse(made.rows);
      level.id = "p:" + seed + ":" + i;
      level.band = band;
      level.par = made.par;
      return level;
    });
  }

  // ---------- Rounds ----------

  function freshRound() {
    return { at: 0, history: "", hints: 0, hint: "", catches: 0, results: [], between: false };
  }

  function done(round) {
    return round.at >= ROUND;
  }

  function stateOf(round, levels) {
    return done(round) ? null : replay(levels[round.at], round.history);
  }

  function finishLevel(round, moves) {
    round.results.push({ moves: moves, hints: round.hints, catches: round.catches });
    round.at++;
    round.history = "";
    round.hints = 0;
    round.hint = "";
    round.catches = 0;
    round.between = round.at < ROUND;
  }

  // Takes a step on the maze on screen. Returns null when nothing moves
  // (a wall, or you're caught and must undo), or the step's result.
  function play(round, levels, d) {
    if (done(round) || round.between) return null;
    var level = levels[round.at];
    var st = replay(level, round.history);
    if (st.caught) return null;
    var r = step(level, st, d);
    if (!r.moved) return null;
    round.history += d;
    round.hint = "";
    if (r.caught) round.catches++;
    if (r.won) finishLevel(round, r.n);
    r.from = st;
    return r;
  }

  function undo(round) {
    if (done(round) || round.between || !round.history.length) return false;
    round.history = round.history.slice(0, -1);
    round.hint = "";
    return true;
  }

  function takeHint(round, levels) {
    if (done(round) || round.between) return "";
    if (round.hint) return round.hint;
    var st = replay(levels[round.at], round.history);
    if (st.caught) return "";
    var d = hint(levels[round.at], st);
    if (!d) return "";
    round.hints++;
    round.hint = d;
    return d;
  }

  function count(n, max) {
    return int(n) && n >= 0 && n <= max ? n : 0;
  }

  function cleanRound(raw, levels) {
    if (!raw || typeof raw !== "object") return null;
    var round = freshRound();
    var at = int(raw.at) ? Math.max(0, Math.min(ROUND, raw.at)) : 0;
    var results = Array.isArray(raw.results) ? raw.results : [];
    for (var j = 0; j < at; j++) {
      var r = results[j];
      if (!r || !int(r.moves) || r.moves < levels[j].par || r.moves > 9999 || !int(r.hints) || r.hints < 0 || r.hints > 999) break;
      round.results.push({ moves: r.moves, hints: r.hints, catches: count(r.catches, 999) });
    }
    round.at = round.results.length;
    if (done(round)) return round;
    round.hints = count(raw.hints, 999);
    round.catches = count(raw.catches, 999);
    var level = levels[round.at];
    var history = typeof raw.history === "string" ? raw.history.slice(0, 9999) : "";
    var st = startState(level);
    for (var m = 0; m < history.length; m++) {
      var s = DIRS[history[m]] ? step(level, st, history[m]) : null;
      if (!s || !s.moved) break;
      round.history += history[m];
      st = s;
      if (s.won) {
        finishLevel(round, s.n);
        return round;
      }
      if (s.caught) break;
    }
    if (st.caught && round.catches < 1) round.catches = 1;
    if (typeof raw.hint === "string" && DIRS[raw.hint] && round.hints > 0 && !st.caught) {
      var h = step(level, st, raw.hint);
      if (h.moved) round.hint = raw.hint;
    }
    round.between = raw.between === true && round.at > 0 && round.history.length === 0;
    return round;
  }

  // ---------- Results ----------

  function totalHints(round) {
    return round.results.reduce(function (n, r) { return n + r.hints; }, 0) + (done(round) ? 0 : round.hints);
  }

  function totalCatches(round) {
    return round.results.reduce(function (n, r) { return n + r.catches; }, 0) + (done(round) ? 0 : round.catches);
  }

  function overPar(round, levels) {
    return round.results.reduce(function (n, r, i) { return n + (r.moves - levels[i].par) + r.hints; }, 0);
  }

  function formatScore(n) {
    var v = Math.round(n * 10) / 10;
    return v <= 0 ? "Par" : "+" + v;
  }

  var LIMITS = [1, 5, 11, 21];

  function bucket(n) {
    for (var i = 0; i < LIMITS.length; i++) if (n < LIMITS[i]) return i;
    return LIMITS.length;
  }

  function verdictTitle(n) {
    return n <= 0 ? "Not one step wasted!" : n <= 4 ? "Quick feet" : n <= 10 ? "Pockets full" : n <= 20 ? "Close shave" : "Got away with it";
  }

  function mark(moves, par) {
    return moves <= par ? "🟩" : moves <= par + 4 ? "🟨" : "🟧";
  }

  function shareLines(round, levels) {
    return round.results.map(function (r, i) {
      var line = mark(r.moves, levels[i].par) + " " + r.moves + (r.moves === 1 ? " step" : " steps") + ", par " + levels[i].par;
      if (r.hints) line += ", " + r.hints + (r.hints === 1 ? " hint" : " hints");
      if (r.catches) line += ", caught " + (r.catches === 1 ? "once" : r.catches + " times");
      return line;
    });
  }

  return {
    ROUND: ROUND,
    BANDS: BANDS,
    DIRS: DIRS,
    ORDER: ORDER,
    NAMES: NAMES,
    SPECS: SPECS,
    MAX_COINS: MAX_COINS,
    LIMITS: LIMITS,
    hash: hash,
    mulberry32: mulberry32,
    shuffle: shuffle,
    parse: parse,
    startState: startState,
    step: step,
    replay: replay,
    chaserNext: chaserNext,
    solve: solve,
    hint: hint,
    freeWalk: freeWalk,
    maze: maze,
    generate: generate,
    loadBank: loadBank,
    usable: usable,
    dailyIds: dailyIds,
    practiceLevels: practiceLevels,
    freshRound: freshRound,
    done: done,
    stateOf: stateOf,
    play: play,
    undo: undo,
    takeHint: takeHint,
    cleanRound: cleanRound,
    totalHints: totalHints,
    totalCatches: totalCatches,
    overPar: overPar,
    formatScore: formatScore,
    bucket: bucket,
    verdictTitle: verdictTitle,
    mark: mark,
    shareLines: shareLines
  };
});
