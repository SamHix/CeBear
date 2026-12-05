#!/usr/bin/env node
/*
 * Builds games/kindred/vectors.js, the word vectors Kindred uses to rank
 * guesses by how close they are to the secret word.
 *
 * Source: the wink-embeddings-sg-100d package (MIT), which is derived from
 * GloVe word vectors (Public Domain Dedication and License). Install it
 * first, outside the site, because it's 300 MB:
 *
 *   npm install --no-save wink-embeddings-sg-100d@1.1.0
 *   node scripts/build-kindred.js
 *
 * The vocabulary is every answer (games/kindred/answers.js), each answer's
 * 40 nearest common words, then the most frequent everyday words, up to
 * 3,000 in all. Words are common English (SCOWL sizes 10 and 20) in their
 * base form, with no function words ("the", "and") and nothing on the
 * blocked lists. Each
 * vector is scaled to unit length and stored as signed bytes, so the file
 * stays small and cosine similarity is a plain dot product.
 *
 * To use different embeddings, write a file with the same shape (see the
 * header this script writes) and keep every Kindred answer in its words.
 */
"use strict";

const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const VOCAB_SIZE = Number(process.env.KINDRED_VOCAB || 3000);
const NEIGHBORS = 40; // nearest words kept for each answer
const source = process.env.KINDRED_SOURCE || "wink-embeddings-sg-100d/wink-embeddings-sg-100d.json";

const load = (name) => require(`wordlist-english/${name}.json`);
const all = new Set(["english", "american"].flatMap((v) => [10, 20, 35, 40, 50].flatMap((lvl) => load(`${v}-words-${lvl}`))));

