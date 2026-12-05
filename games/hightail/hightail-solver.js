/*
 * Hightail solver: finds a way through a course, to prove it can be done.
 *
 * It plans one group of obstacles at a time, from the bear standing on the
 * ground after the last one: run under it, duck under it, or jump it (it
 * tries takeoff points, how long to hold the jump, and a fast fall). Every
 * try is simulated with the game's own step (HightailCore.simStep), against
 * every obstacle on the course, so a jump that lands in the next group
 * fails. It keeps the plan that lands soonest, leaving most room for the
 * next group.
 *
 * A plan is a list of actions:
 *   { type: "jump", at, hold, fastAt, until }
 *                                       press jump at step `at`, hold it
 *                                       `hold` steps, and hold Down from
 *                                       step `fastAt` (or never: -1) until
 *                                       step `until`, just after landing
 *   { type: "duck", at, until }         hold Down from step `at` to `until`
 * planInput(plan) turns it into input for each step, to replay with Run.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var core = isNode ? require("./hightail-core.js") : root.HightailCore;
  var api = factory(core);
  if (isNode) module.exports = api;
  else root.HightailSolver = api;
})(typeof self !== "undefined" ? self : this, function (H) {
  "use strict";

  var C = H.config;
  var HOLDS = [Math.round(C.JUMP.holdMax / C.STEP) + 1, 1, 6, 12];
  var MAX_STEPS = 4000;
  var DUCK_MARGIN = Math.round(0.1 / C.STEP); // steps

  function copy(s) {
    return { dist: s.dist, bear: H.copyBear(s.bear), step: s.step };
  }

  // Steps a state with the input from fn(step) until done(state) or a hit.
  // Returns { hit, state }.
  function play(course, start, fn, done, scratch) {
    var s = copy(start);
    var input = { jump: false, down: false, jumpPressed: false };
    for (var n = 0; n < MAX_STEPS; n++) {
      if (done(s)) return { hit: null, state: s };
      fn(s.step, input);
      var hit = H.simStep(s, input, course, scratch, null);
      s.step++;
      if (hit) return { hit: hit, state: s };
    }
    return { hit: { kind: "timeout" }, state: s };
  }

  function jumpInput(a) {
    return function (step, input) {
      input.jumpPressed = step === a.at;
      input.jump = step >= a.at && step < a.at + a.hold;
      input.down = a.fastAt >= 0 && step >= a.fastAt;
    };
  }

  function duckInput(a) {
    return function (step, input) {
      input.jumpPressed = false;
      input.jump = false;
      input.down = step >= a.at && step < a.until;
    };
  }

  function idle(step, input) {
    input.jumpPressed = false;
    input.jump = false;
    input.down = false;
  }

  // Past a group: the bear's back edge is beyond it, on the ground, upright.
  function pastGroup(g) {
    return function (s) { return s.dist > g.end && !s.bear.air; };
  }

  /*
   * A way past group g from state start (on the ground, standing), with no
   * action before step `earliest`. Returns { action, state } with the state
   * just past the group, or null and a reason.
   */
  function planGroup(course, start, g, earliest, scratch) {
    earliest = Math.max(earliest || 0, start.step);
    var done = pastGroup(g);
    // Steps from start until the bear's front would reach the group.
    var v = H.speedAt(g.x);
    var reach = start.step + Math.max(0, Math.floor((g.x - start.dist - C.BEAR.run.w) / (v * C.STEP)));
    if (g.need === "none") {
      var r0 = play(course, start, idle, done, scratch);
      if (!r0.hit) return { action: null, state: r0.state };
    }
    if (g.need === "duck") {
      // Find the latest safe moment to duck, then duck a little sooner:
      // ducking early costs nothing, and a frame can land late.
      var duckFrom = function (at) {
        var a = { type: "duck", at: at, until: 0 };
        var r = play(course, start, function (step, input) {
          idle(step, input);
          input.down = step >= a.at;
        }, function (s) { return s.dist > g.end; }, scratch);
        if (r.hit) return null;
        a.until = r.state.step;
        return { action: a, state: r.state };
      };
      for (var at = Math.max(earliest, reach - 2); at >= earliest; at--) {
        if (duckFrom(at)) {
          var early = duckFrom(Math.max(earliest, at - DUCK_MARGIN));
          if (early) return early;
        }
      }
    }
    // Jump: takeoff points around where the arc's middle meets the group's
    // middle, nearest first, for each hold, with and without a fast fall.
    var air = H.AIRTIME;
    var mid = (g.x + g.end) / 2;
    var ideal = start.step + Math.round((mid - C.BEAR.jump.w / 2 - start.dist - v * air / 2) / (v * C.STEP));
    var lo = Math.max(earliest, reach - Math.ceil(air / C.STEP) - 4);
    var hi = Math.max(lo, reach + 2);
    var order = [];
    for (var t = lo; t <= hi; t++) order.push(t);
    order.sort(function (p, q) { return Math.abs(p - ideal) - Math.abs(q - ideal); });
    var best = null;
    for (var h = 0; h < HOLDS.length; h++) {
      for (var i = 0; i < order.length; i++) {
        for (var f = 0; f < 2; f++) {
          var j = { type: "jump", at: order[i], hold: HOLDS[h], fastAt: -1 };
          if (f) j.fastAt = order[i] + HOLDS[h] + Math.round(C.JUMP.v0 / C.JUMP.gravity / C.STEP);
          var rj = play(course, start, jumpInput(j), done, scratch);
          if (!rj.hit && (!best || rj.state.dist < best.state.dist)) best = { action: j, state: rj.state };
        }
        // The first takeoff that works is usually as good as any.
        if (best) {
          best.action.until = best.state.step;
          return best;
        }
      }
    }
    return null;
  }

  /*
   * Plans a course from the start to `untilDist`. Returns
   *   { ok, plan, reached, fail: { group, speed, points } | null }
   */
  function solve(seed, untilDist, opts) {
    opts = opts || {};
    var course = new H.Course(seed);
    course.upTo(untilDist + 2000);
    var scratch = [];
    var state = { dist: opts.startDist || 0, bear: H.newBear(), step: 0 };
    var plan = [];
    for (var gi = 0; gi < course.groups.length; gi++) {
      var g = course.groups[gi];
      if (g.end < state.dist) continue;
      if (g.x > untilDist + C.BEAR.duck.w) break;
      var p = planGroup(course, state, g, state.step, scratch);
      if (!p) {
        return { ok: false, plan: plan, reached: state.dist, fail: { group: g, speed: Math.round(H.speedAt(g.x)), points: H.pointsAt(g.x) } };
      }
      if (p.action) plan.push(p.action);
      state = p.state;
    }
    return { ok: true, plan: plan, reached: state.dist, fail: null };
  }

  // Input for each step of a plan, to replay with Run.step.
  function planInput(plan) {
    var i = 0;
    var input = { jump: false, down: false, jumpPressed: false };
    return function (step) {
      while (i < plan.length && step >= plan[i].until) i++;
      var a = plan[i];
      input.jump = false;
      input.down = false;
      input.jumpPressed = false;
      if (a) {
        if (a.type === "jump") jumpInput(a)(step, input);
        else input.down = step >= a.at && step < a.until;
      }
      return input;
    };
  }

  return {
    planGroup: planGroup,
    solve: solve,
    planInput: planInput,
    jumpInput: jumpInput,
    duckInput: duckInput
  };
});
