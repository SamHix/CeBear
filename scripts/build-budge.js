#!/usr/bin/env node
/*
 * Builds games/budge/puzzles.js: Budge jams made by this script, each with
 * the fewest moves that clear it.
 *
 *   node scripts/build-budge.js            writes the file
 *   node scripts/build-budge.js --dry      prints counts only
 *
 * How a jam is made: vehicles are dropped onto an empty lot at random
 * (from a fixed seed, so a rebuild gives the same file). Every position
 * those vehicles can reach by sliding is explored, then searched backwards
 * from every position where A is out, which gives each position its
 * fewest moves. The position farthest from the way out becomes the jam.
 * Jams are sorted into bands by that number, repeats are dropped, and
 * scripts/validate-budge.js checks every one again from the start.
 */
"use strict";

const fs = require("fs");
const path = require("path");
const B = require("../games/budge/budge-core.js");

const OUT = path.join(__dirname, "..", "games", "budge", "puzzles.js");
const DRY = process.argv.includes("--dry");

const BANDS = {
  easy: { min: 6, max: 10, want: 50 },
  medium: { min: 12, max: 18, want: 50 },
  hard: { min: 21, max: 34, want: 50 }
};
const TRIES = Number(process.env.BUDGE_TRIES) || 14000;
const COMPONENT_LIMIT = 60000;   // keeps hints quick in the browser
const S = B.SIZE;

const rand = B.mulberry32(B.hash("budge-build-1"));
const pick = (n) => Math.floor(rand() * n);

// A random lot: A somewhere in its row, then up to `count` more vehicles
// where they fit. Nothing else goes across in A's row, since it could
// never get out of A's way.
function randomLot(count) {
  const g = new Array(S * S).fill(".");
  const a = pick(4);
  g[B.EXIT_ROW * S + a] = g[B.EXIT_ROW * S + a + 1] = "A";
  let next = 1;
  for (let tries = 0; tries < 200 && next <= count; tries++) {
    const across = rand() < 0.5;
    const len = rand() < 0.72 ? 2 : 3;
    const line = pick(S);
    if (across && line === B.EXIT_ROW) continue;
    const pos = pick(S - len + 1);
    const cells = [];
    for (let j = 0; j < len; j++) cells.push(across ? line * S + pos + j : (pos + j) * S + line);
    if (cells.some((c) => g[c] !== ".")) continue;
    const id = String.fromCharCode(65 + next++);
    cells.forEach((c) => { g[c] = id; });
  }
  return g.join("");
}

// Every position reachable from start, or null past the limit.
function component(cars, start) {
  const seen = new Map([[B.key(start), start]]);
  const queue = [start];
  for (let h = 0; h < queue.length; h++) {
    for (const m of B.moves(cars, queue[h])) {
      const next = B.apply(queue[h], m);
      const k = B.key(next);
      if (seen.has(k)) continue;
      seen.set(k, next);
      if (seen.size > COMPONENT_LIMIT) return null;
      queue.push(next);
    }
  }
  return seen;
}

// Fewest moves out from every position, searching back from the
// positions where A is out. Moves can always be undone, so this is the
// same as searching forward.
function distances(cars, comp) {
  const dist = new Map();
  const queue = [];
  for (const [k, s] of comp) {
    if (B.solved(s)) {
      dist.set(k, 0);
      queue.push(s);
    }
  }
  for (let h = 0; h < queue.length; h++) {
    const d = dist.get(B.key(queue[h]));
    for (const m of B.moves(cars, queue[h])) {
      const next = B.apply(queue[h], m);
      const k = B.key(next);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push(next);
    }
  }
  return dist;
}

// Letters in reading order after A, so the same jam always reads the same.
function canonical(board) {
  const map = { ".": ".", A: "A" };
  let next = 1;
  let out = "";
  for (const ch of board) {
    if (!(ch in map)) map[ch] = String.fromCharCode(65 + next++);
    out += map[ch];
  }
  return out;
}

function bandOf(moves) {
  for (const name of Object.keys(BANDS)) {
    if (moves >= BANDS[name].min && moves <= BANDS[name].max) return name;
  }
  return null;
}

const found = { easy: new Map(), medium: new Map(), hard: new Map() };
const seenComponents = new Set();
let tries = 0;
const started = Date.now();