const readWordFile = (name) =>
  fs.readFileSync(path.join(__dirname, name), "utf8").split("\n")
    .flatMap((line) => line.replace(/#.*/, "").trim().split(/\s+/)).filter(Boolean);
const blocked = new Set([
  ...require("naughty-words/en.json").map((w) => w.toLowerCase()),
  ...readWordFile("blocked-words.txt"),
  ...readWordFile("not-answers.txt")
]);

// Words that carry grammar more than meaning. They'd crowd the top of
// every ranking, so Kindred doesn't know them.
const FUNCTION_WORDS = new Set(`
  the and for that with was his are has had have but not this who they which will their its one were been also would
  she her him them our your you can may might must shall should could did does done than then there these those
  what when where whose why how all any both each few more most other some such into onto upon from over under about
  above after before below between during since until while within without again ever very just only even still
  yet too out off per via its it's thus hence however although though because unless whether either neither nor
  here off another many much every own same says said get got gets getting let lets made make makes yes
  him himself herself itself themselves myself yourself ourselves its whom whose whoever whatever whichever
  being having doing going went gone come came etc mrs mr ms dr inc ltd corp jan feb mar apr jun jul aug sep sept oct nov dec
`.split(/\s+/).filter(Boolean));

// Kept out of Kindred altogether, so they never show up in a top-50 list.
const DARK = new Set(`
  kill killed killer killing murder murderer suicide terrorism terrorist terror bomb bombing bomber rape abuse
  shooting gunman massacre genocide assassination execution hostage torture corpse dead death die dying drug drugs
  cocaine heroin overdose sex sexual sexy porn nude naked prostitute slavery slave nazi racist racism war weapon
  gun guns rifle pistol violence violent riot stab hanged hanging grave funeral cancer disease virus
`.split(/\s+/).filter(Boolean));

function normal(v) {
  const len = Math.hypot(...v.slice(0, emb.dimensions));
  return v.slice(0, emb.dimensions).map((x) => x / len);
}

function dot(a, b) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
}

function inflected(w) {
  const has = (x) => x.length >= 3 && all.has(x);
  if (w.endsWith("ies") && has(w.slice(0, -3) + "y")) return true;
  if (w.endsWith("es") && has(w.slice(0, -2))) return true;
  if (w.endsWith("s") && !w.endsWith("ss") && !w.endsWith("us") && !w.endsWith("is") && has(w.slice(0, -1))) return true;
  if (w.endsWith("ied") && has(w.slice(0, -3) + "y")) return true;
  if (w.endsWith("ed") && (has(w.slice(0, -1)) || has(w.slice(0, -2)))) return true;
  if (w.endsWith("ed") && w.length >= 5 && w[w.length - 3] === w[w.length - 4] && has(w.slice(0, -3))) return true;
  if (w.endsWith("ing") && (has(w.slice(0, -3)) || has(w.slice(0, -3) + "e"))) return true;
  if (w.endsWith("ing") && w.length >= 6 && w[w.length - 4] === w[w.length - 5] && has(w.slice(0, -4))) return true;
  // Comparatives and superlatives, only when both forms exist (larger and
  // largest), so "teacher" and "forest" stay.
  if (w.endsWith("est") && all.has(w.slice(0, -3) + "er")) return true;
  if (w.endsWith("er") && all.has(w.slice(0, -2) + "est")) return true;
  return false;
}

const answersFile = path.join(root, "games/kindred/answers.js");
const answers = fs.existsSync(answersFile) ? require(answersFile) : [];
const emb = require(source);

// Everyday words first (SCOWL size 10), then more common words (size 20),
// each in order of how often they appear in the embeddings' source text.
const level = (lvl) => new Set(["english", "american"].flatMap((v) => load(`${v}-words-${lvl}`)));
const tiers = [level(10), level(20)];
const usable = (w) => /^[a-z]{3,12}$/.test(w) && !blocked.has(w) && !DARK.has(w) && !FUNCTION_WORDS.has(w) && !inflected(w) && !!emb.vectors[w];

const vocab = [];
const seen = new Set();
const add = (w) => { if (!seen.has(w)) { seen.add(w); vocab.push(w); } };
for (const a of answers) {
  if (!emb.vectors[a]) throw new Error(`Answer "${a}" has no vector`);
  add(a);
}
// Each answer's nearest everyday words, so the guesses people try near it
// are known.
const pool = [...new Set([...tiers[0], ...tiers[1]])].filter(usable);
const poolVecs = pool.map((w) => normal(emb.vectors[w]));
for (const a of answers) {
  const av = normal(emb.vectors[a]);
  pool
    .map((w, i) => [w, dot(av, poolVecs[i])])
    .sort((x, y) => y[1] - x[1])
    .slice(0, NEIGHBORS)
    .forEach(([w]) => add(w));
}
for (const tier of tiers) {
  for (const w of emb.words) {
    if (vocab.length >= VOCAB_SIZE) break;
    if (tier.has(w) && usable(w)) add(w);
  }
}
vocab.sort();

const dims = emb.dimensions;
const unit = vocab.map((w) => {
  const v = emb.vectors[w].slice(0, dims);
  const len = Math.hypot(...v);
  return v.map((x) => x / len);
});
let peak = 0;
unit.forEach((v) => v.forEach((x) => { peak = Math.max(peak, Math.abs(x)); }));
const scale = 127 / peak;
const bytes = Buffer.alloc(vocab.length * dims);
unit.forEach((v, i) => v.forEach((x, d) => bytes.writeInt8(Math.round(x * scale), i * dims + d)));

const out = `/* Generated by scripts/build-kindred.js. Don't edit by hand.
   Word vectors for Kindred, from wink-embeddings-sg-100d (MIT), derived from
   GloVe (Public Domain Dedication and License). See credits.html.

   Shape, if you want to swap in other embeddings:
     words  space-separated words, sorted
     dims   numbers per word
     data   base64 of signed bytes: word 0's numbers, then word 1's, ...
            each vector scaled to unit length, then multiplied by \`scale\` */
(function (root) {
  var vectors = {
    dims: ${dims},
    scale: ${scale.toFixed(4)},
    words: "${vocab.join(" ")}",
    data: "${bytes.toString("base64")}"
  };
  if (typeof module === "object" && module.exports) module.exports = vectors;
  else root.CB_KINDRED_VECTORS = vectors;
})(typeof self !== "undefined" ? self : this);
`;
fs.writeFileSync(path.join(root, "games/kindred/vectors.js"), out);
console.log(`games/kindred/vectors.js: ${vocab.length} words, ${dims} dimensions, ${(out.length / 1024).toFixed(0)} KB`);
