/*
 * Stature settings: scoring, tiers, rounds, the scale control, the
 * camera, and the modes. Change the numbers here; stature-core.js and
 * stature-scene.js read them, and the tests check them.
 *
 * ---------------------------------------------------------------------
 * Scoring (points for one round, before the round's weight)
 *
 *   e      = | log10(guess / true) |        how many powers of ten off
 *   P(e)   = round( MAX × (1 − min(1, e / Z)^p)^q )
 *
 *   MAX    1,000 points.
 *   Z      the error that scores 0, in powers of ten. log10(30) means a
 *          guess 30 times too big or too small scores nothing.
 *   p, q   the shape. With p = 1.5 the curve is flat at e = 0, so close
 *          guesses are treated generously; q = 2 eases it into 0 at Z.
 *
 *   Medium (Z = log10 30, p 1.5, q 2):
 *     exact 1000, 10% off 991, 15% off 983, 2× 824, 3× 666,
 *     10× 196, 20× 30, 30× or more 0.
 *   Being 2× too big and 2× too small are exactly as wrong (|log| is
 *   symmetric).
 *
 * Daily rounds are worth more as the run goes on: each round's points
 * are multiplied by DAILY_WEIGHTS (×1 … ×2), so a perfect Daily run is
 * 7,500. Unlimited rounds are all ×1.
 * ---------------------------------------------------------------------
 */
