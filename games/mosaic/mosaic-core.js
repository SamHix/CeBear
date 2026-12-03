/*
 * Mosaic rules, with no page code, so they can be tested in Node and used
 * by the puzzle build script.
 *
 * The board has 30 tiles. Each tile has three layers: a base shape, a
 * middle outline, and a small center mark. Each layer is one of five
 * kinds (0 to 4), or "-" once it has been cleared. A tile is written as a
 * three-character string, base first, so "-30" has no base, middle kind 3,
 * and center kind 0.
 *
 * Pick two tiles: every layer they have in common (same layer, same kind)
 * is cleared from both. Picking two tiles with nothing in common costs a
 * heart. Clear every layer to win.
 *
 * Why a board can't get stuck: every kind appears an even number of times
 * in each layer, and a match always clears one from each of two tiles, so
 * every remaining layer piece always has a partner somewhere on the board.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.MosaicCore = api;
})(this, function () {
  "use strict";

  var TILES = 30;
  var LAYERS = 3;
  var KINDS = 5;
  var HEARTS = 3;
  var MAX_HINTS = 3;
  var EMPTY = "-";

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /*
   * Makes a board: in each layer, each kind appears six times, shuffled.
   * Returns an array of 30 tile strings.
   */
  function generate(rand) {
    var columns = [];
    for (var layer = 0; layer < LAYERS; layer++) {
      var kinds = [];
      for (var k = 0; k < KINDS; k++) for (var n = 0; n < TILES / KINDS; n++) kinds.push(String(k));
      columns.push(shuffle(kinds, rand));
    }
    var tiles = [];
    for (var i = 0; i < TILES; i++) tiles.push(columns[0][i] + columns[1][i] + columns[2][i]);
    return tiles;
  }

  function isTile(t) {
    return typeof t === "string" && /^[0-4-]{3}$/.test(t);
  }

  // True when every kind appears an even number of times in every layer.
  function balanced(tiles) {
    for (var layer = 0; layer < LAYERS; layer++) {
      var counts = {};
      tiles.forEach(function (t) { if (t[layer] !== EMPTY) counts[t[layer]] = (counts[t[layer]] || 0) + 1; });
      for (var k in counts) if (counts[k] % 2) return false;
    }
    return true;
  }

  function isBoard(tiles) {
    return Array.isArray(tiles) && tiles.length === TILES && tiles.every(isTile);
  }

  function isCleared(t) {
    return t === EMPTY + EMPTY + EMPTY;
  }

  // Layer positions two tiles have in common.
  function shared(a, b) {
    var out = [];
    for (var layer = 0; layer < LAYERS; layer++) {
      if (a[layer] !== EMPTY && a[layer] === b[layer]) out.push(layer);
    }
    return out;
  }

  /*
   * Plays a pick of tiles i and j. Returns { tiles, cleared: [layers] };
   * cleared is empty when the tiles had nothing in common (a miss).
   */
  function play(tiles, i, j) {
    if (i === j) return { tiles: tiles, cleared: [] };
    var common = shared(tiles[i], tiles[j]);
    if (!common.length) return { tiles: tiles, cleared: [] };
    var next = tiles.slice();
    function wipe(t) {
      var chars = t.split("");
      common.forEach(function (layer) { chars[layer] = EMPTY; });
      return chars.join("");
    }
    next[i] = wipe(tiles[i]);
    next[j] = wipe(tiles[j]);
    return { tiles: next, cleared: common };
  }

  function isWon(tiles) {
    return tiles.every(isCleared);
  }

  function layersLeft(tiles) {
    var n = 0;
    tiles.forEach(function (t) { for (var l = 0; l < LAYERS; l++) if (t[l] !== EMPTY) n++; });
    return n;
  }

  // The pair sharing the most layers (ties go to the earliest tiles).
  function bestPair(tiles) {
    var best = null, bestN = 0;
    for (var i = 0; i < tiles.length; i++) {
      for (var j = i + 1; j < tiles.length; j++) {
        var n = shared(tiles[i], tiles[j]).length;
        if (n > bestN) { best = [i, j]; bestN = n; }
      }
    }
    return best;
  }

  /*
   * Rebuilds trustworthy progress from saved data. The saved board must
   * come from the starting board by clearing layers only, must still be
   * balanced, and must match the saved match count; otherwise the board
   * starts over.
   */
  function cleanProgress(raw, start) {
    var out = { tiles: start.slice(), misses: 0, matches: 0, hints: 0 };
    if (!raw || typeof raw !== "object") return out;
    var t = raw.tiles;
    var fromStart = isBoard(t) && t.every(function (tile, i) {
      for (var l = 0; l < LAYERS; l++) if (tile[l] !== EMPTY && tile[l] !== start[i][l]) return false;
      return true;
    });
    var whole = function (n, max) { return n === Math.floor(n) && n >= 0 ? Math.min(n, max) : 0; };
    var matches = whole(raw.matches, 9999);
    // Each match clears one to three layers from each of two tiles, so the
    // layers gone must fit the number of matches played.
    var gone = fromStart ? layersLeft(start) - layersLeft(t) : -1;
    if (fromStart && balanced(t) && gone >= 2 * matches && gone <= 6 * matches) {
      out.tiles = t.slice();
      out.matches = matches;
    }
    out.misses = whole(raw.misses, HEARTS);
    out.hints = whole(raw.hints, MAX_HINTS);
    return out;
  }

  return {
    TILES: TILES,
    LAYERS: LAYERS,
    KINDS: KINDS,
    HEARTS: HEARTS,
    MAX_HINTS: MAX_HINTS,
    EMPTY: EMPTY,
    generate: generate,
    isTile: isTile,
    isBoard: isBoard,
    balanced: balanced,
    isCleared: isCleared,
    shared: shared,
    play: play,
    isWon: isWon,
    layersLeft: layersLeft,
    bestPair: bestPair,
    cleanProgress: cleanProgress
  };
});
