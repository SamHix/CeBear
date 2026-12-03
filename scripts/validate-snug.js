#!/usr/bin/env node
/*
 * Checks Snug's pieces and deals (games/snug/snug-core.js): that every
 * piece is one connected shape that fits the board and appears once, that
 * the first tray of two years of daily games and of many practice seeds
 * goes down whole on the empty board, that deals repeat exactly for a
 * seed, and that saved games replay to the same score. Then plays a
 * simple greedy player through daily games to show how long games run
 * and that they end.
 *
 *   npm run validate:snug
 */
"use strict";

const S = require("../games/snug/snug-core.js");

const problems = [];
const started = Date.now();

// ---------- Pieces ----------

const shapes = new Set();
S.PIECES.forEach((p) => {
  const key = p.rows.join("/");
  if (shapes.has(key)) problems.push(p.id + ": the same shape appears twice");
  shapes.add(key);
  if (!p.rows.every((r) => r.length === p.w && /^[#.]+$/.test(r))) problems.push(p.id + ": ragged rows");
  if (p.w > S.SIZE || p.h > S.SIZE || p.size < 1) problems.push(p.id + ": doesn't fit the board");
  if (!p.rows[0].includes("#") || !p.rows[p.h - 1].includes("#") || !p.rows.some((r) => r[0] === "#") || !p.rows.some((r) => r[p.w - 1] === "#")) problems.push(p.id + ": has an empty edge");
  // Connected: flood from the first square.
  const inShape = new Set(p.cells.map((c) => c.join()));
  const seen = new Set([p.cells[0].join()]);
  const stack = [p.cells[0]];
  while (stack.length) {
    const [x, y] = stack.pop();
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([dx, dy]) => {
      const k = (x + dx) + "," + (y + dy);
      if (inShape.has(k) && !seen.has(k)) {
        seen.add(k);
        stack.push([x + dx, y + dy]);
      }
    });
  }
  if (seen.size !== p.size) problems.push(p.id + ": not one connected shape");
});
const tiers = { small: 0, medium: 0, large: 0 };
S.PIECES.forEach((p) => { tiers[p.tier]++; });

// ---------- Deals ----------

const empty = S.emptyBoard();
let firstChecked = 0;
const checkFirst = (seed, where) => {
  firstChecked++;
  const t = S.tray(seed, 0);
  if (t.length !== 3 || !t.every((i) => S.PIECES[i])) problems.push(where + ": the first tray isn't three pieces");
  else if (!S.trayFits(empty, t)) problems.push(where + ": the first tray can't all go down");
  if (S.tray(seed, 0).join() !== t.join() || S.tray(seed, 7).join() !== S.tray(seed, 7).join()) problems.push(where + ": the deal changes between runs");
};
for (let day = 0; day < 730; day++) checkFirst(S.dailySeed(day), "Day " + day);
for (let k = 0; k < 2000; k++) checkFirst("p" + k.toString(36), "Practice seed " + k);
const sameAcrossDays = new Set();
for (let day = 0; day < 60; day++) sameAcrossDays.add(S.tray(S.dailySeed(day), 0).join());
if (sameAcrossDays.size < 50) problems.push("Daily first trays repeat too often: " + sameAcrossDays.size + " different in 60 days");

// ---------- A greedy player ----------

function rough(b) {
  let pen = 0;
  for (let i = 0; i < 81; i++) {
    if (b[i]) continue;
    const x = i % 9;
    const y = Math.floor(i / 9);
    let n = 0;
    if (x === 0 || b[i - 1]) n++;
    if (x === 8 || b[i + 1]) n++;
    if (y === 0 || b[i - 9]) n++;
    if (y === 8 || b[i + 9]) n++;
    pen += n >= 3 ? 3 : n === 2 ? 0.5 : 0;
  }
  return pen;
}

function greedyMove(g) {
  let best = null;
  for (const s of S.openSlots(g)) {
    const piece = S.PIECES[g.tray[s]];
    for (const [x, y] of S.spots(g.board, piece)) {
      const r = S.place(g.board, piece, x, y);
      const v = r.units.length * 40 - rough(r.board) - r.board.filter(Boolean).length * 0.3;
      if (!best || v > best.v) best = { v, s, x, y };
    }
  }
  return best;
}

const GAMES = 120;
const scores = [];
const moves = [];
for (let day = 0; day < GAMES; day++) {
  const g = S.newGame(S.dailySeed(day));
  while (!g.over && g.moves < S.MAX_MOVES) {
    const m = greedyMove(g);
    if (!m) {
      problems.push("Day " + day + ": the game says it isn't over, but nothing fits");
      break;
    }
    if (!S.play(g, m.s, m.x, m.y)) problems.push("Day " + day + ": a move that fits was refused");
  }
  if (!g.over) problems.push("Day " + day + ": the greedy player never ran out of room");
  const back = S.replay(g.seed, g.history);
  if (back.score !== g.score || back.moves !== g.moves || back.board.join("") !== g.board.join("") || back.over !== g.over) problems.push("Day " + day + ": the saved moves don't replay to the same game");
  scores.push(g.score);
  moves.push(g.moves);
}

const q = (list, f) => list.slice().sort((a, b) => a - b)[Math.floor(f * (list.length - 1))];
console.log("Snug pieces: " + S.PIECES.length + " (" + tiers.small + " small, " + tiers.medium + " medium, " + tiers.large + " large), sizes " +
  Math.min(...S.PIECES.map((p) => p.size)) + "–" + Math.max(...S.PIECES.map((p) => p.size)) + " squares");
console.log("  " + firstChecked + " first trays checked (730 daily, 2000 practice): all go down whole on the empty board");
console.log("  " + sameAcrossDays.size + " different first trays in the first 60 days");
console.log("  A greedy player over " + GAMES + " daily games: score " + q(scores, 0.1) + "/" + q(scores, 0.5) + "/" + q(scores, 0.9) +
  " (10th/50th/90th percentile), best " + Math.max(...scores) + "; pieces placed " + q(moves, 0.5) + " median, " + Math.max(...moves) + " most; every game ended");
console.log("  Score bands for stats: " + ["under " + S.LIMITS[0]].concat(S.LIMITS.slice(1).map((l, i) => S.LIMITS[i] + "–" + (l - 1)), [S.LIMITS[S.LIMITS.length - 1] + " and up"]).join(", "));
console.log("  " + ((Date.now() - started) / 1000).toFixed(1) + " s");

if (problems.length) {
  console.log("\n" + problems.length + " problem" + (problems.length === 1 ? "" : "s") + ":");
  problems.slice(0, 50).forEach((p) => console.log("  " + p));
  process.exit(1);
}
console.log("Everything checks out.");
