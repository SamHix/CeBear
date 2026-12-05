/*
 * Hightail core: the bear's physics, the course, collisions and score.
 * Pure logic with no drawing and no DOM; runs in the browser and in Node
 * (tests, the solver and the bot).
 *
 * The simulation runs on a fixed step (config STEP), so it plays the same
 * at any frame rate. Speed depends only on distance, and the course is a
 * pure function of its seed, so a seed is the same course every time.
 *
 * Heights are measured up from the ground; x is distance along the course.
 * The bear's hitbox runs from its back edge, at x = distance, forward.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var config = isNode ? require("./hightail-config.js") : root.CB_HIGHTAIL_CONFIG;
  var api = factory(config);
  if (isNode) module.exports = api;
  else root.HightailCore = api;
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  var J = C.JUMP;

  // ==========================================================================
  // Numbers
  // ==========================================================================

  // Speed at a distance: constant acceleration in time, up to the most.
  function speedAt(dist) {
    var v = Math.sqrt(C.SPEED.start * C.SPEED.start + 2 * C.SPEED.accel * Math.max(0, dist));
    return Math.min(C.SPEED.max, v);
  }

  function pointsAt(dist) {
    return Math.floor(Math.max(0, dist) / C.PX_PER_POINT);
  }

  // A string to a 32-bit number (FNV-1a).
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // A small seeded random number generator: numbers in [0, 1).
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

  function dailySeed(day) {
    return hash("hightail:" + day + ":" + C.DAILY_SALT);
  }

  // How long a full jump is in the air, from the numbers in JUMP.
  function fullAirtime() {
    var dt = C.STEP, s = newBear(), t = 0;
    var input = { jump: true, down: false, jumpPressed: true };
    do {
      stepBear(s, input, dt, null);
      input.jumpPressed = false;
      t += dt;
    } while (s.air && t < 5);
    return t;
  }

  // ==========================================================================
  // The course
  // ==========================================================================

  function stageAt(points) {
    var st = C.SPAWN.stages[0];
    for (var i = 0; i < C.SPAWN.stages.length; i++) if (points >= C.SPAWN.stages[i].from) st = C.SPAWN.stages[i];
    return st;
  }

  function pick(list, rand) {
    return list[Math.floor(rand() * list.length)];
  }

  /*
   * A course: obstacles in groups, made on demand in order from a seed.
   *   course.upTo(x)      makes sure every group starting before x exists
   *   course.groups       the groups made so far, in order:
   *                       { x, end, need, items: [{ kind, x, w, bottom, top }] }
   *   course.near(a, b)   the obstacles overlapping [a, b]
   *   course.drop(x)      forgets groups that end before x (memory)
   * Only the seed decides the groups, never when they are asked for.
   */
  function Course(seed) {
    this.seed = seed >>> 0;
    this.rand = mulberry32(this.seed);
    this.groups = [];
    this.made = 0;           // groups made, including dropped ones
    this.nextX = C.SPAWN.firstAt;
    this.airTime = AIRTIME;
  }

  Course.prototype.makeGroup = function () {
    var rand = this.rand;
    var x = this.nextX;
    var st = stageAt(pointsAt(x));
    var items = [];
    var need;
    if (st.air && rand() < st.airShare) {
      var kind = pick(st.air, rand);
      var o = C.OBSTACLES[kind];
      items.push({ kind: kind, x: x, w: o.w, bottom: o.bottom, top: o.top === null ? Infinity : o.top });
      need = o.need;
    } else {
      var size = pick(st.sizes, rand);
      var at = x;
      for (var i = 0; i < size; i++) {
        // A group of three keeps to small pieces, so a full jump clears it.
        var kinds = size === 3 ? st.ground.filter(function (k) { return C.OBSTACLES[k].small; }) : st.ground;
        var k2 = pick(kinds, rand);
        var g = C.OBSTACLES[k2];
        if (i) at += C.GROUP_SPACE[0] + Math.floor(rand() * (C.GROUP_SPACE[1] - C.GROUP_SPACE[0] + 1));
        items.push({ kind: k2, x: at, w: g.w, bottom: g.bottom, top: g.top });
        at += g.w;
      }
      need = "jump";
    }
    var end = items[items.length - 1].x + items[items.length - 1].w;
    var group = { index: this.made, x: x, end: end, need: need, items: items };
    this.groups.push(group);
    this.made++;
    // Room before the next group, at the speed where this one ends.
    var v = speedAt(end);
    var extra = C.SPAWN.extra[0] + rand() * (C.SPAWN.extra[1] - C.SPAWN.extra[0]);
    var react = C.SPAWN.reaction + (need === "duck" ? C.SPAWN.unduck : 0);
    this.nextX = Math.ceil(end + v * (this.airTime + react + extra) + C.BEAR.duck.w);
    return group;
  };

  Course.prototype.upTo = function (x) {
    while (this.nextX < x) this.makeGroup();
    return this;
  };

  Course.prototype.near = function (a, b, out) {
    out = out || [];
    out.length = 0;
    this.upTo(b);
    for (var i = 0; i < this.groups.length; i++) {
      var g = this.groups[i];
      if (g.x > b) break;
      if (g.end < a) continue;
      for (var j = 0; j < g.items.length; j++) {
        var o = g.items[j];
        if (o.x <= b && o.x + o.w >= a) out.push(o);
      }
    }
    return out;
  };

  Course.prototype.drop = function (x) {
    var n = 0;
    while (n < this.groups.length && this.groups[n].end < x) n++;
    if (n) this.groups.splice(0, n);
  };

  // ==========================================================================
  // The bear
  // ==========================================================================

  /*
   * The bear: { y, vy, air, duck, holding, holdT, released, buffer, fast }
   *   y        height of its feet above the ground
   *   holding  still in the held part of a jump
   *   released the jump key was let go during the held part
   */
  function newBear() {
    return { y: 0, vy: 0, air: false, duck: false, holding: false, holdT: 0, released: false, buffer: 0, fast: false };
  }

  function bearBox(b) {
    return b.air ? C.BEAR.jump : b.duck ? C.BEAR.duck : C.BEAR.run;
  }

  /*
   * One step of the bear. input: { jump, down, jumpPressed } (held keys,
   * and whether jump was pressed since the last step). events, if given,
   * collects "jump", "land", "duck".
   */
  function stepBear(b, input, dt, events) {
    if (input.jumpPressed) b.buffer = J.buffer;
    if (!b.air) {
      // Duck wins on the ground; a jump pressed meanwhile waits in the
      // buffer and happens when Down is let go, if still recent.
      var wasDuck = b.duck;
      b.duck = !!input.down;
      if (b.duck && !wasDuck && events) events.push("duck");
      if (!b.duck && b.buffer > 0) {
        b.air = true;
        b.vy = J.v0;
        b.holding = true;
        b.holdT = 0;
        b.released = false;
        b.buffer = 0;
        b.duck = false;
        if (events) events.push("jump");
      }
    }
    if (b.air) {
      var g = J.gravity;
      if (b.holding) {
        if (!input.jump) b.released = true;
        var over = b.holdT >= J.holdMax || (b.released && b.holdT >= J.holdMin) || b.vy <= 0;
        if (over) {
          b.holding = false;
          if (b.released && b.vy > J.cutV) b.vy = J.cutV;
        } else {
          g *= J.holdGravity;
          b.holdT += dt;
        }
      }
      b.fast = !b.holding && !!input.down;
      if (b.fast) g *= J.fastFall;
      b.vy -= g * dt;
      b.y += b.vy * dt;
      if (b.y <= 0) {
        b.y = 0;
        b.vy = 0;
        b.air = false;
        b.holding = false;
        b.fast = false;
        b.duck = !!input.down;
        if (events) events.push("land");
      }
    }
    if (b.buffer > 0) b.buffer = Math.max(0, b.buffer - dt);
  }

  var AIRTIME = fullAirtime();

  // ==========================================================================
  // A run
  // ==========================================================================

  /*
   * A run on a course. Call step() with the input for each fixed step, or
   * advance() with a frame's length to run as many steps as fit.
   *   run.dist, run.speed, run.bear, run.alive, run.points, run.t
   *   run.hit      the obstacle that ended the run
   *   run.events   what happened in the last step(s): "jump", "land",
   *                "duck", "milestone", "crash"
   */
  function Run(seed, opts) {
    opts = opts || {};
    this.course = new Course(seed);
    this.dist = safeStart(this.course, Math.max(0, opts.startDist || 0));
    this.speed = speedAt(this.dist);
    this.bear = newBear();
    this.alive = true;
    this.t = 0;
    this.steps = 0;
    this.points = pointsAt(this.dist);
    this.hit = null;
    this.events = [];
    this.acc = 0;
    this.prev = { dist: this.dist, y: 0 };
    this._near = [];
  }

  Run.prototype.step = function (input) {
    if (!this.alive) return;
    this.prev.dist = this.dist;
    this.prev.y = this.bear.y;
    this.speed = speedAt(this.dist);
    var hit = simStep(this, input, this.course, this._near, this.events);
    this.t += C.STEP;
    this.steps++;
    var p = pointsAt(this.dist);
    if (Math.floor(p / C.MILESTONE) > Math.floor(this.points / C.MILESTONE)) this.events.push("milestone");
    this.points = p;
    if (hit) {
      this.alive = false;
      this.hit = hit;
      this.events.push("crash");
    }
    // Keep only what can still matter.
    if ((this.steps & 255) === 0) this.course.drop(this.dist - 200);
  };

  /*
   * Runs the steps that fit in a frame of length frameDt (clamped to
   * MAX_FRAME). input is read once for the frame. jumpPressed is used by
   * the first step and then cleared; if no step fits in this frame, it
   * waits for the next. Returns how far between the last two steps the
   * frame ends (0 to 1), for drawing in between.
   */
  Run.prototype.advance = function (frameDt, input) {
    this.acc += Math.min(Math.max(0, frameDt), C.MAX_FRAME);
    while (this.acc >= C.STEP - 1e-12 && this.alive) {
      this.step(input);
      input.jumpPressed = false;
      this.acc -= C.STEP;
    }
    if (!this.alive) this.acc = 0;
    return Math.max(0, Math.min(1, this.acc / C.STEP));
  };

  /*
   * A place to start a run at or before distance d (Practice starts
   * farther along): if the next group is too close to react to, start
   * just after the group before it, where the course leaves full room.
   */
  function safeStart(course, d) {
    if (d <= 0) return 0;
    course.upTo(d + 4000);
    var prevEnd = 0;
    for (var i = 0; i < course.groups.length; i++) {
      var g = course.groups[i];
      if (g.end <= d) { prevEnd = g.end; continue; }
      var room = (g.x - d - C.BEAR.duck.w) / speedAt(d);
      return room >= AIRTIME + C.SPAWN.reaction ? d : prevEnd + 1;
    }
    return d;
  }

  /*
   * One fixed step of a state { dist, bear } on a course: move on at the
   * speed for the distance, move the bear, and return the obstacle it
   * touches, or null. Run, the solver and the bot all step through here.
   */
  function simStep(state, input, course, scratch, events) {
    state.dist += speedAt(state.dist) * C.STEP;
    stepBear(state.bear, input, C.STEP, events);
    return collide(state.bear, state.dist, course, scratch);
  }

  function copyBear(b) {
    return { y: b.y, vy: b.vy, air: b.air, duck: b.duck, holding: b.holding, holdT: b.holdT, released: b.released, buffer: b.buffer, fast: b.fast };
  }

  // The obstacle the bear touches at this distance, or null.
  function collide(b, dist, course, scratch) {
    var box = bearBox(b);
    var list = course.near(dist, dist + box.w, scratch);
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.x < dist + box.w && o.x + o.w > dist && b.y < o.top && b.y + box.h > o.bottom) return o;
    }
    return null;
  }

  // ==========================================================================
  // Stats and saves
  // ==========================================================================

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function count(v) {
    return num(v) && v >= 0 ? Math.floor(v) : 0;
  }

  /*
   * Stats, cleaned:
   *   { best, played, totalPoints, totalDist, history: [{ points, day?, at }],
   *     daily: { [day]: best }, streak: { last, current, longest } }
   */
  function cleanStats(raw) {
    raw = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    var out = {
      best: count(raw.best),
      played: count(raw.played),
      totalPoints: count(raw.totalPoints),
      totalDist: count(raw.totalDist),
      history: [],
      daily: {},
      streak: { last: null, current: 0, longest: 0 }
    };
    (Array.isArray(raw.history) ? raw.history : []).forEach(function (h) {
      if (h && num(h.points) && h.points >= 0 && out.history.length < C.HISTORY) {
        var e = { points: Math.floor(h.points), at: num(h.at) ? h.at : 0 };
        if (num(h.day)) e.day = Math.floor(h.day);
        out.history.push(e);
      }
    });
    if (raw.daily && typeof raw.daily === "object") {
      Object.keys(raw.daily).forEach(function (k) {
        if (/^\d+$/.test(k) && num(raw.daily[k]) && raw.daily[k] >= 0) out.daily[k] = Math.floor(raw.daily[k]);
      });
    }
    var s = raw.streak || {};
    out.streak.last = num(s.last) ? Math.floor(s.last) : null;
    out.streak.current = count(s.current);
    out.streak.longest = Math.max(count(s.longest), out.streak.current);
    if (out.best < out.history.reduce(function (m, h) { return Math.max(m, h.points); }, 0)) {
      out.best = out.history.reduce(function (m, h) { return Math.max(m, h.points); }, 0);
    }
    return out;
  }

  /*
   * Records a finished run. day is the Daily Run's day number, or null for
   * Endless. Returns { stats, newBest, newDailyBest }.
   */
  function recordRun(stats, points, dist, day, now) {
    var s = cleanStats(stats);
    var newBest = points > s.best;
    s.best = Math.max(s.best, points);
    s.played++;
    s.totalPoints += points;
    s.totalDist += Math.floor(dist);
    var entry = { points: points, at: num(now) ? now : 0 };
    if (num(day)) entry.day = day;
    s.history.unshift(entry);
    if (s.history.length > C.HISTORY) s.history.length = C.HISTORY;
    var newDailyBest = false;
    if (num(day)) {
      var k = String(day);
      newDailyBest = s.daily[k] === undefined || points > s.daily[k];
      s.daily[k] = Math.max(s.daily[k] || 0, points);
      if (s.streak.last !== day) {
        s.streak.current = s.streak.last === day - 1 ? s.streak.current + 1 : 1;
        s.streak.last = day;
        s.streak.longest = Math.max(s.streak.longest, s.streak.current);
      }
    }
    return { stats: s, newBest: newBest, newDailyBest: newDailyBest };
  }

  // The streak as of today: it lapses after a missed day.
  function streakNow(stats, today) {
    var s = stats.streak;
    return s.last !== null && today - s.last <= 1 ? s.current : 0;
  }

  // A score as five digits.
  function pad(points) {
    var s = String(Math.max(0, Math.min(99999, Math.floor(points))));
    while (s.length < 5) s = "0" + s;
    return s;
  }

  // Share text: the score, the site, and a row of marks for each 500.
  function shareText(points, day, siteName) {
    var marks = "";
    var n = Math.min(10, Math.floor(points / 500));
    for (var i = 0; i < n; i++) marks += "🐾";
    return "Hightail" + (num(day) ? " Daily No. " + (day + 1) : "") + ": " + pad(points) + "\n" + (marks ? marks + "\n" : "") + (siteName || "cebear");
  }

  // The bear colors unlocked by a best score.
  function unlocked(best) {
    return C.UNLOCKS.filter(function (u) { return best >= u.at; }).map(function (u) { return u.id; });
  }

  return {
    config: C,
    speedAt: speedAt,
    pointsAt: pointsAt,
    hash: hash,
    mulberry32: mulberry32,
    dailySeed: dailySeed,
    AIRTIME: AIRTIME,
    stageAt: stageAt,
    Course: Course,
    newBear: newBear,
    bearBox: bearBox,
    stepBear: stepBear,
    collide: collide,
    simStep: simStep,
    safeStart: safeStart,
    copyBear: copyBear,
    Run: Run,
    cleanStats: cleanStats,
    recordRun: recordRun,
    streakNow: streakNow,
    pad: pad,
    shareText: shareText,
    unlocked: unlocked
  };
});
