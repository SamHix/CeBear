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

  return lib;
});
