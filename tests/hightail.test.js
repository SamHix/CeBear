"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const H = require("../games/hightail/hightail-core.js");
const S = require("../games/hightail/hightail-solver.js");
const C = H.config;

function idle() {
  return { jump: false, down: false, jumpPressed: false };
}

// The highest point and airtime of a jump held for `steps` steps.
function jump(steps, fast) {
  const b = H.newBear();
  const input = { jump: true, down: false, jumpPressed: true };
  let top = 0, t = 0, i = 0;
  do {
    input.jump = i < steps;
    input.down = !!fast && b.vy < 0;
    H.stepBear(b, input, C.STEP, null);
    input.jumpPressed = false;
    top = Math.max(top, b.y);
    t += C.STEP;
    i++;
  } while (b.air && t < 5);
  return { top, t };
}

test("hightail: jump heights and airtime match the config notes", () => {
  const tap = jump(1), full = jump(1000);
  assert.ok(tap.top > 110 && tap.top < 130, "tap " + tap.top);
  assert.ok(full.top > 200 && full.top < 220, "full " + full.top);
  assert.ok(Math.abs(full.t - H.AIRTIME) < 1e-9);
  assert.ok(H.AIRTIME > 0.7 && H.AIRTIME < 0.85, "airtime " + H.AIRTIME);
  // A longer hold goes higher, never lower.
  let last = 0;
  for (let s = 1; s <= 30; s++) {
    const h = jump(s).top;
    assert.ok(h >= last - 1e-9, "hold " + s);
    last = h;
  }
  // Holding Down on the way down lands sooner.
  assert.ok(jump(1000, true).t < full.t - 0.05);
});

test("hightail: speed depends only on distance and tops out", () => {
  assert.equal(H.speedAt(0), C.SPEED.start);
  assert.equal(H.speedAt(1e7), C.SPEED.max);
  // About 60 s to top speed, from the acceleration.
  const run = new H.Run(1);
  const i = idle();
  // Fly over everything: no course for this check.
  run.course.upTo = function () { return this; };
  run.course.groups = [];
  while (run.speed < C.SPEED.max - 1e-6 && run.t < 120) run.step(i);
  assert.ok(run.t > 55 && run.t < 65, "t " + run.t);
  assert.equal(H.pointsAt(4000), 100);
});

test("hightail: the same play at 30, 60 and 144 fps gives the same run", () => {
  const out = [30, 60, 144].map((fps) => {
    const run = new H.Run(7);
    const input = idle();
    // Record every step's state.
    const trace = [];
    const step = run.step.bind(run);
    run.step = (i) => { step(i); trace.push(run.steps + ":" + run.dist.toFixed(6) + ":" + run.bear.y.toFixed(6)); };
    // Two seconds: short of the first obstacle. Jump at half a second and
    // let go at one second (frame boundaries at every rate).
    for (let f = 0; f < fps * 2; f++) {
      if (f === fps / 2) { input.jumpPressed = true; input.jump = true; }
      if (f === fps) input.jump = false;
      run.advance(1 / fps, input);
    }
    return trace;
  });
  for (const t of out) assert.ok(Math.abs(t.length - 240) <= 1, "steps " + t.length);
  const n = Math.min(out[0].length, out[1].length, out[2].length);
  assert.deepEqual(out[0].slice(0, n), out[1].slice(0, n));
  assert.deepEqual(out[1].slice(0, n), out[2].slice(0, n));
  assert.ok(out[0].some((x) => !x.endsWith(":0.000000")), "it did jump");
});

test("hightail: a long frame is clamped, and a press waits for a step", () => {
  const run = new H.Run(3);
  run.advance(5, idle());
  assert.ok(run.steps <= Math.round(C.MAX_FRAME / C.STEP) + 1, "steps " + run.steps);
  const run2 = new H.Run(3);
  const input = { jump: true, down: false, jumpPressed: true };
  run2.advance(C.STEP / 4, input);
  assert.equal(run2.steps, 0);
  assert.equal(input.jumpPressed, true, "the press is kept");
  run2.advance(C.STEP, input);
  assert.equal(input.jumpPressed, false);
  assert.ok(run2.bear.air, "and it jumped");
});