(function (root) {
  "use strict";

  var LOG = function (x) { return Math.log(x) / Math.LN10; };

  var config = {
    HUMAN_HEIGHT: 1.7,          // meters: the reference person, the ruler
    MAX: 1000,                  // points per round, before weights
    ROUNDS: 5,                  // rounds in a Daily run
    DAILY_GAP: 30,              // days before a mode's Daily repeats an object, where its pool allows
    DAILY_WEIGHTS: [1, 1.25, 1.5, 1.75, 2],
    RUN_LENGTHS: [5, 10, 0],    // Unlimited: 0 means Endless
    ENDLESS_STRIKES: 3,         // Endless ends after this many Way off rounds
    HISTORY: 20,                // Unlimited runs kept in stats

    // The default curve (Medium). Modes may set their own Z, p, q.
    SCORE: { Z: LOG(30), p: 1.5, q: 2 },

    // Grade tiers by how many times off (the ratio, never below 1). The
    // same in every mode and in the share text.
    TIERS: [
      { upTo: 1.15, name: "Spot on", emoji: "🎯" },
      { upTo: 1.5, name: "Close", emoji: "🟢" },
      { upTo: 3, name: "Roughly", emoji: "🟡" },
      { upTo: 10, name: "Off", emoji: "🟠" },
      { upTo: Infinity, name: "Way off", emoji: "⚪" }
    ],

    // Expert: the first, nameless guess counts this share of the round.
    EXPERT_FIRST_SHARE: 0.4,

    // Daily totals in the stats chart, as a percentage of the most a run
    // can score (modes and weights differ, so percent compares fairly).
    PERCENT_LIMITS: [40, 60, 80, 90],
    PERCENT_LABELS: ["Under 40%", "40–59%", "60–79%", "80–89%", "90% or more"],

    // ---------- The scale control ----------
    // The guess is kept as log10(meters). The same limits apply to every
    // object, so hitting one never points at an answer.
    LOG_MIN: -11,               // 0.01 nanometers
    LOG_MAX: 28,                // 10^28 m, ten times the observable universe
    PX_PER_DECADE: 200,         // dragging 200 px makes it 10 times bigger
    FINE_DRAG: 0.2,             // Shift while dragging
    KEY_FINE: 0.01,             // arrows: about 2.3 percent
    KEY_COARSE: 0.1,            // Shift + arrows: about 26 percent
    KEY_PAGE: 1,                // Page Up / Page Down: 10 times
    WHEEL_PER_PX: 0.0015,       // per pixel of wheel movement
    WHEEL_PER_LINE: 0.05,       // per line (mouse wheels that scroll by lines)

    // Where a round starts: the true size times 10^(±u), u picked evenly
    // between these (powers of ten), and the sign at random. It never
    // starts within 4× of the answer, or farther off than about 250×.
    START_OFF: [0.6, 2.4],

    // ---------- The camera ----------
    CAMERA: {
      humanShare: 0.4,          // the person's height, as a share of the usable height, at rest
      fitHeight: 0.8,           // the object may fill this share of the height ...
      fitWidth: 0.94,           // ... and of the width right of its anchor, before the view zooms out
      anchorX: 0.3,             // where the object's bottom-left corner sits, as a share of the width
      gap: 0.35,                // meters between the person and the object
      ease: 110,                // ms; the camera eases toward its target (reduce motion: instant)
      maxLag: 0.5,              // ... but never trails a growing object by more than this (log10, about 3x)
      speckPx: 1.5,             // the person is drawn as a speck below this height
      insetPx: 28,              // objects smaller than this on screen get the magnified inset
      insetMax: 96,             // the inset's object size (px) for an object at insetPx ...
      insetPerDecade: 14,       // ... and how many px it shrinks per factor of 10 smaller
      insetMin: 16,
      revealMs: 900             // the reveal animation
    },

    // Easy keeps the person the same size: the camera never moves and
    // shows a box this many meters wide (right of the object's anchor) and
    // tall. The guess can't make the object outgrow the box or shrink
    // below `min` meters along its measure. Easy only deals objects that
    // fit, and the limits depend on the drawing's shape, never its size.
    EASY_BOX: { w: 9, h: 5.5, min: 0.005 },

    // Against the clock: seconds per round.
    TIMED_SECONDS: 15,

    // Size bands, used for the Daily mix and the stats.
    BANDS: [
      { id: "tiny", name: "Tiny", below: 0.01 },
      { id: "small", name: "Small", below: 1 },
      { id: "human", name: "Human-size", below: 10 },
      { id: "large", name: "Large", below: 10000 },
      { id: "huge", name: "Huge", below: Infinity }
    ],

    CATEGORIES: [
      { id: "micro", name: "Microscopic" },
      { id: "critters", name: "Small creatures" },
      { id: "animals", name: "Animals" },
      { id: "sea", name: "Sea life" },
      { id: "plants", name: "Plants" },
      { id: "food", name: "Food" },
      { id: "home", name: "Around the house" },
      { id: "tools", name: "Tools" },
      { id: "sport", name: "Sport" },
      { id: "vehicles", name: "Vehicles" },
      { id: "buildings", name: "Buildings and landmarks" },
      { id: "body", name: "The body" },
      { id: "earth", name: "Geography" },
      { id: "space", name: "Space" },
      { id: "giant", name: "Giant structures" }
    ],

    MEASURES: ["height", "length", "width", "diameter"],

    /*
     * The modes, in the order the mode screen shows them. Each has:
     *   id, name, blurb   shown on its card
     *   level             Easy, Medium, Hard, or Expert (the card's meter)
     *   icon              a key of the icon set in stature.js
     *   accent            the card's color (dark icons sit on it)
     *   pool              which objects it deals:
     *     diff            difficulties allowed
     *     minM, maxM      true size limits in meters (optional)
     *     easyFit         only objects that fit Easy's fixed frame
     *   score             { Z, p, q } (missing parts use SCORE)
     *   hint              show the category during the round
     *   fixedCamera       the person never changes size (Easy)
     *   blindFirst        Expert: a nameless first guess, then the name
     *   timed             seconds per round (0: no clock)
     */
    MODES: [
      {
        id: "easy", name: "Easy", level: "Easy", icon: "easy", accent: "#A7E3B5",
        blurb: "Everyday things. The person stays put, and you get a hint.",
        pool: { diff: [1], easyFit: true }, score: { Z: LOG(60) }, hint: true, fixedCamera: true
      },
      {
        id: "medium", name: "Medium", level: "Medium", icon: "medium", accent: "#FFC4DD",
        blurb: "Animals, buildings, planets and germs, from familiar to fair.",
        pool: { diff: [1, 2] }
      },
      {
        id: "hard", name: "Hard", level: "Hard", icon: "hard", accent: "#F7B58C",
        blurb: "Surprising sizes and extremes, a tighter curve, no hints.",
        pool: { diff: [2, 3] }, score: { Z: LOG(15) }
      },
      {
        id: "expert", name: "Expert", level: "Expert", icon: "expert", accent: "#C9B5F5",
        blurb: "Guess from the outline alone, then again once you see the name.",
        pool: { diff: [1, 2, 3] }, score: { Z: LOG(10) }, blindFirst: true
      },
      {
        id: "giants", name: "Giants", level: "Medium", icon: "giants", accent: "#9DCCF2",
        blurb: "Only things far bigger than a person: towers, peaks, planets.",
        pool: { diff: [1, 2, 3], minM: 50 }
      },
      {
        id: "tiny", name: "Tiny things", level: "Medium", icon: "tiny", accent: "#E8E08C",
        blurb: "Only things far smaller than a hand: bugs, seeds, cells, viruses.",
        pool: { diff: [1, 2, 3], maxM: 0.02 }
      },
      {
        id: "timed", name: "Against the clock", level: "Hard", icon: "timed", accent: "#F2A3A3",
        blurb: "Fifteen seconds a round. When time's up, your guess stands.",
        pool: { diff: [1, 2] }, timed: 15
      }
    ]
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.STATURE_CONFIG = config;
})(typeof self !== "undefined" ? self : this);
