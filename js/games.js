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
 */
(function (root) {
  "use strict";

  var site = {
    name: "cebear",
    // Daily puzzle No. 1 for every game is on this date (local time).
    launch: "2026-12-02"
  };

  var games = [
    { id: "hunch", name: "Hunch", tagline: "Five letters, six tries. Read the colors and close in.", accent: "#4ADE80" },
    { id: "huddle", name: "Huddle", tagline: "Sort sixteen words into four secret groups.", accent: "#A78BFA" },
    { id: "meander", name: "Meander", tagline: "Trace hidden words. One crosses the whole board.", accent: "#22D3EE" },
    { id: "honeypot", name: "Honeypot", tagline: "Seven letters, one in the middle. How many words can you make?", accent: "#FBBF24" },
    { id: "nibble", name: "Nibble", tagline: "A bite-size crossword against the clock.", accent: "#FB7185" },
    { id: "feast", name: "Feast", tagline: "A full crossword for a longer sit.", accent: "#FB923C" },
    { id: "ringside", name: "Ringside", tagline: "Chain words around the ring until every letter is used.", accent: "#C084FC" },
    { id: "mosaic", name: "Mosaic", tagline: "Match tiles to peel away their layers.", accent: "#A3E635" },
    { id: "ninefold", name: "Ninefold", tagline: "Place 1 to 9 in every row, column, and box.", accent: "#2DD4BF" },
    { id: "kindred", name: "Kindred", tagline: "Find the secret word by how close in meaning you get.", accent: "#60A5FA" }
  ];

  var registry = { site: site, games: games };

  if (typeof module === "object" && module.exports) module.exports = registry;
  else root.CB_REGISTRY = registry;
})(typeof self !== "undefined" ? self : this);
