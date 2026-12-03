/*
 * Fulcrum objects and materials. Every object here was designed for
 * cebear.
 *
 * Materials have a typical density in grams per cubic centimeter. The game
 * treats each part as a flat shape of even thickness, so a part's weight
 * is its area times its material's density. Hollow things use a lighter
 * stand-in, as noted.
 *
 * Each object is o(id, name, parts). Parts are measured in centimeters,
 * with x running along the object from left to right and y up from its
 * center line:
 *   r(material, x, y, width, height)       rectangle; x is its left edge,
 *                                          y its middle
 *   t(material, x, y, width, hLeft, hRight) taper: a rectangle whose
 *                                          height changes along its width
 *   c(material, x, y, radius)              circle, centered on x, y
 *   e(material, x, y, rx, ry)              ellipse, centered on x, y
 *   ring(material, x, y, radius, wall)     hollow circle
 *
 * Parts mustn't overlap, and together they must cover every point along
 * the object's length, so the support always has something to hold up.
 * `npm test` checks both, and that every balance point sits between 8 and
 * 92 percent of the length.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_FULCRUM = data;
})(this, function () {
  "use strict";

  function m(id, name, density, notes) {
    return { id: id, name: name, density: density, notes: notes };
  }

  var materials = [
    m("foam", "Foam", 0.03, "Expanded polystyrene, about 0.015 to 0.04. Engineering ToolBox."),
    m("cork", "Cork", 0.24, "About 0.12 to 0.24. Engineering ToolBox; CRC Handbook."),
    m("bristle", "Bristles", 0.3, "Stand-in for a bundle of nylon or straw bristles with air between them."),
    m("fabric", "Fabric", 0.3, "Stand-in for folded cloth with air between the layers."),
    m("pine", "Pine", 0.5, "About 0.35 to 0.55. USDA Wood Handbook."),
    m("paper", "Paper", 0.8, "Books and paper stacks, about 0.7 to 1.1. Engineering ToolBox."),
    m("oak", "Oak", 0.75, "About 0.6 to 0.9. USDA Wood Handbook."),
    m("plastic", "Plastic", 1.0, "Common plastics range from about 0.9 to 1.4. Engineering ToolBox."),
    m("water", "Water", 1.0, "1.0 at room temperature."),
    m("rubber", "Rubber", 1.2, "About 0.95 to 1.5. Engineering ToolBox."),
    m("candy", "Hard candy", 1.5, "Boiled sugar, about 1.5. Food science references."),
    m("carbon", "Carbon fiber", 1.6, "About 1.5 to 1.6. Engineering ToolBox."),
    m("sand", "Sand", 1.6, "Dry sand, about 1.5 to 1.7. Engineering ToolBox."),
    m("brick", "Brick", 1.9, "About 1.8 to 2.0. Engineering ToolBox."),
    m("glass", "Glass", 2.5, "About 2.4 to 2.8. CRC Handbook."),
    m("alu", "Aluminum", 2.7, "2.70. CRC Handbook."),
    m("stone", "Granite", 2.7, "About 2.6 to 2.8. Engineering ToolBox."),
    m("iron", "Cast iron", 7.2, "About 6.8 to 7.8. Engineering ToolBox."),
    m("steel", "Steel", 7.85, "About 7.75 to 8.05. Engineering ToolBox."),
    m("brass", "Brass", 8.5, "About 8.4 to 8.7. Engineering ToolBox."),
    m("lead", "Lead", 11.3, "11.34. CRC Handbook.")
  ];

  function o(id, name, parts) {
    return { id: id, name: name, parts: parts };
  }
  function r(mat, x, y, w, h) { return { s: "r", m: mat, x: x, y: y, w: w, h: h }; }
  function t(mat, x, y, w, h1, h2) { return { s: "t", m: mat, x: x, y: y, w: w, h1: h1, h2: h2 }; }
  function c(mat, x, y, rad) { return { s: "c", m: mat, x: x, y: y, r: rad }; }
  function e(mat, x, y, rx, ry) { return { s: "e", m: mat, x: x, y: y, rx: rx, ry: ry }; }
  function ring(mat, x, y, rad, wall) { return { s: "o", m: mat, x: x, y: y, r: rad, t: wall }; }

  var objects = [
    // ---------- Tools ----------
    o("fc-001", "Claw hammer", [r("rubber", 0, 0, 10, 3.4), r("oak", 10, 0, 16, 3), r("steel", 26, 1.5, 4.5, 13)]),
    o("fc-002", "Sledgehammer", [r("oak", 0, 0, 80, 4), r("steel", 80, 0, 10, 16)]),
    o("fc-003", "Rubber mallet", [r("pine", 0, 0, 29, 3), r("rubber", 29, 0, 7, 11)]),
    o("fc-004", "Wood axe", [r("oak", 0, 0, 62, 4), r("steel", 62, -2, 10, 14)]),
    o("fc-005", "Spade", [r("plastic", 0, 0, 12, 6), r("pine", 12, 0, 63, 3), t("steel", 75, 0, 28, 8, 10)]),
    o("fc-006", "Garden rake", [r("pine", 0, 0, 136, 2.6), r("steel", 136, -3, 4, 12)]),
    o("fc-007", "Push broom", [r("pine", 0, 0, 117, 2.6), r("oak", 117, 0, 7, 6), r("bristle", 117.5, -9, 6, 12)]),
    o("fc-008", "Pickaxe", [r("oak", 0, 0, 78, 4), r("steel", 78, 0, 5, 44)]),
    o("fc-009", "Crowbar", [r("steel", 0, 0, 58, 2.4), r("steel", 58, 2.5, 5, 7.4)]),
    o("fc-010", "Screwdriver", [r("plastic", 0, 0, 11, 3.2), r("steel", 11, 0, 14, 0.7), t("steel", 25, 0, 1.5, 0.7, 0.3)]),
    o("fc-011", "Adjustable wrench", [r("steel", 0, 0, 18, 2.2), r("steel", 18, 0.5, 6, 6.6)]),
    o("fc-012", "Paintbrush", [r("pine", 0, 0, 14, 1.8), r("steel", 14, 0, 4, 2.2), t("bristle", 18, 0, 6, 2.6, 2)]),
    o("fc-013", "Hand saw", [r("oak", 0, 0, 12, 9), t("steel", 12, -1.5, 50, 12, 5)]),
    o("fc-014", "Garden hoe", [r("pine", 0, 0, 130, 2.6), r("steel", 130, -5, 2.5, 13), r("steel", 132.5, -9.5, 12, 4)]),
    o("fc-015", "Paint roller", [r("plastic", 0, 0, 12, 2.8), r("steel", 12, 0, 13, 0.6), r("foam", 25, 0, 23, 5)]),

    // ---------- Kitchen ----------
    o("fc-016", "Cast-iron frying pan", [r("oak", 0, 0, 14, 3), r("iron", 14, 0, 6, 2), r("iron", 20, 0, 26, 4.5)]),
    o("fc-017", "Wooden spoon", [r("oak", 0, 0, 24, 1.6), e("oak", 29, 0, 5, 2.6)]),
    o("fc-018", "Kitchen knife", [r("oak", 0, 0, 12, 2.6), t("steel", 12, 0, 20, 4, 0.8)]),
    o("fc-019", "Steel spoon", [r("steel", 0, 0, 13, 0.8), e("steel", 16.5, 0, 3.5, 2)]),
    o("fc-020", "Fork", [r("steel", 0, 0, 12, 0.9), r("steel", 12, 0, 7, 2.4)]),
    o("fc-021", "Rolling pin", [r("oak", 0, 0, 10, 2.6), r("oak", 10, 0, 26, 6.5), r("oak", 36, 0, 10, 2.6)]),
    o("fc-022", "Ladle", [r("steel", 0, 0, 24, 1), e("steel", 28.5, -1.5, 4.5, 3.5)]),
    o("fc-023", "Spatula", [r("plastic", 0, 0, 16, 2.4), r("steel", 16, 0, 6, 0.8), t("steel", 22, 0, 11, 5, 7)]),
    o("fc-024", "Garden trowel", [r("oak", 0, 0, 11, 3), r("steel", 11, 0.8, 3, 1), t("steel", 14, 0, 16, 7, 1)]),
    o("fc-025", "Wine bottle full of water", [r("cork", 0, 0, 2, 2), r("glass", 2, 0, 9, 3), t("glass", 11, 0, 6, 3, 7.5), r("water", 17, 0, 23, 7.5), r("glass", 40, 0, 1.2, 7.5)]),

    // ---------- Sport and music ----------
    o("fc-026", "Baseball bat", [r("oak", 0, 0, 1.5, 4.5), t("oak", 1.5, 0, 30, 2.4, 3.2), t("oak", 31.5, 0, 52, 3.2, 6.6)]),
    o("fc-027", "Cricket bat", [r("rubber", 0, 0, 28, 3.6), r("pine", 28, 0, 58, 6.5)]),
    o("fc-028", "Tennis racket", [r("rubber", 0, 0, 18, 3.2), t("carbon", 18, 0, 14, 3.2, 1.6), ring("carbon", 47, 0, 15, 1.6)]),
    o("fc-029", "Golf iron", [r("rubber", 0, 0, 26, 2.4), r("steel", 26, 0, 64, 1), r("steel", 90, -2, 8, 6)]),
    o("fc-030", "Hockey stick", [r("carbon", 0, 0, 118, 3), r("carbon", 118, -5, 24, 7)]),
    o("fc-031", "Ski pole", [r("rubber", 0, 0, 16, 3), r("alu", 16, 0, 92, 1.4), r("plastic", 108, 0, 1.4, 10), r("alu", 109.4, 0, 6.6, 1.4), r("steel", 116, 0, 4, 0.6)]),
    o("fc-032", "Javelin", [t("alu", 0, 0, 110, 1.6, 2.8), r("fabric", 110, 0, 16, 3.2), t("alu", 126, 0, 110, 2.8, 1.4), t("steel", 236, 0, 24, 1.4, 0.2)]),
    o("fc-033", "Arrow", [r("plastic", 0, 0, 1.5, 0.9), r("plastic", 1.5, 0, 10, 2.4), r("carbon", 11.5, 0, 60, 0.7), t("steel", 71.5, 0, 4, 0.9, 0.1)]),
    o("fc-034", "Pool cue", [r("rubber", 0, 0, 1, 3.2), t("oak", 1, 0, 73, 3.2, 2), t("pine", 74, 0, 73, 2, 1.3), r("plastic", 147, 0, 1.5, 1.3)]),
    o("fc-035", "Drumstick", [t("oak", 0, 0, 38, 1.5, 1.1), e("oak", 39, 0, 1, 0.8)]),
    o("fc-036", "Violin bow", [r("brass", 0, 0, 2, 0.9), r("oak", 2, -0.9, 4, 2.7), r("oak", 6, 0, 66, 0.9), r("oak", 72, -0.6, 2, 2.1)]),
    o("fc-037", "Canoe paddle", [r("pine", 0, 0, 10, 3.2), r("pine", 10, 0, 98, 3), t("pine", 108, 0, 52, 8, 11)]),
    o("fc-038", "Fishing rod with reel", [r("cork", 0, 0, 22, 3), e("alu", 14, -4.5, 4, 3), t("carbon", 22, 0, 160, 1.4, 0.4)]),
    o("fc-039", "Hairbrush", [r("plastic", 0, 0, 13, 2.4), r("plastic", 13, 0, 10, 4), r("bristle", 13, 3.5, 10, 3)]),

    // ---------- Around the house ----------
    o("fc-040", "Closed umbrella", [r("oak", 0, 0, 10, 3), r("steel", 10, 0, 20, 1), t("fabric", 30, 0, 45, 1.6, 5.5), r("steel", 75, 0, 6, 0.6)]),
    o("fc-041", "Mop", [r("pine", 0, 0, 110, 2.6), r("plastic", 110, 0, 4, 5), r("fabric", 114, -3, 12, 16)]),
    o("fc-042", "Walking cane", [r("oak", 0, 4, 12, 2.4), r("oak", 0, 2, 2.4, 1.6), r("oak", 0, 0, 85, 2.4), r("rubber", 85, 0, 3, 2.6)]),
    o("fc-043", "Big flashlight", [r("alu", 0, 0, 22, 3.2), t("alu", 22, 0, 8, 3.2, 6), r("glass", 30, 0, 1, 6)]),
    o("fc-044", "Magnifying glass", [r("plastic", 0, 0, 11, 2.4), ring("plastic", 17, 0, 6, 0.8), c("glass", 17, 0, 5.2)]),
    o("fc-045", "Toothbrush", [r("plastic", 0, 0, 16, 1.2), r("plastic", 16, 0, 3, 1.4), r("bristle", 16, 1.4, 3, 1.4)]),
    o("fc-046", "Pencil with an eraser", [t("pine", 0, 0, 1.5, 0.1, 0.8), r("pine", 1.5, 0, 15.5, 0.8), r("alu", 17, 0, 1, 0.85), r("rubber", 18, 0, 1, 0.8)]),
    o("fc-047", "Selfie stick with a phone", [r("rubber", 0, 0, 14, 2.6), r("alu", 14, 0, 60, 1.4), r("glass", 74, 0, 15, 7.5)]),
    o("fc-048", "Old door key", [ring("brass", 1.5, 0, 1.5, 0.6), r("brass", 3, 0, 5, 0.8), r("brass", 6, -0.8, 2, 0.8)]),
    o("fc-049", "Microphone", [t("plastic", 0, 0, 16, 2.6, 3.6), c("steel", 19.5, 0, 3.5)]),
    o("fc-050", "Lollipop", [r("plastic", 0, 0, 10, 0.5), c("candy", 13, 0, 3)]),

    // ---------- Planks and weights ----------
    o("fc-051", "Plank with a brick on it", [r("pine", 0, 0, 100, 3), r("brick", 68, 5, 22, 7)]),
    o("fc-052", "Plank with a bucket of water", [r("pine", 0, 0, 120, 3), r("plastic", 14, 8.5, 1, 14), r("water", 15, 8.5, 16, 14), r("plastic", 31, 8.5, 1, 14)]),
    o("fc-053", "Ruler with a coin on the end", [r("pine", 0, 0, 30, 0.4), c("brass", 28, 1.4, 1.2)]),
    o("fc-054", "Ruler with three coins", [r("pine", 0, 0, 30, 0.4), c("brass", 3, 1.4, 1.2), c("brass", 22, 1.4, 1.2), c("brass", 26, 1.4, 1.2)]),
    o("fc-055", "Barbell loaded on one side", [r("steel", 0, 0, 10, 2.8), r("iron", 10, 0, 4, 45), r("iron", 14, 0, 3, 34), r("steel", 17, 0, 116, 2.8), r("iron", 133, 0, 4, 45), r("steel", 137, 0, 13, 2.8)]),
    o("fc-056", "Barbell with mismatched plates", [r("steel", 0, 0, 12, 2.8), r("iron", 12, 0, 3, 30), r("steel", 15, 0, 120, 2.8), r("iron", 135, 0, 4, 45), r("iron", 139, 0, 4, 45), r("steel", 143, 0, 7, 2.8)]),
    o("fc-057", "Plank with a stone and a foam block", [r("pine", 0, 0, 90, 3), r("stone", 8, 5, 10, 7), r("foam", 60, 11, 26, 19)]),
    o("fc-058", "Steel bar with a lead weight", [r("steel", 0, 0, 60, 2), r("lead", 40, 2.5, 4, 3)]),
    o("fc-059", "Aluminum pole with a brass knob", [r("alu", 0, 0, 120, 2), c("brass", 122.5, 0, 2.5)]),
    o("fc-060", "Pine beam with an oak block", [r("pine", 0, 0, 80, 5), r("oak", 0, 5, 30, 5)]),
    o("fc-061", "Shelf board with two stacks of books", [r("pine", 0, 0, 90, 2), r("paper", 4, 12, 20, 22), r("paper", 70, 8, 16, 14)]),
    o("fc-062", "Glass rod with rubber stoppers", [r("rubber", 0, 0, 4, 3.6), r("glass", 4, 0, 50, 2.4), r("rubber", 54, 0, 2, 3)]),
    o("fc-063", "Oak plank with a steel bracket", [r("oak", 0, 0, 70, 3), r("steel", 4, -4.5, 1, 6), r("steel", 5, -7, 12, 1)]),
    o("fc-064", "Seesaw with a sandbag", [r("oak", 0, 0, 200, 6), r("sand", 150, 13, 30, 20)]),
    o("fc-065", "Carbon tube with a camera", [r("carbon", 0, 0, 90, 2.4), r("alu", 90, 0, 14, 9), r("glass", 104, 0, 4, 6)]),
    o("fc-066", "Wooden sword", [r("oak", 0, 0, 2, 3.4), r("rubber", 2, 0, 14, 2.6), r("oak", 16, 0, 2.5, 10), t("pine", 18.5, 0, 56, 4.2, 2.4)]),
    o("fc-067", "Garden shears", [r("oak", 0, 0, 30, 3.2), r("steel", 30, 0, 4, 4), t("steel", 34, 0, 20, 3, 0.8)]),
    o("fc-068", "Bicycle pump", [r("plastic", 0, 0, 3, 14), r("steel", 3, 0, 8, 1), r("alu", 11, 0, 40, 3.5), r("rubber", 51, 0, 3, 2)]),
    o("fc-069", "Curtain rod with glass ends", [c("glass", 2.5, 0, 2.5), r("steel", 5, 0, 120, 1.6), e("oak", 128, 0, 3, 2.4)]),
    o("fc-070", "Hand mirror", [r("oak", 0, 0, 14, 2.4), ring("oak", 23, 0, 9, 1.2), c("glass", 23, 0, 7.8)]),
    o("fc-071", "Ice cream scoop", [r("plastic", 0, 0, 13, 2.6), r("alu", 13, 0, 6, 1.2), e("alu", 22.5, 0, 3.5, 2.6)]),
    o("fc-072", "Pitchfork", [r("pine", 0, 0, 120, 3), r("steel", 120, 0, 3, 8), r("steel", 123, -3, 30, 1), r("steel", 123, 0, 30, 1), r("steel", 123, 3, 30, 1)]),
    o("fc-073", "Meat cleaver", [r("oak", 0, 0, 12, 2.6), r("steel", 12, -2.5, 18, 9)]),
    o("fc-074", "Ice axe", [t("steel", 0, 0, 5, 0.5, 2.6), r("alu", 5, 0, 52, 2.6), r("steel", 57, 0, 3, 28)]),
    o("fc-075", "Spyglass", [r("plastic", 0, 0, 4, 2), r("brass", 4, 0, 16, 3), r("brass", 20, 0, 18, 4), r("glass", 38, 0, 0.8, 4)])
  ];

  return { materials: materials, objects: objects };
});
