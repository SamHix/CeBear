/*
 * Stature modes: which objects each mode deals, the guess range for a
 * round, and the Daily pick. No drawing; runs in the browser and in Node.
 *
 *   build(bank, shapes) -> { list: [mode], byId }
 *     mode: { id, cfg (the entry in STATURE_CONFIG.MODES), pool: [ids] }
 *
 * Saved runs and stats live in the page (stature.js) and the shared
 * js/modes-core.js.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var S = isNode ? require("./stature-core.js") : root.StatureCore;
  var api = factory(S);
  if (isNode) module.exports = api;
  else root.StatureModes = api;
})(typeof self !== "undefined" ? self : this, function (S) {
  "use strict";

  var C = S.config;
  var BOX = C.EASY_BOX;

  // The biggest an object can be along its measure (meters) and still fit
  // Easy's fixed frame, from its drawing's proportions alone.
  function easyMax(o, shape) {
    var along = S.axisOf(o.measure) === "h" ? shape.h : shape.w;
    return Math.min(BOX.w * along / shape.w, BOX.h * along / shape.h);
  }

  // Easy deals things that fit the frame with room to spare, and that are
  // big enough to see next to the person.
  function fitsEasy(o, shape) {
    return o.meters >= 0.01 && o.meters <= 0.8 * easyMax(o, shape);
  }

  /*
   * The guess range for a round, in log10 meters along the measure: the
   * global limits, or Easy's frame. The answer isn't used, so the limits
   * never point at it.
   */
  function guessRange(o, shape, cfg) {
    if (cfg && cfg.fixedCamera) return [S.log10(BOX.min), S.log10(easyMax(o, shape))];
    return [C.LOG_MIN, C.LOG_MAX];
  }

  function inPool(o, shape, pool) {
    if (pool.diff && pool.diff.indexOf(o.difficulty) === -1) return false;
    if (typeof pool.minM === "number" && !(o.meters >= pool.minM)) return false;
    if (typeof pool.maxM === "number" && !(o.meters <= pool.maxM)) return false;
    if (pool.easyFit && !fitsEasy(o, shape)) return false;
    return true;
  }

  function build(bank, shapes) {
    var list = C.MODES.map(function (cfg) {
      var pool = bank.list.filter(function (o) {
        var sh = shapes.get(o.shape);
        return !!sh && inPool(o, sh, cfg.pool || {});
      }).map(function (o) { return o.id; });
      return { id: cfg.id, cfg: cfg, pool: pool };
    });
    var byId = {};
    list.forEach(function (m) { byId[m.id] = m; });
    return { list: list, byId: byId };
  }

  return {
    easyMax: easyMax,
    fitsEasy: fitsEasy,
    guessRange: guessRange,
    build: build
  };
});
