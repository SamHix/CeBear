#!/usr/bin/env node
// Checks data/games.js and js/config.js for mistakes before publishing.
// Usage: npm run check
"use strict";

const catalog = require("../js/catalog.js");
const config = require("../js/config.js");
const rawGames = require("../data/games.js");

let failed = false;

function report(label, items) {
  if (!items.length) return;
  failed = true;
  console.log(label);
  items.forEach((item) => console.log("  - " + item));
}

// Folder tabs put white text on the subject color, so check the contrast.
function luminance(hex) {
  const value = hex.replace("#", "");
  const channels = [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16) / 255);
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const configProblems = [];
const subjectIds = new Set();
config.subjects.forEach((subject) => {
  if (subjectIds.has(subject.id)) configProblems.push(`Subject id "${subject.id}" is used twice.`);
  subjectIds.add(subject.id);
  if (!/^#[0-9a-fA-F]{6}$/.test(subject.color || "")) {
    configProblems.push(`Subject "${subject.name}" needs a color like "#2459D6".`);
    return;
  }
  const contrast = 1.05 / (luminance(subject.color) + 0.05);
  if (contrast < 4.5) {
    configProblems.push(
      `Subject "${subject.name}" color ${subject.color} is too light for white text (contrast ${contrast.toFixed(2)}, needs 4.5).`
    );
  }
});
report("Problems in js/config.js:", configProblems);

const { games, problems } = catalog.normalizeGames(rawGames, config);
report("Problems in data/games.js:", problems);

if (failed) {
  process.exitCode = 1;
} else {
  console.log(`All good: ${games.length} game${games.length === 1 ? "" : "s"}, ${config.subjects.length} subjects.`);
}
