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
    LABEL_ZOOM: 1.9          // country names show from this zoom
  };

  if (typeof module === "object" && module.exports) module.exports = config;
  else root.CB_BEARINGS_CONFIG = config;
})(typeof self !== "undefined" ? self : this);
