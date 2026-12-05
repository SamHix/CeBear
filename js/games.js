/*
 * cebear game registry: the one place that lists every game.
 * The sidebar, home page, and each game page read from here.
 *
 * To add a game: add an entry below, then create games/<id>/index.html
 * (copy an existing game folder as a starting point).
 *
 *   id       Folder name in games/ and the key for saved data.
 *   name     Shown everywhere. Keep it short.
 *   tagline  One line for the home page tile.
 *   accent   The game's color. Used for fills, glows, and borders (always
 *            with dark text on top), never as text on the page background.
 *            Run `node scripts/check-accents.js` after adding one: it checks
 *            the color is far enough from every other game's and that dark
 *            text on it passes WCAG AA.
 *   group    One of the group ids below. Sets where the game is listed in
 *            the sidebar and on the home page.
 *
 * A game that's replaced moves to `retired` (see below) instead of being
 * deleted, so its players' streaks keep counting.
 */
(function (root) {
  "use strict";

  var site = {
    name: "cebear",
    // Daily puzzle No. 1 for every game is on this date (local time).
    launch: "2026-12-02"
  };

  // Home page and sidebar sections, in this order. Empty groups are skipped.
  var groups = [
    { id: "words", name: "Words & Logic" },
    { id: "facts", name: "Quick Facts" },
    { id: "intuition", name: "Intuition" },
    { id: "classics", name: "Classics" }
  ];

  var games = [
    { id: "hunch", name: "Hunch", tagline: "Five letters, six tries. Read the colors and close in.", accent: "#4ADE80", group: "words" },
    { id: "huddle", name: "Huddle", tagline: "Sort sixteen words into four secret groups.", accent: "#A78BFA", group: "words" },
    { id: "meander", name: "Meander", tagline: "Trace hidden words. One crosses the whole board.", accent: "#22D3EE", group: "words" },
    { id: "honeypot", name: "Honeypot", tagline: "Seven letters, one in the middle. How many words can you make?", accent: "#FBBF24", group: "words" },
    { id: "nibble", name: "Nibble", tagline: "A bite-size crossword against the clock.", accent: "#FB7185", group: "words" },
    { id: "feast", name: "Feast", tagline: "A full crossword for a longer sit.", accent: "#FB923C", group: "words" },
    { id: "ringside", name: "Ringside", tagline: "Chain words around the ring until every letter is used.", accent: "#C084FC", group: "words" },
    { id: "mosaic", name: "Mosaic", tagline: "Match tiles to peel away their layers.", accent: "#A3E635", group: "words" },
    { id: "ninefold", name: "Ninefold", tagline: "Place 1 to 9 in every row, column, and box.", accent: "#2DD4BF", group: "words" },
    { id: "kindred", name: "Kindred", tagline: "Find the secret word by how close in meaning you get.", accent: "#60A5FA", group: "words" },
    { id: "hearsay", name: "Hearsay", tagline: "Five claims a day. Fact or myth?", accent: "#F43494", group: "facts" },
    { id: "yearmark", name: "Yearmark", tagline: "Read the event, name the year.", accent: "#F46734", group: "facts" },
    { id: "bearings", name: "Bearings", tagline: "Spin the globe, drop a pin, see how far you drifted.", accent: "#F2C38B", group: "facts" },
    { id: "ballpark", name: "Ballpark", tagline: "Numbers nobody knows offhand. Get close.", accent: "#F4E434", group: "intuition" },
    { id: "stature", name: "Stature", tagline: "Stretch it or shrink it until it stands true beside a person.", accent: "#FF9EC7", group: "intuition" },
    { id: "fulcrum", name: "Fulcrum", tagline: "Find where it balances, then let go.", accent: "#F43437", group: "intuition" },
    { id: "twine", name: "Twine", tagline: "Thread letters into words before time runs out.", accent: "#C1C5CD", group: "classics" },
    { id: "budge", name: "Budge", tagline: "Slide the cars aside and drive yours out.", accent: "#8BF9CB", group: "classics" },
    { id: "slipkey", name: "Slipkey", tagline: "Slide until you stop. Keys first, then out.", accent: "#94D1F9", group: "classics" },
    { id: "scurry", name: "Scurry", tagline: "Grab every coin. Don't get caught.", accent: "#F434F4", group: "classics" },
    { id: "snug", name: "Snug", tagline: "Fit the pieces, clear the lines, stay alive.", accent: "#F49B7B", group: "classics" },
    { id: "hightail", name: "Hightail", tagline: "Jump the logs, duck the birds, and see how far the bear gets.", accent: "#A5D6A7", group: "classics" }
  ];

  // Games that have been replaced. They're not listed anywhere, but days
  // played in them still count toward streaks and the week tracker, and
  // their saved data is kept. Their pages send players to the new game.
  var retired = [
    { id: "sizewise", name: "Sizewise", replacedBy: "stature" }
  ];

  var registry = { site: site, groups: groups, games: games, retired: retired };

  if (typeof module === "object" && module.exports) module.exports = registry;
  else root.CB_REGISTRY = registry;
})(typeof self !== "undefined" ? self : this);
