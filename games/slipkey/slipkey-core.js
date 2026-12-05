/*
 * Slipkey rules, with no page code, so they can be tested in Node.
 *
 * A walled room on a grid. You slide in a straight line until something
 * stops you: a wall, or the door while it's still locked. Keys are
 * numbered; sliding over the next key in order picks it up (a key out of
 * order is just floor). The door sits in the outer wall. Once every key
 * is picked up it opens, and sliding through it clears the level. Par is
 * the fewest slides that do it.
 *
 * A level is rows of text, the outer wall included:
 *   "#" wall   "." floor   "S" start   "1" "2" "3" keys   "E" the door,
 *   in the outer wall but not in a corner.
 *
 * A daily round is three levels, easy, medium, then hard. The score is the
 * total number of slides over par, plus one for each hint; lower is better.
 *
 * Saved round:
 *   { at: index of the level on screen (3 when done),
 *     history: "UDLR..." slides on the level on screen,
 *     hints, hint: the direction the hint showing points, or "",
 *     results: [{ moves, hints }], between: true while the next level
 *     waits to be opened }
 * plus ids (daily) or seed (practice), which the page checks.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.SlipkeyCore = api;
})(this, function () {
  "use strict";

  var ROUND = 3;
  var BANDS = ["easy", "medium", "hard"];
  var MAX_KEYS = 3;
  var DIRS = { U: [0, -1], D: [0, 1], L: [-1, 0], R: [1, 0] };
  var ORDER = ["U", "R", "D", "L"];
  var NAMES = { U: "up", D: "down", L: "left", R: "right" };

  // How each band's levels are made, and the par each must land in.
  var SPECS = {
    easy: { size: 7, keys: [1, 2], walls: [0.14, 0.22], min: 5, max: 8 },
    medium: { size: 8, keys: [2, 3], walls: [0.14, 0.22], min: 9, max: 13 },
    hard: { size: 9, keys: [3, 3], walls: [0.14, 0.22], min: 14, max: 24 }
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

  // { w, h, cells: [chars], start, keys: [cell of key 1, ...], exit,
  //   rows } or null.
  function parse(rows) {
    if (!Array.isArray(rows) || rows.length < 5 || rows.length > 16) return null;
    var w = typeof rows[0] === "string" ? rows[0].length : 0;
    var h = rows.length;
    if (w < 5 || w > 16) return null;
    var cells = [];
    for (var r = 0; r < h; r++) {
      if (typeof rows[r] !== "string" || rows[r].length !== w || !/^[#.S123E]+$/.test(rows[r])) return null;
      for (var c = 0; c < w; c++) cells.push(rows[r][c]);
    }
    var start = -1;
    var exit = -1;
    var keys = [];
    for (var i = 0; i < cells.length; i++) {
      var ch = cells[i];
      var x = i % w;
      var y = Math.floor(i / w);
      var edge = x === 0 || y === 0 || x === w - 1 || y === h - 1;
      var corner = (x === 0 || x === w - 1) && (y === 0 || y === h - 1);
      if (edge) {
        if (ch === "E" && !corner && exit === -1) exit = i;
        else if (ch !== "#") return null;
      } else if (ch === "E") {
        return null;
      } else if (ch === "S") {
        if (start !== -1) return null;
        start = i;
      } else if (ch >= "1" && ch <= "3") {
        var n = Number(ch) - 1;
        if (keys[n] !== undefined) return null;
        keys[n] = i;
      }
    }
    if (start === -1 || exit === -1 || keys.length < 1) return null;
    for (var k = 0; k < keys.length; k++) if (keys[k] === undefined) return null;
    // The square just inside the door must be open floor.
    if (cells[inside(exit, w, h)] === "#") return null;
    return { w: w, h: h, cells: cells, start: start, keys: keys, exit: exit, rows: rows.slice() };
  }

  // The floor square next to the door, and the way out through it.
  function inside(exit, w, h) {
    var x = exit % w;
    var y = Math.floor(exit / w);
    if (y === 0) return exit + w;
    if (y === h - 1) return exit - w;
    if (x === 0) return exit + 1;
    return exit - 1;
  }

  // ---------- Sliding ----------

  // Slides from pos, holding `got` keys, in direction d ("U", "D", "L",
  // "R"). Returns { pos, got, path: [squares entered], out, moved }.
  function slide(level, pos, got, d) {
    var v = DIRS[d];
    var path = [];
    var out = false;
    if (!v) return { pos: pos, got: got, path: path, out: false, moved: false };
    var step = v[0] + v[1] * level.w;
    for (var guard = 0; guard < level.w * level.h; guard++) {
      var next = pos + step;
      var ch = level.cells[next];
      if (next === level.exit) {
        if (got === level.keys.length) {
          path.push(next);
          pos = next;
          out = true;
        }
        break;
      }
      if (ch === "#" || ch === undefined) break;
      pos = next;
      path.push(next);
      if (got < level.keys.length && level.keys[got] === pos) got++;
    }
    return { pos: pos, got: got, path: path, out: out, moved: path.length > 0 };
  }

  // Where a string of slides leaves you: { pos, got, out, moves }. Slides
  // that don't move are skipped; nothing counts after you're out.
  function replay(level, history) {
    var s = { pos: level.start, got: 0, out: false, moves: 0 };
    for (var i = 0; i < history.length && !s.out; i++) {
      var r = slide(level, s.pos, s.got, history[i]);
      if (!r.moved) continue;
      s = { pos: r.pos, got: r.got, out: r.out, moves: s.moves + 1 };
    }
    return s;
  }

  // ---------- Solving ----------

  // The fewest slides out from a position: { moves, path: "UDLR..." }
  // or null when there's no way out.
  function solve(level, pos, got) {
    if (pos === undefined) pos = level.start;
    if (!got) got = 0;
    var K = level.keys.length + 1;
    var seen = new Map();
    var first = pos * K + got;
    seen.set(first, null);
    var queue = [[pos, got]];
    for (var head = 0; head < queue.length; head++) {
      var cur = queue[head];
      for (var k = 0; k < ORDER.length; k++) {
        var d = ORDER[k];
        var r = slide(level, cur[0], cur[1], d);
        if (!r.moved) continue;
        var key = r.pos * K + r.got;
        if (seen.has(key)) continue;
        seen.set(key, [cur[0] * K + cur[1], d]);
        if (r.out) {
          var path = "";
          var at = key;
          while (seen.get(at)) {
            path = seen.get(at)[1] + path;
            at = seen.get(at)[0];
          }
          return { moves: path.length, path: path };
        }
        queue.push([r.pos, r.got]);
      }
    }
    return null;
  }

  function hint(level, pos, got) {
    var res = solve(level, pos, got);
    return res ? res.path[0] : "";
  }

  // ---------- Making levels ----------

  function pick(list, rand) {
    return list[Math.floor(rand() * list.length)];
  }

  // A room: n by n floor inside the outer wall, with scattered walls.
  function room(n, density, rand) {
    var w = n + 2;
    var cells = [];
    for (var i = 0; i < w * w; i++) {
      var x = i % w;
      var y = Math.floor(i / w);
      var edge = x === 0 || y === 0 || x === w - 1 || y === w - 1;
      cells.push(edge || rand() < density ? "#" : ".");
    }
    return cells;
  }

  function toRows(cells, w) {
    var rows = [];
    for (var y = 0; y < cells.length / w; y++) rows.push(cells.slice(y * w, y * w + w).join(""));
    return rows;
  }

  // Tries one room with many places for the start, keys, and door, and
  // keeps the placement with the highest par inside [min, max] (or, failing
  // that, the highest overall). With a target, keeps the placement closest
  // to it. Returns { rows, par } or null.
  function placeInRoom(cells, w, nKeys, spec, rand, tries, target) {
    var floor = [];
    var doors = [];
    for (var i = 0; i < cells.length; i++) {
      var x = i % w;
      var y = Math.floor(i / w);
      var edge = x === 0 || y === 0 || x === w - 1 || y === w - 1;
      var corner = (x === 0 || x === w - 1) && (y === 0 || y === w - 1);
      if (!edge && cells[i] === ".") floor.push(i);
      if (edge && !corner) doors.push(i);
    }
    if (floor.length < nKeys + 4) return null;
    var best = null;
    for (var t = 0; t < tries; t++) {
      var door = pick(doors, rand);
      if (cells[inside(door, w, w)] !== ".") continue;
      var spots = shuffle(floor, rand).slice(0, nKeys + 1);
      var grid = cells.slice();
      grid[door] = "E";
      grid[spots[0]] = "S";
      for (var k = 0; k < nKeys; k++) grid[spots[k + 1]] = String(k + 1);
      var level = parse(toRows(grid, w));
      if (!level) continue;
      var res = solve(level);
      if (!res) continue;
      if (target) {
        if (!best || Math.abs(res.moves - target) < Math.abs(best.par - target)) best = { rows: level.rows, par: res.moves };
        if (best.par === target) return best;
        continue;
      }
      var inBand = res.moves >= spec.min && res.moves <= spec.max;
      var bestIn = best && best.par >= spec.min && best.par <= spec.max;
      if (!best || (inBand && (!bestIn || res.moves > best.par)) || (!inBand && !bestIn && res.moves > best.par && res.moves <= spec.max)) {
        best = { rows: level.rows, par: res.moves };
      }
    }
    return best;
  }

  // A level for a band from a random source, always solvable: { rows, par }.
  // Tries rooms until one has a placement in the band's par range (or, with
  // a target par, exactly on it); after `rooms` rooms it settles for the
  // best seen.
  function generate(band, rand, rooms, target) {
    var spec = SPECS[band];
    var fallback = null;
    var fallbackIn = false;
    rooms = rooms || 60;
    for (var n = 0; n < rooms; n++) {
      var density = spec.walls[0] + rand() * (spec.walls[1] - spec.walls[0]);
      var nKeys = spec.keys[0] + Math.floor(rand() * (spec.keys[1] - spec.keys[0] + 1));
      var cells = room(spec.size, density, rand);
      var got = placeInRoom(cells, spec.size + 2, nKeys, spec, rand, 120, target);
      if (!got) continue;
      var inBand = got.par >= spec.min && got.par <= spec.max;
      if (inBand && (!target || got.par === target)) return got;
      var closer = fallback && (target ? Math.abs(got.par - target) < Math.abs(fallback.par - target) : got.par > fallback.par);
      if (!fallback || (inBand && !fallbackIn) || (inBand === fallbackIn && closer)) {
        fallback = got;
        fallbackIn = inBand;
      }
    }
    if (fallback) return fallback;
    // Never reached in practice: an open room with one key, which is
    // always solvable.
    var size = spec.size + 2;
    var plain = room(spec.size, 0, rand);
    plain[size + 1] = "S";
    plain[2 * size - 2] = "1";
    plain[size * (size - 1) + size - 2] = "E";
    var rows = toRows(plain, size);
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

  // Each day takes the next level from every band, in an order shuffled
  // once per cycle, so no level comes back until its band has run out.
  function dailyIds(bank, day) {
    return BANDS.map(function (band) {
      var list = bank.bands[band];
      var cycle = Math.floor(day / list.length);
      var order = shuffle(list, mulberry32(hash("slipkey:" + band + ":" + cycle)));
      return order[mod(day, list.length)];
    });
  }

  // Practice levels are made fresh from a seed, one per band.
  function practiceLevels(seed) {
    return BANDS.map(function (band, i) {
      var made = generate(band, mulberry32(hash("slipkey:p:" + seed + ":" + i)));
      var level = parse(made.rows);
      level.id = "p:" + seed + ":" + i;
      level.band = band;
      level.par = made.par;
      return level;
    });
  }

  // ---------- Rounds ----------

  function freshRound() {
    return { at: 0, history: "", hints: 0, hint: "", results: [], between: false };
  }

  function done(round) {
    return round.at >= ROUND;
  }

  function stateOf(round, levels) {
    return done(round) ? null : replay(levels[round.at], round.history);
  }

  // Slides on the level on screen. Returns null when nothing moves, or
  // { path, got, picked, out } where picked is true when a key was taken.
  function play(round, levels, d) {
    if (done(round) || round.between || !DIRS[d]) return null;
    var level = levels[round.at];
    var s = replay(level, round.history);
    var r = slide(level, s.pos, s.got, d);
    if (!r.moved) return null;
    round.history += d;
    round.hint = "";
    if (r.out) {
      round.results.push({ moves: s.moves + 1, hints: round.hints });
      round.at++;
      round.history = "";
      round.hints = 0;
      round.between = round.at < ROUND;
    }
    return { path: r.path, from: s.pos, got: r.got, picked: r.got > s.got, out: r.out };
  }

  function undo(round) {
    if (done(round) || round.between || !round.history.length) return false;
    round.history = round.history.slice(0, -1);
    round.hint = "";
    return true;
  }

  // The hint for the level on screen. Asking again before sliding shows the
  // same hint without counting another one.
  function takeHint(round, levels) {
    if (done(round) || round.between) return "";
    if (round.hint) return round.hint;
    var s = replay(levels[round.at], round.history);
    var d = hint(levels[round.at], s.pos, s.got);
    if (!d) return "";
    round.hints++;
    round.hint = d;
    return d;
  }

  // A saved round, checked slide by slide against its levels, or null.
  function cleanRound(raw, levels) {
    if (!raw || typeof raw !== "object") return null;
    var round = freshRound();
    var at = int(raw.at) ? Math.max(0, Math.min(ROUND, raw.at)) : 0;
    var results = Array.isArray(raw.results) ? raw.results : [];
    for (var j = 0; j < at; j++) {
      var r = results[j];
      if (!r || !int(r.moves) || r.moves < levels[j].par || r.moves > 9999 || !int(r.hints) || r.hints < 0 || r.hints > 999) break;
      round.results.push({ moves: r.moves, hints: r.hints });
    }
    round.at = round.results.length;
    if (done(round)) return round;
    round.hints = int(raw.hints) && raw.hints >= 0 && raw.hints <= 999 ? raw.hints : 0;
    var history = typeof raw.history === "string" ? raw.history.slice(0, 9999) : "";
    var level = levels[round.at];
    var s = { pos: level.start, got: 0 };
    for (var m = 0; m < history.length; m++) {
      var d = history[m];
      var step = DIRS[d] ? slide(level, s.pos, s.got, d) : null;
      if (!step || !step.moved) break;
      if (step.out) {
        round.history += d;
        round.results.push({ moves: round.history.length, hints: round.hints });
        round.at++;
        round.history = "";
        round.hints = 0;
        round.between = round.at < ROUND;
        return round;
      }
      round.history += d;
      s = step;
    }
    if (typeof raw.hint === "string" && DIRS[raw.hint] && round.hints > 0 && slide(level, s.pos, s.got, raw.hint).moved) round.hint = raw.hint;
    round.between = raw.between === true && round.at > 0 && round.history.length === 0;
    return round;
  }

  // ---------- Results ----------

  function totalHints(round) {
    return round.results.reduce(function (n, r) { return n + r.hints; }, 0) + (done(round) ? 0 : round.hints);
  }

  // Slides over par across the cleared levels, plus one per hint.
  function overPar(round, levels) {
    return round.results.reduce(function (n, r, i) { return n + (r.moves - levels[i].par) + r.hints; }, 0);
  }

  function formatScore(n) {
    var v = Math.round(n * 10) / 10;
    return v <= 0 ? "Par" : "+" + v;
  }

  var LIMITS = [1, 3, 6, 11];

  function bucket(n) {
    for (var i = 0; i < LIMITS.length; i++) if (n < LIMITS[i]) return i;
    return LIMITS.length;
  }

  function verdictTitle(n) {
    return n <= 0 ? "Not one wasted slide!" : n <= 2 ? "Smooth sliding" : n <= 5 ? "Keys in hand" : n <= 10 ? "Out the door" : "Out at last";
  }

  function mark(moves, par) {
    return moves <= par ? "🟩" : moves <= par + 2 ? "🟨" : "🟧";
  }

  function shareLines(round, levels) {
    return round.results.map(function (r, i) {
      var line = mark(r.moves, levels[i].par) + " " + r.moves + (r.moves === 1 ? " slide" : " slides") + ", par " + levels[i].par;
      if (r.hints) line += ", " + r.hints + (r.hints === 1 ? " hint" : " hints");
      return line;
    });
  }

  return {
    ROUND: ROUND,
    BANDS: BANDS,
    MAX_KEYS: MAX_KEYS,
    SPECS: SPECS,
    DIRS: DIRS,
    ORDER: ORDER,
    NAMES: NAMES,
    LIMITS: LIMITS,
    hash: hash,
    mulberry32: mulberry32,
    shuffle: shuffle,
    parse: parse,
    inside: inside,
    slide: slide,
    replay: replay,
    solve: solve,
    hint: hint,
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
    overPar: overPar,
    formatScore: formatScore,
    bucket: bucket,
    verdictTitle: verdictTitle,
    mark: mark,
    shareLines: shareLines
  };
});
