/*
 * Bearings globe: draws the Earth on a canvas with an orthographic
 * projection (d3-geo, bundled in js/vendor) and handles spinning, zooming,
 * and picking a spot. It knows nothing about rounds or scores: the game tells
 * it where pins, arcs, and hint circles go, and hears back through callbacks.
 *
 *   var globe = BearingsGlobe.create(canvas, world, {
 *     onPick(lonLat, how),      // a click, tap, or Enter asks for a pin here
 *     onPinMove(lonLat),        // the pin was dragged
 *     onDoublePick(),           // the click just reported was half of a
 *                               // double-click (the game can undo it)
 *     onView(view),             // the view changed: { center, zoom }
 *     reducedMotion()           // true to jump instead of fly
 *   });
 *
 * Drawing happens only when something changed (a "dirty" flag and one
 * requestAnimationFrame at a time). Far countries are skipped, and the
 * coarse shapes are used for the whole-globe view.
 */
(function (root) {
  "use strict";

  var d3 = root.d3;
  var RAD = Math.PI / 180;
  var DEG = 180 / Math.PI;

  // Zoom below which the coarse shapes are drawn.
  var COARSE_BELOW = 2.6;
  // Pointer travel (px) before a press becomes a drag instead of a click.
  var DRAG_SLOP = { mouse: 5, pen: 6, touch: 9 };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function easeInOut(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutBack(t) {
    var c1 = 1.5, c3 = c1 + 1;
    return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
  }

  function normLon(lon) {
    return ((lon + 540) % 360) - 180;
  }

  // Mulberry32: the starfield is the same every time.
  function seeded(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // ==========================================================================
  // Shapes, prepared once
  // ==========================================================================

  // Long straight edges (in longitude and latitude) get extra points so
  // they curve correctly on the globe: no segment is longer than this.
  var MAX_STEP = 1; // degrees

  function densify(points) {
    var out = [points[0]];
    for (var i = 1; i < points.length; i++) {
      var a = points[i - 1], b = points[i];
      var n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / MAX_STEP);
      for (var k = 1; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
      out.push(b);
    }
    return out;
  }

  // Unit vectors for points, packed x, y, z.
  function vectors(points) {
    var v = new Float64Array(points.length * 3);
    for (var i = 0; i < points.length; i++) {
      var lon = points[i][0] * RAD, lat = points[i][1] * RAD, c = Math.cos(lat);
      v[i * 3] = c * Math.cos(lon);
      v[i * 3 + 1] = c * Math.sin(lon);
      v[i * 3 + 2] = Math.sin(lat);
    }
    return v;
  }

  function unit(p) {
    var lon = p[0] * RAD, lat = p[1] * RAD, c = Math.cos(lat);
    return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)];
  }

  // A bounding cap (center, its unit vector, and angular radius) around
  // some points.
  function capOf(points) {
    var c = d3.geoCentroid({ type: "MultiPoint", coordinates: points });
    var r = 0;
    points.forEach(function (p) {
      var d = d3.geoDistance(c, p);
      if (d > r) r = d;
    });
    return { center: c, vec: unit(c), radius: r };
  }

  // Lines along an arc, split wherever it runs along the bottom of the map
  // (Antarctica's edge at the pole is not a real coast).
  function arcLines(points) {
    var lines = [], cur = [];
    for (var i = 0; i < points.length; i++) {
      var p = points[i];
      if (cur.length && p[1] <= -89.99 && cur[cur.length - 1][1] <= -89.99) {
        if (cur.length > 1) lines.push(cur);
        cur = [p];
        continue;
      }
      cur.push(p);
    }
    if (cur.length > 1) lines.push(cur);
    return lines;
  }

  function ringPoints(refs, arcs) {
    var out = [];
    refs.forEach(function (ref) {
      var pts = ref < 0 ? arcs[~ref].slice().reverse() : arcs[ref];
      for (var i = out.length ? 1 : 0; i < pts.length; i++) out.push(pts[i]);
    });
    return out;
  }

  /*
   * For each level of detail:
   *   polys  every polygon: its GeoJSON (for d3, when it crosses the edge
   *          of the visible half), its rings as unit vectors (for the fast
   *          path, when it's wholly in view), a bounding cap, and its area
   *   lines  every arc as line pieces, the same two ways
   */
  function prepare(world) {
    var levels = {};
    ["fine", "coarse"].forEach(function (name) {
      var arcs = (name === "fine" ? world.arcs : world.arcsLo).map(densify);
      var polys = [];
      world.features.forEach(function (f, fi) {
        f.refs.forEach(function (refs, pi) {
          var rings = refs.map(function (r) { return ringPoints(r, arcs); });
          polys.push({
            feature: fi,
            area: f.polys[pi].area,
            geo: { type: "Polygon", coordinates: rings },
            vecs: rings.map(vectors),
            cap: capOf(rings[0])
          });
        });
      });
      var lines = arcs.map(function (pts) {
        var parts = arcLines(pts);
        return { geo: parts, vecs: parts.map(vectors) };
      });
      levels[name] = { polys: polys, lines: lines };
    });
    return {
      levels: levels,
      arcCaps: world.arcs.map(capOf)
    };
  }

  // ==========================================================================
  // The globe
  // ==========================================================================

  function create(canvas, world, opts) {
    opts = opts || {};
    var ctx = canvas.getContext("2d");
    if (!ctx || !d3 || typeof d3.geoOrthographic !== "function") throw new Error("Canvas unavailable");

    var shapes = prepare(world);
    var projection = d3.geoOrthographic().clipAngle(90).precision(0);
    var path = d3.geoPath(projection, ctx);
    /*
     * Land is filled as one path of many rings. Chrome's closePath gets
     * slower the longer the path is, and fill() closes every ring anyway,
     * so land rings skip it: about 30 times faster for the whole globe.
     */
    var fillCtx = {
      moveTo: function (x, y) { ctx.moveTo(x, y); },
      lineTo: function (x, y) { ctx.lineTo(x, y); },
      arc: function (x, y, r, a, b) { ctx.arc(x, y, r, a, b); },
      closePath: function () {}
    };
    var fillPath = d3.geoPath(projection, fillCtx);
    var graticule = d3.geoGraticule10();
    var mainLines = { type: "MultiLineString", coordinates: [
      d3.range(-180, 181, 2).map(function (lon) { return [lon, 0]; }),
      d3.range(-90, 91, 2).map(function (lat) { return [0, lat]; }),
      d3.range(-90, 91, 2).map(function (lat) { return [180, lat]; })
    ] };
    var sphere = { type: "Sphere" };

    var minZoom = opts.minZoom || 1, maxZoom = opts.maxZoom || 28;
    var view = { center: [10, 20], zoom: 1 };
    var size = { w: 0, h: 0, dpr: 1 };
    var colors = {};
    var backdrop = null;

    var state = {
      pin: null, pinDrop: 1,
      truth: null, pulse: 0, pulseUntil: 0,
      arc: null, arcT: 1,
      hint: null,
      marks: null,
      highlight: [],
      labels: [], hidden: {},
      answer: null,
      guides: null,
      shape: null,
      showLabels: true, showGrid: false, showBorders: true
    };

    var anims = {};
    // How long the last frame took to draw, for performance checks.
    var drawStats = { ms: 0, frames: 0 };
    var dirty = true;
    var raf = 0;
    var interacting = false;
    var destroyed = false;

    function reduced() {
      return typeof opts.reducedMotion === "function" && opts.reducedMotion();
    }

    // ---------- Size and colors ----------

    function readColors() {
      var cs = window.getComputedStyle(canvas);
      var get = function (name, fallback) {
        var v = cs.getPropertyValue(name).trim();
        return v || fallback;
      };
      colors = {
        ocean1: get("--globe-ocean-1", "#2C5E86"),
        ocean2: get("--globe-ocean-2", "#0E2440"),
        glow: get("--globe-glow", "rgba(120, 190, 255, 0.35)"),
        land: get("--globe-land", "#9DB89A"),
        coast: get("--globe-coast", "rgba(20, 40, 30, 0.45)"),
        border: get("--globe-border", "rgba(20, 40, 30, 0.6)"),
        grid: get("--globe-grid", "rgba(255, 255, 255, 0.12)"),
        label: get("--globe-label", "#10201A"),
        halo: get("--globe-label-halo", "rgba(255, 255, 255, 0.7)"),
        pin: get("--globe-pin", "#F2C38B"),
        pinInk: get("--globe-pin-ink", "#17112E"),
        truth: get("--globe-truth", "#4FB3FF"),
        truthInk: get("--globe-truth-ink", "#0B1A33"),
        arc: get("--globe-arc", "#FFFFFF"),
        hint: get("--globe-hint", "rgba(242, 195, 139, 0.18)"),
        highlight: get("--globe-highlight", "rgba(79, 179, 255, 0.45)"),
        hintLine: get("--globe-hint-line", "#F2C38B"),
        sky1: get("--globe-sky-1", "#120E26"),
        sky2: get("--globe-sky-2", "#1B1636"),
        stars: get("--globe-stars", "0"),
        font: get("--font-body", "system-ui, sans-serif")
      };
      backdrop = null;
      dirty = true;
      schedule();
    }

    function resize() {
      var rect = canvas.getBoundingClientRect();
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
      if (w === size.w && h === size.h && dpr === size.dpr) return;
      size = { w: w, h: h, dpr: dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      backdrop = null;
      dirty = true;
      schedule();
    }

    function baseRadius() {
      var m = Math.min(size.w, size.h);
      return Math.max(40, m / 2 - Math.max(14, m * 0.06));
    }

    function radius() {
      return baseRadius() * view.zoom;
    }

    function updateProjection() {
      updateMatrix();
      projection
        .translate([size.w / 2, size.h / 2])
        .scale(radius())
        .rotate([-view.center[0], -view.center[1]]);
    }

    // How far from the view center (radians) any part of the screen reaches.
    function visibleReach() {
      var half = Math.sqrt(size.w * size.w + size.h * size.h) / 2;
      var r = radius();
      return half >= r ? Math.PI / 2 : Math.asin(half / r);
    }

    function capVisible(cap, reach) {
      return d3.geoDistance(view.center, cap.center) - cap.radius < reach;
    }

    // ---------- Drawing ----------

    function buildBackdrop() {
      var c = document.createElement("canvas");
      c.width = canvas.width;
      c.height = canvas.height;
      var b = c.getContext("2d");
      b.scale(size.dpr, size.dpr);
      var g = b.createLinearGradient(0, 0, 0, size.h);
      g.addColorStop(0, colors.sky1);
      g.addColorStop(1, colors.sky2);
      b.fillStyle = g;
      b.fillRect(0, 0, size.w, size.h);
      var count = Math.round(parseFloat(colors.stars) || 0);
      if (count > 0) {
        var rand = seeded(7);
        var n = Math.round(count * size.w * size.h / 1e6);
        for (var i = 0; i < n; i++) {
          var x = rand() * size.w, y = rand() * size.h;
          var big = rand() < 0.12;
          b.globalAlpha = 0.25 + rand() * (big ? 0.55 : 0.35);
          b.fillStyle = "#FFFFFF";
          b.beginPath();
          b.arc(x, y, big ? 1.1 : 0.6, 0, Math.PI * 2);
          b.fill();
        }
        b.globalAlpha = 1;
      }
      backdrop = c;
    }

    // The rotation for the current view, as the rows of a matrix taking a
    // unit vector to screen-facing x (right), y (up), and z (toward you).
    var M = new Float64Array(9);

    function updateMatrix() {
      var l = view.center[0] * RAD, f = view.center[1] * RAD;
      var sl = Math.sin(l), cl = Math.cos(l), sf = Math.sin(f), cf = Math.cos(f);
      M[0] = -sl; M[1] = cl; M[2] = 0;
      M[3] = -sf * cl; M[4] = -sf * sl; M[5] = cf;
      M[6] = cf * cl; M[7] = cf * sl; M[8] = sf;
    }

    // Draw rings or lines that are wholly in view straight from their unit
    // vectors: no clipping or resampling needed, so it's much faster than
    // going through d3. Rings aren't closed unless asked: fill() closes them.
    function fastPath(vecList, close) {
      var r = radius(), cx = size.w / 2, cy = size.h / 2;
      for (var k = 0; k < vecList.length; k++) {
        var v = vecList[k];
        var n = v.length / 3;
        for (var i = 0; i < n; i++) {
          var x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
          var sx = cx + r * (M[0] * x + M[1] * y);
          var sy = cy - r * (M[3] * x + M[4] * y + M[5] * z);
          if (i === 0) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        if (close) ctx.closePath();
      }
    }

    /*
     * Where a shape's cap sits: 0 hidden (behind or off screen), 1 wholly on
     * the near side, 2 crossing the edge of the visible half.
     */
    function capClass(cap, reach) {
      // The matrix's last row is the direction the view looks along.
      var v = cap.vec;
      var d = Math.acos(clamp(M[6] * v[0] + M[7] * v[1] + M[8] * v[2], -1, 1));
      if (d - cap.radius >= reach) return 0;
      return d + cap.radius < Math.PI / 2 - 0.01 ? 1 : 2;
    }

    // Glow and ocean (under the land) and rim shading (over it) change only
    // with the size and zoom, so they're drawn once into spare canvases.
    /*
     * They sit in their own canvases just behind and in front of the main
     * one, so the browser stacks them and each frame redraws only the land,
     * lines, and markers.
     */
    var layers = { key: "", spare: {} };

    function sideCanvas(name, before) {
      var c = document.createElement("canvas");
      c.className = "br-globe-layer br-globe-layer--" + name;
      c.setAttribute("aria-hidden", "true");
      canvas.parentNode.insertBefore(c, before ? canvas : canvas.nextSibling);
      return c;
    }

    // A side canvas sized to match, cleared and ready to draw.
    function layerCanvas(name) {
      var c = layers.spare[name];
      if (!c) c = layers.spare[name] = sideCanvas(name, name === "under");
      if (c.width !== canvas.width || c.height !== canvas.height) {
        c.width = canvas.width;
        c.height = canvas.height;
      }
      var g = c.getContext("2d");
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, c.width, c.height);
      g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      return { canvas: c, ctx: g };
    }

    function buildLayers() {
      var r = radius();
      var cx = size.w / 2, cy = size.h / 2;
      var key = [canvas.width, canvas.height, r.toFixed(2), colors.ocean1, colors.ocean2, colors.glow, colors.sky1, colors.stars].join("|");
      if (layers.key === key && backdrop) return;
      layers.key = key;

      var under = layerCanvas("under"), g = under.ctx;
      // When the globe fills the screen, the sky and glow can't be seen.
      var covers = r * r > (size.w * size.w + size.h * size.h) / 4;
      if (!covers) {
        if (!backdrop) buildBackdrop();
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.drawImage(backdrop, 0, 0);
        g.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
        var glow = g.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.14);
        glow.addColorStop(0, colors.glow);
        glow.addColorStop(1, "rgba(0, 0, 0, 0)");
        g.fillStyle = glow;
        g.beginPath();
        g.arc(cx, cy, r * 1.14, 0, Math.PI * 2);
        g.fill();
      }
      var sea = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
      sea.addColorStop(0, colors.ocean1);
      sea.addColorStop(1, colors.ocean2);
      g.fillStyle = sea;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();

      // Rim shading: only while the rim is on screen.
      var over = layerCanvas("over"), o = over.ctx;
      if (r > Math.max(size.w, size.h) * 1.2) return;
      var shade = o.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.2, cx, cy, r * 1.02);
      shade.addColorStop(0, "rgba(255, 255, 255, 0.06)");
      shade.addColorStop(0.7, "rgba(0, 0, 0, 0)");
      shade.addColorStop(1, "rgba(0, 0, 0, 0.28)");
      o.fillStyle = shade;
      o.beginPath();
      o.arc(cx, cy, r, 0, Math.PI * 2);
      o.fill();
    }

    function drawGlobe() {
      var r = radius();
      updateMatrix();
      buildLayers();

      var reach = visibleReach();
      var level = shapes.levels[view.zoom < COARSE_BELOW ? "coarse" : "fine"];
      // Skip islands smaller than about half a pixel across.
      var kmPerPx = 6371 / r;
      var minArea = Math.pow(kmPerPx * 0.5, 2);

      ctx.fillStyle = colors.land;
      ctx.beginPath();
      var polys = level.polys;
      for (var i = 0; i < polys.length; i++) {
        var poly = polys[i];
        if (poly.area < minArea) continue;
        var c = capClass(poly.cap, reach);
        if (c === 1) fastPath(poly.vecs);
        else if (c === 2) fillPath(poly.geo);
      }
      ctx.fill();

      // Coasts, then borders, which fade in as you zoom.
      strokeArcs(level, world.coastArcs, reach, colors.coast, 0.7, 1);
      if (state.showBorders) {
        var borderAlpha = clamp((view.zoom - 1) / 2.2, 0.35, 1);
        strokeArcs(level, world.borderArcs, reach, colors.border, view.zoom > 6 ? 1.2 : 0.9, borderAlpha);
      }

      // The grid sits over land and sea, every 10°, with the equator and
      // the prime meridian (and 180°) drawn stronger.
      if (state.showGrid) {
        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        path(graticule);
        ctx.stroke();
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        path(mainLines);
        ctx.stroke();
      }

      // A revealed sea, island, or range, tinted and outlined, or a river.
      if (state.shape) drawShape(state.shape);

      // A revealed country, tinted and outlined.
      if (state.highlight.length) {
        ctx.beginPath();
        for (var h = 0; h < polys.length; h++) {
          var hp = polys[h];
          if (state.highlight.indexOf(hp.feature) === -1) continue;
          var hc = capClass(hp.cap, reach);
          if (hc === 1) fastPath(hp.vecs, true);
          else if (hc === 2) path(hp.geo);
        }
        ctx.fillStyle = colors.highlight;
        ctx.fill();
        ctx.strokeStyle = colors.truth;
        ctx.lineWidth = 1.6;
        ctx.lineJoin = "round";
        ctx.stroke();
      }
    }

    function strokeArcs(level, list, reach, color, width, alpha) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.lineJoin = "round";
      ctx.beginPath();
      var crossing = [];
      for (var i = 0; i < list.length; i++) {
        var a = list[i];
        var c = capClass(shapes.arcCaps[a], reach);
        if (c === 1) fastPath(level.lines[a].vecs);
        else if (c === 2) Array.prototype.push.apply(crossing, level.lines[a].geo);
      }
      if (crossing.length) path({ type: "MultiLineString", coordinates: crossing });
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // On the near side, a little in from the edge. Uses the view matrix,
    // so updateMatrix() must have run for the current view.
    function onFront(p) {
      var v = unit(p);
      return M[6] * v[0] + M[7] * v[1] + M[8] * v[2] > 0.02;
    }

    function drawLabels() {
      if (!state.showLabels || view.zoom < (opts.labelZoom || 1.9) || !state.labels.length) return;
      var placed = [];
      var size1 = clamp(10 + view.zoom * 0.5, 11, 14);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      for (var i = 0; i < state.labels.length; i++) {
        var l = state.labels[i];
        if (state.hidden[l.id] || !onFront(l.at)) continue;
        // Show smaller countries only once they're big enough on screen.
        var px = Math.sqrt(l.area) / 6371 * radius();
        if (px < 26) continue;
        var xy = projection(l.at);
        if (!xy || xy[0] < 0 || xy[1] < 0 || xy[0] > size.w || xy[1] > size.h) continue;
        var big = px > 140;
        ctx.font = (big ? "600 " : "500 ") + (big ? size1 + 1 : size1) + "px " + colors.font;
        var w = ctx.measureText(l.name).width;
        var box = [xy[0] - w / 2 - 3, xy[1] - 8, xy[0] + w / 2 + 3, xy[1] + 8];
        var clash = false;
        for (var j = 0; j < placed.length; j++) {
          var p = placed[j];
          if (box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1]) { clash = true; break; }
        }
        if (clash) continue;
        placed.push(box);
        ctx.strokeStyle = colors.halo;
        ctx.lineWidth = 3;
        ctx.strokeText(l.name, xy[0], xy[1]);
        ctx.fillStyle = colors.label;
        ctx.fillText(l.name, xy[0], xy[1]);
      }
    }

    function drawHint() {
      if (!state.hint) return;
      var circle = d3.geoCircle().center(state.hint.center).radius(state.hint.radiusDeg).precision(2)();
      ctx.fillStyle = colors.hint;
      ctx.beginPath();
      path(circle);
      ctx.fill();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = colors.hintLine;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawArc(from, to, t, color) {
      var interp = d3.geoInterpolate(from, to);
      var span = d3.geoDistance(from, to);
      if (span < 1e-6) return;
      // Points every degree or so along the great circle.
      var steps = Math.max(2, Math.ceil(span * DEG * t));
      var pts = [];
      for (var i = 0; i <= steps; i++) pts.push(interp(t * i / steps));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      ctx.setLineDash([2, 6]);
      ctx.beginPath();
      path({ type: "LineString", coordinates: pts });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    function drawShape(sh) {
      if (sh.geo.type === "MultiPolygon") {
        ctx.fillStyle = colors.highlight;
        ctx.beginPath();
        path(sh.geo);
        ctx.fill("evenodd");
        ctx.strokeStyle = colors.truth;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        path(sh.outline);
        ctx.stroke();
      } else {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = colors.truthInk;
        ctx.lineWidth = 6;
        ctx.beginPath();
        path(sh.geo);
        ctx.stroke();
        ctx.strokeStyle = colors.truth;
        ctx.lineWidth = 3.5;
        ctx.stroke();
      }
    }

    /*
     * Reference points for a result, such as the two cities of a Halfway
     * round: a thin solid route between the first two (if line) and a
     * small ring on each. No names; the result card names them.
     */
    function drawGuides() {
      var gd = state.guides;
      if (!gd) return;
      if (gd.line && gd.points.length >= 2) {
        var a = gd.points[0], b = gd.points[1];
        var span = d3.geoDistance(a, b);
        if (span > 1e-6) {
          var interp = d3.geoInterpolate(a, b);
          var steps = Math.max(2, Math.ceil(span * DEG));
          var pts = [];
          for (var i = 0; i <= steps; i++) pts.push(interp(i / steps));
          ctx.strokeStyle = colors.label;
          ctx.globalAlpha = 0.7;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          path({ type: "LineString", coordinates: pts });
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      gd.points.forEach(function (p) {
        if (!onFront(p)) return;
        var xy = projection(p);
        ctx.fillStyle = colors.halo;
        ctx.strokeStyle = colors.label;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(xy[0], xy[1], 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    // The player's pin: a rounded marker with its tip on the spot.
    function drawPin(p, drop, label) {
      if (!onFront(p)) return;
      var xy = projection(p);
      var lift = (1 - drop) * 46;
      var x = xy[0], y = xy[1];
      // Shadow on the ground, growing as the pin lands.
      ctx.fillStyle = "rgba(5, 3, 20, " + (0.18 + 0.17 * drop) + ")";
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + 3 * drop, 2 + drop, 0, 0, Math.PI * 2);
      ctx.fill();
      y -= lift;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x - 4, y - 7, x - 11, y - 13, x - 11, y - 21);
      ctx.arc(x, y - 21, 11, Math.PI, 0);
      ctx.bezierCurveTo(x + 11, y - 13, x + 4, y - 7, x, y);
      ctx.closePath();
      ctx.fillStyle = colors.pin;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = colors.pinInk;
      ctx.stroke();
      ctx.fillStyle = colors.pinInk;
      if (label) {
        ctx.font = "700 11px " + colors.font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, y - 21);
      } else {
        ctx.beginPath();
        ctx.arc(x, y - 21, 3.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // The true spot: a ring and dot, with a pulse when it first shows.
    function drawTruth(p, pulse, label) {
      if (!onFront(p)) return;
      var xy = projection(p);
      var x = xy[0], y = xy[1];
      if (pulse > 0) {
        ctx.strokeStyle = colors.truth;
        ctx.lineWidth = 2;
        for (var k = 0; k < 2; k++) {
          var t = (pulse + k * 0.5) % 1;
          ctx.globalAlpha = (1 - t) * 0.8;
          ctx.beginPath();
          ctx.arc(x, y, 10 + t * 22, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = colors.truth;
      ctx.strokeStyle = colors.truthInk;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, label ? 10 : 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors.truthInk;
      if (label) {
        ctx.font = "700 11px " + colors.font;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, x, y + 0.5);
      } else {
        ctx.beginPath();
        ctx.arc(x, y, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    /*
     * The answer's name, after Confirm: a tag above its marker, or on the
     * spot itself for a country (centered: true). Kept inside the canvas.
     */
    function drawAnswer() {
      var a = state.answer;
      if (!a || !onFront(a.at)) return;
      var xy = projection(a.at);
      ctx.font = "700 13px " + colors.font;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      var w = ctx.measureText(a.name).width + 18;
      var h = 24;
      var x = clamp(xy[0], w / 2 + 4, size.w - w / 2 - 4);
      var y = a.centered ? xy[1] : xy[1] - 30;
      y = clamp(y, h / 2 + 4, size.h - h / 2 - 4);
      ctx.fillStyle = colors.halo;
      ctx.strokeStyle = colors.label;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      roundRect(x - w / 2, y - h / 2, w, h, h / 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = colors.label;
      ctx.fillText(a.name, x, y + 0.5);
    }

    function roundRect(x, y, w, h, r) {
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    function draw(now) {
      raf = 0;
      if (destroyed) return;
      var busy = stepAnimations(now);
      if (!dirty && !busy) return;
      dirty = false;
      var t0 = window.performance ? performance.now() : 0;
      updateProjection();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawGlobe();
      drawHint();
      drawLabels();
      if (state.marks) {
        state.marks.forEach(function (m) {
          if (m.pin && m.truth) drawArc(m.pin, m.truth, 1, colors.arc);
        });
        state.marks.forEach(function (m, i) {
          if (m.truth) drawTruth(m.truth, 0, String(i + 1));
        });
        state.marks.forEach(function (m, i) {
          if (m.pin) drawPin(m.pin, 1, String(i + 1));
        });
      } else {
        drawGuides();
        if (state.arc) drawArc(state.arc[0], state.arc[1], state.arcT, colors.arc);
        if (state.truth) drawTruth(state.truth, state.pulse, null);
        if (state.pin) drawPin(state.pin, state.pinDrop, null);
        drawAnswer();
      }
      if (window.performance) drawStats.ms = performance.now() - t0;
      drawStats.frames++;
      if (busy) schedule();
      if (opts.onDraw) opts.onDraw();
    }

    function schedule() {
      if (!raf && !destroyed) raf = window.requestAnimationFrame(draw);
    }

    function changed() {
      dirty = true;
      schedule();
    }

    // ---------- Animations ----------

    function animate(name, duration, step, done) {
      if (anims[name] && anims[name].done) anims[name].done(false);
      anims[name] = { start: null, duration: duration, step: step, done: done };
      schedule();
    }

    function stopAnimation(name) {
      var a = anims[name];
      if (!a) return;
      delete anims[name];
      if (a.done) a.done(false);
    }

    function stepAnimations(now) {
      var busy = false;
      Object.keys(anims).forEach(function (name) {
        var a = anims[name];
        if (a.start === null) a.start = now;
        var t = a.duration > 0 ? clamp((now - a.start) / a.duration, 0, 1) : 1;
        a.step(t);
        dirty = true;
        if (t >= 1) {
          delete anims[name];
          if (a.done) a.done(true);
        } else busy = true;
      });
      return busy;
    }

    function setView(center, zoom, silent) {
      view.center = [normLon(center[0]), clamp(center[1], -89, 89)];
      view.zoom = clamp(zoom, minZoom, maxZoom);
      changed();
      if (!silent && opts.onView) opts.onView(getView());
    }

    function getView() {
      return { center: view.center.slice(), zoom: view.zoom, minZoom: minZoom, maxZoom: maxZoom };
    }

    /*
     * Fly to a point. Long trips pull back a little in the middle so you can
     * see where you're going. With reduced motion, jump straight there.
     */
    function flyTo(center, zoom, options) {
      options = options || {};
      zoom = clamp(zoom === undefined ? view.zoom : zoom, minZoom, maxZoom);
      return new Promise(function (resolve) {
        stopAnimation("fly");
        if (reduced() || options.instant) {
          setView(center, zoom);
          resolve(true);
          return;
        }
        var from = view.center.slice(), z0 = view.zoom;
        var dist = d3.geoDistance(from, center);
        var interp = d3.geoInterpolate(from, center);
        var duration = options.duration || clamp(350 + dist * 420, 400, 1200);
        var dip = clamp(dist / Math.PI, 0, 1) * 0.6;
        animate("fly", duration, function (t) {
          var e = easeInOut(t);
          var z = z0 + (zoom - z0) * e;
          var floor = Math.max(minZoom, Math.min(z0, zoom) * (1 - dip));
          z = Math.max(floor, z * (1 - dip * Math.sin(Math.PI * e)));
          var c = interp(e);
          view.center = [normLon(c[0]), clamp(c[1], -89, 89)];
          view.zoom = clamp(z, minZoom, maxZoom);
          if (opts.onView) opts.onView(getView());
        }, function (finished) {
          if (finished) setView(center, zoom);
          resolve(finished);
        });
      });
    }

    function zoomBy(factor, anchor) {
      stopAnimation("fly");
      var z = clamp(view.zoom * factor, minZoom, maxZoom);
      if (z === view.zoom) return;
      if (!anchor) {
        setView(view.center, z);
        return;
      }
      // Keep the spot under the pointer in place.
      updateProjection();
      var before = invertScreen(anchor);
      view.zoom = z;
      updateProjection();
      var after = invertScreen(anchor);
      if (before && after) {
        view.center = [normLon(view.center[0] + (before[0] - after[0])), clamp(view.center[1] + (before[1] - after[1]), -89, 89)];
      }
      setView(view.center, view.zoom);
    }

    // Animated zoom for buttons and keys: smooth unless motion is reduced.
    // Quick presses build on the zoom still on its way, so none are lost.
    var stepTarget = null;
    function zoomStep(dir) {
      var from = anims.fly && stepTarget !== null ? stepTarget : view.zoom;
      var target = clamp(from * Math.pow(opts.zoomStep || 1.6, dir), minZoom, maxZoom);
      stepTarget = target;
      return flyTo(view.center, target, { duration: 220 }).then(function (done) {
        if (done) stepTarget = null;
        return done;
      });
    }

    function rotateBy(dLon, dLat) {
      stopAnimation("fly");
      setView([view.center[0] + dLon, view.center[1] + dLat], view.zoom);
    }

    // ---------- Pointer input ----------

    function local(event) {
      var rect = canvas.getBoundingClientRect();
      return [event.clientX - rect.left, event.clientY - rect.top];
    }

    function onDisc(xy) {
      var dx = xy[0] - size.w / 2, dy = xy[1] - size.h / 2;
      return dx * dx + dy * dy <= radius() * radius();
    }

    function invertScreen(xy) {
      if (!onDisc(xy)) return null;
      var p = projection.invert(xy);
      return p && isFinite(p[0]) && isFinite(p[1]) ? [normLon(p[0]), p[1]] : null;
    }

    function pinHit(xy) {
      if (!state.pin || state.marks || !onFront(state.pin) || opts.pinLocked && opts.pinLocked()) return false;
      var p = projection(state.pin);
      var dx = xy[0] - p[0], dy = xy[1] - (p[1] - 18);
      return dx * dx + dy * dy <= 22 * 22;
    }

    var pointers = {};
    var gesture = null;

    function pointerCount() {
      return Object.keys(pointers).length;
    }

    function pinchInfo() {
      var ids = Object.keys(pointers);
      var a = pointers[ids[0]], b = pointers[ids[1]];
      return {
        dist: Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
        mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
      };
    }

    canvas.addEventListener("pointerdown", function (event) {
      if (event.button !== undefined && event.button !== 0 && event.pointerType === "mouse") return;
      var xy = local(event);
      pointers[event.pointerId] = xy;
      try { canvas.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
      stopAnimation("fly");
      if (pointerCount() === 2) {
        var info = pinchInfo();
        gesture = { type: "pinch", dist: info.dist, zoom: view.zoom, mid: info.mid };
      } else if (pointerCount() === 1) {
        gesture = {
          type: pinHit(xy) ? "pin" : "press",
          start: xy, last: xy,
          slop: DRAG_SLOP[event.pointerType] || 6
        };
        if (gesture.type === "pin") canvas.classList.add("is-dragging");
      }
    });

    canvas.addEventListener("pointermove", function (event) {
      if (!pointers[event.pointerId]) {
        canvas.classList.toggle("is-over-pin", pinHit(local(event)));
        return;
      }
      var xy = local(event);
      pointers[event.pointerId] = xy;
      if (!gesture) return;
      if (gesture.type === "pinch" && pointerCount() >= 2) {
        var info = pinchInfo();
        var target = gesture.zoom * info.dist / gesture.dist;
        zoomBy(target / view.zoom, info.mid);
        // Two fingers moving together also spin the globe.
        var k = DEG / radius();
        rotateBy(-(info.mid[0] - gesture.mid[0]) * k, (info.mid[1] - gesture.mid[1]) * k);
        gesture.mid = info.mid;
        interacting = true;
        return;
      }
      if (gesture.type === "pin") {
        var p = invertScreen([xy[0], xy[1]]);
        if (p) {
          state.pin = p;
          state.pinDrop = 1;
          changed();
          if (opts.onPinMove) opts.onPinMove(p);
        }
        return;
      }
      if (gesture.type === "press" && Math.hypot(xy[0] - gesture.start[0], xy[1] - gesture.start[1]) > gesture.slop) {
        gesture.type = "rotate";
        canvas.classList.add("is-dragging");
      }
      if (gesture.type === "rotate") {
        var kk = DEG / radius();
        rotateBy(-(xy[0] - gesture.last[0]) * kk, (xy[1] - gesture.last[1]) * kk);
        gesture.last = xy;
        interacting = true;
      }
    });

    function endPointer(event, cancelled) {
      if (!pointers[event.pointerId]) return;
      var xy = local(event);
      delete pointers[event.pointerId];
      canvas.classList.remove("is-dragging");
      if (!gesture) return;
      if (gesture.type === "pinch") {
        // Lifting one finger of a pinch never drops a pin.
        gesture = pointerCount() ? { type: "done" } : null;
        interacting = false;
        changed();
        return;
      }
      if (gesture.type === "press" && !cancelled) {
        var p = invertScreen(xy);
        if (p && opts.onPick) opts.onPick(p, "pointer");
      }
      gesture = null;
      interacting = false;
      changed();
    }

    canvas.addEventListener("pointerup", function (event) { endPointer(event, false); });
    canvas.addEventListener("pointercancel", function (event) { endPointer(event, true); });
    canvas.addEventListener("lostpointercapture", function (event) {
      if (pointers[event.pointerId]) endPointer(event, true);
    });

    canvas.addEventListener("dblclick", function (event) {
      event.preventDefault();
      var xy = local(event);
      if (!onDisc(xy)) return;
      if (opts.onDoublePick) opts.onDoublePick();
      var p = invertScreen(xy);
      if (p) flyTo(p, view.zoom * 2, { duration: 320 });
    });

    // Wheel and trackpad: scroll to zoom, pinch on a trackpad arrives as a
    // wheel with ctrlKey. The page never scrolls or zooms from here.
    canvas.addEventListener("wheel", function (event) {
      event.preventDefault();
      var dy = event.deltaY;
      if (event.deltaMode === 1) dy *= 16;
      else if (event.deltaMode === 2) dy *= size.h;
      var factor = Math.exp(-dy * (event.ctrlKey ? 0.01 : 0.0018));
      zoomBy(clamp(factor, 0.5, 2), local(event));
    }, { passive: false });

    // Safari's trackpad pinch.
    ["gesturestart", "gesturechange", "gestureend"].forEach(function (type) {
      canvas.addEventListener(type, function (event) { event.preventDefault(); }, { passive: false });
    });

    // ---------- Keyboard ----------

    canvas.addEventListener("keydown", function (event) {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      var step = (event.shiftKey ? 24 : 8) / Math.pow(view.zoom, 0.85);
      var k = event.key;
      if (k === "ArrowLeft") rotateBy(-step, 0);
      else if (k === "ArrowRight") rotateBy(step, 0);
      else if (k === "ArrowUp") rotateBy(0, step);
      else if (k === "ArrowDown") rotateBy(0, -step);
      else if (k === "+" || k === "=" || k === "PageUp") zoomStep(1);
      else if (k === "-" || k === "_" || k === "PageDown") zoomStep(-1);
      else if (k === "Enter" || k === " ") {
        if (opts.onPick) opts.onPick(view.center.slice(), "key");
      } else return;
      event.preventDefault();
    });

    // ---------- Public ----------

    var ro = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(canvas);
    window.addEventListener("resize", resize);
    resize();
    readColors();

    var api = {
      canvas: canvas,
      drawStats: drawStats,
      getView: getView,
      setView: function (center, zoom) { stopAnimation("fly"); setView(center, zoom === undefined ? view.zoom : zoom); },
      flyTo: flyTo,
      zoomBy: zoomBy,
      zoomStep: zoomStep,
      rotateBy: rotateBy,
      isBusy: function () { return !!anims.fly || interacting; },
      setPin: function (p, options) {
        options = options || {};
        state.pin = p ? [normLon(p[0]), clamp(p[1], -90, 90)] : null;
        stopAnimation("drop");
        if (p && options.drop && !reduced()) {
          state.pinDrop = 0;
          animate("drop", 320, function (t) { state.pinDrop = easeOutBack(t); });
        } else state.pinDrop = 1;
        changed();
      },
      getPin: function () { return state.pin ? state.pin.slice() : null; },
      setTruth: function (p, options) {
        options = options || {};
        state.truth = p ? p.slice() : null;
        stopAnimation("pulse");
        state.pulse = 0;
        if (p && options.pulse && !reduced()) {
          animate("pulse", 2400, function (t) { state.pulse = t >= 1 ? 0 : (t * 2) % 1 || 0.0001; });
        }
        changed();
      },
      setArc: function (from, to, options) {
        options = options || {};
        stopAnimation("arc");
        state.arc = from && to ? [from.slice(), to.slice()] : null;
        state.arcT = 1;
        if (state.arc && options.animate && !reduced()) {
          state.arcT = 0;
          animate("arc", options.duration || 600, function (t) { state.arcT = easeInOut(t); });
        }
        changed();
      },
      setHint: function (hint) {
        state.hint = hint ? { center: hint.center.slice(), radiusDeg: hint.radiusDeg } : null;
        changed();
      },
      // Tint these countries (feature indexes in the border data).
      setHighlight: function (indexes) {
        state.highlight = (indexes || []).slice();
        changed();
      },
      /*
       * A view that frames these points and caps ({ center, radius } in
       * radians) as closely as it can, no closer than zoom `most`. inset
       * ({ top, right, bottom, left } in px) is screen taken by cards: the
       * view fits in the rest and is nudged so the points sit in its
       * middle.
       */
      fitView: function (points, caps, most, inset) {
        inset = inset || {};
        var top = inset.top || 0, right = inset.right || 0, bottom = inset.bottom || 0, left = inset.left || 0;
        var all = points.slice();
        (caps || []).forEach(function (c) { all.push(c.center); });
        var center = all.length === 1 ? all[0].slice() : d3.geoCentroid({ type: "MultiPoint", coordinates: all });
        var spread = 0;
        points.forEach(function (p) { spread = Math.max(spread, d3.geoDistance(center, p)); });
        (caps || []).forEach(function (c) { spread = Math.max(spread, d3.geoDistance(center, c.center) + c.radius); });
        var freeW = Math.max(80, size.w - left - right), freeH = Math.max(80, size.h - top - bottom);
        var room = Math.min(freeW, freeH) / 2 * 0.8;
        var zoom = spread >= Math.PI / 2 ? 1 : room / (baseRadius() * Math.max(Math.sin(spread), 1e-3));
        zoom = clamp(zoom, minZoom, most || 8);
        // Turn the globe so the middle of the points lands in the middle of
        // the free area rather than the middle of the canvas.
        var dx = (left - right) / 2, dy = (top - bottom) / 2;
        if (dx || dy) {
          var probe = d3.geoOrthographic().clipAngle(90).precision(0)
            .translate([size.w / 2, size.h / 2]).scale(baseRadius() * zoom).rotate([-center[0], -center[1]]);
          var moved = probe.invert([size.w / 2 - dx, size.h / 2 - dy]);
          var r = baseRadius() * zoom;
          if (moved && isFinite(moved[0]) && isFinite(moved[1]) && dx * dx + dy * dy < r * r * 0.8) center = moved;
        }
        return { center: center, zoom: zoom };
      },
      // The answer's name after Confirm: { at, name, centered } or null.
      setAnswer: function (answer) {
        state.answer = answer && answer.at && answer.name ? { at: answer.at.slice(), name: String(answer.name), centered: !!answer.centered } : null;
        changed();
      },
      // A shape to show with a result (BearingsCore.loadShape), or null.
      setShape: function (shape) {
        if (!shape) state.shape = null;
        else if (shape.type === "area") {
          if (!shape.fill) shape.fill = opts.fillPolygons(shape);
          state.shape = {
            geo: { type: "MultiPolygon", coordinates: shape.fill },
            outline: { type: "MultiLineString", coordinates: shape.outline }
          };
        } else state.shape = { geo: { type: "MultiLineString", coordinates: shape.lines } };
        changed();
      },
      // Reference points for a result: { points, line } or null.
      setGuides: function (g) {
        state.guides = g && g.points && g.points.length ? { points: g.points.map(function (p) { return p.slice(); }), line: !!g.line } : null;
        changed();
      },
      setMarks: function (marks) {
        state.marks = marks && marks.length ? marks : null;
        changed();
      },
      setLabels: function (labels) {
        state.labels = (labels || []).slice().sort(function (a, b) { return b.area - a.area; });
        changed();
      },
      setHidden: function (ids) {
        state.hidden = {};
        (ids || []).forEach(function (id) { state.hidden[id] = true; });
        changed();
      },
      setOptions: function (o) {
        if ("labels" in o) state.showLabels = !!o.labels;
        if ("grid" in o) state.showGrid = !!o.grid;
        if ("borders" in o) state.showBorders = !!o.borders;
        changed();
      },
      refreshColors: readColors,
      resize: resize,
      redraw: changed,
      // Where a geographic point is on screen, or null if out of sight.
      screenPoint: function (p) {
        updateProjection();
        if (!onFront(p)) return null;
        return projection(p);
      },
      geoAt: function (xy) {
        updateProjection();
        return invertScreen(xy);
      },
      destroy: function () {
        destroyed = true;
        if (raf) window.cancelAnimationFrame(raf);
        if (ro) ro.disconnect();
        Object.keys(layers.spare).forEach(function (k) {
          var c = layers.spare[k];
          if (c.parentNode) c.parentNode.removeChild(c);
        });
        window.removeEventListener("resize", resize);
      }
    };
    return api;
  }

  root.BearingsGlobe = { create: create };
})(typeof self !== "undefined" ? self : this);