test("hightail: holding jump doesn't jump again on landing; duck wins on the ground", () => {
  const b = H.newBear();
  const input = { jump: true, down: false, jumpPressed: true };
  let jumps = 0;
  const events = [];
  for (let i = 0; i < 300; i++) {
    H.stepBear(b, input, C.STEP, events);
    input.jumpPressed = false;
  }
  jumps = events.filter((e) => e === "jump").length;
  assert.equal(jumps, 1);
  assert.equal(b.air, false);
  // Jump and Down together on the ground: a duck, and the jump waits.
  const d = H.newBear();
  H.stepBear(d, { jump: true, down: true, jumpPressed: true }, C.STEP, null);
  assert.equal(d.duck, true);
  assert.equal(d.air, false);
  // Let go of Down soon after: the buffered jump happens.
  H.stepBear(d, { jump: true, down: false, jumpPressed: false }, C.STEP, null);
  assert.equal(d.air, true);
  // But not if Down is held past the buffer.
  const e = H.newBear();
  H.stepBear(e, { jump: true, down: true, jumpPressed: true }, C.STEP, null);
  for (let i = 0; i < Math.ceil(C.JUMP.buffer / C.STEP) + 2; i++) H.stepBear(e, { jump: false, down: true, jumpPressed: false }, C.STEP, null);
  H.stepBear(e, idle(), C.STEP, null);
  assert.equal(e.air, false);
  // A jump pressed just before landing happens on landing.
  const f = H.newBear();
  const ev = [];
  H.stepBear(f, { jump: true, down: false, jumpPressed: true }, C.STEP, ev);
  let pressed = false;
  for (let i = 0; i < 400; i++) {
    const near = f.air && f.vy < 0 && f.y < 20 && !pressed;
    H.stepBear(f, { jump: near, down: false, jumpPressed: near }, C.STEP, ev);
    if (near) pressed = true;
  }
  assert.equal(ev.filter((x) => x === "jump").length, 2);
});

test("hightail: hitboxes: logs need a jump, branches a duck, high birds nothing", () => {
  const course = { near: (a, b, out) => { out.length = 0; for (const o of obstacles) if (o.x <= b && o.x + o.w >= a) out.push(o); return out; } };
  let obstacles = [];
  function place(kind, x) {
    const o = C.OBSTACLES[kind];
    obstacles = [{ kind, x, w: o.w, bottom: o.bottom, top: o.top === null ? Infinity : o.top }];
  }
  function bear(state) {
    const b = H.newBear();
    if (state === "duck") b.duck = true;
    if (state === "air") { b.air = true; b.y = 70; }
    return b;
  }
  const at = 100;
  const cases = [
    ["log-l", "run", true], ["log-l", "duck", true], ["stump", "run", true],
    ["branch", "run", true], ["branch", "duck", false], ["branch", "air", true],
    ["bird-mid", "run", true], ["bird-mid", "duck", false], ["bird-mid", "air", false],
    ["bird-low", "run", true], ["bird-low", "duck", true], ["bird-low", "air", false],
    ["bird-high", "run", false], ["bird-high", "duck", false], ["bird-high", "air", true]
  ];
  for (const [kind, state, hits] of cases) {
    place(kind, at);
    assert.equal(!!H.collide(bear(state), at - 10, course, []), hits, kind + " " + state);
  }
  // Just touching edges don't count; overlapping by a pixel does.
  place("log-s", at);
  assert.equal(H.collide(bear("run"), at - C.BEAR.run.w, course, []), null);
  assert.ok(H.collide(bear("run"), at - C.BEAR.run.w + 1, course, []));
});

test("hightail: a run that does nothing crashes into the first obstacle", () => {
  const run = new H.Run(11);
  const i = idle();
  while (run.alive && run.t < 30) run.step(i);
  assert.equal(run.alive, false);
  assert.equal(run.events[run.events.length - 1], "crash");
  assert.ok(C.OBSTACLES[run.hit.kind].small, "the first obstacles are small");
  assert.ok(run.dist >= C.SPAWN.firstAt - C.BEAR.run.w);
});

test("hightail: the course is the same for a seed however it's asked for", () => {
  const a = new H.Course(42).upTo(60000);
  const b = new H.Course(42);
  for (let x = 0; x <= 60000; x += 777) b.upTo(x);
  b.upTo(60000);
  const key = (c) => JSON.stringify(c.groups.slice(0, 60));
  assert.equal(key(a), key(b));
  assert.notEqual(key(a), key(new H.Course(43).upTo(60000)));
  // Dropping old groups doesn't change what comes next.
  const c = new H.Course(42);
  c.upTo(30000);
  c.drop(20000);
  c.upTo(60000);
  assert.equal(JSON.stringify(c.groups.slice(-5)), JSON.stringify(a.groups.filter((g) => g.x <= c.groups[c.groups.length - 1].x).slice(-5)));
  // Daily seeds: fixed for a day, different across days.
  assert.equal(H.dailySeed(100), H.dailySeed(100));
  assert.notEqual(H.dailySeed(100), H.dailySeed(101));
});

