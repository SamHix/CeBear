#!/usr/bin/env node
/*
 * Checks Twine's boards: builds the daily board for each of the next N
 * days (two years by default) and N practice boards, and confirms each
 * one has at least the minimum number of common words and a long word.
 * Prints a summary and exits with an error if any board falls short.
 *
 * Run with: node scripts/validate-twine.js [days]
 */
"use strict";

const T = require("../games/twine/twine-core.js");
const dict = T.buildDict(require("../data/dict-common.js"), require("../data/dict-extra.js"));

const days = Math.max(1, Number(process.argv[2]) || 730);

function check(label, seeds) {
  const counts = [];
  const longest = [];
  const attempts = [];
  const bad = [];
  const start = Date.now();
  seeds.forEach((seed) => {
    const b = T.makeBoard(seed, dict);
    counts.push(b.words.common.length);
    longest.push(b.words.common.length ? b.words.common[0].length : 0);
    attempts.push(b.attempt + 1);
    if (!T.good(b)) bad.push(seed + " (" + b.words.common.length + " words)");
  });
  const ms = Date.now() - start;
  const sorted = (a) => a.slice().sort((x, y) => x - y);
  const stat = (a) => {
    const s = sorted(a);
    return "min " + s[0] + ", median " + s[s.length >> 1] + ", max " + s[s.length - 1];
  };
  console.log(label + ": " + seeds.length + " boards");
  console.log("  common words per board  " + stat(counts) + " (needs " + T.MIN_WORDS + ")");
  console.log("  longest word, letters   " + stat(longest) + " (needs " + T.MIN_LONGEST + ")");
  console.log("  tries to find a board   " + stat(attempts));
  console.log("  time per board          " + (ms / seeds.length).toFixed(1) + " ms");
  console.log("  boards below the bar    " + (bad.length ? bad.join(", ") : "none"));
  return bad.length;
}

console.log("Word list: " + dict.words.length + " words (" + Object.keys(dict.common).length + " common)\n");
let failures = check("Daily", Array.from({ length: days }, (_, d) => T.dailySeed(d)));
console.log("");
failures += check("Practice", Array.from({ length: days }, (_, k) => "p:" + k.toString(36)));
console.log(failures ? "\n" + failures + " boards fail." : "\nEvery board passes.");
process.exit(failures ? 1 : 0);
