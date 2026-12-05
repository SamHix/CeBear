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

  // ==========================================================================
  // Microscopic. Units noted per shape (nm or µm or mm).
  // ==========================================================================

  // Points on a circle, for spikes and rings: [x, y] at angle a (degrees).
  function onCircle(cx, cy, r, a) {
    var t = a * Math.PI / 180;
    return [cx + r * Math.cos(t), cy + r * Math.sin(t)];
  }

  // Short spikes all round a ball: each a line from r0 to r1, with an
  // optional knob of radius k at the tip.
  function spikes(cx, cy, r0, r1, n, width, k, phase) {
    var parts = [];
    var knobs = [];
    for (var i = 0; i < n; i++) {
      var a = (phase || 0) + i * 360 / n;
      var p0 = onCircle(cx, cy, r0, a), p1 = onCircle(cx, cy, r1 - (k || 0), a);
      parts.push(open(p0[0], p0[1], p1[0], p1[1]));
      if (k) {
        var c = onCircle(cx, cy, r1 - k, a);
        knobs.push(circle(c[0], c[1], k));
      }
    }
    return { lines: line.apply(null, [width].concat(parts)), knobs: knobs };
  }

  // Buckyball (C60), nm: a ball of hexagons and pentagons.
  (function () {
    var r = 0.355, c = r;
    var pent = [], spokes = [];
    for (var i = 0; i < 5; i++) {
      var p = onCircle(c, c, 0.12, 90 + i * 72);
      pent.push(p[0], p[1]);
      var q = onCircle(c, c, 0.27, 90 + i * 72);
      spokes.push(open(p[0], p[1], q[0], q[1]));
      var a = onCircle(c, c, 0.27, 90 + i * 72), b = onCircle(c, c, 0.27, 90 + (i + 1) * 72);
      var m = onCircle(c, c, 0.33, 126 + i * 72);
      spokes.push(open(a[0], a[1], m[0], m[1], b[0], b[1]));
    }
    def("buckyball", 0.71, 0.71, [
      fill(circle(c, c, r)),
      dline.apply(null, [0.022, poly.apply(null, pent)].concat(spokes))
    ]);
  })();

  // DNA double helix, nm: 2 wide, two full turns (6.8) tall.
  (function () {
    var a = [], b = [], rungs = [];
    var top = 6.8 - 0.175, bot = 0.175;
    for (var y = bot; y <= top + 1e-9; y += 0.17) {
      var t = (y - bot) / 3.4 * Math.PI * 2;
      a.push(1 + 0.825 * Math.sin(t), y);
      b.push(1 + 0.825 * Math.sin(t + Math.PI * 0.75), y);
    }
    for (var k = 0; k < 18; k++) {
      var yy = bot + 0.18 + k * 0.36;
      var tt = (yy - bot) / 3.4 * Math.PI * 2;
      rungs.push(open(1 + 0.825 * Math.sin(tt), yy, 1 + 0.825 * Math.sin(tt + Math.PI * 0.75), yy));
    }
    def("dna", 2, 6.8, [
      line.apply(null, [0.12].concat(rungs)),
      line(0.35, curve.apply(null, a), curve.apply(null, b))
    ]);
  })();

  // Flu virus, nm: a ball 100 across, spikes included.
  (function () {
    var sp = spikes(50, 50, 36, 50, 26, 3.2, 2.6, 4);
    def("virus-flu", 100, 100, [fill(circle(50, 50, 38)), sp.lines, fill.apply(null, sp.knobs)]);
  })();

  // Coronavirus particle, nm: club-shaped spikes.
  (function () {
    var sp = spikes(50, 50, 33, 50, 18, 4, 4.6, 10);
    def("virus-corona", 100, 100, [fill(circle(50, 50, 34)), sp.lines, fill.apply(null, sp.knobs), detail(circle(38, 58, 4), circle(60, 40, 3.5), circle(56, 64, 3))]);
  })();

  // Tobacco mosaic virus, nm: a rod 300 by 18.
  (function () {
    var bands = [];
    for (var x = 12; x < 296; x += 12) bands.push(open(x, 2.5, x + 5, 15.5));
    def("virus-rod", 300, 18, [fill(rect(0, 0, 300, 18, 3)), dline.apply(null, [1.6].concat(bands))]);
  })();

  // Bacteriophage T4, nm: head, collar, tail, baseplate, six legs.
  def("phage", 140, 200, [
    fill(
      poly(70, 200, 98, 186, 98, 140, 70, 124, 42, 140, 42, 186), // head
      rect(58, 112, 24, 12, 2),                                   // collar
      rect(62, 34, 16, 80, 3),                                    // tail sheath
      poly(46, 24, 94, 24, 84, 36, 56, 36)                        // baseplate
    ),
    detail(poly(70, 192, 90, 181, 90, 144, 70, 132, 50, 144, 50, 181)),
    dline(2, open(62, 46, 78, 46), open(62, 58, 78, 58), open(62, 70, 78, 70), open(62, 82, 78, 82), open(62, 94, 78, 94)),
    line(4, curve(50, 28, 26, 46, 4, 2), curve(56, 28, 44, 40, 30, 2), curve(64, 26, 60, 14, 56, 2),
      curve(90, 28, 114, 46, 136, 2), curve(84, 28, 96, 40, 110, 2), curve(76, 26, 80, 14, 84, 2))
  ]);

  // Prochlorococcus, µm: a round cell with folded inner membranes.
  def("cell-round", 0.6, 0.6, [
    fill(circle(0.3, 0.3, 0.3)),
    dline(0.025, curve(0.1, 0.3, 0.3, 0.5, 0.5, 0.3), curve(0.14, 0.24, 0.3, 0.42, 0.46, 0.24), curve(0.18, 0.18, 0.3, 0.34, 0.42, 0.18))
  ]);

  // E. coli, µm: a rod 2 long with short hairs.
  (function () {
    var hairs = [];
    for (var i = 0; i < 9; i++) {
      var x = 0.25 + i * 0.19;
      hairs.push(curve(x, 0.62, x + 0.04, 0.7, x, 0.78), curve(x + 0.08, 0.18, x + 0.12, 0.1, x + 0.08, 0.02));
    }
    def("ecoli", 2, 0.8, [fill(rect(0, 0.15, 2, 0.5, 0.25)), line.apply(null, [0.03].concat(hairs)), detail(ellipse(1, 0.4, 0.45, 0.09))]);
  })();

  // Red blood cell, µm: a dimpled disc seen face on.
  def("rbc", 7.5, 7.5, [fill(circle(3.75, 3.75, 3.75)), detail(circle(3.75, 3.75, 1.5))]);

  // Neutrophil, µm: a round white blood cell with a three-lobed nucleus.
  def("wbc", 12, 12, [fill(blob(6, 0, 9.6, 1.4, 12, 5.2, 11.4, 9.2, 7.8, 12, 3.6, 11.4, 0.4, 8.6, 0.2, 3.8, 2.6, 1)), detail(circle(4, 6.6, 1.9), circle(7.4, 7.8, 1.8), circle(7, 4.2, 1.7), rect(4.5, 5.6, 2.6, 1.4, 0.6))]);

  // Ragweed pollen, µm: a spiky ball 20 across, spines included.
  (function () {
    var sp = spikes(10, 10, 8, 10, 22, 0.7, 0, 0);
    def("pollen", 20, 20, [fill(circle(10, 10, 8.4)), sp.lines, detail(circle(7, 12, 1.1), circle(12.5, 7.5, 1.1), circle(12, 12.6, 0.9))]);
  })();

  // Sperm cell, µm: head, midpiece, and a long wavy tail, 55 in all.
  (function () {
    var tail = [];
    for (var x = 9; x <= 54.4; x += 1.5) tail.push(x, 1.7 + 1.3 * Math.sin((x - 9) / 6.5) * Math.min(1, (x - 9) / 12));
    def("sperm", 55, 3.4, [fill(ellipse(2.6, 1.7, 2.6, 1.7), rect(4.6, 1.1, 4.8, 1.2, 0.5)), line(0.6, curve.apply(null, tail))]);
  })();

  // Human egg cell, µm: a ball 100 across with its clear coat and nucleus.
  def("egg-cell", 100, 100, [fill(circle(50, 50, 50)), detail(ring(50, 50, 47, 47, 6), circle(58, 56, 11))]);

  // Dust mite, mm: an oval body with eight legs, seen from above.
  def("mite", 0.3, 0.26, [
    fill(ellipse(0.15, 0.13, 0.12, 0.085), ellipse(0.275, 0.13, 0.025, 0.03)),
    line(0.016, curve(0.08, 0.19, 0.05, 0.23, 0.008, 0.252), curve(0.12, 0.2, 0.11, 0.236, 0.09, 0.252), curve(0.18, 0.2, 0.2, 0.236, 0.22, 0.252), curve(0.22, 0.19, 0.25, 0.22, 0.27, 0.245),
      curve(0.08, 0.07, 0.05, 0.03, 0.008, 0.008), curve(0.12, 0.06, 0.11, 0.024, 0.09, 0.008), curve(0.18, 0.06, 0.2, 0.024, 0.22, 0.008), curve(0.22, 0.07, 0.25, 0.04, 0.27, 0.015)),
    dline(0.008, curve(0.09, 0.13, 0.15, 0.15, 0.21, 0.13))
  ]);

  // Tardigrade, mm: a plump barrel on four pairs of stubby legs.
  def("tardigrade", 0.5, 0.2, [
    fill(blob(0, 0.1, 0.05, 0.165, 0.18, 0.2, 0.33, 0.195, 0.45, 0.17, 0.5, 0.11, 0.47, 0.06, 0.36, 0.045, 0.2, 0.045, 0.07, 0.05),
      rect(0.07, 0, 0.055, 0.08, 0.025), rect(0.17, 0, 0.055, 0.08, 0.025), rect(0.27, 0, 0.055, 0.08, 0.025), rect(0.37, 0, 0.055, 0.08, 0.025)),
    detail(circle(0.455, 0.125, 0.012)),
    dline(0.008, curve(0.15, 0.19, 0.16, 0.12, 0.15, 0.07), curve(0.25, 0.198, 0.26, 0.12, 0.25, 0.06), curve(0.35, 0.19, 0.36, 0.12, 0.35, 0.065))
  ]);

  // Paramecium, mm: a slipper-shaped cell fringed with cilia.
  (function () {
    var cilia = [];
    for (var x = 0.05; x <= 0.2; x += 0.0125) {
      cilia.push(open(x, 0.072, x - 0.004, 0.088), open(x, 0.016, x - 0.004, 0.002));
    }
    def("paramecium", 0.25, 0.09, [
      fill(blob(0, 0.045, 0.04, 0.072, 0.12, 0.078, 0.2, 0.07, 0.25, 0.05, 0.24, 0.028, 0.19, 0.012, 0.12, 0.012, 0.05, 0.016)),
      line.apply(null, [0.003].concat(cilia)),
      detail(ellipse(0.12, 0.045, 0.028, 0.014), circle(0.05, 0.05, 0.008), circle(0.2, 0.045, 0.008))
    ]);
  })();

  // Eyelash mite (Demodex), mm: a long tapering body, legs at the front.
  def("demodex", 0.35, 0.052, [
    fill(blob(0.004, 0.035, 0.03, 0.05, 0.1, 0.052, 0.2, 0.045, 0.3, 0.036, 0.346, 0.03, 0.3, 0.022, 0.2, 0.02, 0.1, 0.018, 0.03, 0.022)),
    line(0.007, open(0.04, 0.02, 0.035, 0.004), open(0.06, 0.02, 0.058, 0.004), open(0.08, 0.02, 0.08, 0.004), open(0.1, 0.02, 0.102, 0.004))
  ]);

  // ==========================================================================
  // Small creatures. Millimeters unless noted.
  // ==========================================================================

  // An insect leg: a bent line from the body (x, y) down to the ground.
  function leg(x, y, kx, ky, fx) {
    return curve(x, y, kx, ky, fx, 0.04 * Math.abs(ky));
  }

  // Wingless male fairyfly: head, thorax, waist, abdomen, six legs. mm.
  def("fairyfly", 0.139, 0.07, [
    fill(ellipse(0.124, 0.048, 0.015, 0.014), ellipse(0.093, 0.047, 0.022, 0.017), ellipse(0.04, 0.044, 0.038, 0.02), rect(0.066, 0.042, 0.012, 0.008, 0.003)),
    line(0.0035, open(0.1, 0.035, 0.11, 0.015, 0.118, 0.002), open(0.09, 0.033, 0.088, 0.014, 0.082, 0.002), open(0.08, 0.034, 0.066, 0.016, 0.054, 0.002),
      open(0.128, 0.06, 0.134, 0.068, 0.137, 0.063))
  ]);

  // Cat flea, mm: a tall, narrow body with long jumping legs.
  def("flea", 2.5, 1.9, [
    fill(blob(0.05, 0.95, 0.25, 1.55, 0.9, 1.88, 1.7, 1.75, 2.3, 1.35, 2.45, 0.9, 2.2, 0.62, 1.4, 0.55, 0.6, 0.6, 0.15, 0.7)),
    line(0.13, curve(0.5, 0.7, 0.2, 0.35, 0.08, 0.07), curve(1.1, 0.6, 1.0, 0.3, 0.9, 0.07), curve(1.8, 0.65, 2.0, 0.35, 2.3, 0.07)),
    dline(0.05, curve(0.7, 1.75, 0.9, 1.3, 0.8, 0.7), curve(1.2, 1.85, 1.35, 1.3, 1.25, 0.6), curve(1.7, 1.75, 1.85, 1.3, 1.75, 0.65)),
    detail(circle(0.35, 1.05, 0.08))
  ]);

  // A fly, mm (house fly, fruit fly): head, thorax, abdomen, a wing.
  def("fly", 6.5, 4.6, [
    fill(ellipse(5.7, 2.9, 0.8, 1.0), ellipse(4.1, 3.0, 1.2, 1.25), ellipse(1.9, 2.6, 1.9, 1.15),
      blob(3.5, 3.9, 2.4, 4.5, 0.6, 4.55, 0.25, 4.25, 1.6, 3.85)),
    line(0.22, curve(4.8, 2.0, 5.4, 1.0, 5.9, 0.11), curve(4.2, 1.9, 4.2, 0.9, 3.9, 0.11), curve(3.6, 2.0, 2.9, 1.0, 2.3, 0.11)),
    detail(ellipse(5.9, 3.15, 0.45, 0.6))
  ]);

  // Seven-spot ladybird, mm: a dome on short legs, seen from the side.
  def("ladybird", 5.6, 4.2, [
    fill(path("M0 1.1 C0 3.6 1.3 4.2 2.4 4.2 C3.7 4.2 4.7 3.4 4.7 1.1 Z"), ellipse(4.95, 1.45, 0.65, 0.6)),
    line(0.22, curve(0.7, 1.1, 0.4, 0.5, 0.1, 0.11), curve(2.2, 1.1, 2.1, 0.5, 1.9, 0.11), curve(3.7, 1.1, 4.0, 0.5, 4.3, 0.11)),
    detail(circle(1.1, 2.4, 0.42), circle(2.5, 3.1, 0.42), circle(3.7, 2.3, 0.4), circle(2.0, 1.65, 0.3)),
    dline(0.12, curve(0.3, 3.0, 1.7, 3.95, 3.5, 3.75))
  ]);

  // Honeybee worker, mm: head, fuzzy thorax, striped abdomen, wings up.
  def("bee", 13, 8.2, [
    fill(ellipse(11.8, 4.1, 1.2, 1.45), ellipse(9.2, 4.2, 2.1, 2.0), blob(7.2, 4.4, 5.6, 5.7, 2.6, 5.1, 0.2, 3.6, 2.4, 2.2, 5.6, 2.6),
      blob(8.6, 5.8, 7.4, 8.0, 5.0, 8.2, 4.4, 7.6, 6.6, 6.2)),
    line(0.4, curve(10.2, 2.6, 10.8, 1.5, 11.4, 0.2), curve(9.2, 2.4, 9.0, 1.2, 8.5, 0.2), curve(8.3, 2.6, 7.6, 1.3, 6.8, 0.2)),
    detail(rect(5.3, 2.3, 0.7, 3.0, 0.3), rect(3.6, 2.3, 0.7, 2.8, 0.3), rect(2.0, 2.6, 0.6, 2.2, 0.3), circle(12.2, 4.4, 0.38))
  ]);

  // An ant, mm: head, thorax, waist, abdomen; elbowed feelers up front.
  def("ant", 4, 2.2, [
    fill(ellipse(3.55, 1.35, 0.42, 0.38), blob(2.0, 1.3, 2.4, 1.55, 3.1, 1.5, 3.15, 1.2, 2.5, 1.0, 2.0, 1.05), circle(1.75, 1.2, 0.22), ellipse(0.8, 1.2, 0.8, 0.55)),
    line(0.12, curve(2.95, 1.1, 3.4, 0.6, 3.75, 0.06), curve(2.65, 1.05, 2.7, 0.55, 2.55, 0.06), curve(2.3, 1.05, 1.9, 0.5, 1.5, 0.06),
      open(3.75, 1.6, 3.6, 2.05, 3.94, 2.14))
  ]);

  // Monarch butterfly, cm, from above: wingspan across.
  def("butterfly", 9.5, 5.6, [
    fill(blob(4.75, 3.2, 3.6, 4.9, 1.5, 5.6, 0.05, 5.1, 0.3, 3.6, 2.2, 2.9),
      blob(4.75, 3.2, 5.9, 4.9, 8.0, 5.6, 9.45, 5.1, 9.2, 3.6, 7.3, 2.9),
      blob(4.75, 2.9, 3.0, 2.8, 1.4, 1.9, 1.7, 0.4, 3.2, 0.05, 4.4, 1.0),
      blob(4.75, 2.9, 6.5, 2.8, 8.1, 1.9, 7.8, 0.4, 6.3, 0.05, 5.1, 1.0)),
    detail(circle(1.0, 4.9, 0.18), circle(1.6, 5.15, 0.15), circle(8.5, 4.9, 0.18), circle(7.9, 5.15, 0.15), circle(2.0, 0.6, 0.15), circle(7.5, 0.6, 0.15)),
    dline(0.08, curve(4.4, 3.1, 2.6, 4.2, 1.0, 4.4), curve(5.1, 3.1, 6.9, 4.2, 8.5, 4.4), curve(4.4, 2.6, 3.1, 1.6, 2.5, 0.7), curve(5.1, 2.6, 6.4, 1.6, 7.0, 0.7)),
    line(0.22, open(4.75, 1.0, 4.75, 4.2))
  ]);

  // Emperor dragonfly, cm, from the side: long tail, big eyes, wings.
  def("dragonfly", 7.8, 2.5, [
    fill(rect(0, 1.0, 5.2, 0.32, 0.16), ellipse(5.9, 1.2, 0.85, 0.45), circle(7.35, 1.3, 0.45),
      ellipse(4.3, 2.0, 2.4, 0.35), ellipse(6.4, 2.1, 1.3, 0.4)),
    line(0.08, curve(6.2, 0.9, 6.3, 0.4, 6.6, 0.04), curve(5.7, 0.85, 5.6, 0.4, 5.4, 0.04)),
    dline(0.05, open(2.2, 2.0, 6.4, 2.05))
  ]);

  // A frog sitting, from the side; length is snout to rump. cm.
  def("frog", 2, 1.25, [
    fill(blob(0.05, 0.55, 0.15, 0.95, 0.55, 1.2, 1.1, 1.1, 1.65, 0.8, 1.98, 0.42, 1.8, 0.2, 1.2, 0.08, 0.5, 0.12),
      ellipse(1.45, 0.62, 0.42, 0.3), rect(0.55, 0, 0.6, 0.12, 0.06), rect(1.3, 0, 0.5, 0.1, 0.05)),
    fill(circle(1.62, 1.05, 0.2)),
    detail(circle(1.64, 1.06, 0.09)),
    dline(0.04, curve(1.9, 0.48, 1.7, 0.42, 1.5, 0.48))
  ]);

  // American cockroach, cm: low and long, legs under, feelers swept back.
  def("roach", 4, 1.3, [
    fill(blob(0.05, 0.5, 0.4, 0.82, 1.6, 0.95, 3.0, 0.85, 3.65, 0.6, 3.45, 0.38, 2.2, 0.3, 0.8, 0.3)),
    fill(ellipse(3.75, 0.5, 0.25, 0.22)),
    line(0.07, curve(3.1, 0.4, 3.4, 0.15, 3.7, 0.04), curve(2.4, 0.35, 2.3, 0.15, 2.0, 0.04), curve(1.6, 0.35, 1.2, 0.2, 0.8, 0.04),
      curve(3.85, 0.62, 3.1, 1.15, 1.6, 1.26)),
    dline(0.04, curve(3.3, 0.78, 2.0, 0.62, 0.6, 0.62))
  ]);

  // A tiny chameleon, mm: body, curled tail tip, legs gripping.
  def("chameleon", 22, 8.4, [
    fill(blob(9.2, 6.4, 11.5, 8.0, 14.6, 8.4, 17.4, 7.6, 20.2, 6.4, 21.9, 4.8, 20.8, 3.9, 18.0, 3.6, 14.0, 3.1, 10.5, 3.3),
      blob(9.6, 5.6, 6.0, 5.2, 2.4, 4.6, 0.6, 3.8, 0.1, 2.6, 0.9, 1.8, 1.9, 2.4, 1.3, 3.1, 3.0, 3.8, 6.6, 4.2, 9.8, 4.2)),
    line(0.9, curve(18.4, 4.0, 19.0, 2.0, 18.0, 0.45), curve(12.5, 3.6, 12.0, 2.0, 13.0, 0.45)),
    detail(circle(20.0, 5.6, 0.8))
  ]);

  // ==========================================================================
  // Animals, side view, facing right. Meters. Heights run to the point
  // that's measured (the shoulder, the top of the head); lengths run from
  // the tip of the nose to the end of the body or tail, as noted.
  // ==========================================================================

  // African bush elephant: shoulder height, the highest point of its back.
  def("elephant", 5.0, 3.2, [
    fill(
      blob(0.3, 1.55, 0.35, 2.45, 1.0, 2.85, 2.1, 2.85, 2.9, 3.18, 3.5, 3.05, 3.75, 2.4, 3.5, 1.45, 2.2, 1.25, 0.9, 1.3),
      rect(0.5, 0, 0.6, 1.8, 0.12), rect(1.3, 0, 0.6, 1.7, 0.12), rect(2.55, 0, 0.62, 1.8, 0.12), rect(3.2, 0, 0.6, 1.8, 0.12),
      blob(3.35, 2.1, 3.55, 3.0, 4.15, 3.05, 4.5, 2.6, 4.5, 2.0, 4.2, 1.7)
    ),
    line(0.34, curve(4.35, 2.0, 4.6, 1.3, 4.55, 0.6, 4.78, 0.2)),
    line(0.07, curve(0.42, 2.4, 0.15, 1.9, 0.06, 1.35)),
    detail(blob(3.35, 2.85, 3.85, 2.95, 4.05, 2.35, 3.8, 1.65, 3.4, 1.85)),
    dline(0.12, curve(4.3, 1.85, 4.55, 1.5, 4.85, 1.55))
  ]);

  // Giraffe: total height to the top of the ossicones (the horns).
  def("giraffe", 3.4, 5.2, [
    fill(
      blob(0.3, 2.3, 0.45, 2.95, 1.3, 3.25, 2.1, 3.3, 2.45, 2.95, 2.3, 2.2, 1.4, 2.1),
      rect(0.45, 0, 0.18, 2.4, 0.08), rect(0.8, 0, 0.18, 2.4, 0.08), rect(1.95, 0, 0.18, 2.6, 0.08), rect(2.25, 0, 0.18, 2.6, 0.08),
      poly(1.95, 3.0, 2.45, 2.75, 2.85, 4.55, 2.65, 4.75),
      blob(2.55, 4.55, 2.75, 4.95, 3.1, 4.9, 3.38, 4.62, 3.3, 4.48, 2.85, 4.42),
      rect(2.62, 4.85, 0.05, 0.35, 0.025), rect(2.76, 4.85, 0.05, 0.33, 0.025)
    ),
    line(0.05, curve(0.36, 2.9, 0.15, 2.4, 0.1, 1.7)),
    detail(circle(0.9, 2.65, 0.14), circle(1.35, 2.95, 0.13), circle(1.7, 2.5, 0.14), circle(1.15, 2.35, 0.1), circle(2.05, 2.95, 0.12),
      circle(2.4, 3.45, 0.08), circle(2.55, 3.95, 0.08), circle(2.67, 4.35, 0.06), circle(2.95, 4.72, 0.04))
  ]);

  // A horse grazing, so its withers are the highest point.
  def("horse", 2.4, 1.6, [
    fill(
      blob(0.25, 1.05, 0.35, 1.45, 0.9, 1.5, 1.55, 1.6, 1.85, 1.45, 1.85, 1.0, 1.2, 0.85, 0.5, 0.85),
      rect(0.35, 0, 0.13, 1.0, 0.05), rect(0.58, 0, 0.13, 1.0, 0.05), rect(1.5, 0, 0.13, 1.0, 0.05), rect(1.72, 0, 0.13, 1.0, 0.05),
      poly(1.55, 1.5, 1.85, 1.55, 2.2, 0.55, 1.95, 0.5),
      blob(1.95, 0.6, 2.2, 0.68, 2.4, 0.2, 2.25, 0.08, 2.05, 0.25)
    ),
    line(0.09, curve(0.3, 1.3, 0.06, 1.0, 0.07, 0.55)),
    detail(circle(2.17, 0.5, 0.025))
  ]);

  // A Labrador sniffing the ground: shoulder height.
  def("dog", 0.95, 0.58, [
    fill(
      blob(0.1, 0.38, 0.15, 0.53, 0.4, 0.55, 0.68, 0.58, 0.75, 0.45, 0.65, 0.3, 0.35, 0.28, 0.15, 0.3),
      rect(0.14, 0, 0.065, 0.38, 0.03), rect(0.27, 0, 0.065, 0.36, 0.03), rect(0.6, 0, 0.065, 0.38, 0.03), rect(0.69, 0, 0.065, 0.38, 0.03),
      blob(0.68, 0.5, 0.78, 0.48, 0.92, 0.25, 0.95, 0.12, 0.86, 0.1, 0.72, 0.28)
    ),
    line(0.04, curve(0.12, 0.47, 0.04, 0.4, 0.02, 0.26)),
    detail(blob(0.74, 0.44, 0.8, 0.42, 0.79, 0.28, 0.73, 0.33)),
    detail(circle(0.86, 0.25, 0.012))
  ]);

  // A cat walking with its tail up: nose to rump (tail not counted).
  def("cat", 0.46, 0.4, [
    fill(
      blob(0, 0.15, 0.04, 0.24, 0.16, 0.25, 0.3, 0.25, 0.35, 0.19, 0.3, 0.12, 0.12, 0.11),
      rect(0.03, 0, 0.03, 0.16, 0.015), rect(0.09, 0, 0.03, 0.14, 0.015), rect(0.25, 0, 0.03, 0.16, 0.015), rect(0.3, 0, 0.03, 0.15, 0.015),
      blob(0.31, 0.22, 0.34, 0.3, 0.42, 0.31, 0.46, 0.26, 0.43, 0.2, 0.36, 0.17),
      poly(0.34, 0.29, 0.355, 0.36, 0.38, 0.305), poly(0.4, 0.305, 0.425, 0.355, 0.43, 0.29)
    ),
    line(0.03, curve(0.03, 0.22, 0.016, 0.3, 0.03, 0.37, 0.065, 0.385)),
    detail(ellipse(0.42, 0.265, 0.012, 0.008))
  ]);

  // A mouse: head and body, with its tail curling over its back.
  def("mouse", 0.085, 0.05, [
    fill(
      blob(0, 0.012, 0.01, 0.03, 0.035, 0.038, 0.06, 0.033, 0.075, 0.022, 0.085, 0.012, 0.07, 0.006, 0.03, 0.004),
      circle(0.06, 0.036, 0.009)
    ),
    line(0.0025, curve(0.002, 0.02, 0.006, 0.042, 0.022, 0.048, 0.034, 0.045)),
    line(0.004, open(0.02, 0.006, 0.018, 0.0012), open(0.06, 0.006, 0.062, 0.0012)),
    detail(circle(0.072, 0.02, 0.0025), circle(0.06, 0.036, 0.005))
  ]);

  // Etruscan shrew: a tiny long-nosed body (tail not counted, tucked down).
  def("shrew", 0.04, 0.016, [
    fill(blob(0, 0.007, 0.006, 0.013, 0.018, 0.016, 0.03, 0.014, 0.037, 0.008, 0.04, 0.006, 0.03, 0.003, 0.012, 0.003)),
    line(0.0012, open(0.012, 0.004, 0.011, 0.0006), open(0.028, 0.004, 0.029, 0.0006)),
    detail(circle(0.031, 0.0105, 0.001), circle(0.027, 0.0125, 0.0018))
  ]);

  // Tyrannosaurus skeleton mount: nose to tail tip.
  def("trex", 12.3, 4.0, [
    fill(
      blob(0, 2.6, 2.5, 2.95, 5.5, 3.3, 7.2, 3.45, 8.4, 3.1, 8.3, 2.2, 7.4, 1.75, 6.2, 1.8, 5.0, 2.25, 2.4, 2.45),
      blob(8.0, 2.7, 8.6, 3.45, 9.3, 3.55, 9.6, 3.1, 9.0, 2.2, 8.2, 2.05),
      blob(9.2, 3.0, 9.4, 3.85, 10.6, 4.0, 12.3, 3.55, 12.25, 3.2, 11.1, 2.95, 10.4, 2.9),
      poly(6.4, 2.5, 7.4, 2.4, 7.3, 1.2, 6.9, 1.2),
      poly(6.9, 1.3, 7.3, 1.25, 7.8, 0.15, 7.45, 0.12),
      poly(7.35, 0, 8.3, 0, 8.25, 0.2, 7.5, 0.25)
    ),
    line(0.12, curve(9.4, 2.4, 9.75, 2.15, 9.95, 2.25)),
    detail(circle(11.3, 3.65, 0.12), blob(10.2, 3.25, 11.2, 3.35, 12.1, 3.35, 11.0, 3.15)),
    dline(0.08, curve(6.0, 3.05, 6.9, 2.4, 7.5, 3.05), curve(5.3, 2.95, 6.0, 2.55, 6.5, 2.95))
  ]);

  // Giraffatitan skeleton mount: height to the top of the skull.
  def("sauropod", 9.5, 13.3, [
    fill(
      blob(0.2, 4.6, 1.5, 6.4, 3.8, 7.2, 6.4, 7.6, 7.6, 7.0, 7.2, 5.3, 5.4, 4.8, 3.0, 4.7),
      rect(2.5, 0, 0.75, 5.3, 0.3), rect(3.7, 0, 0.75, 5.2, 0.3), rect(5.9, 0, 0.85, 6.0, 0.3), rect(6.95, 0, 0.8, 6.0, 0.3),
      poly(6.4, 7.2, 7.6, 6.8, 8.55, 12.7, 8.05, 12.9),
      blob(7.8, 12.6, 8.1, 13.3, 8.9, 13.25, 9.5, 12.85, 9.3, 12.6, 8.6, 12.45)
    ),
    line(0.5, curve(0.6, 5.6, 0.3, 4.4, 0.45, 2.2, 1.2, 0.6)),
    detail(circle(9.0, 12.95, 0.08))
  ]);

  // Komodo dragon: nose to tail tip.
  def("komodo", 2.6, 0.42, [
    fill(
      blob(0, 0.16, 0.7, 0.24, 1.3, 0.38, 1.9, 0.42, 2.25, 0.38, 2.6, 0.3, 2.55, 0.22, 2.2, 0.2, 1.8, 0.16, 1.2, 0.17, 0.6, 0.14)
    ),
    line(0.07, curve(1.35, 0.25, 1.25, 0.12, 1.1, 0.035), curve(1.95, 0.22, 2.05, 0.1, 2.15, 0.035)),
    detail(circle(2.42, 0.34, 0.018))
  ]);

  // Birds in flight, seen from below: wingspan across, beak to tail up.
  // chord is the depth of the wing near the body; fingers spreads the tips.
  function flying(id, span, h, chord, fingers) {
    var c = span / 2, wy = h * 0.62;
    function wing(dir) {
      var x = function (v) { return c + dir * v; };
      return blob(x(0.04 * span), wy + chord * 0.35, x(0.25 * span), wy + chord * 0.45, x(0.47 * span), wy + chord * 0.05,
        x(c), wy - chord * 0.05, x(0.45 * span), wy - chord * 0.35, x(0.25 * span), wy - chord * 0.75, x(0.04 * span), wy - chord * 0.6);
    }
    var tips = [];
    if (fingers) {
      for (var i = 0; i < 4; i++) {
        var y = wy - chord * (0.05 + i * 0.12);
        tips.push(open(c - 0.44 * span, y, 0.004 * span + i * 0.012 * span, y - chord * 0.08 * i), open(c + 0.44 * span, y, span - 0.004 * span - i * 0.012 * span, y - chord * 0.08 * i));
      }
    }
    def(id, span, h, [
      fill(
        wing(-1), wing(1),
        ellipse(c, h * 0.55, span * 0.045, h * 0.33),
        circle(c, h - span * 0.035, span * 0.035),
        poly(c - span * 0.04, h * 0.3, c + span * 0.04, h * 0.3, c + span * 0.07, 0, c - span * 0.07, 0)
      ),
      fingers ? line.apply(null, [chord * 0.08].concat(tips)) : fill()
    ]);
  }
  flying("albatross", 3.1, 1.2, 0.22, false);
  flying("eagle", 2.0, 0.85, 0.42, true);

  // Bee hummingbird, side view, hovering: beak tip to tail tip.
  def("hummingbird", 0.055, 0.032, [
    fill(
      blob(0.0, 0.0, 0.012, 0.01, 0.024, 0.016, 0.034, 0.018, 0.039, 0.014, 0.034, 0.008, 0.022, 0.006),
      circle(0.04, 0.019, 0.0055),
      blob(0.026, 0.018, 0.022, 0.03, 0.016, 0.032, 0.018, 0.022)
    ),
    line(0.0012, open(0.045, 0.02, 0.0545, 0.0185)),
    detail(circle(0.042, 0.0205, 0.0012))
  ]);

  // ==========================================================================
  // Sea life. Meters, nose to tail.
  // ==========================================================================

  // A long whale: a sleek body, flukes at the left.
  function whale(id, len, h, opts) {
    var u = len / 25;
    def(id, len, h, [
      fill(
        blob(1.6 * u, h * 0.52, 6 * u, h * 0.8, 14 * u, h * 0.95, 21 * u, h * 0.9, 24.4 * u, h * 0.62, len, h * 0.45, 23.8 * u, h * 0.28, 18 * u, h * 0.2, 10 * u, h * 0.3, 4 * u, h * 0.42),
        blob(0, h * 0.95, 0.6 * u, h * 0.62, 2.4 * u, h * 0.5, 1.6 * u, h * 0.58, 0.8 * u, h * 0.82),
        blob(0, h * 0.08, 0.8 * u, h * 0.3, 1.6 * u, h * 0.46, 2.4 * u, h * 0.52, 0.6 * u, h * 0.4),
        poly(17 * u, h * 0.3, 18.5 * u, h * 0.28, 16 * u, h * 0.0)
      ),
      opts.fin ? fill(poly(9 * u, h * 0.82, 10.5 * u, h * 0.86, 8.4 * u, h)) : fill(),
      detail(circle(21.4 * u, h * 0.6, h * 0.03)),
      dline(h * 0.025, curve(15 * u, h * 0.36, 19 * u, h * 0.3, 23.5 * u, h * 0.38))
    ]);
  }
  whale("blue-whale", 25, 4.2, { fin: true });

  // Sperm whale: a huge square head.
  def("sperm-whale", 16, 3.6, [
    fill(
      blob(1.2, 1.9, 4.0, 2.6, 8.0, 3.2, 10.5, 3.55, 15.6, 3.6, 16, 3.1, 15.8, 1.6, 14.5, 1.15, 11.0, 1.0, 6.0, 1.1, 2.6, 1.6),
      blob(0, 3.0, 0.4, 2.2, 1.6, 1.85, 1.0, 2.1, 0.5, 2.7),
      blob(0, 0.85, 0.5, 1.4, 1.0, 1.7, 1.6, 1.85, 0.4, 1.4),
      poly(10.4, 1.1, 11.4, 1.05, 10.0, 0.0)
    ),
    line(0.12, open(14.8, 1.25, 11.5, 1.1)),
    detail(circle(13.0, 2.0, 0.08)),
    dline(0.05, curve(6.0, 2.9, 4.5, 2.6, 3.0, 2.15))
  ]);

  // West Indian manatee: a rounded body with a paddle tail.
  def("manatee", 3, 0.9, [
    fill(
      blob(0.55, 0.42, 1.0, 0.75, 1.8, 0.88, 2.5, 0.8, 2.95, 0.55, 3.0, 0.36, 2.75, 0.18, 2.0, 0.1, 1.2, 0.14, 0.7, 0.28),
      blob(0, 0.42, 0.1, 0.7, 0.4, 0.66, 0.7, 0.45, 0.35, 0.18, 0.08, 0.15)
    ),
    line(0.1, curve(2.3, 0.2, 2.45, 0.08, 2.65, 0.06)),
    detail(circle(2.75, 0.55, 0.025))
  ]);

  // Ocean sunfish: a tall disc with long fins top and bottom.
  def("sunfish", 1.8, 2.5, [
    fill(
      blob(0.1, 1.25, 0.25, 1.75, 0.8, 2.0, 1.45, 1.85, 1.8, 1.3, 1.5, 0.7, 0.85, 0.5, 0.3, 0.75),
      poly(0.55, 1.85, 0.95, 1.9, 0.6, 2.5, 0.42, 2.48),
      poly(0.55, 0.6, 0.95, 0.55, 0.6, 0.0, 0.42, 0.02),
      blob(0.0, 1.25, 0.05, 1.7, 0.25, 1.6, 0.25, 0.9, 0.05, 0.8)
    ),
    detail(circle(1.5, 1.42, 0.06), ellipse(1.25, 1.2, 0.08, 0.14))
  ]);

  // Antarctic krill: curved, see-through body, feathery legs.
  def("krill", 0.06, 0.02, [
    fill(blob(0, 0.012, 0.01, 0.016, 0.03, 0.018, 0.048, 0.017, 0.058, 0.014, 0.06, 0.011, 0.045, 0.008, 0.025, 0.008, 0.008, 0.007)),
    line(0.0008, open(0.02, 0.008, 0.018, 0.0008), open(0.026, 0.008, 0.025, 0.0008), open(0.032, 0.008, 0.032, 0.0008), open(0.038, 0.008, 0.039, 0.0008), open(0.044, 0.009, 0.046, 0.001),
      curve(0.058, 0.015, 0.052, 0.019, 0.044, 0.0195)),
    detail(circle(0.054, 0.014, 0.0016))
  ]);

  // ==========================================================================
  // Food. Millimeters unless noted.
  // ==========================================================================

  // A grain of long rice, lying down.
  def("rice", 7, 2.1, [fill(blob(0, 1.05, 0.6, 1.85, 3.5, 2.1, 6.4, 1.85, 7, 1.05, 6.4, 0.25, 3.5, 0, 0.6, 0.25)), dline(0.12, curve(1.2, 1.3, 3.5, 1.55, 5.8, 1.3))]);

  // An egg standing on its end: wider at the bottom, pointed at the top.
  function egg(id, w, h, spots) {
    var c = w / 2;
    def(id, w, h, [
      fill(blob(c, 0, c + w * 0.42, h * 0.12, c + w * 0.5, h * 0.4, c + w * 0.36, h * 0.78, c, h, c - w * 0.36, h * 0.78, c - w * 0.5, h * 0.4, c - w * 0.42, h * 0.12)),
      spots ? detail(circle(c - w * 0.18, h * 0.55, w * 0.025), circle(c + w * 0.2, h * 0.38, w * 0.02), circle(c + w * 0.05, h * 0.7, w * 0.02), circle(c - w * 0.05, h * 0.28, w * 0.025)) : detail(ellipse(c - w * 0.2, h * 0.62, w * 0.06, h * 0.1))
    ]);
  }
  egg("egg", 44, 57, false);
  egg("ostrich-egg", 130, 150, true);

  // An apple: round body, a dimple, a stem and a leaf.
  def("apple", 75, 84, [
    fill(blob(37.5, 66, 52, 72, 68, 66, 75, 44, 70, 18, 56, 0, 37.5, 4, 19, 0, 5, 18, 0, 44, 7, 66, 23, 72)),
    line(3, curve(37.5, 64, 38.5, 74, 42, 82)),
    fill(blob(43, 75, 52, 83, 62, 82, 56, 75)),
    detail(ellipse(20, 46, 5, 9))
  ]);

  // One dry strand of spaghetti: a long, thin rod.
  def("spaghetti", 250, 1.8, [fill(rect(0, 0, 250, 1.8, 0.9))]);

  // A whole pizza seen from above.
  def("pizza", 356, 356, [
    fill(circle(178, 178, 178)),
    detail(ring(178, 178, 160, 160, 3), circle(120, 210, 18), circle(220, 250, 18), circle(250, 150, 18), circle(150, 110, 18), circle(178, 178, 16), circle(110, 150, 15), circle(215, 95, 15), circle(180, 280, 15), circle(270, 215, 14)),
    dline(3, open(178, 20, 178, 336), open(20, 178, 336, 178), open(66, 66, 290, 290), open(66, 290, 290, 66))
  ]);

  // A baguette lying down, with its slashes on top.
  def("baguette", 650, 62, [
    fill(blob(0, 26, 20, 50, 120, 60, 325, 62, 530, 60, 630, 50, 650, 26, 630, 6, 530, 0, 325, 0, 120, 0, 20, 6)),
    dline(5, curve(70, 40, 110, 52, 150, 50), curve(170, 40, 210, 52, 250, 50), curve(270, 40, 310, 52, 350, 50), curve(370, 40, 410, 52, 450, 50), curve(470, 40, 510, 52, 550, 50))
  ]);

  // ==========================================================================
  // Around the house. Millimeters unless noted.
  // ==========================================================================

  // A bank card standing on its long edge.
  def("card", 85.6, 53.98, [
    fill(rect(0, 0, 85.6, 53.98, 3.18)),
    detail(rect(8, 24, 12, 9.5, 1.5), rect(8, 8, 46, 3.4, 1), rect(60, 8, 16, 3.4, 1))
  ]);

  // A sheet of paper standing up, one corner folded.
  def("paper", 210, 297, [
    fill(poly(0, 0, 210, 0, 210, 262, 175, 297, 0, 297)),
    detail(poly(175, 297, 175, 262, 210, 262)),
    dline(3, open(25, 250, 150, 250), open(25, 225, 185, 225), open(25, 200, 175, 200), open(25, 175, 185, 175), open(25, 150, 120, 150))
  ]);

  // An interior door in its frame, meters.
  def("door", 0.813, 2.032, [
    fill(rect(0, 0, 0.813, 2.032, 0.01)),
    detail(rect(0.1, 1.12, 0.613, 0.78, 0.02), rect(0.1, 0.13, 0.613, 0.82, 0.02), circle(0.7, 1.02, 0.03))
  ]);

  // An AA battery lying down.
  def("battery", 50.5, 14.5, [
    fill(rect(0, 0, 49.5, 14.5, 1.2), rect(49, 4.5, 1.5, 5.5, 0.6)),
    detail(rect(36, 0.8, 1.2, 12.9))
  ]);

  // A coin standing on its edge, seen face on.
  function coin(id, d) {
    var r = d / 2;
    def(id, d, d, [fill(circle(r, r, r)), detail(ring(r, r, r * 0.9, r * 0.9, r * 0.05), blob(r - r * 0.25, r * 0.4, r - r * 0.38, r * 0.95, r - r * 0.1, r * 1.45, r + r * 0.25, r * 1.35, r + r * 0.32, r * 0.9, r + r * 0.15, r * 0.45))]);
  }
  coin("coin", 24.26);

  // A sharpened pencil lying down.
  def("pencil", 190, 7.5, [
    fill(poly(0, 3.75, 22, 0.4, 22, 7.1), rect(21, 0, 150, 7.5, 0.4), rect(170, 0, 10, 7.5, 0.4), rect(180.5, 0.3, 9.5, 6.9, 2.5)),
    detail(poly(0, 3.75, 7, 2.7, 7, 4.8), rect(172, 1.2, 1.6, 5.1), rect(176, 1.2, 1.6, 5.1)),
    dline(0.8, open(24, 3.75, 168, 3.75))
  ]);

  // A built-in bathtub from the side, meters.
  def("bathtub", 1.524, 0.5, [
    fill(rect(0, 0.04, 1.524, 0.46, 0.04), rect(0.03, 0, 1.464, 0.06, 0.02)),
    detail(rect(0.05, 0.36, 1.424, 0.04, 0.015))
  ]);

  // A front-loading washing machine, meters.
  def("washer", 0.6, 0.85, [
    fill(rect(0, 0, 0.6, 0.85, 0.025)),
    detail(ring(0.3, 0.38, 0.2, 0.2, 0.035), rect(0.04, 0.73, 0.22, 0.07, 0.01), circle(0.5, 0.765, 0.035), rect(0.0, 0.69, 0.6, 0.008))
  ]);

  // A six-sided die, face on.
  def("die", 16, 16, [
    fill(rect(0, 0, 16, 16, 2.2)),
    detail(circle(4, 4, 1.5), circle(4, 8, 1.5), circle(4, 12, 1.5), circle(12, 4, 1.5), circle(12, 8, 1.5), circle(12, 12, 1.5))
  ]);

  // A disc standing on its edge, seen face on, with its center hole.
  function disc(id, d, hole, label) {
    var r = d / 2;
    def(id, d, d, [
      fill(ring(r, r, r, r, r - hole / 2)),
      label ? detail(ring(r, r, label / 2, label / 2, label / 2 - hole / 2 - 0.5)) : detail(ring(r, r, r * 0.3, r * 0.3, r * 0.06)),
      dline(d * 0.006, curve(r - r * 0.75, r + r * 0.3, r - r * 0.62, r + r * 0.62, r - r * 0.3, r + r * 0.75), curve(r + r * 0.75, r - r * 0.3, r + r * 0.62, r - r * 0.62, r + r * 0.3, r - r * 0.75))
    ]);
  }
  disc("cd", 120, 15, 0);
  disc("record", 302, 7.24, 100);

  // A 3.5-inch floppy disk, face on.
  def("floppy", 90, 94, [
    fill(poly(0, 0, 90, 0, 90, 90, 86, 94, 0, 94)),
    detail(rect(22, 66, 50, 28, 1), rect(12, 6, 66, 46, 2), rect(56, 72, 9, 18, 1)),
    dline(1.4, open(20, 44, 70, 44), open(20, 36, 70, 36))
  ]);

  // A drink can standing up.
  def("can", 66, 122, [
    fill(path("M6 0 L60 0 L66 9 L66 110 L58 122 L8 122 L0 110 L0 9 Z")),
    detail(rect(0, 46, 66, 30)),
    dline(1.6, open(8, 116, 58, 116))
  ]);

  // A concert grand piano from the side, lid closed, meters. The keyboard
  // end is on the left; the pedal lyre hangs below it.
  def("piano", 2.74, 1.02, [
    fill(
      path("M0.32 0.66 L2.74 0.66 L2.74 0.94 C2.74 1.0 2.7 1.02 2.64 1.02 L0.42 1.02 C0.36 1.02 0.32 1.0 0.32 0.94 Z"),
      rect(0, 0.68, 0.36, 0.12, 0.02),
      rect(0.4, 0, 0.13, 0.68, 0.04), rect(2.5, 0, 0.13, 0.68, 0.04),
      poly(0.86, 0.66, 1.06, 0.66, 1.02, 0.12, 0.9, 0.12),
      rect(0.84, 0.0, 0.24, 0.05, 0.02)
    ),
    detail(rect(0.03, 0.765, 0.3, 0.02), rect(0.9, 0.3, 0.12, 0.2, 0.03)),
    line(0.02, open(0.92, 0.12, 0.88, 0.03), open(1.0, 0.12, 1.04, 0.03))
  ]);

  // A household light bulb standing on its cap.
  def("bulb", 60, 108, [
    fill(blob(30, 108, 50, 102, 60, 80, 54, 58, 42, 42, 40, 34, 20, 34, 18, 42, 6, 58, 0, 80, 10, 102), rect(17, 0, 26, 36, 4)),
    detail(rect(17, 22, 26, 3), rect(17, 14, 26, 3), rect(17, 6, 26, 3)),
    dline(2, curve(23, 40, 24, 58, 30, 64, 36, 58, 37, 40))
  ]);

  // ==========================================================================
  // Tools and building things. Millimeters unless noted.
  // ==========================================================================

  // A claw hammer lying flat: handle along, head standing up.
  def("hammer", 330, 135, [
    fill(rect(0, 40, 300, 28, 12), poly(276, 60, 300, 50, 312, 48, 318, 0, 330, 0, 330, 122, 318, 118, 300, 120, 285, 135, 274, 100)),
    detail(rect(14, 46, 110, 16, 7))
  ]);

  // A common nail lying down.
  def("nail", 88.9, 7.2, [fill(rect(0, 1.9, 2.2, 3.4, 0.4), poly(1.8, 2.4, 80, 2.4, 88.9, 3.6, 80, 4.8, 1.8, 4.8), rect(0, 0, 1.6, 7.2, 0.4))]);

  // A wooden pallet from the side, meters.
  def("pallet", 1.2, 0.144, [
    fill(rect(0, 0.122, 1.2, 0.022), rect(0, 0, 1.2, 0.022), rect(0, 0.022, 0.145, 0.1), rect(0.5275, 0.022, 0.145, 0.1), rect(1.055, 0.022, 0.145, 0.1)),
    dline(0.004, open(0.02, 0.133, 1.18, 0.133))
  ]);

  // A brick lying on its bed, from the side.
  def("brick", 215, 65, [fill(rect(0, 0, 215, 65, 2)), detail(circle(55, 32.5, 6), circle(107.5, 32.5, 6), circle(160, 32.5, 6))]);

  // A concrete block from the side, with its two hollow cores.
  def("block", 397, 194, [fill(rect(0, 0, 397, 194, 3)), detail(rect(32, 32, 140, 130, 14), rect(225, 32, 140, 130, 14))]);

  // A sheet of plywood standing on its short edge, meters.
  def("plywood", 1.22, 2.44, [
    fill(rect(0, 0, 1.22, 2.44)),
    dline(0.012, curve(0.2, 0.1, 0.26, 0.9, 0.18, 1.6, 0.25, 2.34), curve(0.55, 0.1, 0.6, 0.7, 0.52, 1.5, 0.6, 2.34), curve(0.92, 0.1, 0.98, 1.0, 0.9, 1.7, 0.98, 2.34))
  ]);

  // ==========================================================================
  // Sport. Balls in millimeters; fields and courts in meters, seen from
  // above with their markings.
  // ==========================================================================

  // A ball resting on the ground, with markings by kind.
  function ball(id, d, kind) {
    var r = d / 2, c = r, k = d / 100;
    var parts = [fill(circle(c, c, r))];
    if (kind === "golf") {
      var dots = [];
      for (var gy = -36; gy <= 36; gy += 12) for (var gx = -36; gx <= 36; gx += 12) {
        if (gx * gx + gy * gy < 34 * 34) dots.push(circle(c + (gx + (gy % 24 ? 6 : 0)) * k, c + gy * k, 3 * k));
      }
      parts.push(detail.apply(null, dots));
    } else if (kind === "tennis") {
      parts.push(dline(5 * k, curve(c - 44 * k, c + 18 * k, c - 18 * k, c + 4 * k, c - 16 * k, c - 26 * k, c - 26 * k, c - 44 * k), curve(c + 44 * k, c - 18 * k, c + 18 * k, c - 4 * k, c + 16 * k, c + 26 * k, c + 26 * k, c + 44 * k)));
    } else if (kind === "ping") {
      parts.push(detail(ellipse(c - 18 * k, c + 18 * k, 9 * k, 6 * k)));
    } else if (kind === "soccer") {
      var pent = function (x, y, rr, rot) {
        var pts = [];
        for (var i = 0; i < 5; i++) { var q = onCircle(x, y, rr, rot + i * 72); pts.push(q[0], q[1]); }
        return poly.apply(null, pts);
      };
      var outer = [], seams = [];
      [18, 90, 162, 234, 306].forEach(function (ang) {
        var q = onCircle(c, c, 38 * k, ang), v = onCircle(c, c, 15 * k, ang), m = onCircle(c, c, 28 * k, ang);
        outer.push(pent(q[0], q[1], 8 * k, ang));
        seams.push(open(v[0], v[1], m[0], m[1]));
      });
      parts.push(detail.apply(null, [pent(c, c, 15 * k, 90)].concat(outer)));
      parts.push(dline.apply(null, [2 * k].concat(seams)));
    } else if (kind === "basket") {
      parts.push(dline(2.5 * k, open(c - r, c, c + r, c), open(c, c - r, c, c + r), curve(c - 34 * k, c + 36 * k, c - 18 * k, c, c - 34 * k, c - 36 * k), curve(c + 34 * k, c + 36 * k, c + 18 * k, c, c + 34 * k, c - 36 * k)));
    } else if (kind === "baseball") {
      var stitches = [];
      for (var t = -30; t <= 30; t += 10) {
        stitches.push(open(c - 26 * k + Math.abs(t) * 0.3 * k - 5 * k, c + t * k, c - 26 * k + Math.abs(t) * 0.3 * k + 5 * k, c + t * k + 3 * k));
        stitches.push(open(c + 26 * k - Math.abs(t) * 0.3 * k - 5 * k, c + t * k + 3 * k, c + 26 * k - Math.abs(t) * 0.3 * k + 5 * k, c + t * k));
      }
      parts.push(dline(2 * k, curve(c - 40 * k, c + 30 * k, c - 24 * k, c, c - 40 * k, c - 30 * k), curve(c + 40 * k, c + 30 * k, c + 24 * k, c, c + 40 * k, c - 30 * k)));
      parts.push(dline.apply(null, [1.6 * k].concat(stitches)));
    }
    def(id, d, d, parts);
  }
  ball("golf-ball", 42.67, "golf");
  ball("tennis-ball", 67, "tennis");
  ball("ping-pong-ball", 40, "ping");
  ball("soccer-ball", 22, "soccer");
  ball("basketball", 24, "basket");
  ball("baseball", 74, "baseball");

  // A field or court seen from above: an outline and markings.
  function field(id, w, h, marks) {
    def(id, w, h, [fill(rect(0, 0, w, h, Math.min(w, h) * 0.01)), dline.apply(null, [Math.min(w, h) * 0.012].concat(marks))]);
  }
  field("tennis-court", 23.77, 10.97, [
    poly(0, 0, 23.77, 0, 23.77, 10.97, 0, 10.97), open(0, 1.37, 23.77, 1.37), open(0, 9.6, 23.77, 9.6),
    open(5.49, 1.37, 5.49, 9.6), open(18.28, 1.37, 18.28, 9.6), open(5.49, 5.485, 18.28, 5.485), open(11.885, -0.2, 11.885, 11.17)
  ]);
  field("soccer-pitch", 105, 68, [
    open(52.5, 0, 52.5, 68), poly(0, 13.84, 16.5, 13.84, 16.5, 54.16, 0, 54.16),
    poly(105, 13.84, 88.5, 13.84, 88.5, 54.16, 105, 54.16), poly(0, 24.84, 5.5, 24.84, 5.5, 43.16, 0, 43.16), poly(105, 24.84, 99.5, 24.84, 99.5, 43.16, 105, 43.16),
    curve(52.5, 43.15, 46.03, 40.47, 43.35, 34, 46.03, 27.53, 52.5, 24.85, 58.97, 27.53, 61.65, 34, 58.97, 40.47, 52.5, 43.15)
  ]);
  field("pool", 50, 25, [
    open(0, 2.5, 50, 2.5), open(0, 5, 50, 5), open(0, 7.5, 50, 7.5), open(0, 10, 50, 10), open(0, 12.5, 50, 12.5), open(0, 15, 50, 15), open(0, 17.5, 50, 17.5), open(0, 20, 50, 20), open(0, 22.5, 50, 22.5),
    open(5, 0, 5, 25), open(45, 0, 45, 25)
  ]);
  field("basketball-court", 28.65, 15.24, [
    open(14.325, 0, 14.325, 15.24), poly(0, 5.18, 5.79, 5.18, 5.79, 10.06, 0, 10.06), poly(28.65, 5.18, 22.86, 5.18, 22.86, 10.06, 28.65, 10.06),
    curve(14.325, 9.45, 12.5, 7.62, 14.325, 5.79, 16.15, 7.62, 14.325, 9.45),
    curve(0, 0.91, 4.3, 1.3, 7.24, 4.0, 8.1, 7.62, 7.24, 11.24, 4.3, 13.94, 0, 14.33),
    curve(28.65, 0.91, 24.35, 1.3, 21.41, 4.0, 20.55, 7.62, 21.41, 11.24, 24.35, 13.94, 28.65, 14.33)
  ]);
  field("football-field", 109.73, 48.77, [
    open(9.14, 0, 9.14, 48.77), open(100.58, 0, 100.58, 48.77),
    open(18.29, 0, 18.29, 48.77), open(27.43, 0, 27.43, 48.77), open(36.58, 0, 36.58, 48.77), open(45.72, 0, 45.72, 48.77), open(54.86, 0, 54.86, 48.77),
    open(64.01, 0, 64.01, 48.77), open(73.15, 0, 73.15, 48.77), open(82.3, 0, 82.3, 48.77), open(91.44, 0, 91.44, 48.77)
  ]);
  field("cricket-pitch", 20.12, 3.05, [open(1.22, 0, 1.22, 3.05), open(18.9, 0, 18.9, 3.05)]);

  // A goal from the front: posts, crossbar and net, meters.
  def("goal", 7.56, 2.56, [
    fill(rect(0, 0, 0.12, 2.56), rect(7.44, 0, 0.12, 2.56), rect(0, 2.44, 7.56, 0.12)),
    dline(0.03, open(0.12, 0.6, 7.44, 0.6), open(0.12, 1.2, 7.44, 1.2), open(0.12, 1.8, 7.44, 1.8),
      open(1.0, 0, 1.0, 2.44), open(2.0, 0, 2.0, 2.44), open(3.0, 0, 3.0, 2.44), open(4.0, 0, 4.0, 2.44), open(5.0, 0, 5.0, 2.44), open(6.0, 0, 6.0, 2.44), open(7.0, 0, 7.0, 2.44)),
    detail(rect(0.12, 0, 7.32, 0.03))
  ]);

  // A tenpin bowling pin standing up, millimeters.
  def("bowling-pin", 121, 381, [
    fill(path("M60.5 381 C80 381 93 362 93 335 C93 305 82 290 83 268 C84 240 121 190 121 120 C121 70 102 30 86 0 L35 0 C19 30 0 70 0 120 C0 190 37 240 38 268 C39 290 28 305 28 335 C28 362 41 381 60.5 381 Z")),
    detail(rect(38, 286, 45, 7, 2), rect(33, 300, 55, 7, 2))
  ]);

  // An ice hockey puck from the side, millimeters.
  def("puck", 76.2, 25.4, [fill(rect(0, 0, 76.2, 25.4, 2.5)), dline(1.2, open(3, 8, 73.2, 8), open(3, 17.4, 73.2, 17.4))]);

  // An archery target face, meters.
  def("target", 1.22, 1.22, [
    fill(circle(0.61, 0.61, 0.61)),
    detail(ring(0.61, 0.61, 0.488, 0.488, 0.122), ring(0.61, 0.61, 0.244, 0.244, 0.122))
  ]);

  // A dartboard, millimeters.
  (function () {
    var wedges = [];
    for (var i = 0; i < 20; i++) {
      var a = onCircle(225.5, 225.5, 170, 9 + i * 18), b = onCircle(225.5, 225.5, 16, 9 + i * 18);
      wedges.push(open(b[0], b[1], a[0], a[1]));
    }
    def("dartboard", 451, 451, [
      fill(circle(225.5, 225.5, 225.5)),
      detail(ring(225.5, 225.5, 170, 170, 8), ring(225.5, 225.5, 107, 107, 8), circle(225.5, 225.5, 16)),
      dline.apply(null, [2.5].concat(wedges))
    ]);
  })();

  // A tennis racket lying down, millimeters.
  def("racket", 686, 290, [
    fill(ring(510, 145, 176, 145, 14), rect(0, 128, 230, 34, 12), poly(220, 128, 345, 90, 345, 104, 240, 145, 345, 186, 345, 200, 220, 162)),
    dline(3, open(400, 30, 400, 260), open(460, 8, 460, 282), open(520, 2, 520, 288), open(580, 14, 580, 276), open(640, 50, 640, 240),
      open(350, 90, 670, 90), open(340, 145, 680, 145), open(350, 200, 670, 200), open(390, 40, 630, 40), open(390, 250, 630, 250))
  ]);

  // ==========================================================================
  // The body. Millimeters unless noted.
  // ==========================================================================

  // A short piece of one hair standing up: its width is what's measured.
  def("hair", 0.075, 0.6, [fill(path("M0 0 L0.075 0 L0.075 0.55 C0.075 0.58 0.05 0.6 0.037 0.6 C0.02 0.6 0 0.58 0 0.55 Z")), dline(0.006, open(0.02, 0.05, 0.03, 0.12), open(0.05, 0.2, 0.04, 0.27), open(0.02, 0.36, 0.032, 0.43))]);

  // A human heart, upright: base to tip.
  def("heart", 90, 120, [
    fill(blob(42, 0, 68, 22, 88, 52, 86, 78, 70, 92, 50, 88, 30, 92, 10, 80, 2, 56, 18, 24),
      rect(36, 84, 16, 36, 7), poly(52, 96, 76, 112, 82, 106, 56, 88), rect(20, 82, 12, 26, 5)),
    dline(2.4, curve(46, 80, 40, 50, 46, 10))
  ]);

  // A thigh bone lying down, meters.
  def("femur", 0.48, 0.07, [
    fill(circle(0.022, 0.05, 0.02), poly(0.02, 0.035, 0.07, 0.025, 0.07, 0.05, 0.035, 0.065), rect(0.06, 0.02, 0.36, 0.025, 0.012),
      blob(0.41, 0.012, 0.44, 0.0, 0.47, 0.004, 0.48, 0.03, 0.47, 0.058, 0.44, 0.06, 0.41, 0.05)),
    fill(ellipse(0.075, 0.03, 0.018, 0.02))
  ]);

  // An eyeball from the side: the clear cornea bulges at the front.
  def("eyeball", 24, 24, [
    fill(circle(11.5, 12, 11.5), ellipse(21.5, 12, 2.5, 5.6)),
    detail(ellipse(20.2, 12, 1.2, 5.4)),
    line(2.2, open(0.0 + 1.1, 12, 2.6, 12))
  ]);

  // A human brain from the left side, millimeters.
  def("brain", 167, 120, [
    fill(blob(4, 60, 14, 96, 50, 118, 100, 120, 142, 104, 165, 72, 162, 44, 140, 26, 112, 30, 80, 22, 40, 28, 12, 40),
      blob(30, 30, 40, 12, 62, 4, 80, 12, 74, 28, 52, 32), rect(60, 0, 18, 22, 8)),
    dline(2.4, curve(40, 70, 70, 88, 100, 72, 130, 90), curve(30, 52, 60, 50, 92, 56), curve(105, 50, 125, 66, 150, 60), curve(80, 104, 86, 82, 76, 62), curve(110, 110, 120, 96, 112, 82))
  ]);

  // The stapes, the stirrup-shaped ear bone, standing up.
  def("stapes", 2.6, 3.2, [
    fill(rect(0, 0, 2.6, 0.35, 0.15), rect(1.05, 2.7, 0.5, 0.5, 0.25)),
    line(0.24, curve(0.2, 0.3, 0.35, 1.6, 1.1, 2.75), curve(2.4, 0.3, 2.25, 1.6, 1.5, 2.75))
  ]);

  // A bare foot from the inside, heel to big toe.
  def("foot", 263, 85, [
    fill(blob(8, 10, 0, 40, 18, 72, 50, 85, 96, 72, 150, 50, 200, 40, 238, 34, 260, 24, 263, 10, 250, 0, 200, 2, 150, 10, 100, 2, 40, 0)),
    detail(ellipse(244, 18, 10, 5))
  ]);

  // A newborn lying on its back, legs drawn up, meters.
  def("baby", 0.5, 0.2, [
    fill(circle(0.41, 0.09, 0.09), blob(0.1, 0.03, 0.12, 0.13, 0.22, 0.15, 0.33, 0.13, 0.35, 0.04, 0.26, 0.0, 0.16, 0.0),
      blob(0.02, 0.06, 0.0, 0.16, 0.06, 0.2, 0.13, 0.17, 0.16, 0.1, 0.1, 0.05), blob(0.28, 0.12, 0.31, 0.18, 0.35, 0.19, 0.35, 0.14)),
    detail(circle(0.44, 0.12, 0.008))
  ]);

  // A kidney: the bean shape, lying down.
  def("kidney", 110, 60, [
    fill(blob(0, 30, 8, 50, 36, 60, 70, 58, 96, 54, 110, 36, 106, 14, 84, 2, 52, 0, 20, 4, 3, 13)),
    detail(blob(48, 22, 58, 32, 50, 44, 66, 40, 70, 30, 66, 18))
  ]);

  // ==========================================================================
  // Vehicles, side view, facing right. Meters.
  // ==========================================================================

  // A wheel: tire ring, hub.
  function wheel(cx, r) {
    return [ring(cx, r, r, r, r * 0.3)];
  }

  // An adult road bicycle: wheel edge to wheel edge.
  def("bicycle", 1.72, 1.0, [
    fill(ring(0.34, 0.34, 0.34, 0.34, 0.03), ring(1.38, 0.34, 0.34, 0.34, 0.03), rect(0.5, 0.92, 0.26, 0.05, 0.025)),
    line(0.035, open(0.34, 0.34, 0.75, 0.34, 0.62, 0.9), open(0.75, 0.34, 1.28, 0.86, 0.62, 0.86, 0.34, 0.34), open(1.38, 0.34, 1.25, 0.96, 1.18, 1.0 - 0.0175, 1.08, 0.96)),
    line(0.02, open(0.75, 0.34, 0.8, 0.22))
  ]);

  // A family car (a mid-size hatchback): bumper to bumper.
  def("car", 4.3, 1.48, [
    fill(path("M0.05 0.32 L0.05 0.72 C0.06 0.84 0.2 0.9 0.35 0.92 L1.0 0.96 L1.55 1.42 C1.62 1.46 1.72 1.48 1.85 1.48 L3.1 1.48 C3.3 1.48 3.45 1.44 3.55 1.36 L4.2 0.98 C4.28 0.92 4.3 0.84 4.3 0.72 L4.3 0.32 C4.3 0.26 4.25 0.22 4.18 0.22 L0.15 0.22 C0.09 0.22 0.05 0.26 0.05 0.32 Z"),
      wheel(0.95, 0.32)[0], wheel(3.4, 0.32)[0]),
    detail(path("M1.25 0.98 L1.65 1.36 L2.3 1.36 L2.3 0.98 Z"), path("M2.42 0.98 L2.42 1.36 L3.12 1.36 C3.25 1.36 3.35 1.33 3.42 1.28 L3.75 0.98 Z")),
    fill(rect(0, 0.36, 0.08, 0.2, 0.03))
  ]);

  // A box on wheels: buses, trailers and the like.
  function busLike(id, len, h, wheelX, opts) {
    var parts = [fill(rect(0, 0.3, len, h - 0.3, 0.12))];
    wheelX.forEach(function (x) { parts.push(fill(wheel(x, 0.5)[0])); });
    if (opts.windows) {
      var wins = [];
      opts.windows.forEach(function (row) {
        for (var x = row[0]; x + row[2] <= row[1] + 1e-9; x += row[2] + 0.15) wins.push(rect(x, row[3], row[2], row[4], 0.06));
      });
      parts.push(detail.apply(null, wins));
    }
    if (opts.stripe) parts.push(detail(rect(0, opts.stripe, len, 0.12)));
    def(id, len, h, parts);
  }
  busLike("school-bus", 12.2, 3.2, [2.4, 9.3], { windows: [[1.5, 11.0, 1.0, 1.9, 0.75]], stripe: 1.55 });
  busLike("double-decker", 11.2, 4.4, [2.6, 8.4], { windows: [[0.8, 10.8, 1.2, 1.55, 0.8], [0.6, 10.8, 1.2, 3.2, 0.8]] });

  // A 20-foot shipping container, side on.
  (function () {
    var ribs = [];
    for (var x = 0.25; x < 5.9; x += 0.28) ribs.push(open(x, 0.12, x, 2.47));
    def("container", 6.058, 2.591, [fill(rect(0, 0, 6.058, 2.591, 0.02)), dline.apply(null, [0.05].concat(ribs)), detail(rect(0.0, 2.47, 6.058, 0.06), rect(0, 0.06, 6.058, 0.06))]);
  })();

  // A 53-foot semi trailer on its wheels and legs.
  def("trailer", 16.15, 4.11, [
    fill(rect(0, 1.25, 16.15, 2.86, 0.06), wheel(1.6, 0.5)[0], wheel(2.75, 0.5)[0], rect(12.8, 0, 0.12, 1.3), rect(12.6, 0, 0.5, 0.06)),
    detail(rect(0.15, 1.45, 15.85, 0.06), rect(0.15, 3.9, 15.85, 0.06))
  ]);

  // A jumbo jet, side view: nose to tail, with its upper deck hump.
  def("jumbo", 70.66, 19.4, [
    fill(
      path("M1.2 6.6 C1.2 5.2 2.4 4.3 5 4.3 L56 4.3 C62 4.3 66.5 5.3 68.8 6.4 C70.3 7.1 70.66 7.9 70.66 8.4 C70.66 9.6 69.6 10.4 67.5 10.8 C66 11.4 64 12.1 61.5 12.2 L52 12.2 C51.4 12.2 50 11.4 48 10.9 L12 10.9 C8 10.9 5 10.3 3.6 9.6 Z"),
      poly(0, 10.4, 3.2, 9.4, 9.8, 10.9, 6.4, 19.4, 2.8, 19.4),
      poly(1.4, 7.6, 8.6, 7.0, 2.4, 8.2),
      poly(28, 5.5, 41, 5.6, 35, 4.6),
      rect(34.5, 2.2, 7.5, 2.4, 1.2), rect(19, 2.4, 7.4, 2.4, 1.2),
      rect(43, 0, 0.6, 4.4, 0.2), rect(33, 0, 0.6, 4.4, 0.2), rect(59.4, 0, 0.5, 4.4, 0.2),
      circle(43.3, 0.6, 0.6), circle(33.3, 0.6, 0.6), circle(59.65, 0.6, 0.6)
    ),
    detail(rect(13, 8.7, 47, 0.45, 0.2), rect(52.5, 11.0, 7.5, 0.35, 0.15), path("M66.6 10.0 L69.2 9.3 L68.9 9.9 Z"))
  ]);

  // A wide airliner from above: wingtip to wingtip.
  function planform(id, span, len, sweep, chord, engines) {
    var c = span / 2;
    var wy = len * 0.52;
    def(id, span, len, [
      fill(
        rect(c - len * 0.035, 0.02 * len, len * 0.07, len * 0.94, len * 0.035),
        poly(c, wy + chord * 0.7, 0, wy - sweep, 0, wy - sweep - chord * 0.18, c - len * 0.035, wy - chord * 0.6),
        poly(c, wy + chord * 0.7, span, wy - sweep, span, wy - sweep - chord * 0.18, c + len * 0.035, wy - chord * 0.6),
        poly(c, len * 0.16, c - span * 0.14, len * 0.04, c - span * 0.14, 0, c, len * 0.05, c + span * 0.14, 0, c + span * 0.14, len * 0.04),
        ellipse(c, len * 0.96, len * 0.035, len * 0.04)
      ),
      engines ? fill.apply(null, engines.map(function (f) { var x = c + f * c; return rect(x - len * 0.012, wy - sweep * Math.abs(f) - chord * 0.2, len * 0.024, chord * 0.55, len * 0.01); })) : fill()
    ]);
  }
  planform("superjumbo", 79.75, 72.72, 13, 14, [-0.62, -0.32, 0.32, 0.62]);
  planform("small-plane", 11.0, 8.28, 0, 1.6, null);

  // An ocean liner: hull, decks, funnels.
  def("liner", 269.1, 53, [
    fill(
      path("M0 20 L4 7 L16 0 L258 0 C263 0 266 6 269.1 20 L269.1 24 L0 24 Z"),
      rect(18, 24, 236, 9, 1.5), rect(40, 33, 172, 6, 1.5),
      poly(60, 39, 70, 39, 73, 53, 63, 53), poly(103, 39, 113, 39, 116, 53, 106, 53), poly(146, 39, 156, 39, 159, 53, 149, 53), poly(189, 39, 199, 39, 202, 53, 192, 53)
    ),
    detail(rect(0, 18, 269.1, 1.2), rect(20, 27, 232, 1.4), rect(42, 35.5, 168, 1.2), rect(63, 49, 9, 1.5), rect(106, 49, 9, 1.5), rect(149, 49, 9, 1.5), rect(192, 49, 9, 1.5))
  ]);

  // An aircraft carrier: a long flat deck and the island.
  def("carrier", 332.8, 62, [
    fill(
      path("M0 30 L6 8 L26 0 L300 0 L322 10 L332.8 30 L332.8 34 L0 34 Z"),
      rect(200, 34, 26, 16, 2), rect(207, 50, 12, 8, 1), rect(212, 58, 2, 4)
    ),
    detail(rect(0, 32, 332.8, 0.8), rect(203, 44, 20, 2), rect(203, 40, 20, 1.4))
  ]);

  // A giant container ship stacked with boxes.
  (function () {
    var stacks = [];
    for (var x = 22; x < 340; x += 13.4) stacks.push(rect(x, 28, 12.6, 22 + ((x * 7) % 5), 0.4));
    def("container-ship", 400, 62, [
      fill.apply(null, [path("M0 30 L8 6 L28 0 L382 0 C392 2 398 12 400 30 L400 31 L0 31 Z"), rect(350, 31, 24, 31, 1.5)].concat(stacks)),
      detail(rect(354, 50, 16, 2.5), rect(0, 26, 400, 1))
    ]);
  })();

  // A tall rocket standing on its pad.
  def("saturn-v", 10.1, 110.6, [
    fill(
      rect(0.0, 0, 10.1, 42, 0.3), poly(0, 42, 10.1, 42, 10.1, 43.5, 0, 43.5),
      rect(0, 43.5, 10.1, 24.9, 0.2), poly(0, 68.4, 10.1, 68.4, 8.2, 73.5, 1.9, 73.5),
      rect(1.9, 73.5, 6.3, 17.8, 0.2), poly(1.9, 91.3, 8.2, 91.3, 7.2, 96, 2.9, 96),
      rect(2.9, 96, 4.3, 3.0), poly(2.9, 99, 7.2, 99, 5.05, 103.5), rect(4.85, 103.5, 0.4, 7.1)
    ),
    detail(rect(0, 32, 10.1, 4), rect(0, 60, 10.1, 3), rect(1.9, 85, 6.3, 2.5), rect(1.5, 6, 1.6, 10), rect(7.0, 6, 1.6, 10))
  ]);

  // A space shuttle orbiter, side view: nose to tail tip.
  def("shuttle", 37.24, 17.25, [
    fill(
      path("M0.6 4.2 L30 4.2 C33 4.2 35.6 4.8 36.6 5.9 C37.24 6.6 37.0 7.4 36.2 7.7 L33 9.3 C31 9.9 29 10.0 27 10.0 L2.0 10.0 Z"),
      poly(0.4, 10.0, 6.2, 10.0, 3.2, 17.25, 0.6, 17.25),
      poly(0, 3.0, 2.4, 3.0, 2.6, 6.8, 0.4, 6.8),
      rect(25, 1.4, 0.6, 2.9, 0.2), rect(9, 1.4, 0.6, 2.9, 0.2), circle(25.3, 0.7, 0.7), circle(9.3, 0.7, 0.7)
    ),
    detail(path("M33.4 8.1 L35.4 7.4 L35 8.0 Z"), rect(8, 9.2, 18, 0.4))
  ]);

  // An airship: a long cigar shape, fins at the back, a gondola below.
  def("airship", 245, 41.2, [
    fill(
      blob(0, 21, 10, 33, 50, 41.2, 140, 41.2, 210, 37, 245, 21, 210, 6, 140, 1.6, 50, 1.6, 10, 9),
      poly(2, 21, 22, 23, 26, 21, 22, 19), rect(160, 0, 16, 5, 2)
    ),
    fill(poly(0, 40, 4, 40, 26, 30, 18, 28), poly(0, 2, 4, 2, 26, 12, 18, 14)),
    detail(rect(60, 20, 120, 1.2))
  ]);

  // The first powered airplane, from the front: wingtip to wingtip.
  def("wright-flyer", 12.3, 2.74, [
    fill(rect(0, 1.3, 12.3, 0.16, 0.05), rect(0, 2.58, 12.3, 0.16, 0.05), rect(5.7, 0, 0.9, 0.18, 0.05)),
    line(0.04, open(0.1, 1.38, 0.1, 2.66), open(1.6, 1.38, 1.6, 2.66), open(3.1, 1.38, 3.1, 2.66), open(4.6, 1.38, 4.6, 2.66), open(7.7, 1.38, 7.7, 2.66), open(9.2, 1.38, 9.2, 2.66), open(10.7, 1.38, 10.7, 2.66), open(12.2, 1.38, 12.2, 2.66),
      open(5.9, 0.18, 5.9, 1.3), open(6.4, 0.18, 6.4, 1.3)),
    dline(0.025, open(0.1, 1.38, 1.6, 2.66), open(1.6, 1.38, 3.1, 2.66), open(9.2, 2.66, 10.7, 1.38), open(10.7, 2.66, 12.2, 1.38)),
    fill(rect(5.6, 1.46, 1.1, 0.5, 0.1), ellipse(4.2, 1.9, 0.15, 0.6), ellipse(8.1, 1.9, 0.15, 0.6))
  ]);

  // A missile submarine: a long tube with a sail on top.
  def("submarine", 170.7, 21.5, [
    fill(blob(0, 6.5, 10, 12.6, 60, 13.1, 140, 13.1, 165, 11.5, 170.7, 6.5, 165, 1.5, 140, 0, 60, 0, 10, 0.6), rect(118, 12, 13, 8, 1.5), rect(121, 19.6, 5, 1.9),
      poly(0, 13.2, 3, 13.2, 8, 7.5, 4, 6.5)),
    detail(rect(60, 11, 52, 1.0))
  ]);

  // ==========================================================================
  // Buildings and landmarks, meters, seen from the side.
  // ==========================================================================

  // A tower of stacked tiers, centered: tiers are [width, height] from the
  // ground up; a spire of the given width and height goes on top.
  function tiers(list, cx) {
    var y = 0, prims = [];
    list.forEach(function (t) {
      prims.push(rect(cx - t[0] / 2, y, t[0], t[1] + 0.001));
      y += t[1];
    });
    return { prims: prims, top: y };
  }
  function tower(id, w, h, list, spire, windows) {
    var cx = w / 2, t = tiers(list, cx);
    var parts = [fill.apply(null, t.prims.concat(spire ? [poly(cx - spire[0] / 2, t.top, cx + spire[0] / 2, t.top, cx, h)] : []))];
    if (windows) {
      var lines = [];
      list.forEach(function (tier, i) {
        var y0 = list.slice(0, i).reduce(function (a, b) { return a + b[1]; }, 0);
        for (var x = cx - tier[0] / 2 + tier[0] / 6; x < cx + tier[0] / 2 - 1e-6; x += tier[0] / 3) lines.push(open(x, y0 + tier[1] * 0.05, x, y0 + tier[1] * 0.95));
      });
      parts.push(dline.apply(null, [w * windows].concat(lines)));
    }
    def(id, w, h, parts);
  }

  // Burj Khalifa: tiers stepping in, a long spire.
  tower("burj", 160, 828, [[160, 60], [140, 80], [118, 90], [96, 90], [76, 80], [58, 70], [42, 60], [30, 50], [20, 40]], [20, 208], 0.012);

  // Empire State Building: setbacks, then the mast.
  tower("empire", 129, 443, [[129, 20], [100, 60], [72, 230], [52, 30], [34, 30], [20, 13]], [6, 60], 0.02);

  // Eiffel Tower: four splayed legs, two platforms, a long top.
  def("eiffel", 125, 330, [
    fill(
      path("M0 0 L26 0 C34 24 44 44 62.5 52 C81 44 91 24 99 0 L125 0 C112 30 100 50 94 58 L31 58 C25 50 13 30 0 0 Z"),
      rect(28, 56, 69, 6, 1),
      path("M33 62 L92 62 C86 90 78 110 74 116 L51 116 C47 110 39 90 33 62 Z"),
      rect(48, 115, 29, 5, 1),
      path("M52 120 L73 120 C70 190 66 250 65 276 L60 276 C59 250 55 190 52 120 Z"),
      rect(57, 276, 11, 8, 1), rect(61.5, 284, 2, 46)
    ),
    detail(path("M42 62 L83 62 C79 80 72 96 70 104 L55 104 C53 96 46 80 42 62 Z"))
  ]);

  // Statue of Liberty on her pedestal and base, ground to torch.
  def("liberty", 50, 93, [
    fill(
      poly(0, 0, 50, 0, 46, 8, 4, 8), poly(9, 8, 41, 8, 38, 20, 12, 20),
      rect(14, 20, 22, 26, 1), rect(12, 43, 26, 4, 0.5),
      blob(18, 47, 32, 47, 31, 60, 30.5, 72, 28, 79, 22, 79, 19, 72, 18.5, 60),
      circle(25, 81, 3.2),
      poly(21.5, 83, 25, 88.5, 28.5, 83),
      rect(28, 76, 3, 12, 1.2), poly(28.2, 87, 31, 87, 31.8, 90, 27.6, 90), poly(28.6, 90, 31, 90, 29.8, 93)
    ),
    detail(rect(17, 30, 16, 1.2), rect(17, 36, 16, 1.2), rect(17.5, 60, 6, 9, 2))
  ]);

  // The Great Pyramid as it stands today, its tip worn away.
  def("pyramid", 230.3, 138.5, [fill(poly(0, 0, 230.3, 0, 120.5, 138.5, 109.8, 138.5)), dline(1.2, open(115.15, 0, 115.15, 136))]);

  // Big Ben's tower: shaft, clock faces, belfry, spire.
  def("big-ben", 15, 96, [
    fill(rect(0.5, 0, 14, 55, 0.5), rect(0, 55, 15, 15, 0.5), rect(1, 70, 13, 8, 0.5), poly(1, 78, 14, 78, 11, 87, 4, 87), poly(4, 87, 11, 87, 7.5, 96)),
    detail(circle(7.5, 62.5, 5.2), rect(3, 72, 2, 4.5, 1), rect(6.5, 72, 2, 4.5, 1), rect(10, 72, 2, 4.5, 1)),
    dline(0.4, open(7.5, 62.5, 7.5, 66), open(7.5, 62.5, 10, 62.5), open(3, 5, 3, 52), open(7.5, 5, 7.5, 52), open(12, 5, 12, 52))
  ]);

  // The Leaning Tower of Pisa: banded drum, tilted about 4 degrees.
  (function () {
    var tilt = 4 * Math.PI / 180, cos = Math.cos(tilt), sin = Math.sin(tilt);
    function P(x, y) { return [x * cos + y * sin, -x * sin + y * cos]; }
    function band(x0, y0, w, h) {
      var a = P(x0, y0), b = P(x0 + w, y0), c = P(x0 + w, y0 + h), d = P(x0, y0 + h);
      return poly(a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]);
    }
    var lines = [];
    for (var k = 1; k < 7; k++) { var a = P(0, k * 6.95), b = P(15.5, k * 6.95); lines.push(open(a[0], a[1], b[0], b[1])); }
    // Shift right so the low corner sits at x = 0.
    var dx = 0, dy = -P(15.5, 0)[1];
    def("pisa", 18.93, 56.67, [
      fill(band(0 + dx, dy / cos, 15.5, 48.6), band(2.2 + dx, 48.6 + dy / cos, 11.1, 7.5)),
      dline.apply(null, [0.35].concat(lines.map(function (l) { return l; })))
    ]);
  })();

  // The Taj Mahal: a raised platform, the hall, the great dome, minarets.
  def("taj", 95, 73, [
    fill(
      rect(0, 0, 95, 6.5), rect(1, 6.5, 3.2, 38, 1), rect(90.8, 6.5, 3.2, 38, 1), circle(2.6, 46, 2.4), circle(92.4, 46, 2.4),
      rect(18, 6.5, 59, 30, 0.5), rect(33, 36.5, 29, 6, 0.5),
      blob(47.5, 66, 57, 63, 61, 54, 59, 44, 47.5, 42, 36, 44, 34, 54, 38, 63),
      rect(47, 64, 1, 9), circle(25, 41, 4), circle(70, 41, 4)
    ),
    detail(path("M41 7 L54 7 L54 26 C54 30 51 33 47.5 34 C44 33 41 30 41 26 Z"), rect(23, 10, 9, 10, 1), rect(63, 10, 9, 10, 1), rect(23, 23, 9, 10, 1), rect(63, 23, 9, 10, 1))
  ]);

  // The Colosseum along its long axis: four stories of arches.
  (function () {
    var arches = [];
    for (var row = 0; row < 3; row++) for (var x = 6; x < 183; x += 9.2) arches.push(path("M" + x + " " + (2 + row * 10.5) + " L" + (x + 5.2) + " " + (2 + row * 10.5) + " L" + (x + 5.2) + " " + (7 + row * 10.5) + " C" + (x + 5.2) + " " + (9 + row * 10.5) + " " + (x + 4) + " " + (10 + row * 10.5) + " " + (x + 2.6) + " " + (10 + row * 10.5) + " C" + (x + 1.2) + " " + (10 + row * 10.5) + " " + x + " " + (9 + row * 10.5) + " " + x + " " + (7 + row * 10.5) + " Z"));
    def("colosseum", 189, 48, [fill(path("M0 0 L189 0 L189 34 L170 48 L19 48 L0 34 Z")), detail.apply(null, arches)]);
  })();

  // Christ the Redeemer: arms out wide, on a pedestal.
  def("christ", 28, 38, [
    fill(rect(10, 0, 8, 8, 0.4), poly(10.5, 8, 17.5, 8, 16.5, 30, 11.5, 30), poly(0, 29.6, 28, 29.6, 28, 28.2, 0, 28.2), poly(11, 27, 17, 27, 18, 30, 10, 30), circle(14, 35.8, 2.2)),
    dline(0.25, open(14, 9, 13.5, 26))
  ]);

  // A needle tower: three legs or a shaft, a round pod, a mast.
  def("space-needle", 42, 184, [
    fill(
      poly(2, 0, 9, 0, 19, 100, 18, 140, 16, 140, 15, 100), poly(40, 0, 33, 0, 23, 100, 24, 140, 26, 140, 27, 100),
      rect(17, 100, 8, 54, 1), rect(15.5, 55, 11, 3),
      path("M0 152 L42 152 L36 164 L6 164 Z"), path("M8 164 L34 164 L30 168 L12 168 Z"), rect(20, 168, 2, 16)
    ),
    detail(rect(4, 156, 34, 2.4))
  ]);

  def("cn-tower", 66, 553.3, [
    fill(
      poly(0, 0, 66, 0, 40, 330, 26, 330),
      blob(33, 365, 48, 362, 50, 348, 46, 335, 33, 330, 20, 335, 16, 348, 18, 362),
      rect(27, 360, 12, 87, 1), rect(24, 440, 18, 8, 2), rect(30, 447, 6, 50, 1), rect(31.5, 497, 3, 56.3)
    ),
    detail(rect(18, 345, 30, 3), rect(30, 20, 6, 300))
  ]);

  def("skytree", 68, 634, [
    fill(
      poly(0, 0, 68, 0, 42, 340, 26, 340),
      rect(22, 338, 24, 16, 2), rect(27, 354, 14, 90, 1), rect(24, 444, 20, 8, 2), poly(28, 452, 40, 452, 37, 497, 31, 497), rect(32.4, 497, 3.2, 137)
    ),
    dline(0.7, open(12, 10, 52, 120), open(56, 10, 16, 120), open(19, 120, 49, 230), open(49, 120, 19, 230), open(24, 230, 44, 330), open(44, 230, 24, 330))
  ]);

  // Petronas Towers: twin stepped towers joined by a skybridge.
  (function () {
    function twin(cx) {
      return [rect(cx - 23.5, 0, 47, 240), rect(cx - 21, 240, 42, 60), rect(cx - 17, 300, 34, 40), rect(cx - 12, 340, 24, 35), rect(cx - 7, 375, 14, 20), poly(cx - 4, 395, cx + 4, 395, cx, 451.9)];
    }
    def("petronas", 155, 451.9, [
      fill.apply(null, twin(23.5).concat(twin(131.5), [rect(47, 170, 61, 7), poly(47, 150, 52, 150, 66, 170, 61, 170), poly(108, 150, 103, 150, 89, 170, 94, 170)])),
      dline(1.1, open(15, 10, 15, 235), open(32, 10, 32, 235), open(123, 10, 123, 235), open(140, 10, 140, 235))
    ]);
  })();

  // The London Eye: a big wheel on its A-frame leg.
  (function () {
    var spokes = [], pods = [];
    for (var i = 0; i < 32; i++) {
      var a = onCircle(67.5, 67.5, 60, i * 360 / 32), b = onCircle(67.5, 67.5, 66, i * 360 / 32);
      spokes.push(open(67.5, 67.5, a[0], a[1]));
      pods.push(ellipse(b[0], b[1], 1.6, 1.6));
    }
    def("big-wheel", 135, 135, [
      fill(ring(67.5, 67.5, 62.5, 62.5, 3)),
      fill.apply(null, pods),
      line.apply(null, [0.5].concat(spokes)),
      fill(circle(67.5, 67.5, 4), poly(60, 0, 66, 0, 69, 66, 66, 66), poly(80, 0, 86, 0, 70, 66, 67, 66))
    ]);
  })();

  // The Washington Monument: a tall obelisk.
  def("obelisk", 16.8, 169.3, [fill(poly(0, 0, 16.8, 0, 13.4, 152.4, 8.4, 169.3, 3.4, 152.4)), detail(rect(5, 140, 0.6, 3), rect(11.2, 140, 0.6, 3))]);

  // A big arch: a curve as wide as it is tall.
  def("arch", 192, 192, [
    fill(path("M0 0 L16.5 0 C20 90 45 165 96 172 C147 165 172 90 175.5 0 L192 0 C189 120 150 192 96 192 C42 192 3 120 0 0 Z"))
  ]);

  // The Great Sphinx lying with its paws out.
  def("sphinx", 73, 20, [
    fill(
      path("M0 0 L73 0 L73 3 L58 3 L58 8 C58 11 57 13 56 14 L55 16 C54 19 51 20 48 20 C45 20 43 19 42.5 17 L42 13 C30 13 15 12 8 10 C3 8 0 5 0 3 Z")
    ),
    detail(rect(46, 10.5, 9, 4, 1), circle(52, 17, 0.6)),
    dline(0.25, open(43.5, 16, 43.5, 9), open(45, 15.5, 45, 9))
  ]);

  // The Parthenon from the side: steps, columns, roofline.
  (function () {
    var cols = [];
    for (var i = 0; i < 17; i++) cols.push(rect(1.6 + i * 3.96 + 0.8, 1.6, 1.9, 10.4));
    def("parthenon", 69.5, 13.7, [
      fill.apply(null, [rect(0, 0, 69.5, 1.6), rect(0.6, 11.5, 68.3, 2.2)].concat(cols))
    ]);
  })();

  // A great dome on its drum, with lantern and cross.
  def("dome", 60, 136.6, [
    fill(rect(0, 0, 60, 70), rect(4, 70, 52, 12),
      path("M5 82 L55 82 C55 100 47 112 30 118 C13 112 5 100 5 82 Z"),
      rect(26.5, 115, 7, 10, 1), poly(25, 125, 35, 125, 30, 131), rect(29.6, 131, 0.8, 5.6), rect(28.2, 134, 3.6, 0.6)),
    detail(rect(7, 74, 46, 1.2), rect(10, 10, 6, 40, 3), rect(27, 10, 6, 40, 3), rect(44, 10, 6, 40, 3)),
    dline(0.4, curve(18, 82, 21, 104, 30, 116), curve(42, 82, 39, 104, 30, 116))
  ]);

  // An Easter Island statue: a tall head and torso.
  def("moai", 1.55, 4.05, [
    fill(path("M0.165 0 L1.365 0 L1.415 1.6 C1.465 2.2 1.615 2.6 1.515 3.2 C1.415 3.8 1.115 4.05 0.765 4.05 C0.365 4.05 0.115 3.85 0.065 3.4 C-0.085 3.0 0.065 2.3 0.115 1.6 Z")),
    detail(rect(0.265, 3.0, 0.4, 0.12, 0.05), rect(0.865, 3.0, 0.4, 0.12, 0.05), poly(0.765, 2.95, 0.915, 2.4, 0.615, 2.4), rect(0.465, 2.15, 0.6, 0.08, 0.04))
  ]);

  // ==========================================================================
  // Giant structures, meters.
  // ==========================================================================

  // A suspension bridge's main span: two towers, a sagging cable, a deck.
  def("suspension", 1280, 227, [
    fill(rect(0, 0, 20, 227, 2), rect(1260, 0, 20, 227, 2), rect(0, 67, 1280, 8)),
    line(3, curve(10, 220, 320, 120, 640, 82, 960, 120, 1270, 220)),
    dline(1.6, open(160, 162, 160, 75), open(320, 120, 320, 75), open(480, 94, 480, 75), open(800, 94, 800, 75), open(960, 120, 960, 75), open(1120, 162, 1120, 75))
  ]);

  // A concrete arch dam seen from downstream, its crest a road.
  def("dam", 379, 221, [
    fill(path("M0 221 L379 221 L379 206 C300 150 250 30 230 0 L149 0 C129 30 79 150 0 206 Z")),
    detail(rect(0, 214, 379, 2.5), rect(150, 6, 79, 22, 2))
  ]);

  // A long undersea tunnel: two rail tubes beneath the sea.
  def("tunnel", 50450, 4800, [
    fill(rect(0, 1200, 50450, 700, 350), rect(0, 2300, 50450, 700, 350)),
    line(400, curve(0, 4600, 2000, 3600, 8000, 3400, 42000, 3400, 48000, 3600, 50450, 4600)),
    fill(rect(0, 0, 1500, 4800), rect(48950, 0, 1500, 4800))
  ]);

  // The space station from above: a long truss carrying solar wings.
  (function () {
    var wings = [];
    [4, 18, 91 - 18 + 0.5, 91 - 4 + 0.5].forEach(function (x) { wings.push(rect(x, 41, 14, 32), rect(x, -0 + 0, 14, 32)); });
    def("iss", 109, 73, [
      fill.apply(null, [rect(0, 34, 109, 5)].concat(wings, [rect(48, 20, 13, 33, 2), rect(51, 53, 7, 16, 2), rect(51, 4, 7, 16, 2)])),
      dline(0.4, open(4, 16, 18, 16), open(18, 57, 32, 57), open(77.5, 16, 91.5, 16), open(91.5, 57, 105.5, 57))
    ]);
  })();

  // A particle collider ring from above.
  def("collider", 8490, 8490, [fill(ring(4245, 4245, 4245, 4245, 160)), detail(circle(4245, 300, 120), circle(300, 4245, 120), circle(8190, 4245, 120), circle(4245, 8190, 120))]);

  // A huge concrete dam with its spillway, along its length.
  (function () {
    var gates = [];
    for (var x = 840; x < 1400; x += 24) gates.push(rect(x, 120, 14, 50, 2));
    def("long-dam", 2335, 181, [fill(rect(0, 0, 2335, 181)), detail.apply(null, gates.concat([rect(0, 172, 2335, 4)]))]);
  })();

  // A radio telescope dish in a valley: a wide shallow bowl.
  function dish(id, d, depth) {
    def(id, d, depth * 1.6, [
      fill(path("M0 " + (depth * 1.6) + " C" + (d * 0.2) + " " + (depth * 0.6) + " " + (d * 0.35) + " " + (depth * 0.1) + " " + (d / 2) + " " + (depth * 0.1) + " C" + (d * 0.65) + " " + (depth * 0.1) + " " + (d * 0.8) + " " + (depth * 0.6) + " " + d + " " + (depth * 1.6) + " L" + (d * 0.97) + " " + (depth * 1.6) + " C" + (d * 0.78) + " " + (depth * 0.8) + " " + (d * 0.63) + " " + (depth * 0.4) + " " + (d / 2) + " " + (depth * 0.4) + " C" + (d * 0.37) + " " + (depth * 0.4) + " " + (d * 0.22) + " " + (depth * 0.8) + " " + (d * 0.03) + " " + (depth * 1.6) + " Z"),
        rect(d * 0.48, 0, d * 0.04, depth * 0.12)),
      line(d * 0.004, open(d * 0.12, depth * 1.25, d / 2, depth * 1.45, d * 0.88, depth * 1.25)),
      fill(rect(d * 0.47, depth * 1.4, d * 0.06, depth * 0.1, d * 0.005))
    ]);
  }
  dish("dish-arecibo", 305, 51);
  dish("dish-fast", 500, 70);

  // A three-blade wind turbine; the measure is the rotor's diameter.
  def("turbine", 220, 260, [
    fill(poly(105, 0, 115, 0, 112.5, 150, 107.5, 150), rect(104, 146, 18, 8, 3), circle(110, 150, 4)),
    fill(poly(108, 152, 112, 152, 111, 260, 109, 260)),
    fill(poly(108, 148, 111.5, 151.5, 15.4, 95.5, 14.4, 97.3)),
    fill(poly(112, 148, 108.5, 151.5, 204.6, 95.5, 205.6, 97.3)),
    line(1.2, curve.apply(null, (function () { var p = []; for (var a = 0; a <= 360; a += 15) { var q = onCircle(110, 150, 109.4, a); p.push(q[0], q[1]); } return p; })()))
  ]);

  // A giant steel angel: a figure with wide, flat wings.
  def("angel", 54, 20, [
    fill(rect(25.5, 0, 3, 16.6, 0.5), circle(27, 18.4, 1.6), path("M0 13.6 L24 11.5 L30 11.5 L54 13.6 L54 16 L30 14.8 L24 14.8 L0 16 Z")),
    dline(0.12, open(4, 13.4, 4, 15.6), open(9, 13, 9, 15.2), open(14, 12.6, 14, 14.9), open(40, 12.6, 40, 14.9), open(45, 13, 45, 15.2), open(50, 13.4, 50, 15.6))
  ]);

  // ==========================================================================
  // Space. Kilometers. Round bodies are drawn face on.
  // ==========================================================================

  // A planet or moon: a disc with markings by kind.
  function world(id, d, kind) {
    var r = d / 2, c = r, k = d / 100;
    var parts = [fill(circle(c, c, r))];
    if (kind === "bands") {
      parts.push(detail(path("M" + (c - 48 * k) + " " + (c + 14 * k) + " C" + (c - 20 * k) + " " + (c + 18 * k) + " " + (c + 20 * k) + " " + (c + 10 * k) + " " + (c + 48 * k) + " " + (c + 14 * k) + " L" + (c + 49 * k) + " " + (c + 8 * k) + " C" + (c + 20 * k) + " " + (c + 4 * k) + " " + (c - 20 * k) + " " + (c + 12 * k) + " " + (c - 49 * k) + " " + (c + 8 * k) + " Z"),
        rect(c - 46 * k, c - 18 * k, 92 * k, 5 * k, 2 * k), rect(c - 40 * k, c + 30 * k, 80 * k, 4 * k, 2 * k), rect(c - 36 * k, c - 34 * k, 72 * k, 4 * k, 2 * k), ellipse(c + 18 * k, c - 8 * k, 9 * k, 5 * k)));
    } else if (kind === "craters") {
      parts.push(detail(circle(c - 20 * k, c + 18 * k, 9 * k), circle(c + 16 * k, c + 24 * k, 6 * k), circle(c + 22 * k, c - 14 * k, 11 * k), circle(c - 14 * k, c - 24 * k, 5 * k), circle(c - 32 * k, c - 4 * k, 4 * k), circle(c + 2 * k, c + 2 * k, 4 * k)));
    } else if (kind === "earth") {
      parts.push(detail(blob(c - 30 * k, c + 30 * k, c - 10 * k, c + 38 * k, c - 4 * k, c + 20 * k, c - 18 * k, c + 4 * k, c - 12 * k, c - 18 * k, c - 24 * k, c - 30 * k, c - 34 * k, c - 8 * k),
        blob(c + 10 * k, c + 34 * k, c + 34 * k, c + 30 * k, c + 40 * k, c + 12 * k, c + 26 * k, c - 2 * k, c + 18 * k, c - 26 * k, c + 6 * k, c - 10 * k, c + 12 * k, c + 14 * k),
        ellipse(c, c + 46 * k, 18 * k, 3.5 * k)));
    } else if (kind === "mars") {
      parts.push(detail(ellipse(c, c + 45 * k, 14 * k, 4 * k), blob(c - 30 * k, c + 4 * k, c - 4 * k, c + 10 * k, c + 26 * k, c - 2 * k, c + 4 * k, c - 10 * k, c - 24 * k, c - 6 * k), circle(c + 22 * k, c + 20 * k, 4 * k)));
    } else if (kind === "ice") {
      parts.push(dline(1.2 * k, curve(c - 40 * k, c + 20 * k, c - 10 * k, c + 6 * k, c + 30 * k, c + 28 * k), curve(c - 36 * k, c - 18 * k, c, c - 4 * k, c + 40 * k, c - 16 * k), curve(c - 20 * k, c + 40 * k, c - 4 * k, c + 2 * k, c - 12 * k, c - 40 * k), curve(c + 10 * k, c + 44 * k, c + 18 * k, c, c + 8 * k, c - 44 * k)));
    } else if (kind === "spots") {
      parts.push(detail(circle(c - 24 * k, c + 10 * k, 5 * k), circle(c + 14 * k, c + 28 * k, 4 * k), circle(c + 26 * k, c - 10 * k, 6 * k), circle(c - 8 * k, c - 26 * k, 4 * k), circle(c + 2 * k, c + 4 * k, 3 * k)));
    } else if (kind === "haze") {
      parts.push(detail(ring(c, c, r * 0.97, r * 0.97, r * 0.04)), dline(1 * k, curve(c - 44 * k, c + 12 * k, c, c + 16 * k, c + 44 * k, c + 12 * k)));
    } else if (kind === "sun") {
      parts.push(detail(circle(c - 18 * k, c + 12 * k, 4 * k), circle(c - 12 * k, c + 9 * k, 2.5 * k), circle(c + 20 * k, c - 18 * k, 3 * k)));
    } else if (kind === "hole") {
      parts = [fill(ring(c, c, r, r, r * 0.16)), detail(ring(c, c, r * 0.9, r * 0.9, r * 0.05))];
    } else if (kind === "pulsar") {
      parts.push(line(3 * k, open(c - 38 * k, c + 38 * k, c - 50 * k + 1.5 * k, c + 50 * k - 1.5 * k), open(c + 38 * k, c - 38 * k, c + 50 * k - 1.5 * k, c - 50 * k + 1.5 * k)));
    }
    def(id, d, d, parts);
  }
  world("sun", 1392700, "sun");
  world("star-sirius", 2383000, "sun");
  world("star-proxima", 214000, "spots");
  world("jupiter", 139820, "bands");
  world("uranus", 50724, "haze");
  world("neptune", 49244, "haze");
  world("earth", 12742, "earth");
  world("venus", 12104, "haze");
  world("mars", 6779, "mars");
  world("mercury", 4879, "craters");
  world("moon", 3474.8, "craters");
  world("ganymede", 5268, "craters");
  world("titan", 5149, "haze");
  world("europa", 3121.6, "ice");
  world("io", 3643, "spots");
  world("pluto", 2377, "spots");
  world("ceres", 939.4, "craters");
  world("neutron-star", 20, "pulsar");
  world("black-hole", 24500000, "hole");

  // Saturn with its rings, tilted a little; the rings set the width.
  def("saturn-planet", 273550, 116464, [
    fill(circle(136775, 58232, 58232)),
    fill(path("M0 58232 C0 40232 60000 32232 136775 32232 C213550 32232 273550 40232 273550 58232 C273550 76232 213550 86232 136775 86232 C60000 86232 0 76232 0 58232 Z M30000 58232 C30000 68232 75000 74232 136775 74232 C198550 74232 243550 68232 243550 58232 C243550 48232 198550 42232 136775 42232 C75000 42232 30000 48232 30000 58232 Z")),
    detail(rect(84000, 78232, 105550, 5000, 2000), rect(90000, 96232, 93550, 4000, 2000))
  ]);

  // A spiral galaxy face on: a bright middle and two arms, scaled to fill
  // its box.
  (function () {
    var raw = [];
    for (var a = 0; a < 2; a++) {
      var pts = [];
      for (var t = 0; t <= 1.0001; t += 0.05) {
        var ang = a * Math.PI + t * Math.PI * 2.4, rr = 8 + t * 40;
        pts.push([rr * Math.cos(ang), rr * Math.sin(ang)]);
      }
      raw.push(pts);
    }
    var all = raw[0].concat(raw[1]);
    // Turn it a quarter so its widest way runs across.
    if (Math.max.apply(null, all.map(function (p) { return Math.abs(p[1]); })) > Math.max.apply(null, all.map(function (p) { return Math.abs(p[0]); }))) {
      raw.forEach(function (pts) { pts.forEach(function (p) { var x = p[0]; p[0] = p[1]; p[1] = -x; }); });
    }
    var mx = Math.max.apply(null, all.map(function (p) { return Math.abs(p[0]); }));
    var my = Math.max.apply(null, all.map(function (p) { return Math.abs(p[1]); }));
    var W = 7, f = (50 - W / 2) / mx, H = 2 * (my * f + W / 2);
    var arms = raw.map(function (pts) {
      var flat = [];
      pts.forEach(function (p) { flat.push(50 + p[0] * f, H / 2 + p[1] * f); });
      return curve.apply(null, flat);
    });
    def("galaxy", 100, H, [fill(ellipse(50, H / 2, 12, 12)), line.apply(null, [W].concat(arms)), detail(circle(50, H / 2, 4))]);
  })();

  // The observable universe: a sphere of countless galaxies, drawn as a
  // dotted disc.
  (function () {
    var dots = [];
    for (var i = 0; i < 48; i++) {
      var ang = i * 137.5, rr = 45 * Math.sqrt((i + 0.5) / 48);
      var q = onCircle(50, 50, rr, ang);
      dots.push(circle(q[0], q[1], 1.1 + (i % 3) * 0.4));
    }
    def("universe", 100, 100, [fill(circle(50, 50, 50)), detail.apply(null, dots)]);
  })();

  // A planet's path round the Sun: a thin ring with the Sun in the middle.
  def("orbit", 100, 100, [line(0.8, curve.apply(null, (function () { var p = []; for (var a = 0; a <= 360; a += 10) { var q = onCircle(50, 50, 49.6, a); p.push(q[0], q[1]); } return p; })())), fill(circle(50, 50, 1.6), circle(99.6 - 0.4, 50, 1.2))]);

  // A huge shield volcano: very wide and gently sloped.
  def("shield-volcano", 600, 22, [fill(path("M0 0 C90 2 200 12 255 19 L270 22 L330 22 L345 19 C400 12 510 2 600 0 Z")), detail(rect(272, 20.5, 56, 1.2, 0.5))]);

  // Small lumpy bodies: asteroids and comets, longest way across.
  def("bennu", 490, 480, [fill(poly(245, 480, 330, 455, 405, 400, 470, 320, 490, 245, 465, 150, 400, 75, 320, 20, 245, 0, 160, 18, 80, 70, 25, 150, 0, 245, 22, 330, 80, 405, 160, 455)), detail(circle(170, 300, 22), circle(330, 160, 30), circle(300, 340, 14), circle(120, 160, 12))]);
  def("eros", 34.4, 11.2, [fill(blob(0, 6, 3, 10, 10, 11.2, 16, 9, 22, 10.8, 30, 10.4, 34.4, 6.6, 33, 2, 26, 0.6, 18, 2.2, 10, 0.2, 3, 1.6)), detail(circle(17, 6, 1.6), circle(27, 5, 0.9))]);
  def("comet", 4.1, 3.3, [fill(blob(0, 1.2, 0.3, 2.3, 1.1, 2.6, 1.6, 2.2, 2.0, 2.8, 2.9, 3.3, 3.8, 3.0, 4.1, 2.0, 3.6, 1.1, 2.6, 0.9, 1.9, 0.4, 0.9, 0.0)), detail(circle(0.9, 1.5, 0.15), circle(3.1, 2.4, 0.18))]);

  // A long canyon from above: a jagged dark trench.
  def("rift", 4000, 600, [fill(path("M0 330 L300 380 L600 300 L900 420 L1300 360 L1700 470 L2100 400 L2500 520 L2900 430 L3300 560 L3700 470 L4000 600 L4000 420 L3700 300 L3300 360 L2900 250 L2500 300 L2100 180 L1700 260 L1300 150 L900 220 L600 80 L300 160 L0 0 Z"))]);

  // A round crater: a rim and a central peak, seen from above.
  def("crater", 85, 85, [fill(ring(42.5, 42.5, 42.5, 42.5, 9)), detail(ring(42.5, 42.5, 33.5, 33.5, 3)), fill(circle(42.5, 42.5, 7), circle(42.5, 42.5, 28)), detail(circle(42.5, 42.5, 26)), fill(blob(36, 40, 40, 48, 46, 46, 49, 40, 44, 36))]);

  // ==========================================================================
  // Geography, meters, seen from the side (mountains, falls) or from above
  // (reefs, lakes, islands). Mountains are drawn from sea level.
  // ==========================================================================

  // A mountain from a list of [x, y] points along its skyline, each from 0
  // to 1 across and up; the ends sit on the ground.
  function mountain(id, w, h, sky, snow) {
    var pts = [0, 0];
    sky.forEach(function (p) { pts.push(p[0] * w, p[1] * h); });
    pts.push(w, 0);
    var parts = [fill(poly.apply(null, pts))];
    if (snow) {
      var cap = [];
      sky.forEach(function (p) { if (p[1] >= snow) cap.push(p[0] * w, p[1] * h); });
      if (cap.length >= 6) {
        var lo = snow * h - 0.06 * h;
        parts.push(detail(poly.apply(null, cap.concat([cap[cap.length - 2] - 0.02 * w, lo, (cap[0] + cap[cap.length - 2]) / 2, lo + 0.03 * h, cap[0] + 0.02 * w, lo]))));
      }
    }
    def(id, w, h, parts);
  }
  mountain("everest", 26000, 8848.86, [[0.1, 0.25], [0.22, 0.42], [0.3, 0.55], [0.38, 0.66], [0.45, 0.82], [0.5, 0.9], [0.56, 1], [0.62, 0.9], [0.66, 0.93], [0.74, 0.76], [0.82, 0.6], [0.9, 0.36]], 0.82);
  mountain("k2", 22000, 8611, [[0.15, 0.2], [0.3, 0.45], [0.42, 0.72], [0.5, 1], [0.58, 0.74], [0.66, 0.62], [0.78, 0.4], [0.9, 0.16]], 0.72);
  mountain("kilimanjaro", 20000, 5895, [[0.12, 0.2], [0.25, 0.45], [0.36, 0.8], [0.42, 0.97], [0.5, 1], [0.6, 0.98], [0.66, 0.8], [0.72, 0.7], [0.78, 0.72], [0.88, 0.35]], 0.94);
  mountain("fuji", 13000, 3776, [[0.15, 0.12], [0.28, 0.33], [0.38, 0.6], [0.44, 0.85], [0.47, 0.98], [0.5, 1], [0.53, 0.98], [0.56, 0.85], [0.62, 0.6], [0.72, 0.33], [0.85, 0.12]], 0.75);
  mountain("denali", 20000, 6190, [[0.1, 0.18], [0.24, 0.4], [0.32, 0.62], [0.4, 0.84], [0.47, 0.95], [0.53, 1], [0.6, 0.94], [0.68, 0.78], [0.76, 0.5], [0.86, 0.3]], 0.78);
  mountain("aconcagua", 21000, 6961, [[0.12, 0.22], [0.24, 0.5], [0.34, 0.7], [0.44, 0.88], [0.52, 1], [0.58, 0.97], [0.66, 0.8], [0.76, 0.52], [0.88, 0.24]], 0.82);
  mountain("matterhorn", 12000, 4478, [[0.12, 0.3], [0.26, 0.52], [0.36, 0.62], [0.44, 0.8], [0.48, 0.97], [0.5, 1], [0.54, 0.97], [0.58, 0.88], [0.64, 0.72], [0.72, 0.62], [0.84, 0.42]], 0.86);
  mountain("mont-blanc", 16000, 4806, [[0.12, 0.3], [0.24, 0.52], [0.34, 0.7], [0.42, 0.86], [0.5, 1], [0.6, 0.94], [0.7, 0.8], [0.8, 0.58], [0.9, 0.36]], 0.75);
  mountain("ben-nevis", 4800, 1345, [[0.12, 0.3], [0.26, 0.6], [0.38, 0.85], [0.48, 0.98], [0.56, 1], [0.66, 0.92], [0.78, 0.66], [0.9, 0.34]], 0.9);
  mountain("table-mountain", 3600, 1085, [[0.08, 0.3], [0.16, 0.6], [0.22, 0.97], [0.26, 1], [0.74, 1], [0.78, 0.96], [0.84, 0.6], [0.92, 0.3]], 0);
  mountain("mauna-kea", 36000, 10210, [[0.08, 0.2], [0.2, 0.5], [0.32, 0.8], [0.42, 0.97], [0.5, 1], [0.58, 0.97], [0.68, 0.8], [0.8, 0.5], [0.92, 0.2]], 0);

  // Mauna Kea: mark the sea surface to show how much is under water.
  (function () {
    var sh = lib.get("mauna-kea");
    sh.parts.push(dline(60, open(0, 10210 - 4207, 36000, 10210 - 4207)));
  })();

  // Uluru: a long, rounded rock on a flat plain.
  def("uluru", 3600, 860, [
    fill(path("M0 0 C60 300 200 700 700 800 C1400 860 2400 860 3000 790 C3400 720 3550 400 3600 0 Z")),
    dline(25, curve(900, 120, 950, 450, 1000, 780), curve(1700, 100, 1720, 500, 1760, 840), curve(2500, 120, 2480, 480, 2520, 820))
  ]);

  // A sheer granite cliff, the valley floor at its foot.
  def("cliff", 1200, 914, [
    fill(path("M0 0 L1200 0 L1200 914 L520 914 C470 900 420 860 400 780 C380 600 330 420 300 300 C260 150 120 40 0 20 Z")),
    dline(8, curve(470, 880, 440, 600, 380, 300), curve(620, 900, 600, 500, 560, 200))
  ]);

  // A tall, thin waterfall pouring off a flat-topped cliff.
  def("tall-falls", 1000, 979, [
    fill(path("M0 0 L1000 0 L1000 979 L470 979 L470 960 C450 700 430 400 400 200 L360 0 Z")),
    detail(path("M470 979 L520 979 L520 960 C500 700 480 420 460 230 L420 0 L370 0 L410 200 C440 400 460 700 470 960 Z"))
  ]);

  // A wide waterfall: a long curtain of water over a lip of rock.
  (function () {
    var streaks = [];
    for (var x = 40; x < 1690; x += 55) streaks.push(open(x, 104, x + 6, 14));
    def("wide-falls", 1708, 130, [fill(rect(0, 0, 1708, 108), path("M0 108 L1708 108 L1708 130 L0 130 Z")), dline.apply(null, [6].concat(streaks))]);
  })();

  // A long reef from above: a chain of patches along a coast.
  (function () {
    var patches = [];
    for (var i = 0; i < 26; i++) {
      var x = 50000 + i * 85000, y = 90000 + 60000 * Math.sin(i * 0.5) + (i % 3) * 25000;
      patches.push(ellipse(x, y, 42000, 18000 + (i % 4) * 5000));
    }
    def("reef", 2300000, 218500, [fill.apply(null, patches.concat([rect(0, 0, 2300000, 12000)]))]);
  })();

  // A winding canyon from above.
  def("canyon", 446000, 94000, [line(14000, curve(7000, 47000, 60000, 87000, 110000, 37000, 170000, 77000, 230000, 17000, 290000, 57000, 350000, 7000, 400000, 67000, 439000, 47000))]);

  // A long crescent lake from above.
  def("long-lake", 636000, 210000, [fill(path("M0 0 C80000 20000 200000 50000 330000 120000 C430000 175000 540000 200000 636000 210000 C600000 180000 470000 150000 360000 90000 C230000 20000 110000 -5000 0 0 Z"))]);

  // A long thin island from above, tapering at the south end.
  def("island", 21600, 3480, [fill(path("M0 680 C1500 80 3000 -220 6000 180 C10000 680 15000 1580 19000 2580 C20500 2980 21600 3480 21600 3480 C20000 3380 17000 3280 14000 2980 C9000 2480 4000 1980 1500 1580 C600 1380 0 1080 0 680 Z")), detail(rect(9200, 1230, 2400, 700, 200))]);

  // ==========================================================================
  // Plants. Meters unless noted.
  // ==========================================================================

  // A very tall conifer: a straight trunk under a narrow crown.
  function conifer(id, w, h, trunkW, crownFrom) {
    var c = w / 2;
    def(id, w, h, [
      fill(rect(c - trunkW / 2, 0, trunkW, h * 0.5),
        blob(c, h, c + w * 0.18, h * 0.9, c + w * 0.32, h * 0.74, c + w * 0.44, h * 0.58, c + w * 0.5, h * crownFrom + h * 0.04, c + w * 0.2, h * crownFrom, c - w * 0.2, h * crownFrom, c - w * 0.5, h * crownFrom + h * 0.06, c - w * 0.42, h * 0.6, c - w * 0.3, h * 0.76, c - w * 0.16, h * 0.91)),
      dline(w * 0.02, open(c, h * crownFrom + h * 0.02, c, h * 0.9))
    ]);
  }
  conifer("redwood", 18, 116.07, 4.8, 0.45);
  conifer("sequoia", 30, 83.8, 9.5, 0.35);

  // A sunflower: a tall stalk, two leaves, and a big head.
  def("sunflower", 1.0, 9.17, [
    fill(rect(0.46, 0, 0.08, 8.6, 0.03),
      blob(0.5, 5.4, 0.8, 5.7, 1.0, 5.6, 0.8, 5.35), blob(0.5, 3.6, 0.2, 3.9, 0.0, 3.8, 0.2, 3.55),
      ellipse(0.5, 8.75, 0.42, 0.42)),
    detail(circle(0.5, 8.75, 0.22))
  ]);

  // A giant flower seen from above: five thick lobes round a deep cup.
  (function () {
    var R = 0.29, r = 0.21;
    var cx = R * Math.cos(18 * Math.PI / 180) + r, cy = R * Math.sin(54 * Math.PI / 180) + r;
    var lobes = [];
    for (var i = 0; i < 5; i++) { var q = onCircle(cx, cy, R, 90 + i * 72); lobes.push(circle(q[0], q[1], r)); }
    var dots = [];
    for (var j = 0; j < 5; j++) { var a = onCircle(cx, cy, 0.3, 90 + j * 72); dots.push(circle(a[0], a[1], 0.025), circle(a[0] + 0.06, a[1] - 0.04, 0.018)); }
    def("rafflesia", 2 * cx, cy + R + r, [fill.apply(null, lobes.concat([circle(cx, cy, 0.2)])), detail.apply(null, [ring(cx, cy, 0.15, 0.15, 0.04)].concat(dots))]);
  })();

  // Tiny seeds, millimeters.
  def("poppy-seed", 1.0, 0.75, [fill(blob(0, 0.36, 0.12, 0.66, 0.45, 0.75, 0.82, 0.68, 1.0, 0.4, 0.86, 0.1, 0.52, 0.0, 0.18, 0.06)), detail(ellipse(0.32, 0.4, 0.08, 0.05), ellipse(0.62, 0.48, 0.08, 0.05), ellipse(0.55, 0.22, 0.07, 0.05))]);
  def("sesame", 3.5, 2.0, [fill(blob(0, 1.0, 0.5, 1.8, 1.7, 2.0, 3.0, 1.6, 3.5, 1.0, 3.0, 0.4, 1.7, 0.0, 0.5, 0.2)), dline(0.08, curve(0.4, 1.0, 1.7, 1.15, 3.1, 1.0))]);
  def("acorn", 17, 25, [
    fill(path("M2 13 C2 5 5 0 8.5 0 C12 0 15 5 15 13 Z"), path("M0 13 L17 13 C17 18 14 20 8.5 20 C3 20 0 18 0 13 Z"), rect(7.8, 19.5, 1.4, 5.5, 0.6)),
    detail(rect(1.2, 15, 14.6, 0.8), rect(1.6, 17.2, 13.8, 0.8), ellipse(5.5, 6, 1.2, 3))
  ]);

  // ==========================================================================
  // Very small made things, millimeters.
  // ==========================================================================

  def("microsd", 11, 15, [fill(path("M0 0 L11 0 L11 15 L1.6 15 L1.6 9.5 L0 8.3 Z")), detail(rect(2.4, 11.8, 1.1, 2.4, 0.3), rect(4.0, 11.8, 1.1, 2.4, 0.3), rect(5.6, 11.8, 1.1, 2.4, 0.3), rect(7.2, 11.8, 1.1, 2.4, 0.3), rect(8.8, 11.8, 1.1, 2.4, 0.3))]);
  def("sim", 12.3, 8.8, [fill(path("M0 0 L12.3 0 L12.3 7.1 L10.6 8.8 L0 8.8 Z")), detail(rect(2.2, 1.6, 7.6, 5.6, 0.8)), dline(0.15, open(6, 1.6, 6, 7.2), open(2.2, 4.4, 9.8, 4.4))]);
  def("coin-cell", 20, 20, [fill(circle(10, 10, 10)), detail(ring(10, 10, 8.6, 8.6, 0.4)), dline(0.9, open(7, 10, 13, 10), open(10, 7, 10, 13))]);
  def("tiny-fish", 7.9, 1.0, [fill(blob(0, 0.5, 0.6, 1.0, 1.2, 0.7, 3, 0.95, 6.2, 0.85, 7.9, 0.55, 6.2, 0.15, 3, 0.05, 1.2, 0.3, 0.6, 0.0)), detail(circle(7.05, 0.6, 0.16)), dline(0.08, curve(1.3, 0.52, 4, 0.58, 6.6, 0.52))]);
  def("lens", 14, 3.6, [fill(path("M0 0 C1.2 2.4 4 3.6 7 3.6 C10 3.6 12.8 2.4 14 0 L13.2 0 C12 1.9 9.6 2.9 7 2.9 C4.4 2.9 2 1.9 0.8 0 Z"))]);
  def("usb-c", 8.25, 2.4, [fill(rect(0, 0, 8.25, 2.4, 1.2)), detail(rect(1.4, 0.85, 5.45, 0.7, 0.3))]);
  def("audio-plug", 3.5, 16, [fill(path("M0 0 L3.5 0 L3.5 12.8 C3.5 14.2 2.8 15.2 2.2 15.6 C1.95 15.85 1.75 16 1.75 16 C1.75 16 1.55 15.85 1.3 15.6 C0.7 15.2 0 14.2 0 12.8 Z")), detail(rect(0, 6.4, 3.5, 0.5), rect(0, 9.8, 3.5, 0.5), rect(0, 12.2, 3.5, 0.4))]);

  // ==========================================================================
  // More around the house, meters unless noted.
  // ==========================================================================

  // A flat TV on its stand, face on: the screen's width is measured.
  def("tv", 1.2176, 0.78, [fill(rect(0, 0.08, 1.2176, 0.7, 0.01), rect(0.5, 0, 0.2176, 0.03, 0.01), rect(0.58, 0.02, 0.06, 0.08)), detail(rect(0.012, 0.092, 1.1936, 0.676)), dline(0.008, open(0.1, 0.62, 0.35, 0.72))]);

  // A bed from the foot end: headboard, mattress, pillows.
  def("bed", 1.93, 1.2, [fill(rect(0, 0, 1.93, 0.62, 0.04), rect(0.05, 0.62, 1.83, 0.58, 0.04)), detail(rect(0, 0.46, 1.93, 0.04), rect(0.2, 0.66, 0.66, 0.2, 0.08), rect(1.07, 0.66, 0.66, 0.2, 0.08))]);

  // A kitchen counter with cupboards: floor to worktop.
  def("counter", 1.2, 0.914, [fill(rect(0, 0, 1.2, 0.876), rect(0, 0.876, 1.2, 0.038, 0.005)), detail(rect(0.04, 0.1, 0.54, 0.6, 0.01), rect(0.62, 0.1, 0.54, 0.6, 0.01), rect(0.04, 0.73, 1.12, 0.12, 0.01), rect(0.5, 0.4, 0.04, 0.12, 0.01), rect(0.66, 0.4, 0.04, 0.12, 0.01))]);

  // A puzzle cube face on, millimeters.
  (function () {
    var tiles = [];
    for (var i = 0; i < 3; i++) for (var j = 0; j < 3; j++) if ((i + j) % 2 === 0) tiles.push(rect(2.5 + i * 17.7, 2.5 + j * 17.7, 16.3, 16.3, 2));
    def("puzzle-cube", 57, 57, [fill(rect(0, 0, 57, 57, 3.5)), detail.apply(null, tiles)]);
  })();

  // A wine bottle standing up, millimeters.
  def("wine-bottle", 76, 300, [fill(path("M6 0 L70 0 C74 0 76 3 76 8 L76 190 C76 215 52 225 46 240 L46 300 L30 300 L30 240 C24 225 0 215 0 190 L0 8 C0 3 2 0 6 0 Z")), detail(rect(0, 70, 76, 80), rect(29.5, 280, 17, 20))]);

  // A violin lying down: scroll, neck, body. Meters.
  def("violin", 0.59, 0.21, [
    fill(path("M0.17 0.105 C0.17 0.04 0.2 0.0 0.25 0.0 C0.29 0.0 0.31 0.03 0.33 0.05 C0.35 0.06 0.37 0.06 0.39 0.05 C0.41 0.03 0.44 0.01 0.48 0.01 C0.53 0.01 0.555 0.05 0.555 0.105 C0.555 0.16 0.53 0.2 0.48 0.2 C0.44 0.2 0.41 0.18 0.39 0.16 C0.37 0.15 0.35 0.15 0.33 0.16 C0.31 0.18 0.29 0.21 0.25 0.21 C0.2 0.21 0.17 0.17 0.17 0.105 Z"),
      rect(0.03, 0.093, 0.16, 0.024, 0.01), circle(0.018, 0.105, 0.018), rect(0.555, 0.098, 0.035, 0.014, 0.005)),
    detail(path("M0.33 0.07 C0.335 0.085 0.335 0.09 0.33 0.1 Z"), rect(0.34, 0.06, 0.004, 0.03), rect(0.34, 0.12, 0.004, 0.03)),
    dline(0.002, open(0.04, 0.1, 0.56, 0.1), open(0.04, 0.11, 0.56, 0.11))
  ]);

  // A banknote, millimeters.
  def("banknote", 156, 66.3, [fill(rect(0, 0, 156, 66.3, 1)), detail(ring(78, 33.15, 20, 24, 2), rect(10, 8, 30, 6, 1), rect(116, 52, 30, 6, 1), circle(135, 20, 7), circle(21, 46, 7))]);

  // A square sticky note with its curl, millimeters.
  def("sticky-note", 76.2, 76.2, [fill(path("M0 0 L76.2 0 L76.2 66 C70 72 66 76.2 60 76.2 L0 76.2 Z")), detail(rect(0, 64, 76.2, 1.2)), dline(1.4, open(10, 50, 60, 50), open(10, 38, 66, 38), open(10, 26, 46, 26))]);

  // A dining table from the side.
  def("table", 1.6, 0.76, [fill(rect(0, 0.72, 1.6, 0.04, 0.01), rect(0.06, 0, 0.06, 0.72), rect(1.48, 0, 0.06, 0.72), rect(0.06, 0.64, 1.48, 0.08))]);

  // A stop sign on its post: the octagon's width is measured.
  (function () {
    var w = 0.762, a = w / (1 + Math.SQRT2), cx = w / 2, cy = 2.1 - w / 2;
    var o = [];
    for (var i = 0; i < 8; i++) { var q = onCircle(cx, cy, w / 2 / Math.cos(Math.PI / 8), 22.5 + i * 45); o.push(q[0], q[1]); }
    def("stop-sign", w, 2.1, [fill(poly.apply(null, o), rect(cx - 0.03, 0, 0.06, cy)), detail(ring(cx, cy, 0.34, 0.34, 0.018)), dline(0.03, open(0.14, cy, 0.62, cy))]);
  })();

  // A red telephone box.
  def("phone-box", 0.91, 2.51, [
    fill(rect(0, 0, 0.91, 2.25, 0.02), path("M0 2.25 L0.91 2.25 L0.91 2.32 C0.91 2.45 0.7 2.51 0.455 2.51 C0.21 2.51 0 2.45 0 2.32 Z")),
    detail(rect(0.1, 2.1, 0.71, 0.1, 0.02)),
    dline(0.02, open(0.12, 0.4, 0.79, 0.4), open(0.12, 0.75, 0.79, 0.75), open(0.12, 1.1, 0.79, 1.1), open(0.12, 1.45, 0.79, 1.45), open(0.12, 1.8, 0.79, 1.8), open(0.335, 0.2, 0.335, 2.0), open(0.575, 0.2, 0.575, 2.0))
  ]);

  // A traffic cone with its base.
  def("cone", 0.38, 0.71, [fill(rect(0, 0, 0.38, 0.03, 0.01), poly(0.04, 0.03, 0.34, 0.03, 0.21, 0.71, 0.17, 0.71)), detail(poly(0.106, 0.32, 0.274, 0.32, 0.256, 0.42, 0.124, 0.42), poly(0.148, 0.53, 0.232, 0.53, 0.22, 0.6, 0.16, 0.6))]);

  // A playing card standing up, millimeters.
  def("playing-card", 63.5, 88.9, [fill(rect(0, 0, 63.5, 88.9, 3.5)), detail(path("M31.75 30 C24 40 20 45 20 50 C20 55 25 58 31.75 53 C38.5 58 43.5 55 43.5 50 C43.5 45 39.5 40 31.75 30 Z"), rect(6, 76, 5, 7, 1), rect(52.5, 6, 5, 7, 1))]);

  // A glass marble, millimeters.
  def("marble", 16, 16, [fill(circle(8, 8, 8)), detail(path("M3 9 C5 12 7 6 10 9 C12 11 13 8 13 7 C11 9 9 5 6 7 C5 8 4 8 3 9 Z"), circle(5, 11.5, 1.2))]);

  // ==========================================================================
  // More tools, meters unless noted.
  // ==========================================================================

  // A precut wall stud standing on end.
  def("stud", 0.0889, 2.353, [fill(rect(0, 0, 0.0889, 2.353)), dline(0.004, curve(0.03, 0.05, 0.034, 0.9, 0.028, 1.6, 0.032, 2.3), curve(0.06, 0.05, 0.056, 0.8, 0.062, 1.5, 0.058, 2.3))]);

  // A steel oil drum standing up.
  def("drum", 0.572, 0.876, [fill(rect(0.01, 0, 0.552, 0.876, 0.02), rect(0, 0.28, 0.572, 0.03, 0.01), rect(0, 0.57, 0.572, 0.03, 0.01), rect(0, 0, 0.572, 0.025, 0.01), rect(0, 0.851, 0.572, 0.025, 0.01)), detail(rect(0.03, 0.04, 0.512, 0.02))]);

  // A paint roller: the cover's width is measured. mm.
  def("roller", 228.6, 260, [fill(rect(0, 200, 228.6, 60, 20)), line(9, open(224, 225, 224, 150, 120, 110, 120, 70)), fill(rect(108, 0, 24, 75, 10)), detail(rect(20, 214, 188, 3), rect(20, 243, 188, 3))]);

  // A short length of scaffold tube, end on: its outer diameter is
  // measured. mm.
  def("scaffold-tube", 48.3, 48.3, [fill(ring(24.15, 24.15, 24.15, 24.15, 4)), detail(ring(24.15, 24.15, 18, 18, 1.2))]);

  // ==========================================================================
  // More sport, meters unless noted.
  // ==========================================================================

  // A table tennis table from the side, its net standing up.
  def("tt-table", 2.74, 0.9125, [fill(rect(0, 0.735, 2.74, 0.025), rect(1.365, 0.76, 0.01, 0.1525), rect(0.2, 0, 0.05, 0.735), rect(2.49, 0, 0.05, 0.735), rect(0.2, 0.3, 2.34, 0.03)), detail(rect(0, 0.742, 2.74, 0.006))]);

  // An American football lying down, millimeters.
  def("gridiron-ball", 280, 172, [fill(path("M0 86 C40 30 90 0 140 0 C190 0 240 30 280 86 C240 142 190 172 140 172 C90 172 40 142 0 86 Z")), dline(4, open(90, 120, 190, 120), open(105, 112, 105, 128), open(125, 112, 125, 128), open(145, 112, 145, 128), open(165, 112, 165, 128)), detail(rect(30, 74, 14, 24, 4), rect(236, 74, 14, 24, 4))]);

  // A hurdle from the side.
  def("hurdle", 0.7, 1.067, [fill(rect(0.32, 0.997, 0.06, 0.07, 0.01), rect(0.33, 0, 0.04, 1.0), rect(0, 0, 0.7, 0.04, 0.02)), detail(rect(0.32, 1.02, 0.06, 0.02))]);

  // A sumo ring from above: the straw bales' circle and the start lines.
  def("dohyo", 4.55, 4.55, [fill(ring(2.275, 2.275, 2.275, 2.275, 0.12)), dline(0.05, open(1.6, 1.95, 1.6, 2.6), open(2.95, 1.95, 2.95, 2.6))]);

  // A chess king, millimeters.
  def("chess-king", 50, 95, [fill(rect(0, 0, 50, 8, 3), path("M5 8 L45 8 C42 14 36 18 34 30 L32 62 L39 66 L39 70 L11 70 L11 66 L18 62 L16 30 C14 18 8 14 5 8 Z"), path("M12 70 L38 70 C38 78 32 82 25 82 C18 82 12 78 12 70 Z"), rect(23, 82, 4, 13), rect(19, 88, 12, 3.5)), detail(rect(11, 66, 28, 2))]);

  // A bowling lane from above, foul line to head pin.
  field("lane", 18.29, 1.06, [open(4.6, 0.25, 4.9, 0.53, 4.6, 0.81), open(0, 0.53, 0.3, 0.53)]);

  // An ice hockey rink from above.
  def("rink", 60.96, 25.9, [
    fill(path("M8.5 0 L52.46 0 C57.2 0 60.96 3.8 60.96 8.5 L60.96 17.4 C60.96 22.1 57.2 25.9 52.46 25.9 L8.5 25.9 C3.8 25.9 0 22.1 0 17.4 L0 8.5 C0 3.8 3.8 0 8.5 0 Z")),
    dline(0.3, open(30.48, 0, 30.48, 25.9), open(22.86, 0, 22.86, 25.9), open(38.1, 0, 38.1, 25.9), open(3.35, 0.8, 3.35, 25.1), open(57.61, 0.8, 57.61, 25.1)),
    detail(ring(30.48, 12.95, 4.57, 4.57, 0.3), ring(9.45, 6.4, 4.57, 4.57, 0.3), ring(9.45, 19.5, 4.57, 4.57, 0.3), ring(51.51, 6.4, 4.57, 4.57, 0.3), ring(51.51, 19.5, 4.57, 4.57, 0.3))
  ]);

  // A skateboard from the side.
  def("skateboard", 0.8, 0.096, [fill(path("M0 0.095 C0.03 0.1 0.08 0.085 0.12 0.06 L0.68 0.06 C0.72 0.085 0.77 0.1 0.8 0.095 L0.8 0.085 C0.77 0.088 0.72 0.073 0.68 0.05 L0.12 0.05 C0.08 0.073 0.03 0.088 0 0.085 Z"), rect(0.16, 0.035, 0.07, 0.017, 0.005), rect(0.57, 0.035, 0.07, 0.017, 0.005), circle(0.175, 0.027, 0.027), circle(0.215, 0.027, 0.027), circle(0.585, 0.027, 0.027), circle(0.625, 0.027, 0.027))]);

  // A golf tee, millimeters.
  def("tee", 12, 54, [fill(path("M0 54 L12 54 C12 51 9 48 7.5 46 L7 6 L6 0 L5 6 L4.5 46 C3 48 0 51 0 54 Z"))]);

  // Balls with holes or numbers, millimeters.
  def("pool-ball", 57.15, 57.15, [fill(circle(28.575, 28.575, 28.575)), detail(circle(28.575, 30, 11)), dline(2.2, open(26.5, 25, 26.5, 35, 30.5, 35))]);
  def("bowling-ball", 218, 218, [fill(circle(109, 109, 109)), detail(circle(90, 150, 11), circle(128, 150, 11), circle(109, 100, 13))]);

  // Cricket stumps with their bails.
  def("stumps", 0.2286, 0.724, [fill(rect(0, 0, 0.038, 0.711, 0.019), rect(0.0953, 0, 0.038, 0.711, 0.019), rect(0.1906, 0, 0.038, 0.711, 0.019), rect(0.01, 0.711, 0.104, 0.013, 0.006), rect(0.115, 0.711, 0.104, 0.013, 0.006))]);

  // A tennis net from the side of the court.
  def("tennis-net", 12.8, 1.07, [fill(rect(0, 0, 0.1, 1.07), rect(12.7, 0, 0.1, 1.07), path("M0.1 1.03 C3 0.96 5 0.92 6.4 0.914 C7.8 0.92 9.8 0.96 12.7 1.03 L12.7 1.0 C9.8 0.93 7.8 0.89 6.4 0.884 C5 0.89 3 0.93 0.1 1.0 Z")), dline(0.02, open(0.6, 0.05, 0.6, 1.0), open(1.6, 0.05, 1.6, 0.97), open(2.6, 0.05, 2.6, 0.95), open(3.6, 0.05, 3.6, 0.94), open(4.6, 0.05, 4.6, 0.92), open(5.6, 0.05, 5.6, 0.91), open(7.2, 0.05, 7.2, 0.91), open(8.2, 0.05, 8.2, 0.92), open(9.2, 0.05, 9.2, 0.94), open(10.2, 0.05, 10.2, 0.95), open(11.2, 0.05, 11.2, 0.97), open(12.2, 0.05, 12.2, 1.0), open(0.1, 0.3, 12.7, 0.3), open(0.1, 0.6, 12.7, 0.6))]);

  // A flying disc from the side, millimeters.
  def("disc", 273, 32, [fill(path("M0 6 C0 22 30 32 136.5 32 C243 32 273 22 273 6 L266 0 C250 10 200 14 136.5 14 C73 14 23 10 7 0 Z"))]);

  // A discus from the side, millimeters.
  def("discus", 220, 46, [fill(path("M0 21 C30 8 70 0 110 0 C150 0 190 8 220 21 L220 25 C190 38 150 46 110 46 C70 46 30 38 0 25 Z")), detail(rect(80, 20, 60, 6, 3))]);

  // A curling stone with its handle, millimeters.
  def("curling-stone", 291, 160, [fill(path("M20 0 L271 0 C285 0 291 12 291 40 L291 80 C291 105 270 115 245 115 L46 115 C21 115 0 105 0 80 L0 40 C0 12 6 0 20 0 Z"), rect(120, 115, 30, 20, 4), rect(110, 135, 140, 25, 12)), detail(rect(0, 55, 291, 10))]);

  // Smaller courts, seen from above.
  field("badminton-court", 13.4, 6.1, [poly(0, 0, 13.4, 0, 13.4, 6.1, 0, 6.1), open(6.7, -0.1, 6.7, 6.2), open(4.72, 0, 4.72, 6.1), open(8.68, 0, 8.68, 6.1), open(0, 0.46, 13.4, 0.46), open(0, 5.64, 13.4, 5.64), open(0, 3.05, 4.72, 3.05), open(8.68, 3.05, 13.4, 3.05), open(0.76, 0, 0.76, 6.1), open(12.64, 0, 12.64, 6.1)]);
  field("volleyball-court", 18, 9, [open(9, 0, 9, 9), open(6, 0, 6, 9), open(12, 0, 12, 9)]);

  // Goals of other sports, from the front.
  def("hockey-goal", 1.95, 1.28, [fill(rect(0, 0, 0.06, 1.28), rect(1.89, 0, 0.06, 1.28), rect(0, 1.22, 1.95, 0.06)), dline(0.012, open(0.06, 0.3, 1.89, 0.3), open(0.06, 0.6, 1.89, 0.6), open(0.06, 0.9, 1.89, 0.9), open(0.4, 0, 0.4, 1.22), open(0.8, 0, 0.8, 1.22), open(1.2, 0, 1.2, 1.22), open(1.6, 0, 1.6, 1.22))]);
  // An Olympic medal on its ribbon, millimeters.
  def("medal", 85, 150, [fill(circle(42.5, 42.5, 42.5), poly(30, 80, 55, 80, 70, 150, 15, 150)), detail(ring(42.5, 42.5, 34, 34, 2), path("M42.5 26 L47 38 L60 38 L49.5 46 L53.5 59 L42.5 51 L31.5 59 L35.5 46 L25 38 L38 38 Z"))]);

  // A tortilla seen from above, millimeters.
  def("tortilla", 152.4, 152.4, [fill(circle(76.2, 76.2, 76.2)), detail(circle(40, 90, 6), circle(95, 110, 5), circle(110, 60, 7), circle(60, 45, 5), circle(80, 80, 4))]);

  // An ostrich eye from the side, millimeters.
  def("ostrich-eye", 50, 50, [fill(circle(25, 25, 25)), detail(circle(30, 27, 11)), fill(circle(31, 27, 6)), detail(circle(28, 31, 2))]);

  // A monster truck tire on its edge, meters.
  (function () {
    var lugs = [];
    for (var i = 0; i < 24; i++) { var a = onCircle(0.84, 0.84, 0.76, i * 15), b = onCircle(0.84, 0.84, 0.84, i * 15 + 4); lugs.push(open(a[0], a[1], b[0], b[1])); }
    def("big-tire", 1.68, 1.68, [fill(ring(0.84, 0.84, 0.84, 0.84, 0.44)), fill(circle(0.84, 0.84, 0.34)), detail(circle(0.84, 0.84, 0.28), circle(0.84, 0.84, 0.06)), dline.apply(null, [0.025].concat(lugs))]);
  })();

  // ==========================================================================
  // More vehicles and spacecraft, meters.
  // ==========================================================================

  // A racing car from the front: wide wheels, wings, a halo.
  def("f1", 2.0, 0.95, [
    fill(rect(0, 0, 0.38, 0.72, 0.06), rect(1.62, 0, 0.38, 0.72, 0.06), rect(0.05, 0.05, 1.9, 0.08, 0.02),
      poly(0.7, 0.2, 1.3, 0.2, 1.18, 0.62, 0.82, 0.62), rect(0.38, 0.3, 1.24, 0.06), path("M0.8 0.62 C0.8 0.8 0.9 0.86 1.0 0.86 C1.1 0.86 1.2 0.8 1.2 0.62 Z"), rect(0.98, 0.86, 0.04, 0.09)),
    detail(rect(0.08, 0.1, 0.22, 0.5, 0.04), rect(1.7, 0.1, 0.22, 0.5, 0.04), circle(1.0, 0.7, 0.07))
  ]);

  // A small classic city car, side view.
  def("mini-car", 3.054, 1.346, [
    fill(path("M0.05 0.2 L0.05 0.62 C0.05 0.72 0.12 0.78 0.22 0.8 L0.7 0.84 L0.82 1.3 C0.84 1.34 0.88 1.346 0.95 1.346 L2.25 1.346 C2.32 1.346 2.36 1.33 2.38 1.28 L2.6 0.84 L2.9 0.8 C2.98 0.78 3.054 0.72 3.054 0.62 L3.054 0.2 Z"),
      circle(0.6, 0.26, 0.26), circle(2.45, 0.26, 0.26)),
    detail(path("M0.9 0.86 L1.0 1.24 L1.55 1.24 L1.55 0.86 Z"), path("M1.65 0.86 L1.65 1.24 L2.22 1.24 L2.45 0.86 Z"))
  ]);

  // A long high-speed train: a pointed nose at each end.
  (function () {
    var windows = [];
    for (var x = 20; x < 385; x += 25) windows.push(rect(x, 2.35, 18, 0.75, 0.3));
    def("bullet-train", 404.7, 3.6, [
      fill(path("M0 0.6 C4 3.4 10 3.6 16 3.6 L388.7 3.6 C394.7 3.6 400.7 3.4 404.7 0.6 L404.7 0.4 L0 0.4 Z"), rect(10, 0, 384.7, 0.45)),
      detail.apply(null, windows.concat([rect(0, 1.2, 404.7, 0.25)]))
    ]);
  })();

  // A six-wheeled Mars rover, side view.
  def("rover", 3.0, 2.2, [
    fill(rect(0.6, 0.75, 1.8, 0.55, 0.05), rect(2.0, 1.3, 0.12, 0.7), rect(1.85, 1.95, 0.42, 0.2, 0.04), circle(0.35, 0.26, 0.26), circle(1.4, 0.26, 0.26), circle(2.65, 0.26, 0.26)),
    line(0.05, open(0.35, 0.26, 0.8, 0.75, 1.4, 0.26), open(1.0, 0.6, 1.6, 0.75, 2.65, 0.26), open(0.6, 1.0, 0.0 + 0.1, 1.3, 0.1, 1.55)),
    detail(circle(2.06, 2.05, 0.06), circle(2.18, 2.05, 0.06))
  ]);

  // A lunar landing craft on its four legs, side view.
  def("lunar-module", 9.4, 7.04, [
    fill(poly(2.9, 1.6, 6.5, 1.6, 6.9, 2.4, 6.5, 3.4, 2.9, 3.4, 2.5, 2.4), path("M3.2 3.4 L6.2 3.4 L6.6 4.4 L6.0 6.2 L3.4 6.2 L2.8 4.4 Z"), rect(4.4, 6.2, 0.6, 0.84, 0.1)),
    line(0.14, open(2.6, 2.4, 0.4, 0.5), open(6.8, 2.4, 9.0, 0.5), open(3.2, 1.6, 4.7, 0.6)),
    fill(rect(0, 0, 0.8, 0.12, 0.05), rect(8.6, 0, 0.8, 0.12, 0.05), rect(4.3, 0, 0.8, 0.12, 0.05)),
    line(0.12, open(0.4, 0.5, 0.4, 0.12), open(9.0, 0.5, 9.0, 0.12)),
    detail(poly(3.5, 4.6, 4.3, 4.6, 4.3, 5.4, 3.7, 5.4))
  ]);

  // A supersonic airliner, side view: a needle nose and a delta wing.
  def("concorde", 61.66, 12.2, [
    fill(path("M0 4.3 C3 4.5 8 4.9 14 5.0 L56 5.0 C58.5 5.0 60.5 4.6 61.66 3.9 C60.5 3.5 58.5 3.3 56 3.3 L14 3.0 C8 3.0 3 3.4 0 4.3 Z"),
      poly(2, 5.0, 8.5, 5.0, 4.8, 12.2, 2.4, 12.2), poly(10, 3.0, 40, 3.2, 26, 2.2), rect(16, 1.0, 14, 1.4, 0.4),
      rect(30, 0, 0.5, 3.0, 0.2), circle(30.25, 0.45, 0.45), rect(54, 0, 0.4, 3.3, 0.2), circle(54.2, 0.45, 0.45)),
    detail(rect(18, 4.1, 34, 0.3, 0.1))
  ]);

  // Planforms for two giant aircraft, from above.
  planform("flying-boat", 97.54, 66.65, 0, 9, [-0.72, -0.54, -0.36, -0.18, 0.18, 0.36, 0.54, 0.72]);

  // A giant cargo plane, side view: a long body, a high wing, twin fins.
  def("cargo-plane", 84, 18.1, [
    fill(path("M0.5 6.8 C0.5 5.4 2 4.6 6 4.4 L74 4.2 C79 4.4 82.5 5.4 84 7.4 C83 9.4 80 10.4 76 10.6 L8 10.6 C4 10.6 1.5 9.6 0.5 8.2 Z"),
      poly(0, 9.6, 6.5, 9.6, 4.4, 18.1, 1.2, 18.1), poly(1, 15.0, 9, 15.0, 9, 15.6, 1, 15.6),
      rect(34, 10.4, 20, 1.2, 0.5), rect(36, 8.6, 6, 1.8, 0.8), rect(46, 8.6, 6, 1.8, 0.8),
      rect(40, 0, 0.6, 4.4, 0.2), circle(40.3, 0.6, 0.6), rect(48, 0, 0.6, 4.4, 0.2), circle(48.3, 0.6, 0.6), rect(76, 0, 0.5, 4.4, 0.2), circle(76.25, 0.6, 0.6)),
    detail(path("M80.6 8.6 L82.8 7.8 L82.6 8.4 Z"))
  ]);

  // A supertanker: a long flat hull, the bridge at the stern.
  def("tanker", 458.45, 50, [
    fill(path("M0 24 L6 4 L24 0 L444 0 C452 2 456 10 458.45 24 L458.45 25 L0 25 Z"), rect(6, 25, 40, 18, 2), rect(10, 43, 24, 5, 1), rect(28, 48, 3, 2)),
    detail(rect(0, 21, 458.45, 1.2), rect(10, 36, 32, 2), rect(60, 25, 380, 0.8))
  ]);

  // A space telescope from the side: the tube, an open door, solar wings.
  def("hubble", 13.2, 4.2, [
    fill(rect(0, 0.8, 11.8, 2.6, 0.2), poly(11.8, 0.9, 13.2, 0.4, 13.2, 0.55, 11.8, 1.1), rect(3.4, 3.4, 2.4, 0.8, 0.1), rect(3.4, 0, 2.4, 0.8, 0.1)),
    detail(rect(0.6, 0.9, 0.12, 2.4), rect(4.4, 0.9, 0.12, 2.4), rect(8.2, 0.9, 0.12, 2.4)),
    dline(0.06, open(3.6, 3.8, 5.6, 3.8), open(3.6, 0.4, 5.6, 0.4))
  ]);

  // A reusable rocket standing on its pad.
  def("falcon", 3.7, 70, [
    fill(rect(0, 0, 3.7, 55, 0.1), rect(0, 55, 3.7, 0.6), path("M0 55.6 L3.7 55.6 L3.7 62 C3.7 66 3.1 68.6 1.85 70 C0.6 68.6 0 66 0 62 Z")),
    detail(rect(0, 42, 3.7, 1.2), rect(0.3, 5, 0.5, 30, 0.2))
  ]);

  // A small Mars helicopter: two rotors stacked on a mast, four legs.
  def("mars-helicopter", 1.21, 0.49, [
    fill(rect(0.535, 0.16, 0.14, 0.12, 0.02), rect(0.595, 0.28, 0.02, 0.2), rect(0.005, 0.37, 1.2, 0.02, 0.01), rect(0.005, 0.44, 1.2, 0.02, 0.01), rect(0.5, 0.478, 0.21, 0.012)),
    line(0.012, open(0.55, 0.17, 0.35, 0.006), open(0.66, 0.17, 0.86, 0.006))
  ]);

  // A lunar buggy, side view.
  def("moon-buggy", 3.1, 1.14, [
    fill(rect(0.4, 0.42, 2.3, 0.1, 0.03), circle(0.45, 0.41, 0.41), circle(2.65, 0.41, 0.41), rect(1.1, 0.52, 0.7, 0.32, 0.04), rect(1.0, 0.52, 0.08, 0.52), rect(1.85, 0.52, 0.06, 0.3)),
    line(0.03, open(2.5, 0.52, 2.5, 1.1)), fill(circle(2.5, 1.0, 0.13)),
    line(0.03, open(0.0 + 0.04, 0.7, 0.84, 0.7), open(2.26, 0.7, 3.06, 0.7))
  ]);

  // A crew capsule: a blunt cone, heat shield down.
  def("capsule", 3.9, 3.2, [fill(path("M0 0.35 C0.1 0.1 0.6 0 1.95 0 C3.3 0 3.8 0.1 3.9 0.35 L2.6 3.0 L1.3 3.0 Z"), rect(1.4, 3.0, 1.1, 0.2, 0.05)), detail(rect(1.75, 1.6, 0.4, 0.4, 0.06), rect(0, 0.3, 3.9, 0.1))]);

  // A five-layer sunshield seen from above, kite-shaped.
  def("sunshield", 21.197, 14.162, [fill(poly(0, 7.081, 4.5, 14.162, 16.7, 14.162, 21.197, 7.081, 16.7, 0, 4.5, 0)), detail(poly(1.5, 7.081, 5.3, 12.8, 15.9, 12.8, 19.7, 7.081, 15.9, 1.36, 5.3, 1.36)), fill(poly(8.6, 5.6, 12.6, 5.6, 13.4, 7.081, 12.6, 8.56, 8.6, 8.56, 7.8, 7.081))]);

  // ==========================================================================
  // More buildings and landmarks, meters.
  // ==========================================================================

  // One World Trade Center: a square base, chamfered sides, a spire.
  def("one-wtc", 61, 541.3, [fill(rect(0, 0, 61, 56), poly(0, 56, 61, 56, 46, 417, 15, 417), rect(20, 417, 21, 8), rect(29.3, 425, 2.4, 116.3)), dline(0.9, open(30.5, 60, 30.5, 412), open(8, 60, 23, 412), open(53, 60, 38, 412))]);

  // A glass shard: a tall, broken-pointed pyramid.
  def("shard", 66, 309.6, [fill(poly(0, 0, 66, 0, 38, 300, 36, 309.6, 33, 290, 30, 304, 26, 280)), dline(0.8, open(20, 10, 30, 290), open(46, 10, 36, 295))]);

  // An Art Deco skyscraper with a stepped crown of arches and a spire.
  def("chrysler", 60, 318.9, [
    fill(rect(0, 0, 60, 65), rect(5, 65, 50, 140), rect(9, 205, 42, 30), path("M12 235 L48 235 C48 250 42 262 30 272 C18 262 12 250 12 235 Z"), poly(27, 268, 33, 268, 30, 318.9)),
    detail(path("M17 238 C17 248 22 256 30 263 C38 256 43 248 43 238 L39 238 C39 246 35 252 30 257 C25 252 21 246 21 238 Z"), rect(5, 200, 50, 2))
  ]);

  // A tower of bundled tubes that stop at different heights; two masts.
  def("willis", 70, 527.3, [fill(rect(0, 0, 70, 205), rect(0, 205, 46, 65), rect(24, 205, 46, 105), rect(24, 310, 46, 80), rect(24, 390, 23, 52.1), rect(28, 442.1, 3, 85.2), rect(40, 442.1, 2.5, 76)), dline(0.8, open(23.3, 5, 23.3, 200), open(46.7, 5, 46.7, 200))]);

  // Tower Bridge: two Gothic towers, the high walkways, the roadway.
  def("tower-bridge", 240, 65, [
    fill(rect(62, 0, 22, 52), rect(156, 0, 22, 52), poly(62, 52, 84, 52, 79, 61, 73, 65, 67, 61), poly(156, 52, 178, 52, 173, 61, 167, 65, 161, 61), rect(84, 42, 72, 5), rect(0, 9, 240, 2.5),
      rect(58, 52, 4, 9, 1), rect(84, 52, 4, 9, 1), rect(152, 52, 4, 9, 1), rect(178, 52, 4, 9, 1)),
    line(1.2, curve(0, 12, 30, 22, 62, 40), curve(178, 40, 210, 22, 240, 12)),
    detail(rect(68, 14, 10, 18, 4), rect(162, 14, 10, 18, 4))
  ]);

  // A steel arch bridge: the arch, the deck hung beneath, granite pylons.
  def("arch-bridge", 503, 134, [
    fill(path("M0 0 C60 100 160 134 251.5 134 C343 134 443 100 503 0 L488 0 C430 88 340 120 251.5 120 C163 120 73 88 15 0 Z"), rect(0, 49, 503, 4), rect(-0.0 + 0, 0, 16, 89), rect(487, 0, 16, 89)),
    dline(1, open(60, 53, 60, 85), open(110, 53, 110, 107), open(160, 53, 160, 120), open(210, 53, 210, 127), open(260, 53, 260, 128), open(310, 53, 310, 126), open(360, 53, 360, 119), open(410, 53, 410, 104), open(450, 53, 450, 84))
  ]);

  // A triumphal arch.
  def("triumph-arch", 45, 50, [fill(path("M0 0 L14.6 0 L14.6 20 C14.6 26 18 29.4 22.5 29.4 C27 29.4 30.4 26 30.4 20 L30.4 0 L45 0 L45 50 L0 50 Z")), detail(rect(0, 41, 45, 1.6), rect(0, 45, 45, 0.8), rect(3, 30, 8, 9), rect(34, 30, 8, 9))]);

  // A Gothic cathedral front with twin spires.
  def("cathedral", 61.5, 157, [
    fill(rect(0, 0, 61.5, 60), rect(1, 60, 19, 40), rect(41.5, 60, 19, 40), poly(1, 100, 20, 100, 10.5, 157), poly(41.5, 100, 60.5, 100, 51, 157), poly(20, 60, 41.5, 60, 30.75, 74)),
    detail(path("M25.75 0 L35.75 0 L35.75 20 C35.75 26 33.5 30 30.75 32 C28 30 25.75 26 25.75 20 Z"), circle(30.75, 45, 6), rect(5.5, 64, 10, 26, 5), rect(46, 64, 10, 26, 5))
  ]);

  // An atom made of nine giant spheres joined by tubes.
  (function () {
    var cx = 51, pts = [[cx, 93], [cx, 51.5], [cx, 10], [10, 51.5], [92, 51.5], [21, 22], [81, 22], [21, 81], [81, 81]];
    var spheres = pts.map(function (p) { return circle(p[0], p[1], 9); });
    def("atomium", 102, 102, [fill.apply(null, spheres.concat([rect(cx - 2, 0, 4, 10)])), line(3, open(cx, 93, cx, 10), open(10, 51.5, 92, 51.5), open(21, 22, 81, 81), open(81, 22, 21, 81), open(21, 22, 81, 22), open(21, 81, 81, 81), open(21, 22, 21, 81), open(81, 22, 81, 81))]);
  })();

  // A classical gate: six columns under a deep beam and a statue.
  (function () {
    var cols = [];
    for (var i = 0; i < 6; i++) cols.push(rect(2 + i * 12.06, 2, 2.2, 13));
    def("gate", 65.5, 26, [fill.apply(null, [rect(0, 0, 65.5, 2), rect(0, 15, 65.5, 5), rect(23.5, 20, 18.5, 2.5), rect(27.5, 22.5, 10.5, 3.5, 1)].concat(cols))]);
  })();

  // A temple tower shaped like a lotus bud, on stepped terraces.
  def("temple", 187, 65, [fill(rect(0, 0, 187, 10), rect(14, 10, 159, 12), rect(30, 22, 127, 10), path("M78 32 L109 32 C109 45 102 58 93.5 65 C85 58 78 45 78 32 Z"), path("M38 32 L56 32 C56 40 52 47 47 51 C42 47 38 40 38 32 Z"), path("M131 32 L149 32 C149 40 145 47 140 51 C135 47 131 40 131 32 Z")), dline(0.8, open(86, 36, 86, 54), open(93.5, 36, 93.5, 60), open(101, 36, 101, 54))]);

  // A hotel shaped like a billowing sail.
  def("sail-hotel", 100, 321, [fill(path("M0 0 L18 0 L18 280 C40 240 72 160 90 0 L100 0 C84 170 50 270 10 321 L0 321 Z"), rect(14, 220, 34, 6, 2)), dline(0.9, curve(20, 60, 48, 52, 78, 40), curve(20, 120, 44, 115, 68, 100), curve(20, 180, 38, 178, 54, 165))]);

  // A ring of standing stones seen from the side.
  def("stone-circle", 33, 7.3, [fill(rect(0, 0, 2.1, 4.1, 0.2), rect(4, 0, 2.1, 4.1, 0.2), rect(0, 4.1, 6.1, 0.8, 0.2), rect(9, 0, 2.2, 6.5, 0.2), rect(13, 0, 2.2, 6.5, 0.2), rect(8.6, 6.5, 7, 0.8, 0.2), rect(19, 0, 2.1, 4.1, 0.2), rect(23, 0, 2.1, 4.1, 0.2), rect(19, 4.1, 6.1, 0.8, 0.2), rect(27.5, 0, 2.1, 3.2, 0.2), rect(30.9, 0, 2.1, 4.1, 0.2))]);

  // One giant letter of a hillside sign.
  def("sign-letter", 9.5, 13.7, [fill(rect(0, 0, 2.8, 13.7), rect(6.7, 0, 2.8, 13.7), rect(2.8, 5.6, 3.9, 2.6)), line(0.15, open(1.4, 0, 3.5, -0.0 + 0.075), open(8.1, 0, 6.0, 0.075))]);

  // A great clock face.
  (function () {
    var marks = [];
    for (var i = 0; i < 12; i++) { var a = onCircle(3.5, 3.5, 2.95, i * 30), b = onCircle(3.5, 3.5, 3.25, i * 30); marks.push(open(a[0], a[1], b[0], b[1])); }
    def("clock-face", 7, 7, [fill(circle(3.5, 3.5, 3.5)), detail(ring(3.5, 3.5, 3.3, 3.3, 0.1)), dline.apply(null, [0.12].concat(marks, [open(3.5, 3.5, 3.5, 5.9), open(3.5, 3.5, 5.0, 2.8)]))]);
  })();

  // A small portrait painting, unframed.
  def("portrait", 0.53, 0.77, [fill(rect(0, 0, 0.53, 0.77)), detail(path("M0.265 0.68 C0.33 0.68 0.36 0.6 0.355 0.52 C0.35 0.44 0.31 0.42 0.265 0.42 C0.22 0.42 0.18 0.44 0.175 0.52 C0.17 0.6 0.2 0.68 0.265 0.68 Z"), path("M0.06 0 C0.08 0.18 0.14 0.34 0.265 0.36 C0.39 0.34 0.45 0.18 0.47 0 Z"))]);

  // A standing marble figure on its base.
  function figure(id, h, opts) {
    var u = h / 10, w = (opts.arms ? 2.6 : 2.4) * u, c = w / 2;
    var prims = [
      ellipse(c + w * 0.02, h - u * 0.55, u * 0.42, u * 0.55),
      rect(c - u * 0.18, h - u * 1.4, u * 0.36, u * 0.4),
      blob(c - u * 1.05, h - u * 1.6, c, h - u * 1.4, c + u * 1.05, h - u * 1.6, c + u * 0.8, h - u * 4.4, c + u * 0.75, h - u * 5.6, c - u * 0.75, h - u * 5.6, c - u * 0.8, h - u * 4.4),
      rect(c - u * 0.72, opts.base, u * 0.6, h - u * 5.4 - opts.base, u * 0.25),
      rect(c + u * 0.12, opts.base, u * 0.6, h - u * 5.4 - opts.base, u * 0.25),
      rect(c - u * 1.2, 0, u * 2.4, opts.base, u * 0.05)
    ];
    if (opts.arms) prims.push(rect(c - u * 1.3, h - u * 5.0, u * 0.32, u * 3.3, u * 0.16), rect(c + u * 0.98, h - u * 5.0, u * 0.32, u * 3.3, u * 0.16));
    def(id, w, h, [fill.apply(null, prims)]);
  }
  figure("david", 5.17, { arms: true, base: 0.25 });
  figure("armless-statue", 2.04, { arms: false, base: 0.12 });

  // A colossal standing statue in a long coat, without its base.
  def("colossus", 34, 182, [fill(ellipse(17, 176, 4.5, 6), rect(14, 166, 6, 5),
    blob(4, 164, 17, 166, 30, 164, 28, 120, 29, 60, 5, 60, 6, 120), rect(7, 0, 8, 64, 2), rect(19, 0, 8, 64, 2), rect(0, 112, 4.5, 50, 2), rect(29.5, 112, 4.5, 50, 2))]);

  // A seated marble figure in a great chair.
  def("seated", 5.8, 5.8, [fill(rect(0, 0, 5.8, 0.4), rect(0.3, 0.4, 5.2, 2.6, 0.1), rect(0.3, 3.0, 1.0, 1.9, 0.1), rect(4.5, 3.0, 1.0, 1.9, 0.1), blob(1.7, 3.0, 4.1, 3.0, 4.3, 4.6, 2.9, 5.05, 1.5, 4.6), ellipse(2.9, 5.4, 0.32, 0.4)), detail(rect(1.8, 0.4, 0.8, 1.6, 0.1), rect(3.2, 0.4, 0.8, 1.6, 0.1))]);

  // ==========================================================================
  // More giant structures, meters.
  // ==========================================================================

  // A cable-stayed viaduct: a long deck, piers and fans of cables.
  def("viaduct", 2460, 343, [
    fill(rect(0, 270, 2460, 6), rect(200, 0, 14, 270), rect(542, 0, 16, 270), rect(884, 0, 18, 270), rect(1226, 0, 18, 270), rect(1568, 0, 16, 270), rect(1910, 0, 14, 270), rect(2252, 0, 12, 270),
      rect(205, 276, 4, 67), rect(548, 276, 4, 67), rect(891, 276, 4, 67), rect(1233, 276, 4, 67), rect(1574, 276, 4, 67), rect(1915, 276, 4, 67), rect(2256, 276, 4, 67)),
    dline(1.5, open(207, 340, 120, 276), open(207, 340, 290, 276), open(550, 340, 460, 276), open(550, 340, 640, 276), open(893, 340, 800, 276), open(893, 340, 980, 276), open(1235, 340, 1150, 276), open(1235, 340, 1320, 276), open(1576, 340, 1490, 276), open(1576, 340, 1660, 276), open(1917, 340, 1830, 276), open(1917, 340, 2000, 276), open(2258, 340, 2170, 276), open(2258, 340, 2340, 276))
  ]);

  // A rail tunnel through mountains, seen from the side.
  def("mountain-tunnel", 57100, 3000, [fill(path("M0 600 L6000 1400 L12000 2200 L18000 1900 L24000 3000 L30000 2600 L36000 2900 L42000 2200 L48000 1800 L54000 1200 L57100 700 L57100 0 L0 0 Z")), detail(rect(0, 420, 57100, 70), rect(0, 560, 57100, 70))]);

  // A roller coaster's top-hat tower.
  def("coaster", 120, 139, [line(5, open(2.5, 0, 2.5, 40, 50, 128, 60, 136.5, 70, 128, 117.5, 40, 117.5, 0)), line(3, open(50, 128, 50, 0), open(70, 128, 70, 0), open(50, 80, 70, 80), open(50, 40, 70, 40))]);

  // A very long railway viaduct on endless piers.
  (function () {
    var piers = [];
    for (var x = 2000; x < 164000; x += 5400) piers.push(rect(x, 0, 700, 1600));
    def("long-viaduct", 164800, 2000, [fill.apply(null, [rect(0, 1600, 164800, 400)].concat(piers))]);
  })();

  return lib;
});