test("hightail: obstacle types arrive in order, and gaps leave room to react", () => {
  const firstPoints = {};
  for (let seed = 1; seed <= 200; seed++) {
    const course = new H.Course(seed).upTo(1500 * C.PX_PER_POINT);
    course.groups.forEach((g, i) => {
      const pts = H.pointsAt(g.x);
      const kinds = g.items.map((o) => o.kind);
      const key = (k) => { if (firstPoints[k] === undefined || pts < firstPoints[k]) firstPoints[k] = pts; };
      kinds.forEach(key);
      key("size" + g.items.length);
      if (pts < 200) assert.ok(g.items.length === 1 && C.OBSTACLES[kinds[0]].small, seed + " early " + kinds);
      if (g.items.length === 3) assert.ok(kinds.every((k) => C.OBSTACLES[k].small), "triples are small pieces");
      const next = course.groups[i + 1];
      if (next) {
        const room = (next.x - g.end) / H.speedAt(g.end);
        assert.ok(room >= H.AIRTIME + C.SPAWN.reaction, seed + " gap " + room.toFixed(3) + " s at " + pts);
      }
    });
  }
  assert.ok(firstPoints.size2 >= 200);
  assert.ok(firstPoints["bird-high"] >= 350);
  assert.ok(firstPoints["bird-mid"] >= 500 && firstPoints.branch >= 500);
  assert.ok(firstPoints["bird-low"] >= 700);
  assert.ok(firstPoints.size3 >= 900);
  // And every kind shows up by 1,500 points.
  for (const k of Object.keys(C.OBSTACLES)) assert.ok(firstPoints[k] !== undefined, k);
});

test("hightail: the solver gets through 300 courses, and its plans replay in a real run", () => {
  const until = 2500 * C.PX_PER_POINT;
  for (let seed = 1; seed <= 300; seed++) {
    const r = S.solve(seed, until);
    assert.ok(r.ok, "seed " + seed + (r.fail ? " stuck at " + r.fail.points + ": " + r.fail.group.items.map((o) => o.kind).join("+") : ""));
    const run = new H.Run(seed);
    const input = S.planInput(r.plan);
    while (run.alive && run.dist < until) run.step(input(run.steps));
    assert.ok(run.alive, "seed " + seed + " replay hit " + (run.hit && run.hit.kind) + " at " + run.points);
  }
});

test("hightail: milestones every 100 points", () => {
  const r = S.solve(5, 450 * C.PX_PER_POINT);
  const run = new H.Run(5);
  const input = S.planInput(r.plan);
  let milestones = 0;
  while (run.alive && run.points < 450) {
    run.events.length = 0;
    run.step(input(run.steps));
    milestones += run.events.filter((e) => e === "milestone").length;
  }
  assert.equal(milestones, 4);
});

test("hightail: stats are cleaned, recorded, and streaks lapse", () => {
  const clean = H.cleanStats({ best: -4, played: "x", history: [{ points: 50 }, null, { points: -1 }], daily: { "12": 30, bad: 4, "13": -2 }, streak: { last: 12, current: 3, longest: 1 } });
  assert.equal(clean.best, 50, "best is at least the best in history");
  assert.equal(clean.played, 0);
  assert.equal(clean.history.length, 1);
  assert.deepEqual(clean.daily, { "12": 30 });
  assert.equal(clean.streak.longest, 3);
  for (const junk of [null, 5, "x", [], { history: "no" }]) assert.equal(H.cleanStats(junk).best, 0);

  let s = H.cleanStats(null);
  let r = H.recordRun(s, 120, 4800, null, 1);
  assert.ok(r.newBest);
  s = r.stats;
  r = H.recordRun(s, 80, 3200, 10, 2);
  assert.equal(r.newBest, false);
  assert.ok(r.newDailyBest);
  s = r.stats;
  r = H.recordRun(s, 60, 2400, 10, 3);
  assert.equal(r.newDailyBest, false);
  s = r.stats;
  assert.equal(s.daily["10"], 80);
  assert.equal(s.streak.current, 1, "two runs on one day are one day");
  s = H.recordRun(s, 10, 400, 11, 4).stats;
  assert.equal(s.streak.current, 2);
  s = H.recordRun(s, 10, 400, 13, 5).stats;
  assert.equal(s.streak.current, 1, "a missed day starts over");
  assert.equal(s.streak.longest, 2);
  assert.equal(H.streakNow(s, 14), 1);
  assert.equal(H.streakNow(s, 15), 0);
  assert.equal(s.played, 5);
  assert.equal(s.totalPoints, 120 + 80 + 60 + 10 + 10);
  assert.equal(s.history[0].points, 10);
  for (let i = 0; i < 40; i++) s = H.recordRun(s, i, 0, null, i).stats;
  assert.equal(s.history.length, C.HISTORY);
});

