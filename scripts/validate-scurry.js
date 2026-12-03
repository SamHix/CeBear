#!/usr/bin/env node
/*
 * Checks every Scurry maze in games/scurry/levels.js: that it reads as a
 * legal maze, that a fresh breadth-first search finds the par the file
 * gives, that following the solver's steps really picks up every coin
 * without a catch, that it sits in its band's par range, that the chaser
 * starts far enough away and forces the detour its band asks for, and that
 * no maze appears twice. Then checks two years of daily rounds and a run
 * of practice seeds.
 *
 *   npm run validate:scurry
 */
"use strict";

const S = require("../games/scurry/scurry-core.js");
const data = require("../games/scurry/levels.js");

const problems = [];
const ids = new Set();
const mazes = new Set();
const byBand = { easy: [], medium: [], hard: [] };
const started = Date.now();

// Everything a maze has to be, daily or practice. Returns its detour.
function check(level, par, where) {
  const res = S.solve(level);
  if (!res) {
    problems.push(where + ": can't be won");
    return null;
  }
  if (res.moves !== par) problems.push(where + ": says par " + par + ", the solver finds " + res.moves);
  const spec = S.SPECS[level.band];
  if (!spec) {
    problems.push(where + ": unknown band " + level.band);
    return null;
  }
  if (res.moves < spec.min || res.moves > spec.max) problems.push(where + ": par " + res.moves + " is outside the " + level.band + " band");
  const end = S.replay(level, res.path);
  if (!end.won || end.caught || end.n !== res.moves) problems.push(where + ": the solver's steps don't win it");
  const nav = level.nav;
  if (nav.dist[nav.index[level.chaser]][nav.index[level.start]] < 4) problems.push(where + ": the chaser starts too close");
  if (level.coins.length !== spec.coins) problems.push(where + ": has " + level.coins.length + " coins, the band uses " + spec.coins);
  const detour = res.moves - S.freeWalk(level);
  if (detour < spec.detour) problems.push(where + ": the chaser only adds " + detour + " steps; the band asks for " + spec.detour);
  return { par: res.moves, detour, size: (level.w - 1) / 2 };
}

data.levels.forEach((l) => {
  const where = l.id || "(no id)";
  if (!/^sc-\d{3}$/.test(l.id)) problems.push(where + ": id should look like sc-001");
  if (ids.has(l.id)) problems.push(where + ": id used twice");
  ids.add(l.id);
  const key = Array.isArray(l.rows) ? l.rows.join("/") : "";
  if (mazes.has(key)) problems.push(where + ": the same maze appears twice");
  mazes.add(key);
  const level = S.parse(l.rows);
  if (!level) {
    problems.push(where + ": the maze doesn't read (walled edge, one P, one C, 1–" + S.MAX_COINS + " coins, all reachable)");
    return;
  }
  level.band = l.band;
  const got = check(level, l.par, where);
  if (got && byBand[l.band]) byBand[l.band].push(got);
});

const bank = S.loadBank(data);
if (bank.all.length !== data.levels.length) problems.push("The game loads " + bank.all.length + " of " + data.levels.length + " mazes");

const lastSeen = {};
for (let day = 0; day < 730; day++) {
  S.dailyIds(bank, day).forEach((id, i) => {
    const l = bank.byId[id];
    if (!l || l.band !== S.BANDS[i]) problems.push("Day " + day + ": slot " + (i + 1) + " is wrong");
    const len = l ? bank.bands[l.band].length : 1;
    if (lastSeen[id] !== undefined && Math.floor(day / len) === Math.floor(lastSeen[id] / len)) problems.push("Day " + day + ": " + id + " repeats within a cycle");
    lastSeen[id] = day;
  });
}

// Practice mazes are made in the browser; check a run of seeds the same way.
let practiceChecked = 0;
const practice = { easy: [], medium: [], hard: [] };
for (let k = 0; k < 200; k++) {
  S.practiceLevels("check" + k).forEach((level) => {
    practiceChecked++;
    const got = check(level, level.par, "Practice " + level.id);
    if (got) practice[level.band].push(got);
  });
}

const med = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
const spread = (list) => Math.min(...list) + "/" + med(list) + "/" + Math.max(...list);
console.log("Scurry mazes: " + data.levels.length);
for (const band of Object.keys(byBand)) {
  const list = byBand[band];
  if (!list.length) {
    problems.push("No " + band + " mazes");
    continue;
  }
  console.log("  " + band.padEnd(7) + list.length + " mazes, " + list[0].size + " by " + list[0].size + " rooms, " + S.SPECS[band].coins + " coins, par " +
    spread(list.map((x) => x.par)) + ", steps the chaser adds " + spread(list.map((x) => x.detour)) + " (min/median/max)");
}
console.log("  730 daily rounds checked");
console.log("  " + practiceChecked + " practice mazes checked, par " + Object.keys(practice).map((b) => b + " " + Math.min(...practice[b].map((x) => x.par)) + "–" + Math.max(...practice[b].map((x) => x.par))).join(", "));
console.log("  " + ((Date.now() - started) / 1000).toFixed(1) + " s");

if (problems.length) {
  console.log("\n" + problems.length + " problem" + (problems.length === 1 ? "" : "s") + ":");
  problems.slice(0, 50).forEach((p) => console.log("  " + p));
  process.exit(1);
}
console.log("Every maze checks out.");
