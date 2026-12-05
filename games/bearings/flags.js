/*
 * Bearings: flags for the Flag mode, drawn from these descriptions (no
 * image files). Only flags made of simple shapes are here: stripes,
 * crosses, triangles, discs and stars. Flags with coats of arms, seals or
 * writing are left out, and so are flags too close to another country's
 * (Chad and Romania, Indonesia and Monaco, Luxembourg and the
 * Netherlands). See NEEDS_REVIEW.md.
 *
 * Each flag, keyed by its country's code in borders.js:
 *   size   [width, height] in the flag's own units (its official ratio)
 *   desc   what it looks like, for screen readers; never the country
 *   draw   layers, bottom first, in those units:
 *     ["h", colors, weights?]          horizontal stripes, top first
 *     ["v", colors, weights?]          vertical stripes, hoist first
 *     ["rect", x, y, w, h, color]
 *     ["poly", [[x, y], ...], color]
 *     ["circle", cx, cy, r, color]
 *     ["semi", cx, cy, r, color, "top" | "bottom"]   half a disc
 *     ["star", cx, cy, r, color, turn?]  five points; r reaches the
 *                                        points; turn in degrees, from
 *                                        point-up
 *     ["band", x1, y1, x2, y2, width, color]  a straight band between
 *                                        two points
 *
 * Written for cebear; checked by eye and against a reference set with
 * scripts/check-bearings-flags.js.
 */
