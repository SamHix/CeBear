/*
 * Hightail art: draws a run on a canvas, from rounded shapes, with no
 * image files.
 *
 *   var art = HightailArt.create(canvas);
 *   art.resize(cssWidth, cssHeight, devicePixelRatio);
 *   art.draw(scene);      // scene: see draw() below
 *   art.event(name, x, y) // "jump", "land", "crash": dust and squash
 *
 * The world scrolls past the bear, which stays at BEAR_X. Four biomes
 * (pine forest, snowy peaks, aurora tundra, autumn hills) follow each
 * other with distance and loop, and day turns to night and back. Each
 * biome has three parallax layers (far ridges, mid trees or hills, near
 * ground) and clouds; night brings stars and a moon.
 *
 * Everything the bear must get past is drawn in one two-tone "ink": a
 * dark fill with a light rim. Between them they keep at least 3:1
 * contrast with every sky and ground color, in every biome, at every
 * time of day (tests/hightail.test.js checks this).
 *
 * Colors are mixed ahead of time and kept, and the particles live in a
 * fixed pool, so drawing a frame makes no new objects once it has run.
 * Pure data and color helpers are exported for the tests.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var config = isNode ? require("./hightail-config.js") : root.CB_HIGHTAIL_CONFIG;
  var api = factory(config);
  if (isNode) module.exports = api;
  else root.HightailArt = api;
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  // ==========================================================================
  // Colors
  // ==========================================================================

  var KEYS = ["skyTop", "skyBottom", "far", "mid", "groundTop", "ground", "detail"];

  var BIOMES = [
    {
      id: "pine", name: "Pine forest",
      day:   { skyTop: "#8EC9F0", skyBottom: "#D8EEF7", far: "#8FB3B9", mid: "#4E8A6A", groundTop: "#6BAF5E", ground: "#4A7D45", detail: "#3B6838" },
      night: { skyTop: "#0F1B3A", skyBottom: "#24375E", far: "#22355A", mid: "#1C3B3A", groundTop: "#26492F", ground: "#1B3524", detail: "#14291B" }
    },
    {
      id: "snow", name: "Snowy peaks",
      day:   { skyTop: "#9CC4F2", skyBottom: "#E4F0FA", far: "#B9CCE3", mid: "#6F8FB0", groundTop: "#F2F6FA", ground: "#C7D6E5", detail: "#A9BDD3" },
      night: { skyTop: "#0B1530", skyBottom: "#1F3056", far: "#3A4C70", mid: "#2B3B5C", groundTop: "#8597B5", ground: "#5E6F8F", detail: "#4B5B7A" }
    },
    {
      id: "aurora", name: "Aurora tundra",
      day:   { skyTop: "#B7C8E8", skyBottom: "#EEE6F2", far: "#9AA7C7", mid: "#7D8DA8", groundTop: "#B9C2A0", ground: "#8E9A78", detail: "#75805F" },
      night: { skyTop: "#070F24", skyBottom: "#14284A", far: "#1D2A48", mid: "#182640", groundTop: "#3B4A44", ground: "#2A3632", detail: "#1F2925" }
    },
    {
      id: "autumn", name: "Autumn hills",
      day:   { skyTop: "#9FC2E6", skyBottom: "#F6DDBA", far: "#D9A07A", mid: "#C0603A", groundTop: "#D59B47", ground: "#A86E33", detail: "#8A5527" },
      night: { skyTop: "#1A1230", skyBottom: "#3A2440", far: "#4A2E3E", mid: "#3F2230", groundTop: "#4E3324", ground: "#38241A", detail: "#2A1A12" }
    }
  ];

  // The obstacles' ink, and the one high-contrast mode uses.
  var INK = { fill: "#1D1A26", rim: "#F7F1E3", detail: "#4A4458" };
  var CONTRAST = {
    sky: "#E6ECF4", ground: "#232836", groundTop: "#232836",
    fill: "#0E1016", rim: "#FFC233", detail: "#3A3F4D", bearLine: "#0E1016"
  };
  // Hitbox overlay: blue for the bear, orange for obstacles (both read
  // with every kind of color blindness).
  var HITBOX = { bear: "#2F8CFF", thing: "#FF8A1F" };
  var AURORA = ["#5CE1A6", "#7FB4FF"];

  // Bear coats, by unlock id.
  var COATS = {
    brown:    { body: "#8B5A3C", shade: "#6E4529", muzzle: "#D9B48F", dark: "#2B1A12", line: INK.rim },
    honey:    { body: "#D99A3A", shade: "#B67C24", muzzle: "#F5DDA8", dark: "#3A240C", line: INK.rim },
    polar:    { body: "#EEF1F4", shade: "#CBD3DC", muzzle: "#FFFFFF", dark: "#1D1A26", line: INK.fill },
    midnight: { body: "#2E3550", shade: "#222840", muzzle: "#8A93B8", dark: "#0E1016", line: INK.rim }
  };

  // Biomes change every BIOME_POINTS, blending over BLEND_POINTS. A whole
  // day (day, dusk, night, dawn) takes DAY_POINTS.
  var BIOME_POINTS = 600;
  var BLEND_POINTS = 50;
  var DAY_POINTS = 1500;
  var NIGHT_STEPS = 32;
  var BLEND_STEPS = 16;

  function rgb(hex) {
    var n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mixRgb(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }

  function css(c) {
    return "rgb(" + Math.round(c[0]) + "," + Math.round(c[1]) + "," + Math.round(c[2]) + ")";
  }

  function channel(c) {
    c /= 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  function luminance(c) {
    return 0.2126 * channel(c[0]) + 0.7152 * channel(c[1]) + 0.0722 * channel(c[2]);
  }

  // WCAG contrast ratio of two colors ([r, g, b] or "#RRGGBB").
  function contrast(a, b) {
    var la = luminance(typeof a === "string" ? rgb(a) : a);
    var lb = luminance(typeof b === "string" ? rgb(b) : b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function ramp(x) {
    x = Math.max(0, Math.min(1, x));
    return x * x * (3 - 2 * x);
  }

  // How much of night it is at a score: 0 is day, 1 is night. Day and
  // night each hold for a while, with dusk and dawn between.
  function nightAt(points) {
    var p = (((points % DAY_POINTS) + DAY_POINTS) % DAY_POINTS) / DAY_POINTS;
    if (p < 0.4) return 0;
    if (p < 0.5) return ramp((p - 0.4) / 0.1);
    if (p < 0.9) return 1;
    return 1 - ramp((p - 0.9) / 0.1);
  }

  // Which biomes show at a score: { a, b, t } blends biome a into b by t.
  // Pass out to fill an object instead of making one.
  function biomeAt(points, out) {
    out = out || {};
    var n = BIOMES.length;
    var i = Math.floor(Math.max(0, points) / BIOME_POINTS);
    var into = Math.max(0, points) - i * BIOME_POINTS;
    var a = i % n;
    var lead = BIOME_POINTS - BLEND_POINTS;
    out.a = a;
    if (into < lead) {
      out.b = a;
      out.t = 0;
      return out;
    }
    var x = (into - lead) / BLEND_POINTS;
    out.b = (a + 1) % n;
    out.t = x * x * (3 - 2 * x);
    return out;
  }

  // The colors of biome a blended into biome b by blend, at night amount
  // night: { key: [r, g, b] }.
  function mixColors(a, b, blend, night) {
    var out = {};
    KEYS.forEach(function (k) {
      var ca = mixRgb(rgb(BIOMES[a].day[k]), rgb(BIOMES[a].night[k]), night);
      var cb = mixRgb(rgb(BIOMES[b].day[k]), rgb(BIOMES[b].night[k]), night);
      out[k] = mixRgb(ca, cb, blend);
    });
    return out;
  }

  // Every sky and ground color a run can show, sampled finely across
  // biomes, blends, and times of day (for the contrast test).
  function backgrounds() {
    var list = [];
    var bgKeys = ["skyTop", "skyBottom", "far", "mid", "groundTop", "ground"];
    for (var a = 0; a < BIOMES.length; a++) {
      var b = (a + 1) % BIOMES.length;
      for (var s = 0; s <= BLEND_STEPS; s++) {
        for (var n = 0; n <= NIGHT_STEPS; n++) {
          var c = mixColors(a, b, s / BLEND_STEPS, n / NIGHT_STEPS);
          bgKeys.forEach(function (k) {
            list.push({ biome: BIOMES[a].id + (s ? ">" + BIOMES[b].id : ""), key: k, night: n / NIGHT_STEPS, color: c[k] });
          });
        }
      }
    }
    return list;
  }

  // Mixed colors, made once each and kept: cache[a][blendStep][nightStep].
  var cache = BIOMES.map(function () { return []; });

  var scratchBiome = {};

  function colorsFor(points) {
    var bm = biomeAt(points, scratchBiome);
    var a = bm.a;
    var bs = Math.round(bm.t * BLEND_STEPS);
    var ns = Math.round(nightAt(points) * NIGHT_STEPS);
    if (bs === BLEND_STEPS) { a = bm.b; bs = 0; }
    var row = cache[a][bs] || (cache[a][bs] = []);
    var entry = row[ns];
    if (!entry) {
      var b = (a + 1) % BIOMES.length;
      var c = mixColors(a, b, bs / BLEND_STEPS, ns / NIGHT_STEPS);
      entry = { night: ns / NIGHT_STEPS, grad: null, gradH: 0 };
      KEYS.forEach(function (k) { entry[k] = css(c[k]); });
      row[ns] = entry;
    }
    return entry;
  }

  // ==========================================================================
  // Scenery: made once from fixed seeds
  // ==========================================================================

  function rand(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var FAR_TILE = 1920;
  var FAR_STEP = 24;
  var MID_TILE = 1400;
  var NEAR_TILE = 1000;

  // A ridge line for each biome: heights above the ground, one every
  // FAR_STEP px, looping smoothly at the tile's ends.
  function ridge(seed, style) {
    var r = rand(seed);
    var n = FAR_TILE / FAR_STEP;
    var out = new Float32Array(n + 1);
    var waves = [];
    for (var w = 0; w < 4; w++) waves.push({ k: (w + 1) * (1 + Math.floor(r() * 2)), ph: r() * Math.PI * 2, amp: 1 / (w + 1.4) });
    for (var i = 0; i <= n; i++) {
      var x = (i / n) * Math.PI * 2;
      var h = 0;
      waves.forEach(function (wv) { h += Math.sin(x * wv.k + wv.ph) * wv.amp; });
      if (style === "peaks") h = Math.abs(h) * 1.6 - 0.2;
      if (style === "mesa") h = Math.max(-0.2, Math.min(0.5, h));
      out[i] = h;
    }
    return out;
  }

  var FAR = [
    { line: ridge(11, "soft"), base: 70, amp: 46 },
    { line: ridge(23, "peaks"), base: 54, amp: 70 },
    { line: ridge(37, "mesa"), base: 44, amp: 30 },
    { line: ridge(41, "soft"), base: 52, amp: 36 }
  ];

  // Mid layer: trees or hills at fixed spots in a tile.
  function spots(seed, count, tile) {
    var r = rand(seed);
    var out = new Float32Array(count * 2);
    for (var i = 0; i < count; i++) {
      out[i * 2] = ((i + r() * 0.8) / count) * tile;
      out[i * 2 + 1] = r();
    }
    return out;
  }

  var MID = [spots(5, 22, MID_TILE), spots(7, 18, MID_TILE), spots(9, 9, MID_TILE), spots(13, 16, MID_TILE)];
  var NEAR = spots(17, 34, NEAR_TILE);
  var STARS = spots(19, 70, 1);
  var CLOUDS = spots(29, 6, 2400);

  // ==========================================================================
  // The renderer
  // ==========================================================================

  // The bear's parts, in its own frame: x forward from the back edge of
  // its hitbox, y up from its feet (drawn as -y). Each part:
  //   ["rr", color, x, y(top), w, h, r] rounded rectangle
  //   ["c", color, x, y, r]              circle
  //   ["e", color, x, y, rx, ry]         ellipse
  var POSES = {
    run: {
      back: [["c", "shade", -4, 36, 5]],
      legs: [[4, 16, 9], [28, 16, 9]],          // [x, top, width] near legs
      farLegs: [[12, 16, 9], [36, 16, 9]],
      body: [["rr", "body", -2, 44, 44, 32, 15], ["c", "body", 34, 52, 5.5], ["c", "body", 46, 53, 5.5], ["c", "body", 42, 40, 13]],
      face: [["c", "muzzle", 34, 52, 2.5], ["c", "muzzle", 46, 53, 2.5], ["e", "muzzle", 51, 36, 7, 5.5], ["e", "dark", 57, 38, 2.6, 2], ["c", "dark", 45, 44, 2]]
    },
    duck: {
      back: [["c", "shade", -4, 22, 4]],
      legs: [[4, 8, 9], [34, 8, 9]],
      farLegs: [[14, 8, 9], [44, 8, 9]],
      body: [["rr", "body", -2, 28, 54, 21, 10], ["e", "body", 44, 30, 5, 3], ["e", "body", 52, 31, 5, 3], ["c", "body", 52, 20, 11]],
      face: [["e", "muzzle", 60, 17, 6, 4.5], ["e", "dark", 65, 18, 2.4, 1.8], ["c", "dark", 54, 23, 1.8]]
    },
    jump: {
      back: [["c", "shade", -7, 42, 5.5]],
      legs: [[-4, 20, 9], [32, 22, 9]],
      farLegs: [[4, 20, 9], [38, 22, 9]],
      body: [["rr", "body", -2, 46, 42, 30, 15], ["c", "body", 32, 55, 5.5], ["c", "body", 44, 55, 5.5], ["c", "body", 40, 42, 13]],
      face: [["c", "muzzle", 32, 55, 2.5], ["c", "muzzle", 44, 55, 2.5], ["e", "muzzle", 49, 38, 7, 5.5], ["e", "dark", 55, 40, 2.6, 2], ["c", "dark", 43, 46, 2]]
    },
    crash: {
      back: [["c", "shade", -4, 40, 5]],
      legs: [[2, 16, 9], [30, 16, 9]],
      farLegs: [[10, 16, 9], [38, 16, 9]],
      body: [["rr", "body", -2, 44, 44, 32, 15], ["c", "body", 32, 56, 5.5], ["c", "body", 46, 56, 5.5], ["c", "body", 41, 41, 13]],
      face: [["c", "muzzle", 32, 56, 2.5], ["c", "muzzle", 46, 56, 2.5], ["e", "muzzle", 50, 36, 7, 5.5], ["e", "dark", 56, 39, 2.6, 2],
        ["c", "rim", 43, 45, 3.6], ["c", "dark", 43.5, 45, 1.6], ["c", "dark", 51, 31, 2.2]]
    }
  };

  // Particle pool.
  var MAX_PARTICLES = 48;

  function create(canvas) {
    var ctx = canvas.getContext("2d", { alpha: false });
    var view = { w: C.VIEW.w, h: C.VIEW.h, ground: C.VIEW.ground, lift: 1, scale: 1, dpr: 1, cssW: 0, cssH: 0 };
    var near = [];
    var dash = [6, 4];
    var noDash = [];
    var p = {
      x: new Float32Array(MAX_PARTICLES), y: new Float32Array(MAX_PARTICLES),
      vx: new Float32Array(MAX_PARTICLES), vy: new Float32Array(MAX_PARTICLES),
      life: new Float32Array(MAX_PARTICLES), max: new Float32Array(MAX_PARTICLES),
      size: new Float32Array(MAX_PARTICLES), kind: new Uint8Array(MAX_PARTICLES)
    };
    var nextParticle = 0;
    var squash = 0;   // > 0 just after landing
    var stretch = 0;  // > 0 just after takeoff
    var reduced = false;
    var frameBiome = {};

    // ---------- Size ----------

    // The canvas fills its box. The whole 1000 × 360 view always fits;
    // any spare room shows more sky above or more course ahead.
    function resize(cssW, cssH, dpr) {
      cssW = Math.max(1, Math.floor(cssW));
      cssH = Math.max(1, Math.floor(cssH));
      dpr = Math.max(1, Math.min(3, dpr || 1));
      view.cssW = cssW;
      view.cssH = cssH;
      view.dpr = dpr;
      view.scale = Math.min(cssW / C.VIEW.w, cssH / C.VIEW.h);
      view.w = cssW / view.scale;
      view.h = cssH / view.scale;
      // A quarter of any spare height goes below the ground line, and the
      // scenery grows with the rest, so a tall screen isn't mostly sky.
      var extra = view.h - C.VIEW.h;
      view.ground = C.VIEW.ground + extra * 0.75;
      view.lift = Math.min(2.2, 1 + extra / 380);
      canvas.width = Math.round(cssW * dpr);
      canvas.height = Math.round(cssH * dpr);
      canvas.style.width = cssW + "px";
      canvas.style.height = cssH + "px";
      for (var b = 0; b < cache.length; b++) {
        cache[b].forEach(function (row) { row.forEach(function (e) { if (e) e.grad = null; }); });
      }
      ctxGrad = null;
    }
    var ctxGrad = null;

    // ---------- Shapes ----------

    function rr(x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.arcTo(x + w, y, x + w, y + r, r);
      ctx.lineTo(x + w, y + h - r);
      ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
      ctx.lineTo(x + r, y + h);
      ctx.arcTo(x, y + h, x, y + h - r, r);
      ctx.lineTo(x, y + r);
      ctx.arcTo(x, y, x + r, y, r);
      ctx.closePath();
    }

    function circle(x, y, r) {
      ctx.moveTo(x + r, y);
      ctx.arc(x, y, r, 0, Math.PI * 2);
    }

    function ellipse(x, y, rx, ry) {
      ctx.moveTo(x + rx, y);
      ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    }

    function part(pt) {
      if (pt[0] === "rr") rr(pt[2], -pt[3], pt[4], pt[5], pt[6]);
      else if (pt[0] === "c") circle(pt[2], -pt[3], pt[4]);
      else ellipse(pt[2], -pt[3], pt[4], pt[5]);
    }

    function fillParts(list, coat) {
      for (var i = 0; i < list.length; i++) {
        var pt = list[i];
        ctx.fillStyle = pt[1] === "rim" ? INK.rim : coat[pt[1]];
        ctx.beginPath();
        part(pt);
        ctx.fill();
      }
    }

    function outlineParts(list) {
      for (var i = 0; i < list.length; i++) part(list[i]);
    }

    // Legs: [x, top, width], lifted by `lift` px.
    function legPath(list, i, lift) {
      var l = list[i];
      rr(l[0], -l[1], l[2], Math.max(6, l[1] - lift), 4.5);
    }

    var NEAR_LIFT = [0, 3, 6, 3];
    var FAR_LIFT = [6, 3, 0, 3];

    // ---------- The bear ----------

    function drawBear(sx, groundY, y, poseName, legFrame, coat, lineColor, lineW) {
      var pose = POSES[poseName];
      // Leg lifts for a 4-frame cycle: near pair and far pair alternate.
      var nearLift = poseName === "run" ? NEAR_LIFT[legFrame] : poseName === "jump" ? 9 : 0;
      var farLift = poseName === "run" ? FAR_LIFT[legFrame] : poseName === "jump" ? 7 : 0;
      ctx.save();
      ctx.translate(sx, groundY - y);
      // Squash on landing, stretch on takeoff, about the feet.
      var sxs = 1, sys = 1;
      if (squash > 0) { sxs = 1 + 0.12 * squash; sys = 1 - 0.14 * squash; }
      else if (stretch > 0) { sxs = 1 - 0.08 * stretch; sys = 1 + 0.12 * stretch; }
      if (poseName === "crash") ctx.rotate(-0.16);
      ctx.translate(22, 0);
      ctx.scale(sxs, sys);
      ctx.translate(-22, 0);
      ctx.lineJoin = "round";
      // The outline: every part stroked thick, then the fills on top.
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = lineW * 2;
      ctx.beginPath();
      outlineParts(pose.back);
      for (var i = 0; i < pose.farLegs.length; i++) legPath(pose.farLegs, i, farLift);
      for (var j = 0; j < pose.legs.length; j++) legPath(pose.legs, j, nearLift);
      outlineParts(pose.body);
      ctx.stroke();
      fillParts(pose.back, coat);
      ctx.fillStyle = coat.shade;
      ctx.beginPath();
      for (i = 0; i < pose.farLegs.length; i++) legPath(pose.farLegs, i, farLift);
      ctx.fill();
      fillParts(pose.body, coat);
      ctx.fillStyle = coat.body;
      ctx.beginPath();
      for (j = 0; j < pose.legs.length; j++) legPath(pose.legs, j, nearLift);
      ctx.fill();
      fillParts(pose.face, coat);
      if (poseName === "crash") {
        // Little shock lines above the head.
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(30, -68); ctx.lineTo(27, -76);
        ctx.moveTo(41, -71); ctx.lineTo(41, -80);
        ctx.moveTo(52, -68); ctx.lineTo(56, -76);
        ctx.stroke();
      }
      ctx.restore();
    }

    // ---------- Obstacles ----------

    function drawObstacle(o, sx, groundY, ink, lineW, time) {
      var k = o.kind;
      var w = o.w;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      if (k === "log-s" || k === "log-l") {
        var h = o.top + 3;
        rr(sx - 3, groundY - h, w + 6, h, h / 2);
        finish(ink, lineW);
        // The cut end and bark lines.
        var r = h / 2 - 3;
        ctx.fillStyle = ink.detail;
        ctx.beginPath();
        circle(sx + w + 3 - h / 2, groundY - h / 2, r);
        ctx.fill();
        ctx.strokeStyle = ink.rim;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        circle(sx + w + 3 - h / 2, groundY - h / 2, r * 0.45);
        ctx.moveTo(sx + 6, groundY - h * 0.62);
        ctx.lineTo(sx + w * 0.45, groundY - h * 0.62);
        ctx.moveTo(sx + w * 0.2, groundY - h * 0.32);
        ctx.lineTo(sx + w * 0.55, groundY - h * 0.32);
        ctx.stroke();
      } else if (k === "rock-s" || k === "rock-l") {
        var t = o.top + 3;
        ctx.moveTo(sx - 4, groundY);
        ctx.lineTo(sx - 2, groundY - t * 0.62);
        ctx.lineTo(sx + w * 0.28, groundY - t);
        ctx.lineTo(sx + w * 0.74, groundY - t + 2);
        ctx.lineTo(sx + w + 3, groundY - t * 0.48);
        ctx.lineTo(sx + w + 4, groundY);
        ctx.closePath();
        finish(ink, lineW);
        ctx.strokeStyle = ink.detail;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx + w * 0.3, groundY - t + 5);
        ctx.lineTo(sx + w * 0.45, groundY - t * 0.45);
        ctx.lineTo(sx + w * 0.8, groundY - t * 0.38);
        ctx.stroke();
      } else if (k === "stump") {
        var sh = o.top + 2;
        rr(sx - 2, groundY - sh, w + 4, sh, 5);
        ctx.moveTo(sx - 7, groundY);
        ctx.lineTo(sx - 2, groundY - 12);
        ctx.lineTo(sx + 2, groundY);
        ctx.closePath();
        ctx.moveTo(sx + w - 2, groundY);
        ctx.lineTo(sx + w + 2, groundY - 12);
        ctx.lineTo(sx + w + 7, groundY);
        ctx.closePath();
        finish(ink, lineW);
        ctx.fillStyle = ink.detail;
        ctx.beginPath();
        ellipse(sx + w / 2, groundY - sh + 2, w / 2, 5);
        ctx.fill();
        ctx.strokeStyle = ink.rim;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ellipse(sx + w / 2, groundY - sh + 2, w / 4, 2.2);
        ctx.stroke();
      } else if (k === "branch") {
        // A leafy branch hanging from a tree above the view: a bending
        // stem with leaves, ending in a clump the bear must duck under.
        var by = groundY - o.bottom;
        var cx = sx + w * 0.55;
        // (Every shape here winds clockwise, so overlaps fill solid.)
        ctx.moveTo(cx + 5, -4);
        ctx.quadraticCurveTo(cx + 24, (by - 30) * 0.5, cx + 6, by - 26);
        ctx.lineTo(cx - 4, by - 26);
        ctx.quadraticCurveTo(cx + 14, (by - 30) * 0.5, cx - 5, -4);
        ctx.closePath();
        for (var lf = 0; lf * 46 < by - 70; lf++) {
          var ly = by - 60 - lf * 46;
          var side = lf % 2 ? -1 : 1;
          ellipse(cx + 8 + side * 14, ly, 12, 6);
        }
        circle(sx + 12, by - 12, 12);
        circle(sx + w * 0.38, by - 16, 15);
        circle(sx + w * 0.66, by - 13, 13);
        circle(sx + w - 12, by - 12, 12);
        rr(sx, by - 22, w, 20, 10);
        finish(ink, lineW);
        ctx.strokeStyle = ink.detail;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx + 10, by - 9);
        ctx.quadraticCurveTo(sx + w / 2, by - 15, sx + w - 10, by - 9);
        ctx.stroke();
      } else {
        // A bird, flying toward the bear: body, head, beak, and a wing
        // that flaps.
        var cy = groundY - (o.bottom + o.top) / 2;
        var hh = (o.top - o.bottom) / 2;
        var flap = reduced ? 0 : Math.floor(time * 7) % 2;
        ellipse(sx + w / 2 + 2, cy + 2, w / 2 + 1, hh - 2);
        circle(sx + 7, cy - 3, 8);
        // (Clockwise, like the body, so the overlaps fill solid.)
        ctx.moveTo(sx, cy + 1);
        ctx.lineTo(sx - 9, cy - 2);
        ctx.lineTo(sx, cy - 6);
        ctx.closePath();
        if (flap) {
          ctx.moveTo(sx + 12, cy);
          ctx.lineTo(sx + 26, cy - hh - 10);
          ctx.lineTo(sx + 34, cy);
          ctx.closePath();
        } else {
          ctx.moveTo(sx + 34, cy + 2);
          ctx.lineTo(sx + 26, cy + hh + 6);
          ctx.lineTo(sx + 12, cy + 2);
          ctx.closePath();
        }
        finish(ink, lineW);
        ctx.fillStyle = ink.rim;
        ctx.beginPath();
        circle(sx + 6, cy - 5, 2);
        ctx.fill();
      }
    }

    // Stroke the current path in the rim, then fill it.
    function finish(ink, lineW) {
      ctx.strokeStyle = ink.rim;
      ctx.lineWidth = lineW * 2;
      ctx.stroke();
      ctx.fillStyle = ink.fill;
      ctx.fill();
    }

    // ---------- Scenery ----------

    function drawSky(col, contrastMode) {
      if (contrastMode) {
        ctx.fillStyle = CONTRAST.sky;
        ctx.fillRect(0, 0, view.w, view.ground);
        return;
      }
      if (!col.grad || col.gradH !== view.ground) {
        col.grad = ctx.createLinearGradient(0, 0, 0, view.ground);
        col.grad.addColorStop(0, col.skyTop);
        col.grad.addColorStop(1, col.skyBottom);
        col.gradH = view.ground;
      }
      ctx.fillStyle = col.grad;
      ctx.fillRect(0, 0, view.w, view.ground);
    }

    function drawStarsAndMoon(night, time) {
      if (night <= 0.02) return;
      var skyH = view.ground - 90;
      ctx.fillStyle = "#FFFFFF";
      for (var i = 0; i < STARS.length / 2; i++) {
        var tw = reduced ? 1 : 0.65 + 0.35 * Math.sin(time * 2 + i * 1.7);
        ctx.globalAlpha = night * tw * 0.85;
        ctx.beginPath();
        circle(STARS[i * 2] * view.w, 12 + STARS[i * 2 + 1] * skyH * 0.8, i % 5 === 0 ? 1.6 : 1);
        ctx.fill();
      }
      // The moon: a disc with a bite out of it.
      var mx = view.w * 0.62;
      var my = 40 + (1 - night) * 50;
      ctx.globalAlpha = night;
      ctx.fillStyle = "#F4EFD8";
      ctx.beginPath();
      circle(mx, my, 20);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawSun(night) {
      if (night >= 0.98) return;
      ctx.globalAlpha = (1 - night) * 0.9;
      ctx.fillStyle = "#FFF3C4";
      ctx.beginPath();
      circle(view.w * 0.62, 52 + night * 60, 26);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    function drawAurora(amount, time) {
      if (amount <= 0.02) return;
      ctx.lineCap = "round";
      ctx.lineWidth = 22;
      for (var band = 0; band < 2; band++) {
        ctx.globalAlpha = amount * (band ? 0.28 : 0.38);
        ctx.strokeStyle = AURORA[band];
        ctx.beginPath();
        var base = 70 + band * 34;
        var ph = reduced ? band : time * 0.4 + band;
        for (var x = -20; x <= view.w + 20; x += 40) {
          var yy = base + Math.sin(x / 140 + ph) * 18 + Math.sin(x / 61 + ph * 1.7) * 6;
          if (x === -20) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function drawClouds(cam, night, time) {
      ctx.fillStyle = night > 0.5 ? "#3A4A6E" : "#FFFFFF";
      ctx.globalAlpha = 0.55 + 0.25 * Math.abs(night - 0.5);
      var tile = 2400;
      var shift = reduced ? 0 : cam * 0.06 + time * 6;
      for (var i = 0; i < CLOUDS.length / 2; i++) {
        var x = CLOUDS[i * 2] - (shift % tile);
        if (x < -160) x += tile;
        if (x > view.w + 20) continue;
        var y = 30 + CLOUDS[i * 2 + 1] * Math.max(40, view.ground - 230);
        var s = 0.7 + CLOUDS[i * 2 + 1] * 0.6;
        ctx.beginPath();
        rr(x, y, 110 * s, 26 * s, 13 * s);
        circle(x + 36 * s, y + 2 * s, 20 * s);
        circle(x + 66 * s, y - 2 * s, 26 * s);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawFar(biome, cam, color, alpha) {
      if (alpha <= 0) return;
      var f = FAR[biome];
      var shift = reduced ? 0 : (cam * 0.12) % FAR_TILE;
      var n = f.line.length - 1;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, view.ground);
      for (var x = 0; x <= view.w + FAR_STEP; x += FAR_STEP) {
        var u = (x + shift) / FAR_STEP;
        var i = Math.floor(u);
        var fr = u - i;
        var h0 = f.line[i % n];
        var h1 = f.line[(i + 1) % n];
        ctx.lineTo(x, view.ground - (f.base + (h0 + (h1 - h0) * fr) * f.amp) * view.lift);
      }
      ctx.lineTo(view.w + FAR_STEP, view.ground);
      ctx.closePath();
      ctx.fill();
      if (biome === 1) {
        // Snow caps on the peaks.
        ctx.fillStyle = "#F4F8FC";
        ctx.globalAlpha = alpha * 0.85;
        ctx.beginPath();
        for (var j = 1; j < n; j++) {
          var hj = f.line[j];
          if (hj > f.line[j - 1] && hj >= f.line[j + 1] && hj > 0.7) {
            var px = j * FAR_STEP - shift;
            for (var rep = 0; rep < 2; rep++) {
              var xx = px + rep * FAR_TILE;
              if (xx < -40 || xx > view.w + 40) continue;
              var top = view.ground - (f.base + hj * f.amp) * view.lift;
              ctx.moveTo(xx, top);
              ctx.lineTo(xx + 18, top + 16);
              ctx.lineTo(xx + 6, top + 12);
              ctx.lineTo(xx - 4, top + 18);
              ctx.lineTo(xx - 16, top + 14);
              ctx.closePath();
            }
          }
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawMid(biome, cam, color, alpha) {
      if (alpha <= 0) return;
      var list = MID[biome];
      var shift = reduced ? 0 : (cam * 0.35) % MID_TILE;
      var ml = Math.min(1.6, view.lift);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = color;
      ctx.beginPath();
      for (var i = 0; i < list.length / 2; i++) {
        for (var rep = 0; rep < 2; rep++) {
          var x = list[i * 2] - shift + rep * MID_TILE;
          var s = list[i * 2 + 1];
          if (x < -90 || x > view.w + 90) continue;
          var g = view.ground;
          if (biome === 0 || biome === 1) {
            // A fir: three stacked triangles on a trunk.
            var th = (46 + s * 40) * ml;
            ctx.moveTo(x - 3, g); ctx.lineTo(x - 3, g - 10); ctx.lineTo(x + 3, g - 10); ctx.lineTo(x + 3, g); ctx.closePath();
            for (var tier = 0; tier < 3; tier++) {
              var ty = g - 8 - tier * th * 0.28;
              var tw = (16 + s * 8) * ml * (1 - tier * 0.22);
              ctx.moveTo(x - tw, ty);
              ctx.lineTo(x, ty - th * 0.45);
              ctx.lineTo(x + tw, ty);
              ctx.closePath();
            }
          } else if (biome === 2) {
            // A low, wide hill.
            var hw = 110 + s * 90;
            ctx.moveTo(x - hw, g);
            ctx.quadraticCurveTo(x, g - (40 + s * 30) * ml, x + hw, g);
            ctx.closePath();
          } else {
            // A round tree on a trunk.
            var rr2 = (16 + s * 12) * ml;
            var trunk = 20 * ml;
            ctx.moveTo(x - 3, g); ctx.lineTo(x - 3, g - trunk); ctx.lineTo(x + 3, g - trunk); ctx.lineTo(x + 3, g); ctx.closePath();
            circle(x, g - trunk - rr2 * 0.8, rr2);
          }
        }
      }
      ctx.fill();
      if (biome === 1) {
        // Snow on the fir tips.
        ctx.fillStyle = "#F4F8FC";
        ctx.beginPath();
        for (var k = 0; k < list.length / 2; k++) {
          for (var rp = 0; rp < 2; rp++) {
            var x2 = list[k * 2] - shift + rp * MID_TILE;
            if (x2 < -90 || x2 > view.w + 90) continue;
            var th2 = (46 + list[k * 2 + 1] * 40) * ml;
            var top = view.ground - 8 - 2 * th2 * 0.28 - th2 * 0.45;
            ctx.moveTo(x2, top);
            ctx.lineTo(x2 + 6, top + 9);
            ctx.lineTo(x2 - 6, top + 9);
            ctx.closePath();
          }
        }
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawGround(col, cam, contrastMode) {
      var g = view.ground;
      ctx.fillStyle = contrastMode ? CONTRAST.ground : col.ground;
      ctx.fillRect(0, g, view.w, view.h - g);
      if (contrastMode) {
        ctx.fillStyle = CONTRAST.rim;
        ctx.fillRect(0, g, view.w, 3);
        return;
      }
      ctx.fillStyle = col.groundTop;
      ctx.fillRect(0, g, view.w, 9);
      // Tufts and pebbles, moving with the course.
      ctx.fillStyle = col.detail;
      ctx.beginPath();
      var shift = cam % NEAR_TILE;
      for (var i = 0; i < NEAR.length / 2; i++) {
        for (var rep = 0; rep < 3; rep++) {
          var x = NEAR[i * 2] - shift + rep * NEAR_TILE;
          if (x < -20 || x > view.w + 20) continue;
          var s = NEAR[i * 2 + 1];
          if (s < 0.5) {
            ctx.moveTo(x - 5, g + 1);
            ctx.lineTo(x - 1, g - 6 - s * 6);
            ctx.lineTo(x + 2, g + 1);
            ctx.moveTo(x, g + 1);
            ctx.lineTo(x + 5, g - 4 - s * 6);
            ctx.lineTo(x + 7, g + 1);
          } else {
            ellipse(x, g + 16 + (s - 0.5) * 2 * Math.max(10, view.h - g - 30), 4 + s * 4, 2.5 + s * 1.5);
          }
        }
      }
      ctx.fill();
    }

    // ---------- Particles ----------

    function spawn(kind, x, y, n) {
      if (reduced) return;
      for (var i = 0; i < n; i++) {
        var k = nextParticle;
        nextParticle = (nextParticle + 1) % MAX_PARTICLES;
        var a = kind === 1 ? Math.random() * Math.PI * 2 : Math.PI + (Math.random() - 0.5) * 1.2;
        var sp = kind === 1 ? 120 + Math.random() * 160 : 40 + Math.random() * 70;
        p.x[k] = x;
        p.y[k] = y;
        p.vx[k] = Math.cos(a) * sp;
        p.vy[k] = (kind === 1 ? Math.sin(a) * sp : 30 + Math.random() * 50);
        p.max[k] = p.life[k] = kind === 1 ? 0.6 : 0.4 + Math.random() * 0.2;
        p.size[k] = kind === 1 ? 3 + Math.random() * 2 : 2.5 + Math.random() * 2.5;
        p.kind[k] = kind;
      }
    }

    function drawParticles(cam, dt, dustColor, ink) {
      for (var i = 0; i < MAX_PARTICLES; i++) {
        if (p.life[i] <= 0) continue;
        p.life[i] -= dt;
        if (p.life[i] <= 0) continue;
        p.x[i] += p.vx[i] * dt;
        p.y[i] += p.vy[i] * dt;
        p.vy[i] -= 260 * dt;
        if (p.y[i] < 0) { p.y[i] = 0; p.vy[i] = 0; }
        ctx.globalAlpha = p.life[i] / p.max[i];
        ctx.fillStyle = p.kind[i] === 1 ? ink.rim : dustColor;
        ctx.beginPath();
        circle(C.BEAR_X + (p.x[i] - cam), view.ground - p.y[i], p.size[i]);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // ---------- A frame ----------

    /*
     * scene: {
     *   dist, y          the bear's distance and height (already blended
     *                    between steps)
     *   bear             the bear's state (air, duck)
     *   course           the run's course
     *   crashed          the run has ended
     *   points           the score shown (sets biome and time of day)
     *   time, dt         seconds since load, and since the last frame
     *   coat             a COATS id
     *   hitboxes         draw the hitbox overlay
     *   contrast         high-contrast mode
     *   reduced          reduce motion
     * }
     */
    function draw(scene) {
      reduced = !!scene.reduced;
      var dt = Math.max(0, Math.min(0.1, scene.dt || 0));
      if (squash > 0) squash = Math.max(0, squash - dt / 0.14);
      if (stretch > 0) stretch = Math.max(0, stretch - dt / 0.12);
      var cam = scene.dist;
      var hc = !!scene.contrast;
      var col = colorsFor(scene.points);
      var bm = biomeAt(scene.points, frameBiome);
      var night = col.night;
      var s = view.scale * view.dpr;
      ctx.setTransform(s, 0, 0, s, 0, 0);

      drawSky(col, hc);
      if (!hc) {
        drawSun(night);
        drawStarsAndMoon(night, scene.time);
        var auroraAmt = (bm.a === 2 ? 1 - bm.t : 0) + (bm.b === 2 && bm.a !== 2 ? bm.t : 0);
        drawAurora(auroraAmt * night, scene.time);
        drawClouds(cam, night, scene.time);
        drawFar(bm.a, cam, col.far, 1 - (bm.a !== bm.b ? bm.t : 0));
        if (bm.a !== bm.b) drawFar(bm.b, cam, col.far, bm.t);
        drawMid(bm.a, cam, col.mid, 1 - (bm.a !== bm.b ? bm.t : 0));
        if (bm.a !== bm.b) drawMid(bm.b, cam, col.mid, bm.t);
      }
      drawGround(col, cam, hc);

      var ink = hc ? CONTRAST : INK;
      var lineW = hc ? 2.5 : 1.5;
      var g = view.ground;
      var ahead = view.w - C.BEAR_X + 120;
      var list = scene.course.near(cam - C.BEAR_X - 120, cam + ahead, near);
      for (var i = 0; i < list.length; i++) {
        drawObstacle(list[i], C.BEAR_X + (list[i].x - cam), g, ink, lineW, scene.time);
      }

      var b = scene.bear;
      var pose = scene.crashed ? "crash" : b.air ? "jump" : b.duck ? "duck" : "run";
      var legFrame = Math.floor(cam / 22) % 4;
      var coat = COATS[scene.coat] || COATS.brown;
      drawBear(C.BEAR_X, g, scene.y, pose, legFrame, coat, hc ? CONTRAST.bearLine : coat.line, hc ? 2.5 : 1.75);

      drawParticles(cam, dt, hc ? CONTRAST.rim : col.groundTop, ink);

      if (scene.hitboxes) {
        ctx.lineWidth = 2;
        ctx.setLineDash(dash);
        ctx.strokeStyle = HITBOX.thing;
        for (var j = 0; j < list.length; j++) {
          var o = list[j];
          var top = o.top === Infinity ? g + 4 : o.top;
          ctx.strokeRect(C.BEAR_X + (o.x - cam), g - top, o.w, top - o.bottom);
        }
        var box = b.air ? C.BEAR.jump : b.duck ? C.BEAR.duck : C.BEAR.run;
        ctx.strokeStyle = HITBOX.bear;
        ctx.strokeRect(C.BEAR_X, g - scene.y - box.h, box.w, box.h);
        ctx.setLineDash(noDash);
      }
    }

    // Dust and squash for things that happen.
    function event(name, x, y) {
      if (name === "jump") {
        stretch = reduced ? 0 : 1;
        squash = 0;
        spawn(0, x + 10, 0, 4);
      } else if (name === "land") {
        squash = reduced ? 0 : 1;
        stretch = 0;
        spawn(0, x + 20, 0, 6);
      } else if (name === "crash") {
        squash = 0;
        stretch = 0;
        spawn(1, x + 44, y + 30, 12);
      }
    }

    function reset() {
      for (var i = 0; i < MAX_PARTICLES; i++) p.life[i] = 0;
      squash = 0;
      stretch = 0;
    }

    return { resize: resize, draw: draw, event: event, reset: reset, view: view };
  }

  return {
    create: create,
    BIOMES: BIOMES,
    INK: INK,
    CONTRAST: CONTRAST,
    COATS: COATS,
    HITBOX: HITBOX,
    BIOME_POINTS: BIOME_POINTS,
    DAY_POINTS: DAY_POINTS,
    MAX_PARTICLES: MAX_PARTICLES,
    nightAt: nightAt,
    biomeAt: biomeAt,
    backgrounds: backgrounds,
    contrast: contrast,
    rgb: rgb
  };
});
