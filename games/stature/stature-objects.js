/*
 * Stature objects. Every name, note, and fact here was written for cebear.
 *
 * Each object is o(id, name, category, measure, meters, difficulty, shape,
 *                  measureNote, fact, source):
 *   id           "st-001" and up. Unique and never reused: saves use it.
 *   name         What the player sees, e.g. "Giraffe". Unique.
 *   category     A category id from stature-config.js.
 *   measure      "height", "length", "width", or "diameter": the size the
 *                player matches. Height runs up the drawing; the others
 *                run across it, so draw the thing lying or facing to show it.
 *   meters       The true size along that measure. Use a typical or
 *                average value for living things and an exact figure for
 *                made things, and say which in measureNote.
 *   difficulty   1 familiar, 2 broader, 3 surprising or extreme.
 *   shape        A shape id from stature-shapes.js.
 *   measureNote  Exactly what was measured, shown after Confirm:
 *                "shoulder height of an adult male African bush elephant".
 *   fact         One sentence, shown after Confirm.
 *   source       Where to check the size. Not shown in the game.
 *
 * Leave out anything whose size sources disagree on by more than about 20
 * percent, or that has no clear typical value. Anything uncertain that's
 * kept goes in NEEDS_REVIEW.md. `npm run stature:check` checks the format,
 * the shapes, and the spread of sizes.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.STATURE_OBJECTS = data;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function o(id, name, category, measure, meters, difficulty, shape, measureNote, fact, source) {
    return { id: id, name: name, category: category, measure: measure, meters: meters, difficulty: difficulty, shape: shape, measureNote: measureNote, fact: fact, source: source };
  }

  return [
  ];
});