(function (root) {
  "use strict";
  var FLAGS = {
    // Europe
    FRA: { size: [3, 2], desc: "Three vertical stripes: blue, white, and red.", draw: [["v", ["#002395", "#FFFFFF", "#ED2939"]]] },
    ITA: { size: [3, 2], desc: "Three vertical stripes: green, white, and red.", draw: [["v", ["#009246", "#FFFFFF", "#CE2B37"]]] },
    IRL: { size: [2, 1], desc: "Three vertical stripes: green, white, and orange.", draw: [["v", ["#169B62", "#FFFFFF", "#FF883E"]]] },
    BEL: { size: [15, 13], desc: "Three vertical stripes: black, yellow, and red.", draw: [["v", ["#000000", "#FDDA24", "#EF3340"]]] },
    DEU: { size: [5, 3], desc: "Three horizontal stripes: black, red, and gold.", draw: [["h", ["#000000", "#DD0000", "#FFCE00"]]] },
    NLD: { size: [3, 2], desc: "Three horizontal stripes: red, white, and blue.", draw: [["h", ["#AE1C28", "#FFFFFF", "#21468B"]]] },
    AUT: { size: [3, 2], desc: "Three horizontal stripes: red, white, and red.", draw: [["h", ["#ED2939", "#FFFFFF", "#ED2939"]]] },
    HUN: { size: [2, 1], desc: "Three horizontal stripes: red, white, and green.", draw: [["h", ["#CE2939", "#FFFFFF", "#477050"]]] },
    BGR: { size: [5, 3], desc: "Three horizontal stripes: white, green, and red.", draw: [["h", ["#FFFFFF", "#00966E", "#D62612"]]] },
    EST: { size: [11, 7], desc: "Three horizontal stripes: blue, black, and white.", draw: [["h", ["#0072CE", "#000000", "#FFFFFF"]]] },
    LTU: { size: [5, 3], desc: "Three horizontal stripes: yellow, green, and red.", draw: [["h", ["#FDB913", "#006A44", "#C1272D"]]] },
    LVA: { size: [2, 1], desc: "Dark red, with a narrow white stripe across the middle.", draw: [["h", ["#9E3039", "#FFFFFF", "#9E3039"], [2, 1, 2]]] },
    RUS: { size: [3, 2], desc: "Three horizontal stripes: white, blue, and red.", draw: [["h", ["#FFFFFF", "#0039A6", "#D52B1E"]]] },
    POL: { size: [8, 5], desc: "Two horizontal stripes: white over red.", draw: [["h", ["#FFFFFF", "#DC143C"]]] },
    UKR: { size: [3, 2], desc: "Two horizontal stripes: blue over yellow.", draw: [["h", ["#0057B7", "#FFD700"]]] },
    ARM: { size: [2, 1], desc: "Three horizontal stripes: red, blue, and orange.", draw: [["h", ["#D90012", "#0033A0", "#F2A800"]]] },
    SWE: { size: [16, 10], desc: "Blue, with a yellow cross set toward the hoist.", draw: [["rect", 0, 0, 16, 10, "#006AA7"], ["rect", 5, 0, 2, 10, "#FECC02"], ["rect", 0, 4, 16, 2, "#FECC02"]] },
    NOR: { size: [22, 16], desc: "Red, with a blue cross edged in white, set toward the hoist.", draw: [["rect", 0, 0, 22, 16, "#BA0C2F"], ["rect", 6, 0, 4, 16, "#FFFFFF"], ["rect", 0, 6, 22, 4, "#FFFFFF"], ["rect", 7, 0, 2, 16, "#00205B"], ["rect", 0, 7, 22, 2, "#00205B"]] },
    DNK: { size: [37, 28], desc: "Red, with a white cross set toward the hoist.", draw: [["rect", 0, 0, 37, 28, "#C8102E"], ["rect", 12, 0, 4, 28, "#FFFFFF"], ["rect", 0, 12, 37, 4, "#FFFFFF"]] },
    FIN: { size: [18, 11], desc: "White, with a blue cross set toward the hoist.", draw: [["rect", 0, 0, 18, 11, "#FFFFFF"], ["rect", 5, 0, 3, 11, "#002F6C"], ["rect", 0, 4, 18, 3, "#002F6C"]] },
    ISL: { size: [25, 18], desc: "Blue, with a red cross edged in white, set toward the hoist.", draw: [["rect", 0, 0, 25, 18, "#02529C"], ["rect", 7, 0, 4, 18, "#FFFFFF"], ["rect", 0, 7, 25, 4, "#FFFFFF"], ["rect", 8, 0, 2, 18, "#DC1E35"], ["rect", 0, 8, 25, 2, "#DC1E35"]] },
    FRO: { size: [22, 16], desc: "White, with a red cross edged in blue, set toward the hoist.", draw: [["rect", 0, 0, 22, 16, "#FFFFFF"], ["rect", 6, 0, 4, 16, "#0065BD"], ["rect", 0, 6, 22, 4, "#0065BD"], ["rect", 7, 0, 2, 16, "#EF303E"], ["rect", 0, 7, 22, 2, "#EF303E"]] },
    CHE: { size: [32, 32], desc: "A square red flag with a white cross in the center.", draw: [["rect", 0, 0, 32, 32, "#DA291C"], ["rect", 13, 6, 6, 20, "#FFFFFF"], ["rect", 6, 13, 20, 6, "#FFFFFF"]] },
    GRC: { size: [27, 18], desc: "Nine blue and white stripes, with a white cross on a blue square in the upper hoist.", draw: [
      ["h", ["#0D5EAF", "#FFFFFF", "#0D5EAF", "#FFFFFF", "#0D5EAF", "#FFFFFF", "#0D5EAF", "#FFFFFF", "#0D5EAF"]],
      ["rect", 0, 0, 10, 10, "#0D5EAF"], ["rect", 4, 0, 2, 10, "#FFFFFF"], ["rect", 0, 4, 10, 2, "#FFFFFF"]] },
    CZE: { size: [3, 2], desc: "White over red, with a blue triangle at the hoist.", draw: [["h", ["#FFFFFF", "#D7141A"]], ["poly", [[0, 0], [1.5, 1], [0, 2]], "#11457E"]] },
    GEO: { size: [3, 2], desc: "White, with a large red cross and a small red cross in each corner.", draw: [
      ["rect", 0, 0, 3, 2, "#FFFFFF"], ["rect", 1.3, 0, 0.4, 2, "#FF0000"], ["rect", 0, 0.8, 3, 0.4, "#FF0000"],
      ["rect", 0.59, 0.23, 0.12, 0.34, "#FF0000"], ["rect", 0.48, 0.34, 0.34, 0.12, "#FF0000"],
      ["rect", 2.29, 0.23, 0.12, 0.34, "#FF0000"], ["rect", 2.18, 0.34, 0.34, 0.12, "#FF0000"],
      ["rect", 0.59, 1.43, 0.12, 0.34, "#FF0000"], ["rect", 0.48, 1.54, 0.34, 0.12, "#FF0000"],
      ["rect", 2.29, 1.43, 0.12, 0.34, "#FF0000"], ["rect", 2.18, 1.54, 0.34, 0.12, "#FF0000"]] },
    GBR: { size: [60, 30], desc: "Blue, with red and white crosses, upright and diagonal, layered over one another.", draw: [
      ["rect", 0, 0, 60, 30, "#012169"],
      ["band", 0, 0, 60, 30, 6, "#FFFFFF"], ["band", 0, 30, 60, 0, 6, "#FFFFFF"],
      ["poly", [[0, 0], [30, 15], [30, 17.236], [0, 2.236]], "#C8102E"],
      ["poly", [[60, 30], [30, 15], [30, 12.764], [60, 27.764]], "#C8102E"],
      ["poly", [[0, 30], [30, 15], [30, 17.236], [0, 32.236]], "#C8102E"],
      ["poly", [[60, 0], [30, 15], [30, 12.764], [60, -2.236]], "#C8102E"],
      ["rect", 25, 0, 10, 30, "#FFFFFF"], ["rect", 0, 10, 60, 10, "#FFFFFF"],
      ["rect", 27, 0, 6, 30, "#C8102E"], ["rect", 0, 12, 60, 6, "#C8102E"]] },
    GRL: { size: [18, 12], desc: "White over red, with a disc set toward the hoist: red on the white half, white on the red half.", draw: [
      ["h", ["#FFFFFF", "#C8102E"]], ["semi", 7, 6, 4, "#C8102E", "top"], ["semi", 7, 6, 4, "#FFFFFF", "bottom"]] },
    TUR: { size: [3, 2], desc: "Red, with a white crescent and a white star.", draw: [
      ["rect", 0, 0, 3, 2, "#E30A17"], ["circle", 1, 1, 0.5, "#FFFFFF"], ["circle", 1.125, 1, 0.4, "#E30A17"], ["star", 1.70, 1, 0.25, "#FFFFFF", -90]] },
    // Africa
    CIV: { size: [3, 2], desc: "Three vertical stripes: orange, white, and green.", draw: [["v", ["#F77F00", "#FFFFFF", "#009E60"]]] },
    MLI: { size: [3, 2], desc: "Three vertical stripes: green, yellow, and red.", draw: [["v", ["#14B53A", "#FCD116", "#CE1126"]]] },
    GIN: { size: [3, 2], desc: "Three vertical stripes: red, yellow, and green.", draw: [["v", ["#CE1126", "#FCD116", "#009460"]]] },
    NGA: { size: [2, 1], desc: "Three vertical stripes: green, white, and green.", draw: [["v", ["#008751", "#FFFFFF", "#008751"]]] },
    SLE: { size: [3, 2], desc: "Three horizontal stripes: green, white, and blue.", draw: [["h", ["#1EB53A", "#FFFFFF", "#0072C6"]]] },
    GAB: { size: [4, 3], desc: "Three horizontal stripes: green, yellow, and blue.", draw: [["h", ["#009E60", "#FCD116", "#3A75C4"]]] },
    BWA: { size: [3, 2], desc: "Light blue, with a black band edged in white across the middle.", draw: [["h", ["#75AADB", "#FFFFFF", "#000000", "#FFFFFF", "#75AADB"], [9, 1, 4, 1, 9]]] },
    MUS: { size: [3, 2], desc: "Four horizontal stripes: red, blue, yellow, and green.", draw: [["h", ["#EA2839", "#1A206D", "#FFD500", "#00A551"]]] },
    GMB: { size: [3, 2], desc: "Red over green, with a blue band edged in white across the middle.", draw: [["h", ["#CE1126", "#FFFFFF", "#0C1C8C", "#FFFFFF", "#3A7728"], [6, 1, 4, 1, 6]]] },
    NER: { size: [7, 6], desc: "Three horizontal stripes: orange, white, and green, with an orange disc in the center.", draw: [["h", ["#E05206", "#FFFFFF", "#0DB02B"]], ["circle", 3.5, 3, 0.65, "#E05206"]] },
    CMR: { size: [3, 2], desc: "Three vertical stripes: green, red, and yellow, with a yellow star in the center.", draw: [["v", ["#007A5E", "#CE1126", "#FCD116"]], ["star", 1.5, 1.03, 0.35, "#FCD116"]] },
    SEN: { size: [3, 2], desc: "Three vertical stripes: green, yellow, and red, with a green star in the center.", draw: [["v", ["#00853F", "#FDEF42", "#E31B23"]], ["star", 1.5, 1.03, 0.35, "#00853F"]] },
    GHA: { size: [3, 2], desc: "Three horizontal stripes: red, gold, and green, with a black star in the center.", draw: [["h", ["#CE1126", "#FCD116", "#006B3F"]], ["star", 1.5, 1.03, 0.36, "#000000"]] },
    BFA: { size: [3, 2], desc: "Red over green, with a yellow star in the center.", draw: [["h", ["#EF2B2D", "#009E49"]], ["star", 1.5, 1.04, 0.44, "#FCD116"]] },
    GNB: { size: [2, 1], desc: "A red band with a black star at the hoist; yellow over green beside it.", draw: [["rect", 0, 0, 2, 0.5, "#FCD116"], ["rect", 0, 0.5, 2, 0.5, "#009E49"], ["rect", 0, 0, 2 / 3, 1, "#CE1126"], ["star", 1 / 3, 0.51, 0.19, "#000000"]] },
    BEN: { size: [3, 2], desc: "A green band at the hoist; yellow over red beside it.", draw: [["rect", 0, 0, 3, 1, "#FCD116"], ["rect", 0, 1, 3, 1, "#E8112D"], ["rect", 0, 0, 1.2, 2, "#008751"]] },
    MDG: { size: [3, 2], desc: "A white band at the hoist; red over green beside it.", draw: [["rect", 0, 0, 3, 1, "#FC3D32"], ["rect", 0, 1, 3, 1, "#007E3A"], ["rect", 0, 0, 1, 2, "#FFFFFF"]] },
    SDN: { size: [2, 1], desc: "Three horizontal stripes: red, white, and black, with a green triangle at the hoist.", draw: [["h", ["#D21034", "#FFFFFF", "#000000"]], ["poly", [[0, 0], [2 / 3, 0.5], [0, 1]], "#007229"]] },
    DJI: { size: [3, 2], desc: "Light blue over green, with a white triangle at the hoist holding a red star.", draw: [["h", ["#6AB2E7", "#12AD2B"]], ["poly", [[0, 0], [1.732, 1], [0, 2]], "#FFFFFF"], ["star", 0.58, 1.03, 0.36, "#D7141A"]] },
    SOM: { size: [3, 2], desc: "Light blue, with a white star in the center.", draw: [["rect", 0, 0, 3, 2, "#4189DD"], ["star", 1.5, 1.06, 0.59, "#FFFFFF"]] },
    CAF: { size: [3, 2], desc: "Four horizontal stripes: blue, white, green, and yellow, crossed by a red band, with a yellow star in the upper hoist.", draw: [["h", ["#003082", "#FFFFFF", "#289728", "#FFCE00"]], ["rect", 1.25, 0, 0.5, 2, "#D21034"], ["star", 0.5, 0.25, 0.2, "#FFCE00"]] },
    TGO: { size: [8.09, 5], desc: "Five horizontal stripes of green and yellow, with a red square holding a white star in the upper hoist.", draw: [["h", ["#006A4E", "#FFCE00", "#006A4E", "#FFCE00", "#006A4E"]], ["rect", 0, 0, 3, 3, "#D21034"], ["star", 1.5, 1.5, 1.0, "#FFFFFF"]] },
    COG: { size: [3, 2], desc: "Split diagonally: green in the upper hoist, red in the lower fly, with a yellow band between.", draw: [["rect", 0, 0, 3, 2, "#FBDE4A"], ["poly", [[0, 0], [2, 0], [0, 2]], "#009543"], ["poly", [[3, 0], [3, 2], [1, 2]], "#DC241F"]] },
    // Asia
    YEM: { size: [3, 2], desc: "Three horizontal stripes: red, white, and black.", draw: [["h", ["#CE1126", "#FFFFFF", "#000000"]]] },
    PLW: { size: [8, 5], desc: "Light blue, with a yellow disc set a little toward the hoist.", draw: [["rect", 0, 0, 8, 5, "#4AADD6"], ["circle", 3.5, 2.5, 1.25, "#FFDE00"]] },
    JPN: { size: [3, 2], desc: "White, with a red disc in the center.", draw: [["rect", 0, 0, 3, 2, "#FFFFFF"], ["circle", 1.5, 1, 0.6, "#BC002D"]] },
    BGD: { size: [5, 3], desc: "Green, with a red disc set a little toward the hoist.", draw: [["rect", 0, 0, 5, 3, "#006A4E"], ["circle", 2.25, 1.5, 1, "#F42A41"]] },
    LAO: { size: [3, 2], desc: "Red, a wide blue band, and red, with a white disc in the center.", draw: [["h", ["#CE1126", "#002868", "#CE1126"], [1, 2, 1]], ["circle", 1.5, 1, 0.4, "#FFFFFF"]] },
    THA: { size: [3, 2], desc: "Stripes of red, white, a wide blue band, white, and red.", draw: [["h", ["#A51931", "#F4F5F8", "#2D2A4A", "#F4F5F8", "#A51931"], [1, 1, 2, 1, 1]]] },
    VNM: { size: [3, 2], desc: "Red, with a large yellow star in the center.", draw: [["rect", 0, 0, 3, 2, "#DA251D"], ["star", 1.5, 1, 0.6, "#FFFF00"]] },
    MMR: { size: [3, 2], desc: "Three horizontal stripes: yellow, green, and red, with a large white star across them.", draw: [["h", ["#FECB00", "#34B233", "#EA2839"]], ["star", 1.5, 1.07, 0.79, "#FFFFFF"]] },
    KWT: { size: [2, 1], desc: "Three horizontal stripes: green, white, and red, with a black trapezoid at the hoist.", draw: [["h", ["#007A3D", "#FFFFFF", "#CE1126"]], ["poly", [[0, 0], [0.5, 1 / 3], [0.5, 2 / 3], [0, 1]], "#000000"]] },
    ARE: { size: [2, 1], desc: "A red band at the hoist; green, white, and black stripes beside it.", draw: [["h", ["#00732F", "#FFFFFF", "#000000"]], ["rect", 0, 0, 0.5, 1, "#FF0000"]] },
    PRK: { size: [2, 1], desc: "Blue, a thin white stripe, a wide red band, a thin white stripe, and blue, with a white disc holding a red star toward the hoist.", draw: [["h", ["#024FA2", "#FFFFFF", "#ED1C27", "#FFFFFF", "#024FA2"], [6, 1, 15, 1, 6]], ["circle", 0.72, 0.5, 0.19, "#FFFFFF"], ["star", 0.72, 0.51, 0.19, "#ED1C27"]] },
    CHN: { size: [30, 20], desc: "Red, with one large and four small yellow stars in the upper hoist.", draw: [
      ["rect", 0, 0, 30, 20, "#EE1C25"], ["star", 5, 5, 3, "#FFFF00"],
      ["star", 10, 2, 1, "#FFFF00", 239.04], ["star", 12, 4, 1, "#FFFF00", 261.87], ["star", 12, 7, 1, "#FFFF00", 286.70], ["star", 10, 9, 1, "#FFFF00", 308.66]] },
    // The Americas
    COL: { size: [3, 2], desc: "A wide yellow stripe over blue and red stripes.", draw: [["h", ["#FCD116", "#003893", "#CE1126"], [2, 1, 1]]] },
    SUR: { size: [3, 2], desc: "Green, white, a wide red band, white, and green, with a yellow star in the center.", draw: [["h", ["#377E3F", "#FFFFFF", "#B40A2D", "#FFFFFF", "#377E3F"], [2, 1, 4, 1, 2]], ["star", 1.5, 1, 0.26, "#ECC81D"]] },
    BHS: { size: [2, 1], desc: "Aquamarine, gold, and aquamarine stripes, with a black triangle at the hoist.", draw: [["h", ["#00778B", "#FFC72C", "#00778B"]], ["poly", [[0, 0], [0.866, 0.5], [0, 1]], "#000000"]] },
    JAM: { size: [2, 1], desc: "A gold diagonal cross, with green above and below and black at the hoist and fly.", draw: [
      ["rect", 0, 0, 2, 1, "#009B3A"], ["poly", [[0, 0], [1, 0.5], [0, 1]], "#000000"], ["poly", [[2, 0], [1, 0.5], [2, 1]], "#000000"],
      ["band", 0, 0, 2, 1, 0.15, "#FED100"], ["band", 0, 1, 2, 0, 0.15, "#FED100"]] },
    CUB: { size: [2, 1], desc: "Five blue and white stripes, with a red triangle at the hoist holding a white star.", draw: [["h", ["#002A8F", "#FFFFFF", "#002A8F", "#FFFFFF", "#002A8F"]], ["poly", [[0, 0], [0.866, 0.5], [0, 1]], "#CF142B"], ["star", 0.289, 0.5, 0.16, "#FFFFFF"]] },
    PAN: { size: [3, 2], desc: "Four quarters: white with a blue star, red, blue, and white with a red star.", draw: [["rect", 0, 0, 3, 2, "#FFFFFF"], ["rect", 1.5, 0, 1.5, 1, "#DA121A"], ["rect", 0, 1, 1.5, 1, "#072357"], ["star", 0.75, 0.53, 0.3, "#072357"], ["star", 2.25, 1.53, 0.3, "#DA121A"]] },
    CHL: { size: [3, 2], desc: "White over red, with a blue square holding a white star in the upper hoist.", draw: [["h", ["#FFFFFF", "#D52B1E"]], ["rect", 0, 0, 1, 1, "#0039A6"], ["star", 0.5, 0.52, 0.3, "#FFFFFF"]] },
    TTO: { size: [5, 3], desc: "Red, with a black diagonal band edged in white.", draw: [["rect", 0, 0, 5, 3, "#CE1126"], ["band", 0, 0, 5, 3, 1.0, "#FFFFFF"], ["band", 0, 0, 5, 3, 0.7, "#000000"]] },
    GUY: { size: [5, 3], desc: "Green, with a yellow arrowhead edged in white and a red triangle edged in black, all pointing from the hoist.", draw: [
      ["rect", 0, 0, 5, 3, "#009E49"], ["poly", [[0, 0], [5, 1.5], [0, 3]], "#FFFFFF"], ["poly", [[0, 0.12], [4.6, 1.5], [0, 2.88]], "#FCD116"],
      ["poly", [[0, 0], [2.5, 1.5], [0, 3]], "#000000"], ["poly", [[0, 0.2], [2.25, 1.5], [0, 2.8]], "#CE1126"]] },
    // Oceania
    TON: { size: [2, 1], desc: "Red, with a white rectangle holding a red cross in the upper hoist.", draw: [["rect", 0, 0, 2, 1, "#C10000"], ["rect", 0, 0, 0.83, 0.5, "#FFFFFF"], ["rect", 0.355, 0.07, 0.12, 0.36, "#C10000"], ["rect", 0.235, 0.19, 0.36, 0.12, "#C10000"]] },
    FSM: { size: [19, 10], desc: "Light blue, with four white stars set in a diamond.", draw: [["rect", 0, 0, 19, 10, "#75B2DD"], ["star", 9.5, 2.4, 1.3, "#FFFFFF"], ["star", 9.5, 7.6, 1.3, "#FFFFFF", 180], ["star", 6.9, 5, 1.3, "#FFFFFF", -90], ["star", 12.1, 5, 1.3, "#FFFFFF", 90]] }
  };
  if (typeof module === "object" && module.exports) module.exports = FLAGS;
  else root.CB_BEARINGS_FLAGS = FLAGS;
})(typeof self !== "undefined" ? self : this);
