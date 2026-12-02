// Unit tests for js/catalog.js. Fixtures use placeholder names and the
// reserved .test domain; they are not part of the site's content.
const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../js/catalog.js");

const config = {
  subjects: [
    { id: "alpha", name: "Alpha subject" },
    { id: "beta", name: "Beta subject" }
  ],
  gradeBands: [{ id: "K-2" }, { id: "3-5" }, { id: "6-8" }]
};

test("safeUrl accepts http(s) and rejects other schemes", () => {
  assert.equal(catalog.safeUrl("https://a.test/x"), "https://a.test/x");
  assert.equal(catalog.safeUrl(" https://a.test "), "https://a.test/");
  assert.equal(catalog.safeUrl("javascript:alert(1)"), null);
  assert.equal(catalog.safeUrl("data:text/html,hi"), null);
  assert.equal(catalog.safeUrl("not a url"), null);
  assert.equal(catalog.safeUrl(""), null);
  assert.equal(catalog.safeUrl(undefined), null);
});

test("domainOf strips www", () => {
  assert.equal(catalog.domainOf("https://www.a.test/path"), "a.test");
  assert.equal(catalog.domainOf("https://play.b.test"), "play.b.test");
  assert.equal(catalog.domainOf("ftp://a.test"), "");
});

test("slugify makes stable ids", () => {
  assert.equal(catalog.slugify("  Game A & B!  "), "game-a-and-b");
  assert.equal(catalog.slugify("Éclair"), "eclair");
});

test("normalizeGames keeps valid entries and fills defaults", () => {
  const { games, problems } = catalog.normalizeGames(
    [{ title: "Game A", url: "https://www.a.test/play", subject: "alpha", grades: ["3-5", "K-2", "3-5"] }],
    config
  );
  assert.deepEqual(problems, []);
  assert.equal(games.length, 1);
  const g = games[0];
  assert.equal(g.id, "game-a");
  assert.equal(g.domain, "a.test");
  assert.equal(g.source, "a.test");
  assert.deepEqual(g.grades, ["K-2", "3-5"]);
  assert.equal(g.embed, false);
  assert.equal(g.image, null);
  assert.equal(g.added, null);
});

test("normalizeGames skips unusable entries and reports why", () => {
  const { games, problems } = catalog.normalizeGames(
    [
      { url: "https://a.test" },
      { title: "No link", subject: "alpha" },
      { title: "Bad link", url: "javascript:alert(1)", subject: "alpha" },
      { title: "Game A", url: "https://a.test", subject: "alpha" },
      { title: "Game A", url: "https://b.test", subject: "alpha" },
      null
    ],
    config
  );
  assert.equal(games.length, 1);
  assert.equal(problems.length, 5);
  assert.match(problems.join("\n"), /no title/);
  assert.match(problems.join("\n"), /same id/);
});

test("normalizeGames flags unknown subjects, grades, images, and dates", () => {
  const { games, problems } = catalog.normalizeGames(
    [{
      title: "Game A",
      url: "https://a.test",
      subject: "gamma",
      grades: ["12-13"],
      image: "javascript:x",
      added: "yesterday",
      embed: "yes"
    }],
    config
  );
  assert.equal(games.length, 1);
  assert.equal(games[0].subject, "");
  assert.deepEqual(games[0].grades, []);
  assert.equal(games[0].image, null);
  assert.equal(games[0].embed, false);
  const text = problems.join("\n");
  assert.match(text, /unknown subject/);
  assert.match(text, /unknown grade band/);
  assert.match(text, /image link/);
  assert.match(text, /YYYY-MM-DD/);
});

test("normalizeGames handles a non-array", () => {
  const { games, problems } = catalog.normalizeGames(undefined, config);
  assert.deepEqual(games, []);
  assert.equal(problems.length, 1);
});

function fixtures() {
  return catalog.normalizeGames(
    [
      { title: "Game B", url: "https://b.test", subject: "beta", grades: ["6-8"], skills: ["keyword-one"], added: "2026-01-02" },
      { title: "Game A", url: "https://a.test", subject: "alpha", grades: ["K-2", "3-5"], description: "Phrase two here", added: "2026-03-04" },
      { title: "Game C", url: "https://c.test", subject: "alpha", grades: ["3-5"] }
    ],
    config
  ).games;
}

test("filterGames by subject, grade, and saved", () => {
  const games = fixtures();
  const ids = (list) => list.map((g) => g.id).sort();
  assert.deepEqual(ids(catalog.filterGames(games, { subject: "alpha" }, config)), ["game-a", "game-c"]);
  assert.deepEqual(ids(catalog.filterGames(games, { grade: "3-5" }, config)), ["game-a", "game-c"]);
  assert.deepEqual(ids(catalog.filterGames(games, { subject: "alpha", grade: "K-2" }, config)), ["game-a"]);
  assert.deepEqual(ids(catalog.filterGames(games, { savedOnly: true, savedIds: ["game-c"] }, config)), ["game-c"]);
  assert.deepEqual(ids(catalog.filterGames(games, { savedOnly: true }, config)), []);
  assert.equal(catalog.filterGames(games, {}, config).length, 3);
});

test("search matches title, description, skills, source, and subject name", () => {
  const games = fixtures();
  const find = (q) => catalog.filterGames(games, { query: q }, config).map((g) => g.id).sort();
  assert.deepEqual(find("game b"), ["game-b"]);
  assert.deepEqual(find("PHRASE two"), ["game-a"]);
  assert.deepEqual(find("keyword"), ["game-b"]);
  assert.deepEqual(find("c.test"), ["game-c"]);
  assert.deepEqual(find("beta subject"), ["game-b"]);
  assert.deepEqual(find("   "), ["game-a", "game-b", "game-c"]);
  assert.deepEqual(find("nothing-matches-this"), []);
  assert.deepEqual(find("phr"), ["game-a"], "matches the start of a word");
  assert.deepEqual(find("hrase"), [], "does not match the middle of a word");
  assert.deepEqual(find("one"), ["game-b"], "matches after a hyphen");
});

test("sortGames by title and by newest", () => {
  const games = fixtures();
  assert.deepEqual(catalog.sortGames(games, "az").map((g) => g.id), ["game-a", "game-b", "game-c"]);
  assert.deepEqual(catalog.sortGames(games, "newest").map((g) => g.id), ["game-a", "game-b", "game-c"]);
  assert.equal(games[0].id, "game-b", "sorting must not change the input order");
});

test("countBySubject", () => {
  assert.deepEqual(catalog.countBySubject(fixtures()), { alpha: 2, beta: 1 });
});
