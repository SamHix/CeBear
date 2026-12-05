/*
 * Bearings settings: scoring, hints, runs, and distance bands. Change the
 * numbers here; bearings-core.js reads them and the tests check them.
 *
 * Scoring curve (points for one round, before any hint):
 *
 *   points(d) = MAX × (e^(−d/K) − e^(−D/K)) / (1 − e^(−D/K)),  rounded
 *
 *   d    great-circle distance from the pin to the place, in km. For a
 *        country, 0 if the pin is inside it (or inside a contested zone it
 *        claims, or within SMALL.reachKm of a small country's land), and
 *        otherwise the distance to its nearest border or coast.
 *   K    how fast points fall off. Bigger is more forgiving.
 *   D    half of Earth's circumference, the farthest any two points can be.
 *        The second term makes points(D) exactly 0 and points(0) exactly MAX.
 *
 *   With MAX 200 and K 1,500: 25 km 197, 100 km 187, 500 km 143,
 *   1,000 km 103, 2,000 km 53, 5,000 km 7, 10,000 km and up 0.
 */
(function (root) {
  "use strict";

  var config = {
    ROUNDS: 5,               // daily rounds
    MAX: 200,                // points per round
    K: 1500,                 // km
    EARTH_KM: 6371.0088,     // mean Earth radius (IUGG)
    HALF_KM: Math.PI * 6371.0088,

    HINT: {
      cost: 40,              // points taken off the round, never below 0
      // The circle covers this share of the half of the globe you can see:
      // a cap of angular radius θ with 1 − cos θ = 0.1, about 25.8°.
      share: 0.1,
      // Its center is moved this far from the place, as a share of the
      // radius, in a direction fixed for each round. The place is always
      // inside, never in the middle.
      offset: [0.25, 0.5]
    },

    // Countries smaller than this get a fair zone of open sea around their
    // land, so tiny island nations can be hit on a globe. A pin on another
    // country's land never counts.
    SMALL: { areaKm2: 25000, reachKm: 100 },

    // Endless runs end after this many guesses farther off than strikeKm.
    ENDLESS: { strikeKm: 2000, strikes: 3 },
    RUN_LENGTHS: [5, 10, 0], // 0 means endless
    HISTORY: 20,             // unlimited runs kept in stats

    // Distance bands for the share text and the result colors, nearest first.
    // A country pin inside the border is always the first band.
    BANDS: [
      { upToKm: 100, emoji: "🎯", name: "Spot on" },
      { upToKm: 500, emoji: "🟢", name: "Close" },
      { upToKm: 1500, emoji: "🟡", name: "Near" },
      { upToKm: 4000, emoji: "🟠", name: "Far" },
      { upToKm: Infinity, emoji: "⚪", name: "Way off" }
    ],

    // Daily totals in the stats chart.
    DIST_LIMITS: [400, 600, 800, 900],
    DIST_LABELS: ["Under 400", "400–599", "600–799", "800–899", "900 or more"],

    // The globe.
    ZOOM: { min: 1, max: 28, step: 1.6 },
    LABEL_ZOOM: 1.9,         // Study mode: country names show from this zoom

    // The overall daily record (every mode) keeps each day's result as a
    // percentage of that mode's maximum, so modes with different maximums
    // compare fairly. Its chart uses these bands (40% matches the old 400
    // out of 1,000, and so on, so older records carry over unchanged).
    PERCENT_LIMITS: [40, 60, 80, 90],
    PERCENT_LABELS: ["Under 40%", "40–59%", "60–79%", "80–89%", "90% or more"],

    /*
     * The modes, in the order the mode screen shows them. Each has:
     *   id, name, blurb   shown on its card (the blurb is one line)
     *   level             Easy, Medium, Hard, or Expert
     *   icon              a key of the icon set in bearings.js
     *   accent            the card's color (dark icons sit on it, so keep
     *                     it light: the tests check contrast)
     *   kinds             the kinds of place it asks for
     *   mix               Daily rounds of each kind, per day, cycling: one
     *                     list per day, in the order of kinds
     *   score             points for a round:
     *     max     points for a perfect round
     *     k       km; how fast points fall off (bigger is kinder)
     *     fullKm  a pin this close (or inside the place's shape) gets max
     *     hint    points a hint costs (0 means no hint in this mode)
     *     reachKm small countries and islands: open sea this close to
     *             their land counts as inside
     *   byKind            per kind of place: another mode's id (score as
     *                     that mode does) or { score, strikeKm }
     *   strikeKm          Unlimited Endless: a pin farther off is a strike
     *   geo               its rounds are shapes from geo.js: water,
     *                     islands, or relief
     *   flags             its rounds are the countries with a flag in
 *                     flags.js, shown as the flag
 *   clues             its rounds are the countries with clues in
 *                     clues.js; max is the most a round scores after
 *                     one, two and three clues
 *   generate          makes its rounds from the cities rather than
     *                     listing them: halfway, antipode, or coords
     *   notCapitals       true leaves out cities that the Capital mode asks
     *   borders           false hides country borders while a round is
     *                     played (coastlines only); they return with the
     *                     result
     *   grid              true always shows the latitude and longitude grid
     *   needs             data files beyond borders.js and places.js
     */
    MODES: [
      {
        id: "country", name: "Country", level: "Easy", icon: "country", accent: "#7DD3A8",
        blurb: "Find the country on a globe with no names.",
        kinds: ["country"], mix: [[5]],
        score: { max: 200, k: 1500, fullKm: 0, hint: 40, reachKm: 100 },
        strikeKm: 2000, borders: true, needs: []
      },
      {
        id: "capital", name: "Capital", level: "Easy", icon: "capital", accent: "#F2C66D",
        blurb: "Pin a national capital. You're told whose it is.",
        kinds: ["capital"], mix: [[5]],
        score: { max: 200, k: 1200, fullKm: 15, hint: 40 },
        strikeKm: 1500, borders: true, needs: []
      },
      {
        id: "city", name: "City", level: "Medium", icon: "city", accent: "#F5A3BC",
        blurb: "Pin a city. You're told which country it's in.",
        kinds: ["city"], mix: [[5]], notCapitals: true,
        score: { max: 200, k: 1000, fullKm: 10, hint: 40 },
        strikeKm: 1500, borders: true, needs: []
      },
      {
        id: "landmark", name: "Landmark", level: "Hard", icon: "landmark", accent: "#C7AEF7",
        blurb: "Famous sights, from ancient ruins to great bridges.",
        kinds: ["landmark"], mix: [[5]],
        score: { max: 200, k: 1000, fullKm: 5, hint: 40 },
        strikeKm: 1500, borders: true, needs: []
      },
      {
        id: "flag", name: "Flag", level: "Medium", icon: "flag", accent: "#F6A96B",
        blurb: "See a flag, then find its country.",
        kinds: ["country"], mix: [[5]], flags: true,
        score: { max: 200, k: 1500, fullKm: 0, hint: 40, reachKm: 100 },
        strikeKm: 2000, borders: true, needs: ["flags"]
      },
      {
        id: "variety", name: "Variety", level: "Medium", icon: "variety", accent: "#93C8F5",
        blurb: "A mix: countries, cities, and landmarks.",
        kinds: ["country", "city", "landmark"], mix: [[2, 2, 1], [2, 1, 2], [1, 2, 2]],
        // Each kind scores as in its own mode.
        score: null, byKind: { country: "country", city: "city", landmark: "landmark" },
        strikeKm: 2000, borders: true, needs: []
      },
      {
        id: "water", name: "Water", level: "Medium", icon: "water", accent: "#8FB8F7",
        blurb: "Oceans, seas, gulfs, straits, and great lakes.",
        kinds: ["water"], mix: [[5]], geo: "water",
        score: { max: 200, k: 1000, fullKm: 25, hint: 40 },
        strikeKm: 1500, borders: true, needs: ["geo"]
      },
      {
        id: "island", name: "Island", level: "Medium", icon: "island", accent: "#F3D2A2",
        blurb: "Islands and island groups, large and small.",
        kinds: ["island"], mix: [[5]], geo: "islands",
        score: { max: 200, k: 1000, fullKm: 25, hint: 40 },
        strikeKm: 1500, borders: true, needs: ["geo"]
      },
      {
        id: "relief", name: "Mountains and rivers", level: "Hard", icon: "relief", accent: "#C5CEDB",
        blurb: "Peaks, ranges, and great rivers around the world.",
        kinds: ["peak", "range", "river"], mix: [[2, 2, 1], [1, 2, 2], [2, 1, 2]], geo: "relief",
        // Ranges and rivers: inside a range, or near a river's line, is
        // full marks. Peaks are points, so their full marks are closer.
        score: { max: 200, k: 1000, fullKm: 25, hint: 40 },
        byKind: { peak: { score: { max: 200, k: 800, fullKm: 15, hint: 40 }, strikeKm: 1500 } },
        strikeKm: 1500, borders: true, needs: ["geo"]
      },
      {
        id: "blind", name: "Blind", level: "Expert", icon: "blind", accent: "#F0A58A",
        blurb: "Countries and cities with no borders, only coasts.",
        kinds: ["country", "city"], mix: [[3, 2], [2, 3]],
        score: { max: 300, k: 1200, fullKm: 0, hint: 60, reachKm: 100 },
        byKind: { city: { score: { max: 300, k: 1000, fullKm: 10, hint: 60 }, strikeKm: 1500 } },
        strikeKm: 2000, borders: false, needs: []
      },
      {
        id: "clue", name: "Clue", level: "Expert", icon: "clue", accent: "#FCE38A",
        blurb: "Read the clues, then find the country.",
        kinds: ["country"], mix: [[5]], clues: { max: [300, 225, 150] },
        // A round shows one clue and can show two more; each lowers the
        // most it can score, to the next number in clues.max.
        score: { max: 300, k: 1500, fullKm: 0, hint: 0, reachKm: 100 },
        strikeKm: 2000, borders: true, needs: ["clues"]
      },
      {
        id: "halfway", name: "Halfway", level: "Hard", icon: "halfway", accent: "#B9DE7E",
        blurb: "Two cities. Pin the point midway between them.",
        kinds: ["halfway"], mix: [[5]], generate: "halfway",
        score: { max: 200, k: 900, fullKm: 50, hint: 40 },
        strikeKm: 2000, borders: true, needs: []
      },
      {
        id: "antipode", name: "Antipode", level: "Expert", icon: "antipode", accent: "#E7B4EE",
        blurb: "Pin the spot on the far side of the Earth.",
        kinds: ["antipode"], mix: [[5]], generate: "antipode",
        score: { max: 250, k: 1200, fullKm: 50, hint: 50 },
        strikeKm: 2500, borders: true, needs: []
      },
      {
        id: "coords", name: "Coordinates", level: "Medium", icon: "coords", accent: "#86DCCF",
        blurb: "Read the latitude and longitude, then pin it.",
        kinds: ["land", "sea"], mix: [[3, 2], [4, 1]], generate: "coords",
        score: { max: 200, k: 600, fullKm: 25, hint: 40 },
        strikeKm: 1500, borders: true, grid: true, needs: []
      }
    ]
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.CB_BEARINGS_CONFIG = config;
})(typeof self !== "undefined" ? self : this);