test("hightail: score display, share text and unlocks", () => {
  assert.equal(H.pad(0), "00000");
  assert.equal(H.pad(1234), "01234");
  assert.equal(H.pad(123456), "99999");
  const t = H.shareText(1234, 9, "cebear");
  assert.match(t, /^Hightail Daily No\. 10: 01234\n🐾🐾\ncebear$/);
  assert.match(H.shareText(40, null), /^Hightail: 00040\ncebear$/);
  assert.deepEqual(H.unlocked(0), ["brown"]);
  assert.deepEqual(H.unlocked(2600), ["brown", "honey", "polar"]);
});

test("hightail: a run started farther along starts with room to react", () => {
  for (let seed = 1; seed <= 100; seed++) {
    for (const d of [5000, 12345, 30000, 60000]) {
      const run = new H.Run(seed, { startDist: d });
      assert.ok(run.dist <= d && run.dist > d - 3000, seed + " " + d + " -> " + run.dist);
      const next = run.course.groups.find((g) => g.end > run.dist);
      assert.ok(next.x - run.dist - C.BEAR.duck.w >= H.speedAt(run.dist) * (H.AIRTIME + C.SPAWN.reaction) - 1e-6, seed + " " + d);
      const r = S.solve(seed, run.dist + 20000, { startDist: run.dist });
      assert.ok(r.ok, "solvable from there: " + seed + " " + d);
    }
  }
});

// ---------------------------------------------------------------------------
// Art: colors and data (no canvas needed)
// ---------------------------------------------------------------------------

const A = require("../games/hightail/hightail-art.js");

test("obstacle ink keeps 3:1 contrast with every sky and ground color", () => {
  const list = A.backgrounds();
  assert.ok(list.length > 1000, "samples every biome, blend, and time of day");
  let worst = null;
  for (const bg of list) {
    const c = Math.max(A.contrast(A.INK.fill, bg.color), A.contrast(A.INK.rim, bg.color));
    if (!worst || c < worst.c) worst = { c, bg };
  }
  assert.ok(worst.c >= 3, "lowest " + worst.c.toFixed(2) + " on " + worst.bg.biome + " " + worst.bg.key + " at night " + worst.bg.night);
  // The fill and rim contrast with each other, so the rim reads as an edge.
  assert.ok(A.contrast(A.INK.fill, A.INK.rim) >= 3);
});

test("high-contrast mode keeps 3:1 for obstacles and the bear's outline", () => {
  const K = A.CONTRAST;
  for (const bg of [K.sky, K.ground]) {
    assert.ok(Math.max(A.contrast(K.fill, bg), A.contrast(K.rim, bg)) >= 3, bg);
  }
  assert.ok(A.contrast(K.bearLine, K.sky) >= 3);
  assert.ok(A.contrast(K.rim, K.ground) >= 3, "the ground line shows");
});

test("biomes loop in order and day turns to night and back", () => {
  const seen = [];
  for (let p = 0; p < A.BIOME_POINTS * A.BIOMES.length * 2; p += A.BIOME_POINTS) {
    seen.push(A.biomeAt(p + 1).a);
  }
  assert.deepEqual(seen, [0, 1, 2, 3, 0, 1, 2, 3]);
  const b = A.biomeAt(A.BIOME_POINTS - 1);
  assert.ok(b.a === 0 && b.b === 1 && b.t > 0.9, "blends into the next biome");
  let day = 0, night = 0;
  for (let p = 0; p < A.DAY_POINTS; p += 5) {
    const n = A.nightAt(p);
    assert.ok(n >= 0 && n <= 1);
    if (n === 0) day++;
    if (n === 1) night++;
  }
  assert.ok(day > 0 && night > 0);
  assert.equal(A.nightAt(0), A.nightAt(A.DAY_POINTS), "the cycle repeats");
});

test("every unlock has a coat, and hitbox colors differ", () => {
  for (const u of C.UNLOCKS) assert.ok(A.COATS[u.id], u.id);
  assert.notEqual(A.HITBOX.bear, A.HITBOX.thing);
  assert.equal(A.MAX_PARTICLES, 48);
});
