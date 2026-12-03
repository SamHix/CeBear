#!/usr/bin/env node
/*
 * Checks every Slipkey level in games/slipkey/levels.js: that it reads as
 * a legal room, that a fresh breadth-first search finds the par the file
 * gives, that following the solver's slides really clears it, that it sits
 * in its band's par range, and that no level appears twice. Then checks
 * two years of daily rounds and a run of practice seeds.
 *
 *   npm run validate:slipkey
 */
"use strict";

const S = require("../games/slipkey/slipkey-core.js");
const data = require("../games/slipkey/levels.js");

const problems = [];
const ids = new Set();
const rooms = new Set();
const byBand = { easy: [], medium: [], hard: [] };
const started = Date.now();

data.levels.forEach((l) => {
  const where = l.id || "(no id)";
  if (!/^sk-\d{3}$/.test(l.id)) problems.push(where + ": id should look like sk-001");
  if (ids.has(l.id)) problems.push(where + ": id used twice");
  ids.add(l.id);
  const key = Array.isArray(l.rows) ? l.rows.join("/") : "";
  if (rooms.has(key)) problems.push(where + ": the same room appears twice");
  rooms.add(key);
  const level = S.parse(l.rows);
  if (!level) {
    problems.push(where + ": the room doesn't read (walled edge, one S, one E in the wall, keys 1 up with none missing)");
    return;
  }
  const res = S.solve(level);
  if (!res) {
    problems.push(where + ": no way out");
    return;
  }
  if (res.moves !== l.par) problems.push(where + ": file says par " + l.par + ", the solver finds " + res.moves);
  const spec = S.SPECS[l.band];
  if (!spec) problems.push(where + ": unknown band " + l.band);
  else if (res.moves < spec.min || res.moves > spec.max) problems.push(where + ": par " + res.moves + " is outside the " + l.band + " band");
  const end = S.replay(level, res.path);
  if (!end.out || end.moves !== res.moves || end.got !== level.keys.length) problems.push(where + ": the solver's slides don't clear it");
  if (byBand[l.band]) byBand[l.band].push({ par: res.moves, keys: level.keys.length, size: level.w - 2 });
});

const bank = S.loadBank(data);
if (bank.all.length !== data.levels.length) problems.push("The game loads " + bank.all.length + " of " + data.levels.length + " levels");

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

// Practice levels are made in the browser; check a run of seeds the same way.
let practiceChecked = 0;
const practicePars = { easy: [], medium: [], hard: [] };
for (let k = 0; k < 200; k++) {
  S.practiceLevels("check" + k).forEach((level) => {
    practiceChecked++;
    const res = S.solve(level);
    const spec = S.SPECS[level.band];
    if (!res || res.moves !== level.par) problems.push("Practice " + level.id + ": par doesn't match the solver");
    else if (res.moves < spec.min || res.moves > spec.max) problems.push("Practice " + level.id + ": par " + res.moves + " is outside its band");
    else practicePars[level.band].push(res.moves);
  });
}

const med = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
console.log("Slipkey levels: " + data.levels.length);
for (const band of Object.keys(byBand)) {
  const list = byBand[band];
  if (!list.length) {
    problems.push("No " + band + " levels");
    continue;
  }
  const pars = list.map((l) => l.par);
  const keys = list.map((l) => l.keys);
  console.log("  " + band.padEnd(7) + list.length + " levels, " + list[0].size + " by " + list[0].size + ", par " + Math.min(...pars) + "/" + med(pars) + "/" + Math.max(...pars) +
    " (min/median/max), keys " + Math.min(...keys) + "–" + Math.max(...keys));
}
console.log("  730 daily rounds checked");
console.log("  " + practiceChecked + " practice levels checked, par " + Object.keys(practicePars).map((b) => b + " " + Math.min(...practicePars[b]) + "–" + Math.max(...practicePars[b])).join(", "));
console.log("  " + ((Date.now() - started) / 1000).toFixed(1) + " s");

if (problems.length) {
  console.log("\n" + problems.length + " problem" + (problems.length === 1 ? "" : "s") + ":");
  problems.slice(0, 50).forEach((p) => console.log("  " + p));
  process.exit(1);
}
console.log("Every level checks out.");
