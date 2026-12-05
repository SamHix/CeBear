/*
 * Ballpark settings: scoring, tiers, run lengths, clocks, and the modes.
 * Change the numbers here; ballpark-core.js and ballpark-modes.js read
 * them, and the tests check them.
 *
 * ---------------------------------------------------------------------
 * Scoring (points for one question)
 *
 *   e     = | log10(guess / answer) |      how many powers of ten off
 *   P(e)  = round( 100 × (1 − e / Z)² )    and 0 once e reaches Z
 *
 *   Within about 1 percent (e < EXACT) scores the full 100; anything
 *   else scores at most 99. Z is the mode's: the error that scores 0.
 *     Easy    Z 1.6  (about 40 times off scores 0): 2× off scores 66
 *     Medium  Z 1.3  (about 20 times off), the original game: 2× scores 59
 *     Hard    Z 1.0  (10 times off): 2× scores 49
 *     Expert  Z 0.7  (5 times off): 2× scores 32
 *   Twice too big and half the answer are exactly as wrong.
 * ---------------------------------------------------------------------
 */
(function (root) {
  "use strict";

  var config = {
    POINTS: 100,               // the most one question can score
    ROUNDS: 5,                 // questions in a Daily run (Sprint sets its own)
    EXACT: 0.004,              // log10 error that still scores 100: about 1 percent
    LIMIT: 1e21,               // typed numbers must be under a sextillion
    SCORE_Z: 1.3,              // the default curve (Medium); modes may set their own
    DAILY_GAP: 30,             // days before a mode's Daily repeats a question, where its pool allows
    RUN_LENGTHS: [5, 10, 0],   // Unlimited: 0 means Endless
    ENDLESS_STRIKES: 3,        // Endless ends after this many Way off answers
    HISTORY: 20,               // Unlimited runs kept in stats

    // Grade tiers by how many times off (the ratio, never below 1). The
    // same in every mode and in the share text. An answer left blank when
    // a clock ran out counts in the last tier.
    TIERS: [
      { upTo: 1.1, name: "Spot on", emoji: "🎯" },
      { upTo: 1.5, name: "Close", emoji: "🟢" },
      { upTo: 3, name: "In the ballpark", emoji: "🟡" },
      { upTo: 10, name: "Off", emoji: "🟠" },
      { upTo: Infinity, name: "Way off", emoji: "⚪" }
    ],
    BLANK_EMOJI: "⬜",

    // Daily totals in the stats chart, as a percentage of the most a run
    // can score. Before modes, Ballpark charted totals out of 500 in
    // hundreds (0-99 up to 400-500); those are exactly these bands.
    PERCENT_LIMITS: [20, 40, 60, 80],
    PERCENT_LABELS: ["Under 20%", "20–39%", "40–59%", "60–79%", "80% or more"],

    // Easy's hint: the answer lies between two round numbers HINT_SPAN
    // powers of ten apart (100 times), at a seeded spot that is never in
    // the middle: between HINT_EDGE and HINT_MID from either end.
    HINT_SPAN: 2,
    HINT_EDGE: 0.18,
    HINT_MID: 0.4,

    CATEGORIES: [
      { id: "science", name: "Science" },
      { id: "history", name: "History" },
      { id: "geography", name: "Geography" },
      { id: "food", name: "Food" },
      { id: "sport", name: "Sport and games" },
      { id: "space", name: "Space" },
      { id: "money", name: "Money" }
    ],

    /*
     * The modes, in the order the mode screen shows them. Each has:
     *   id, name, blurb   shown on its card
     *   level             Easy, Medium, Hard, or Expert (the card's meter)
     *   icon              a key of the icon set in ballpark.js
     *   accent            the card's color (dark icons sit on it)
     *   pool              { diff: [difficulties], cat: category id }
     *   Z                 the scoring curve (missing: SCORE_Z)
     *   hint              Easy's range bar
     *   timed             seconds per question (0: no clock)
     *   clock             seconds for the whole run (Sprint)
     *   rounds            questions in a run, Daily and Unlimited (Sprint)
     */
    MODES: [
      {
        id: "easy", name: "Easy", level: "Easy", icon: "easy", accent: "#A7E3B5",
        blurb: "Friendly questions, a gentle curve, and a range to aim inside.",
        pool: { diff: [1] }, Z: 1.6, hint: true
      },
      {
        id: "medium", name: "Medium", level: "Medium", icon: "medium", accent: "#8FD5F0",
        blurb: "The classic game: everyday and surprising numbers.",
        pool: { diff: [1, 2] }, Z: 1.3
      },
      {
        id: "hard", name: "Hard", level: "Hard", icon: "hard", accent: "#F7B58C",
        blurb: "Numbers few people know, scored on a tighter curve.",
        pool: { diff: [3] }, Z: 1.0
      },
      {
        id: "expert", name: "Expert", level: "Expert", icon: "expert", accent: "#C9B5F5",
        blurb: "Twenty seconds a question and the strictest curve.",
        pool: { diff: [2, 3] }, Z: 0.7, timed: 20
      },
      {
        id: "sprint", name: "Sprint", level: "Hard", icon: "sprint", accent: "#F2A3A3",
        blurb: "Ten questions, one three-minute clock. Keep moving.",
        pool: { diff: [1, 2] }, Z: 1.3, clock: 180, rounds: 10
      },
      {
        id: "science", name: "Lab Notes", level: "Medium", icon: "science", accent: "#9EE0C9",
        blurb: "Bodies, animals, elements, and the numbers behind them.",
        pool: { cat: "science" }, Z: 1.3
      },
      {
        id: "history", name: "Times Past", level: "Medium", icon: "history", accent: "#E8CB8C",
        blurb: "Reigns, voyages, wars, and how long things took.",
        pool: { cat: "history" }, Z: 1.3
      },
      {
        id: "geography", name: "Map Room", level: "Medium", icon: "geography", accent: "#A9C8F5",
        blurb: "Mountains, lakes, borders, and distances.",
        pool: { cat: "geography" }, Z: 1.3
      },
      {
        id: "food", name: "Kitchen", level: "Medium", icon: "food", accent: "#F5B8C8",
        blurb: "Cups, calories, and what goes into what you eat.",
        pool: { cat: "food" }, Z: 1.3
      },
      {
        id: "sport", name: "Scoreboard", level: "Medium", icon: "sport", accent: "#C5E38C",
        blurb: "Fields, balls, rules, and the games on the table.",
        pool: { cat: "sport" }, Z: 1.3
      },
      {
        id: "space", name: "Far Out", level: "Medium", icon: "space", accent: "#B9B0F2",
        blurb: "Planets, moons, missions, and the speed of light.",
        pool: { cat: "space" }, Z: 1.3
      },
      {
        id: "money", name: "Pocket Change", level: "Medium", icon: "money", accent: "#EED38A",
        blurb: "Coins, notes, gold, and how interest adds up.",
        pool: { cat: "money" }, Z: 1.3
      }
    ]
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.BALLPARK_CONFIG = config;
})(typeof self !== "undefined" ? self : this);
