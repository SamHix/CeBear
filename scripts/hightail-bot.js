#!/usr/bin/env node
/*
 * Plays Hightail headless, many times, the way a careful player would,
 * and reports any course it couldn't get through, with the reason.
 *
 * The bot:
 *   - sees only what's on screen: a group is planned once its front edge
 *     comes into view, and only when the bear is on the ground;
 *   - can't act sooner than a reaction time (SPAWN.reaction) after it sees
 *     the group;
 *   - plays through Run.advance at 30, 60 or 144 frames a second, with a
 *     little jitter, so presses and holds land on frame boundaries;
 *   - plans each group with the solver's planGroup.
 *
 *   node scripts/hightail-bot.js [runs per frame rate] [points to reach] [first seed]
 * Exits with 1 if any run crashed.
 */
"use strict";

const H = require("../games/hightail/hightail-core.js");
const S = require("../games/hightail/hightail-solver.js");
const C = H.config;

const RUNS = Number(process.argv[2]) || 300;
const POINTS = Number(process.argv[3]) || 2500;
const FIRST = Number(process.argv[4]) || 1;
const RATES = [30, 60, 144];
const AHEAD = C.VIEW.w - C.BEAR_X;
const REACT = Math.ceil(C.SPAWN.reaction / C.STEP);

function play(seed, fps) {
  const run = new H.Run(seed);
  const jitter = H.mulberry32(seed ^ 0x9e3779b9);
  const input = { jump: false, down: false, jumpPressed: false };
  const scratch = [];
  let action = null; // the plan for the group in hand
  let pressed = false;
  let nextGroup = 0; // index into course.groups (by made count)
  const seen = {};   // group index -> step it came into view
  while (run.alive && run.points < POINTS) {
    run.course.upTo(run.dist + AHEAD + 10);
    // Note when groups come into view.
    for (const g of run.course.groups) {
      if (g.x - run.dist <= AHEAD && seen[g.index] === undefined) seen[g.index] = run.steps;
    }
    // Done with the action once past its end.
    if (action && run.steps >= action.until) action = null;
    // Plan the next group in view, from the ground.
    if (!action && !run.bear.air) {
      const g = run.course.groups.find((x) => x.index >= nextGroup && x.end >= run.dist);
      if (g && seen[g.index] !== undefined) {
        const start = { dist: run.dist, bear: H.copyBear(run.bear), step: run.steps };
        const p = S.planGroup(run.course, start, g, Math.max(run.steps, seen[g.index] + REACT), scratch);
        if (!p) return { ok: false, seed, fps, points: run.points, why: "no plan for " + g.items.map((o) => o.kind).join("+") + " at " + Math.round(H.speedAt(g.x)) + " px/s" };
        nextGroup = g.index + 1;
        action = p.action ? Object.assign({ until: p.state.step }, p.action) : { type: "none", until: p.state.step };
        pressed = false;
      }
    }
    // This frame's input.
    input.jump = false;
    input.down = false;
    if (action && action.type === "jump") {
      if (!pressed && run.steps >= action.at - 1) {
        input.jumpPressed = true;
        pressed = true;
      }
      input.jump = pressed && run.steps < action.at + action.hold;
      input.down = action.fastAt >= 0 && run.steps >= action.fastAt;
    } else if (action && action.type === "duck") {
      input.down = run.steps >= action.at - 1;
    }
    const dt = (1 / fps) * (0.9 + 0.2 * jitter());
    run.advance(dt, input);
  }
  if (!run.alive) {
    return { ok: false, seed, fps, points: run.points, why: "hit " + run.hit.kind + " at " + Math.round(run.speed) + " px/s" + (action ? " during a " + action.type : "") };
  }
  return { ok: true, seed, fps, points: run.points };
}

const t0 = Date.now();
const fails = [];
let total = 0;
for (const fps of RATES) {
  for (let i = 0; i < RUNS; i++) {
    const r = play(FIRST + i, fps);
    total++;
    if (!r.ok) fails.push(r);
  }
}
console.log("Hightail bot: " + total + " runs (" + RUNS + " seeds at " + RATES.join(", ") + " fps), each to " + POINTS + " points, in " + ((Date.now() - t0) / 1000).toFixed(1) + " s");
if (!fails.length) {
  console.log("Every run got through.");
} else {
  console.log(fails.length + " run(s) crashed:");
  fails.slice(0, 30).forEach((f) => console.log("  seed " + f.seed + " at " + f.fps + " fps, " + f.points + " points: " + f.why));
  process.exitCode = 1;
}
