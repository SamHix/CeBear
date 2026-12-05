/*
 * Stature silhouettes, drawn for cebear with the primitives in
 * stature-draw.js (see that file for rect, blob, poly and the rest).
 *
 * Every shape is drawn with the real proportions of what it shows: def()
 * takes its true width and height in the shape's own units (often
 * meters or millimeters), and the validator checks the drawing fills that
 * box. Objects say which shape they use; height is measured up the
 * drawing, and length, width and diameter across it.
 *
 * Style: one flat silhouette, standing on the ground (y = 0), seen from
 * the side unless the measure needs another view (wingspans and
 * diameters face front). Details (windows, eyes, rings) are few and sit
 * inside the outline.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var D = isNode ? require("./stature-draw.js") : root.StatureDraw;
  var api = factory(D);
  if (isNode) module.exports = api;
  else root.StatureShapes = api;
})(typeof self !== "undefined" ? self : this, function (D) {
  "use strict";

  var lib = D.library();
  var def = lib.def;
  var fill = D.fill, detail = D.detail, line = D.line, dline = D.dline;
  var rect = D.rect, circle = D.circle, ellipse = D.ellipse, poly = D.poly, blob = D.blob;
  var open = D.open, curve = D.curve, ring = D.ring, path = D.path;

  // ==========================================================================
  // The person: 1.7 m tall, the ruler for everything else. Meters.
  // A plain, neutral standing figure, arms at the sides.
  // ==========================================================================

  var HX = 0.26; // center line
  def("human", 0.52, 1.7, [
    fill(
      ellipse(HX, 1.587, 0.093, 0.113),                 // head, top at 1.70
      rect(HX - 0.042, 1.4, 0.084, 0.11, 0.02),         // neck
      blob(HX - 0.19, 1.43, HX - 0.15, 1.475, HX, 1.488, HX + 0.15, 1.475, HX + 0.19, 1.43,
        HX + 0.175, 1.1, HX + 0.165, 0.9, HX, 0.87, HX - 0.165, 0.9, HX - 0.175, 1.1), // torso
      rect(HX - 0.26, 0.8, 0.075, 0.64, 0.0375),        // arms
      rect(HX + 0.185, 0.8, 0.075, 0.64, 0.0375),
      rect(HX - 0.16, 0, 0.145, 0.95, 0.05),            // legs
      rect(HX + 0.015, 0, 0.145, 0.95, 0.05)
    )
  ]);

  return lib;
});
