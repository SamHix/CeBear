#!/usr/bin/env node
/*
 * Checks every Budge jam in games/budge/puzzles.js: that it reads as a
 * legal lot, that a fresh breadth-first search finds the same fewest
 * moves the file gives, that it sits in the right band, and that no jam
 * appears twice. Then checks two years of daily rounds.
 *
 *   npm run validate:budge
 */
"use strict";

const B = require("../games/budge/budge-core.js");
const data = require("../games/budge/puzzles.js");

const RANGES = { easy: [6, 10], medium: [12, 18], hard: [21, 34] };
const problems = [];
const ids = new Set();
const boards = new Set();
const byBand = { easy: [], medium: [], hard: [] };
let maxStates = 0;
const started = Date.now();

data.puzzles.forEach((p) => {
  const where = p.id || "(no id)";
  if (!/^bg-\d{3}$/.test(p.id)) problems.push(where + ": id should look like bg-001");
  if (ids.has(p.id)) problems.push(where + ": id used twice");
  ids.add(p.id);
  if (boards.has(p.board)) problems.push(where + ": the same jam appears twice");
  boards.add(p.board);
  const parsed = B.parse(p.board);
  if (!parsed) {
    problems.push(where + ": the lot doesn't read (36 squares, A across in the third row, vehicles 2 or 3 long)");
    return;
  }
  if (B.solved(parsed.start)) problems.push(where + ": A starts at the way out");
  const res = B.solve(parsed.cars, parsed.start);
  if (!res) {
    problems.push(where + ": no way out");
    return;
  }
  maxStates = Math.max(maxStates, res.states);
  if (res.moves !== p.moves) problems.push(where + ": file says " + p.moves + " moves, the solver finds " + res.moves);
  const range = RANGES[p.band];
  if (!range) problems.push(where + ": unknown band " + p.band);
  else if (res.moves < range[0] || res.moves > range[1]) problems.push(where + ": " + res.moves + " moves is outside the " + p.band + " band");
  // Replaying the solver's moves must clear the jam.
  let state = parsed.start;
  for (const m of res.path) {
    if (!B.legal(parsed.cars, state, m)) {
      problems.push(where + ": the solver's path has an illegal move");
      break;
    }
    state = B.apply(state, m);
  }
  if (!B.solved(state)) problems.push(where + ": the solver's path doesn't clear the jam");
  if (byBand[p.band]) byBand[p.band].push({ id: p.id, moves: res.moves, cars: parsed.cars.length, states: res.states });
});

const bank = B.loadBank(data);
if (bank.all.length !== data.puzzles.length) problems.push("The game loads " + bank.all.length + " of " + data.puzzles.length + " jams");

// Two years of daily rounds: three jams, one from each band, every day,
// with no jam back before its band runs out.
const lastSeen = {};
for (let day = 0; day < 730; day++) {
  const set = B.dailyIds(bank, day);
  set.forEach((id, i) => {
    const p = bank.byId[id];
    if (!p || p.band !== B.BANDS[i]) problems.push("Day " + day + ": slot " + (i + 1) + " is wrong");
    const gap = lastSeen[id] === undefined ? Infinity : day - lastSeen[id];
    if (p && gap < bank.bands[p.band].length && Math.floor(day / bank.bands[p.band].length) === Math.floor(lastSeen[id] / bank.bands[p.band].length)) {
      problems.push("Day " + day + ": " + id + " repeats within a cycle");
    }
    lastSeen[id] = day;
  });
}

const med = (list) => {
  const s = list.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};
console.log("Budge jams: " + data.puzzles.length);
for (const band of Object.keys(byBand)) {
  const list = byBand[band];
  if (!list.length) {
    problems.push("No " + band + " jams");
    continue;
  }
  const moves = list.map((p) => p.moves);
  const cars = list.map((p) => p.cars);
  console.log(
    "  " + band.padEnd(7) + list.length + " jams, fewest moves " + Math.min(...moves) + "/" + med(moves) + "/" + Math.max(...moves) +
    " (min/median/max), vehicles " + Math.min(...cars) + "–" + Math.max(...cars)
  );
}
console.log("  largest search: " + maxStates + " positions");
console.log("  730 daily rounds checked");
console.log("  " + ((Date.now() - started) / 1000).toFixed(1) + " s");

if (problems.length) {
  console.log("\n" + problems.length + " problem" + (problems.length === 1 ? "" : "s") + ":");
  problems.forEach((p) => console.log("  " + p));
  process.exit(1);
}
console.log("Every jam checks out.");
