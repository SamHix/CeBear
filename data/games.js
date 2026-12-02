/*
 * The game collection. Add one object per game inside the brackets.
 *
 * Required fields
 *   title        Game name shown on the card.
 *   url          Link to the game on its creator's site (https://...).
 *   subject      One subject id from js/config.js, e.g. "math".
 *
 * Optional fields
 *   description  One or two sentences about what students practice.
 *   grades       Grade bands from js/config.js, e.g. ["3-5", "6-8"].
 *   skills       Extra search words, e.g. ["fractions"].
 *   source       Creator or site name. Defaults to the link's domain.
 *   image        https:// link to a thumbnail. Without one, the card shows
 *                the game's first letter in its subject color.
 *   embed        true only if the creator allows their game to be shown
 *                inside another site. Otherwise "Play" opens a new tab.
 *   added        Date added, as "YYYY-MM-DD". Used by "Newest first".
 *   id           Optional. Defaults to a version of the title.
 *
 * Run `npm run check` after editing to catch mistakes.
 */
(function (root) {
  var games = [];

  if (typeof module === "object" && module.exports) {
    module.exports = games;
  } else {
    root.FF_GAMES = games;
  }
})(typeof self !== "undefined" ? self : this);