while (tries < TRIES && Object.keys(BANDS).some((b) => found[b].size < BANDS[b].want * 3)) {
  tries++;
  const count = 9 + pick(6);
  const parsed = B.parse(randomLot(count));
  if (!parsed) continue;
  const comp = component(parsed.cars, parsed.start);
  if (!comp) continue;
  const dist = distances(parsed.cars, comp);
  if (!dist.size) continue;
  let far = -1;
  let farKey = null;
  for (const [k, d] of dist) {
    if (d > far || (d === far && k < farKey)) {
      far = d;
      farKey = k;
    }
  }
  const band = bandOf(far);
  if (!band) continue;
  const board = canonical(B.toBoard(parsed.cars, comp.get(farKey)));
  if (seenComponents.has(board)) continue;
  seenComponents.add(board);
  found[band].set(board, { board, moves: far, states: comp.size, cars: parsed.cars.length });
  if (process.env.BUDGE_LOG && tries % 2000 === 0) console.log("  " + tries + " tried: " + Object.keys(BANDS).map((b) => b + " " + found[b].size).join(", "));
}

// Hard keeps its longest jams. Easy prefers roomier lots with fewer
// vehicles; medium takes a fixed shuffle, so it mixes both.
const puzzles = [];
let n = 1;
for (const band of Object.keys(BANDS)) {
  const mixed = (p) => B.hash(p.board);
  const list = [...found[band].values()].sort((a, b) => {
    if (band === "hard") return b.moves - a.moves || a.cars - b.cars || (a.board < b.board ? -1 : 1);
    if (band === "easy") return a.cars - b.cars || mixed(a) - mixed(b);
    return mixed(a) - mixed(b);
  });
  // Spread the easy and medium bands across their range instead of only
  // keeping the top of it.
  let chosen;
  if (band === "hard") chosen = list.slice(0, BANDS[band].want);
  else {
    const byMoves = {};
    list.forEach((p) => { (byMoves[p.moves] = byMoves[p.moves] || []).push(p); });
    const levels = Object.keys(byMoves).map(Number).sort((a, b) => a - b);
    chosen = [];
    for (let round = 0; chosen.length < BANDS[band].want && round < 999; round++) {
      let added = false;
      for (const lv of levels) {
        if (chosen.length >= BANDS[band].want) break;
        if (byMoves[lv][round]) {
          chosen.push(byMoves[lv][round]);
          added = true;
        }
      }
      if (!added) break;
    }
  }
  chosen.sort((a, b) => a.moves - b.moves || (a.board < b.board ? -1 : 1));
  chosen.forEach((p) => {
    puzzles.push({ id: "bg-" + String(n++).padStart(3, "0"), band, moves: p.moves, board: p.board, states: p.states });
  });
  const moves = chosen.map((p) => p.moves);
  console.log(band + ": kept " + chosen.length + " of " + found[band].size + ", moves " + Math.min(...moves) + "–" + Math.max(...moves));
}
console.log(tries + " lots tried in " + ((Date.now() - started) / 1000).toFixed(1) + " s");

if (DRY) process.exit(0);

const rows = (board) => "[" + [0, 1, 2, 3, 4, 5].map((r) => JSON.stringify(board.slice(r * S, r * S + S))).join(", ") + "]";
const body = puzzles.map((p) => "    j(" + JSON.stringify(p.id) + ", " + JSON.stringify(p.band) + ", " + p.moves + ", " + rows(p.board) + ")").join(",\n");

const file = `/*
 * Budge jams, made by scripts/build-budge.js for cebear. Each is
 * j(id, band, moves, rows): moves is the fewest slides that clear it, and
 * rows are the six rows of the lot from the top. "." is an empty space,
 * A is your car (always in the third row), and every other letter is a
 * vehicle 2 or 3 long.
 *
 * Bands: easy 6 to 10 moves, medium 12 to 18, hard 21 to 34. Run
 * \`npm run validate:budge\` after any change: it solves every jam again
 * and checks its moves.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_BUDGE = data;
})(this, function () {
  "use strict";

  function j(id, band, moves, rows) {
    return { id: id, band: band, moves: moves, board: rows.join("") };
  }

  var puzzles = [
${body}
  ];

  return { puzzles: puzzles };
});
`;
fs.writeFileSync(OUT, file);
console.log("Wrote " + puzzles.length + " jams to " + path.relative(process.cwd(), OUT));
