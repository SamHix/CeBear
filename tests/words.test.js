// Checks the generated word lists and the game registry.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const registry = require("../js/registry.js");

const root = path.join(__dirname, "..");

test("registry: unique ids, required fields, word list exists", () => {
  const ids = new Set();
  for (const g of registry.games) {
    assert.ok(/^[a-z0-9-]+$/.test(g.id), `id ${g.id}`);
    assert.ok(!ids.has(g.id), `duplicate id ${g.id}`);
    ids.add(g.id);
    for (const key of ["name", "tagline", "type", "length", "maxGuesses", "words"]) assert.ok(g[key], `${g.id}.${key}`);
    assert.ok(fs.existsSync(path.join(root, g.words)), `${g.words} exists`);
  }
  assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(registry.site.launch));
});

for (const game of registry.games) {
  test(`${game.id}: word list is valid`, () => {
    const words = require(path.join(root, game.words));
    assert.equal(words.length, game.length);
    const re = new RegExp(`^[a-z]{${game.length}}$`);
    for (const w of words.answers) assert.ok(re.test(w), `answer ${w}`);
    for (const w of words.guesses) assert.ok(re.test(w), `guess ${w}`);
    assert.equal(new Set(words.answers).size, words.answers.length, "no duplicate answers");
    const guessSet = new Set(words.guesses);
    for (const w of words.answers) assert.ok(!guessSet.has(w), `answer ${w} also listed as guess`);
    assert.ok(words.answers.length >= 365, "at least a year of puzzles");
  });

  test(`${game.id}: blocked words never appear`, () => {
    const words = require(path.join(root, game.words));
    const all = new Set([...words.answers, ...words.guesses]);
    const blocked = fs.readFileSync(path.join(root, "scripts/blocked-words.txt"), "utf8").split(/\s+/).filter((w) => w && !w.startsWith("#"));
    for (const w of blocked) assert.ok(!all.has(w), `blocked word ${w} present`);
    const notAnswers = fs.readFileSync(path.join(root, "scripts/not-answers.txt"), "utf8").split(/\s+/).filter((w) => w && !w.startsWith("#"));
    const answers = new Set(words.answers);
    for (const w of notAnswers) assert.ok(!answers.has(w), `excluded word ${w} is an answer`);
  });
}
