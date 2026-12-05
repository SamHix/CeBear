/*
 * Bearings core: the math, with no drawing. Runs in the browser and in Node
 * (tests and scripts).
 *
 *   Geometry   decode the borders (borders.js), great-circle distance,
 *              point-in-country, distance to the nearest border
 *   Scoring    the points curve (see bearings-config.js), hints, bands,
 *              and how distances are written
 *
 * Coordinates are [longitude, latitude] in degrees, as in GeoJSON.
 */
(function (root, factory) {
  var isNode = typeof module === "object" && module.exports;
  var config = isNode ? require("./bearings-config.js") : root.CB_BEARINGS_CONFIG;
  var api = factory(config);
  if (isNode) module.exports = api;
  else root.BearingsCore = api;
})(typeof self !== "undefined" ? self : this, function (C) {
  "use strict";

  var RAD = Math.PI / 180;
  var R = C.EARTH_KM;
  var KM_PER_MILE = 1.609344;

  // ==========================================================================
  // Distances
  // ==========================================================================

  /*
   * Great-circle distance in km by the haversine formula. On a sphere of the
   * mean Earth radius this is within 0.5% of the true ellipsoid distance,
   * far finer than the scoring needs.
   */
  function distanceKm(a, b) {
    var p1 = a[1] * RAD, p2 = b[1] * RAD;
    var dp = p2 - p1, dl = (b[0] - a[0]) * RAD;
    var h = Math.sin(dp / 2) * Math.sin(dp / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) * Math.sin(dl / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function toMiles(km) {
    return km / KM_PER_MILE;
  }

  // Unit vector for a point on the sphere.
  function vec(p) {
    var lon = p[0] * RAD, lat = p[1] * RAD;
    var c = Math.cos(lat);
    return [c * Math.cos(lon), c * Math.sin(lon), Math.sin(lat)];
  }

  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }

  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }

  // Angle between two unit vectors, in radians, stable for tiny angles.
  function angle(a, b) {
    return Math.atan2(Math.sqrt(Math.max(0, dot(cross(a, b), cross(a, b)))), dot(a, b));
  }

  /*
   * The nearest point to p on the great-circle segment a–b (all unit
   * vectors), and the angle to it in radians. If the nearest point of the
   * full circle lies between a and b, that's it; otherwise the nearer end.
   */
  function segmentNearest(p, a, b) {
    var n = cross(a, b);
    var len = Math.sqrt(dot(n, n));
    if (len > 1e-12) {
      n = [n[0] / len, n[1] / len, n[2] / len];
      var s = dot(p, n);
      var c = [p[0] - s * n[0], p[1] - s * n[1], p[2] - s * n[2]];
      var cl = Math.sqrt(dot(c, c));
      if (cl > 1e-12) {
        c = [c[0] / cl, c[1] / cl, c[2] / cl];
        if (dot(cross(a, c), n) >= 0 && dot(cross(c, b), n) >= 0) return { angle: Math.asin(Math.min(1, Math.abs(s))), point: c };
      }
    }
    var da = angle(p, a), db = angle(p, b);
    return da <= db ? { angle: da, point: a } : { angle: db, point: b };
  }

  function fromVec(v) {
    return [Math.atan2(v[1], v[0]) / RAD, Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD];
  }

  // The point d km from p, heading bearing degrees clockwise from north.
  function destination(p, d, bearing) {
    var lat = p[1] * RAD, lon = p[0] * RAD, t = bearing * RAD, a = d / R;
    var lat2 = Math.asin(Math.sin(lat) * Math.cos(a) + Math.cos(lat) * Math.sin(a) * Math.cos(t));
    var lon2 = lon + Math.atan2(Math.sin(t) * Math.sin(a) * Math.cos(lat), Math.cos(a) - Math.sin(lat) * Math.sin(lat2));
    var outLon = ((lon2 / RAD + 540) % 360) - 180;
    return [outLon, lat2 / RAD];
  }

  // ==========================================================================
  // Borders
  // ==========================================================================

  var ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  var DIGIT = {};
  for (var di = 0; di < ALPHABET.length; di++) DIGIT[ALPHABET[di]] = di;

  // One arc from its text form (see scripts/build-bearings.js) to points.
  function decodeArc(text, q) {
    var nums = [];
    var value = 0, scale = 1;
    for (var i = 0; i < text.length; i++) {
      var d = DIGIT[text[i]];
      if (d === undefined) throw new Error("Bad border data");
      value += (d & 31) * scale;
      if (d & 32) {
        scale *= 32;
      } else {
        nums.push(value % 2 ? -(value + 1) / 2 : value / 2);
        value = 0;
        scale = 1;
      }
    }
    var pts = [];
    var x = 0, y = 0;
    for (var j = 0; j + 1 < nums.length; j += 2) {
      x += nums[j];
      y += nums[j + 1];
      pts.push([x / q, y / q]);
    }
    return pts;
  }

  // Join arcs (an index, or ~index for reversed) into one closed ring.
  function ringFrom(refs, arcs) {
    var ring = [];
    refs.forEach(function (ref) {
      var pts = ref < 0 ? arcs[~ref].slice().reverse() : arcs[ref];
      for (var i = ring.length ? 1 : 0; i < pts.length; i++) ring.push(pts[i]);
    });
    return ring;
  }

  function bbox(rings) {
    var b = [Infinity, Infinity, -Infinity, -Infinity];
    rings.forEach(function (r) {
      r.forEach(function (p) {
        if (p[0] < b[0]) b[0] = p[0];
        if (p[1] < b[1]) b[1] = p[1];
        if (p[0] > b[2]) b[2] = p[0];
        if (p[1] > b[3]) b[3] = p[1];
      });
    });
    return b;
  }

  /*
   * Turn borders.js data into shapes ready for scoring and drawing.
   *   world.features[i]  { id, ne, type, area, label, cap, polys, refs,
   *                        edges, small }
   *     polys    fine rings: [[outer, hole...], ...], each with a bbox
   *     refs     the same polygons as arc references, for drawing at
   *              either level of detail
   *     edges    arc indexes that are a real coast or border of this
   *              country (not a seam between its own parts, such as the
   *              cut along the 180° meridian)
   *   world.arcs, world.arcsLo   fine and coarse points per arc
   *   world.borderArcs           arcs between two countries
   *   world.coastArcs            arcs with land on one side only
   *   world.zones                contested zones: { name, claimants, rings }
   */
  function loadBorders(data) {
    if (!data || !Array.isArray(data.arcs) || !Array.isArray(data.features)) throw new Error("Missing border data");
    var q = data.q;
    var arcs = data.arcs.map(function (t) { return decodeArc(t, q); });
    var arcsLo = data.arcsLo.map(function (t) { return decodeArc(t, q); });

    // Which countries use each arc, and how often.
    var users = arcs.map(function () { return []; });
    data.features.forEach(function (f, fi) {
      f.polys.forEach(function (poly) {
        poly.forEach(function (ring) {
          ring.forEach(function (ref) {
            users[ref < 0 ? ~ref : ref].push(fi);
          });
        });
      });
    });

    var borderArcs = [], coastArcs = [];
    var seam = new Uint8Array(arcs.length);
    users.forEach(function (u, i) {
      if (u.length >= 2 && u[0] === u[1]) seam[i] = 1;
      else if (u.length >= 2) borderArcs.push(i);
      else if (u.length === 1) coastArcs.push(i);
    });

    var features = data.features.map(function (f, fi) {
      var polys = f.polys.map(function (poly, pi) {
        var rings = poly.map(function (refs) { return ringFrom(refs, arcs); });
        return { rings: rings, bbox: bbox([rings[0]]), area: f.polyAreas[pi] };
      });
      var edges = [];
      f.polys.forEach(function (poly) {
        poly.forEach(function (ring) {
          ring.forEach(function (ref) {
            var i = ref < 0 ? ~ref : ref;
            if (!seam[i] && edges.indexOf(i) === -1) edges.push(i);
          });
        });
      });
      return {
        index: fi,
        id: f.id,
        ne: f.ne,
        type: f.type,
        area: f.area,
        small: f.area < C.SMALL.areaKm2,
        label: f.label,
        cap: { center: [f.cap[0], f.cap[1]], radius: f.cap[2] * RAD },
        polys: polys,
        refs: f.polys,
        edges: edges
      };
    });

    var byId = {};
    features.forEach(function (f) { byId[f.id] = f; });

    var zones = (data.zones || []).map(function (z) {
      var rings = z.rings.map(function (t) { return decodeArc(t, q); });
      return { name: z.name, claimants: z.claimants.slice(), rings: rings, bbox: bbox(rings) };
    });

    return {
      arcs: arcs,
      arcsLo: arcsLo,
      features: features,
      byId: byId,
      borderArcs: borderArcs,
      coastArcs: coastArcs,
      seams: seam,
      zones: zones,
      vectors: []
    };
  }

  // ==========================================================================
  // Inside a country
  // ==========================================================================

  /*
   * Ray casting in longitude/latitude. Natural Earth cuts every shape along
   * the 180° meridian, so no ring wraps around and a flat test is exact for
   * the shapes as drawn (Fiji, Russia, and Alaska are several pieces each).
   */
  function inRing(p, ring) {
    var x = p[0], y = p[1], inside = false;
    for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }

  function inBox(p, b) {
    return p[0] >= b[0] && p[0] <= b[2] && p[1] >= b[1] && p[1] <= b[3];
  }

  function inPolygon(p, poly) {
    if (!inBox(p, poly.bbox) || !inRing(p, poly.rings[0])) return false;
    for (var h = 1; h < poly.rings.length; h++) if (inRing(p, poly.rings[h])) return false;
    return true;
  }

  function inFeature(p, f) {
    for (var i = 0; i < f.polys.length; i++) if (inPolygon(p, f.polys[i])) return true;
    return false;
  }

  // The country (feature) a point is in, or null for open sea.
  function featureAt(world, p) {
    for (var i = 0; i < world.features.length; i++) if (inFeature(p, world.features[i])) return world.features[i];
    return null;
  }

  // Contested zones the point is in.
  function zonesAt(world, p) {
    return world.zones.filter(function (z) {
      return inBox(p, z.bbox) && z.rings.some(function (r) { return inRing(p, r); });
    });
  }

  /*
   * An arc's points for measuring distance, as unit vectors. Borders are
   * straight lines in longitude and latitude (the 49th parallel, say), but
   * distance is measured along great circles, so long segments get extra
   * points every EDGE_STEP degrees to keep the two the same.
   */
  var EDGE_STEP = 0.25;

  function arcVectors(world, i) {
    if (!world.vectors[i]) {
      var pts = world.arcs[i], out = [pts[0]];
      for (var k = 1; k < pts.length; k++) {
        var a = pts[k - 1], b = pts[k];
        var n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / EDGE_STEP);
        for (var j = 1; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
        out.push(b);
      }
      world.vectors[i] = { raw: out, vecs: out.map(vec) };
    }
    return world.vectors[i];
  }

  // The nearest point of a country's coast or border to p: { km, point }.
  function nearestEdge(world, f, p) {
    var v = vec(p);
    var best = Infinity, at = null;
    f.edges.forEach(function (ai) {
      var arc = arcVectors(world, ai);
      var pts = arc.vecs, raw = arc.raw;
      for (var k = 0; k + 1 < pts.length; k++) {
        // The bottom edge of Antarctica runs along the pole: not a coast.
        if (raw[k][1] <= -89.99 && raw[k + 1][1] <= -89.99) continue;
        var near = segmentNearest(v, pts[k], pts[k + 1]);
        if (near.angle < best) {
          best = near.angle;
          at = near.point;
        }
      }
    });
    return { km: best * R, point: at ? fromVec(at) : null };
  }

  // Shortest distance (km) from a point to a country's coast or border.
  function edgeDistanceKm(world, f, p) {
    return nearestEdge(world, f, p).km;
  }

  /*
   * How far a pin is from a country, for scoring. reachKm is the fair
   * zone around small countries (SMALL.reachKm unless given).
   *   { km, inside, how, nearest }  how: "inside", "zone", "near" (at
   *   sea within a small country's fair zone), or "outside"; nearest is the
   *   closest point of the country's edge, when outside or near
   */
  function countryDistance(world, ids, p, reachKm) {
    var reach = typeof reachKm === "number" ? reachKm : C.SMALL.reachKm;
    var fs = ids.map(function (id) { return world.byId[id]; }).filter(Boolean);
    if (!fs.length) throw new Error("Unknown country " + ids.join("/"));
    for (var i = 0; i < fs.length; i++) if (inFeature(p, fs[i])) return { km: 0, inside: true, how: "inside" };
    var claimed = zonesAt(world, p).some(function (z) {
      return z.claimants.some(function (c) { return ids.indexOf(c) !== -1; });
    });
    if (claimed) return { km: 0, inside: true, how: "zone" };
    var best = Infinity, nearest = null, small = false;
    fs.forEach(function (f) {
      var e = nearestEdge(world, f, p);
      if (e.km < best) {
        best = e.km;
        nearest = e.point;
      }
      if (f.small) small = true;
    });
    // The fair zone is open sea only: a pin on a neighbor's land never
    // counts as inside a small country.
    if (small && best <= reach && !featureAt(world, p)) return { km: 0, inside: true, how: "near", nearest: nearest };
    return { km: best, inside: false, how: "outside", nearest: nearest };
  }

  // ==========================================================================
  // Areas and lines (seas, islands, ranges, rivers)
  // ==========================================================================

  /*
   * A shape from geo.js, decoded for scoring:
   *   area  { type: "area", polys: [{ rings, bbox }], edges }
   *   line  { type: "line", lines, edges }
   * edges are the outlines (or the lines) as points every EDGE_STEP
   * degrees, with their unit vectors, for measuring distance. Rings and
   * lines are encoded like the border arcs.
   */
  function loadShape(raw, q) {
    var edgeOf = function (pts) {
      var out = [pts[0]];
      for (var k = 1; k < pts.length; k++) {
        var a = pts[k - 1], b = pts[k];
        var n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / EDGE_STEP);
        for (var j = 1; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
        out.push(b);
      }
      return { raw: out, vecs: out.map(vec) };
    };
    if (raw.area) {
      var polys = raw.area.map(function (poly) {
        var rings = poly.map(function (t) { return decodeArc(t, q); });
        return { rings: rings, bbox: bbox([rings[0]]) };
      });
      // The real outline (without Natural Earth's cuts along the date line
      // and the poles), when given; otherwise every ring.
      var outline = raw.edge ? raw.edge.map(function (t) { return decodeArc(t, q); }) : [];
      if (!raw.edge) polys.forEach(function (p) { p.rings.forEach(function (r) { outline.push(r); }); });
      // A point every degree, so the drawn outline follows the flat shape
      // (a long edge along a parallel would otherwise be drawn as a great
      // circle, bowing toward the pole).
      outline = outline.map(function (r) { return densify(r, 1); });
      return { type: "area", polys: polys, outline: outline, edges: outline.map(edgeOf) };
    }
    var lines = raw.line.map(function (t) { return densify(decodeArc(t, q), 1); });
    return { type: "line", lines: lines, outline: lines, edges: lines.map(edgeOf) };
  }

  /*
   * An area's polygons made safe to fill on a sphere (d3 reads a ring's
   * direction to tell inside from outside, which goes wrong for shapes cut
   * along the date line or closed along a pole): each polygon is clipped
   * into strips STRIP degrees wide, long edges get a point every degree
   * so they follow the flat shape, and outer rings run clockwise (holes
   * the other way), as d3 expects. Returns a list of polygons (lists of
   * rings) of [lon, lat].
   */
  var STRIP = 60;

  function fillPolygons(shape) {
    var out = [];
    shape.polys.forEach(function (poly) {
      var b = poly.bbox;
      for (var x0 = -180; x0 < 180; x0 += STRIP) {
        var x1 = x0 + STRIP;
        if (b[2] < x0 || b[0] > x1) continue;
        var rings = [];
        poly.rings.forEach(function (ring, ri) {
          var c = densify(clipStrip(ring, x0, x1), 1);
          if (c.length < 4) return;
          var a = signedArea(c);
          if (Math.abs(a) < 1e-9) return;
          // Outer rings clockwise (negative with latitude up), holes not.
          if ((ri === 0) === (a > 0)) c.reverse();
          rings.push(c);
        });
        if (rings.length && poly.rings.length && rings[0]) out.push(rings);
      }
    });
    return out;
  }

  // Sutherland-Hodgman clip of a closed ring to x0 <= lon <= x1.
  function clipStrip(ring, x0, x1) {
    var clip = function (pts, keep, cross) {
      var res = [];
      for (var i = 0; i < pts.length; i++) {
        var a = pts[i], b = pts[(i + 1) % pts.length];
        var ia = keep(a), ib = keep(b);
        if (ia) res.push(a);
        if (ia !== ib) res.push(cross(a, b));
      }
      return res;
    };
    var at = function (x) {
      return function (a, b) { return [x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])]; };
    };
    var pts = ring.slice(0, -1);
    pts = clip(pts, function (p) { return p[0] >= x0; }, at(x0));
    if (pts.length) pts = clip(pts, function (p) { return p[0] <= x1; }, at(x1));
    if (pts.length) pts.push(pts[0].slice());
    return pts;
  }

  function densify(ring, step) {
    if (!ring.length) return ring;
    var out = [ring[0]];
    for (var k = 1; k < ring.length; k++) {
      var a = ring[k - 1], b = ring[k];
      var n = Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / step);
      for (var j = 1; j < n; j++) out.push([a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n]);
      out.push(b);
    }
    return out;
  }

  // Shoelace area in degrees², positive counter-clockwise (latitude up).
  function signedArea(ring) {
    var s = 0;
    for (var i = 1; i < ring.length; i++) s += ring[i - 1][0] * ring[i][1] - ring[i][0] * ring[i - 1][1];
    return s / 2;
  }

  function inShape(p, shape) {
    if (shape.type !== "area") return false;
    for (var i = 0; i < shape.polys.length; i++) if (inPolygon(p, shape.polys[i])) return true;
    return false;
  }

  /*
   * How far a pin is from an area or a line: { km, inside, nearest }.
   * Inside an area is 0 km. nearest is the closest point of the outline
   * or line (null inside).
   */
  function shapeDistance(shape, p) {
    if (inShape(p, shape)) return { km: 0, inside: true, nearest: null };
    var v = vec(p);
    var best = Infinity, at = null;
    shape.edges.forEach(function (e) {
      var pts = e.vecs;
      if (pts.length === 1) {
        var d1 = angle(v, pts[0]);
        if (d1 < best) { best = d1; at = pts[0]; }
      }
      for (var k = 0; k + 1 < pts.length; k++) {
        var near = segmentNearest(v, pts[k], pts[k + 1]);
        if (near.angle < best) {
          best = near.angle;
          at = near.point;
        }
      }
    });
    return { km: best * R, inside: false, nearest: at ? fromVec(at) : null };
  }

  // ==========================================================================
  // Scoring
  // ==========================================================================

  /*
   * Points for a distance, before any hint. The curve and its constants are
   * documented in bearings-config.js:
   *   points(d) = MAX × (e^(−d/K) − e^(−D/K)) / (1 − e^(−D/K))
   */
  function curve(km) {
    return curveWith(km, C.MAX, C.K);
  }

  // The same curve for any maximum and falloff (each mode has its own).
  function curveWith(km, max, k) {
    if (typeof km !== "number" || isNaN(km)) return 0;
    if (km <= 0) return max;
    if (km >= C.HALF_KM) return 0;
    var floor = Math.exp(-C.HALF_KM / k);
    var v = (Math.exp(-km / k) - floor) / (1 - floor);
    return Math.max(0, Math.min(max, Math.round(max * v)));
  }

  // Points for a round: the curve, less the hint's cost, never below 0.
  function roundPoints(km, hinted) {
    return Math.max(0, curve(km) - (hinted ? C.HINT.cost : 0));
  }

  /*
   * The hint circle's angular radius θ. A cap of radius θ covers
   * (1 − cos θ) of the half of the globe you can see, so for HINT.share of
   * it, θ = arccos(1 − share).
   */
  function hintRadiusDeg() {
    return Math.acos(1 - C.HINT.share) / RAD;
  }

  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /*
   * The hint for a place: a circle around it, shifted off center by a
   * share of its radius (HINT.offset) in a direction fixed by seedKey, so
   * the same round always shows the same circle.
   *   { center, radiusDeg, radiusKm }
   */
  function hintCircle(at, seedKey) {
    var rand = mulberry32(hash("bearings-hint:" + seedKey));
    var radiusDeg = hintRadiusDeg();
    var radiusKm = radiusDeg * RAD * R;
    var share = C.HINT.offset[0] + rand() * (C.HINT.offset[1] - C.HINT.offset[0]);
    var bearing = rand() * 360;
    return { center: destination(at, share * radiusKm, bearing), radiusDeg: radiusDeg, radiusKm: radiusKm };
  }

  // Which distance band (index into config BANDS) a result falls in.
  function band(km, inside) {
    if (inside) return 0;
    for (var i = 0; i < C.BANDS.length; i++) if (km <= C.BANDS[i].upToKm) return i;
    return C.BANDS.length - 1;
  }

  function withCommas(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  }

  /*
   * A distance in words, in "mi" or "km": "412 miles", "1 kilometer",
   * "less than 1 mile". short: true gives "412 mi".
   */
  function formatDistance(km, units, short) {
    var mi = units === "mi";
    var v = mi ? toMiles(km) : km;
    var unit = mi ? "mi" : "km";
    if (v < 1) return short ? "<1 " + unit : "less than 1 " + (mi ? "mile" : "kilometer");
    var n = Math.round(v);
    if (short) return withCommas(n) + " " + unit;
    return withCommas(n) + " " + (mi ? (n === 1 ? "mile" : "miles") : (n === 1 ? "kilometer" : "kilometers"));
  }


  // ==========================================================================
  // Places
  // ==========================================================================

  var TYPES = ["country", "city", "landmark"];
  var TYPE_NAMES = { country: "Country", city: "City", landmark: "Landmark" };

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function text(v) {
    return typeof v === "string" && v.trim() !== "";
  }

  /*
   * Checks one entry of places.js. Returns a list of problems (empty when
   * it's fine). world, when given, also checks that country ids exist.
   */
  function placeProblems(p, world) {
    var out = [];
    if (!p || typeof p !== "object") return ["not an object"];
    if (!text(p.id) || !/^[a-z0-9-]+$/.test(p.id)) out.push("id must be lowercase letters, digits, and hyphens");
    if (!text(p.name)) out.push("missing name");
    if (TYPES.indexOf(p.type) === -1) out.push("type must be country, city, or landmark");
    if (!num(p.lat) || p.lat < -90 || p.lat > 90) out.push("lat must be a number from -90 to 90");
    if (!num(p.lon) || p.lon < -180 || p.lon > 180) out.push("lon must be a number from -180 to 180");
    if (!text(p.country) || !/^[A-Z0-9]{3}$/.test(p.country)) out.push("country must be a three-character id");
    else if (world && !world.byId[p.country]) out.push("country " + p.country + " isn't in the border data");
    if ([1, 2, 3].indexOf(p.difficulty) === -1) out.push("difficulty must be 1, 2, or 3");
    if (!text(p.fact)) out.push("missing fact");
    if (p.alt !== undefined && (!Array.isArray(p.alt) || !p.alt.every(text))) out.push("alt must be a list of names");
    if (p.clue !== undefined && !text(p.clue)) out.push("clue must be text");
    if (p.sea !== undefined && (p.sea !== true || p.type !== "landmark")) out.push("sea can only be true, on a landmark out at sea");
    if (p.type === "city" && (!num(p.pop) || p.pop <= 0)) out.push("cities need a population (pop)");
    if (p.features !== undefined) {
      if (!Array.isArray(p.features) || !p.features.length || !p.features.every(function (f) { return text(f); })) out.push("features must be a list of country ids");
      else if (world) p.features.forEach(function (f) { if (!world.byId[f]) out.push("feature " + f + " isn't in the border data"); });
    }
    return out;
  }

  /*
   * Problems with one entry of places.js's capitals list (empty if none).
   * An entry is either { city } (the capital is that entry of the cities
   * list, used as it is) or a place of its own, written like a city:
   * { id, name, lat, lon, country, pop, difficulty, fact }, with same: the
   * id of a city entry at the same place under another name, if any.
   * places is what loadPlaces has read so far.
   */
  function capitalProblems(raw, places, world) {
    if (!raw || typeof raw !== "object") return ["not an object"];
    if (raw.city !== undefined) {
      if (Object.keys(raw).length !== 1) return ["an entry with city has nothing else"];
      var c = places.byId[raw.city];
      return c && c.type === "city" ? [] : ["city " + raw.city + " isn't in the cities list"];
    }
    var copy = {};
    Object.keys(raw).forEach(function (k) { if (k !== "same") copy[k] = raw[k]; });
    copy.type = "city";
    var out = placeProblems(copy, world);
    if (raw.same !== undefined && !(places.byId[raw.same] && places.byId[raw.same].type === "city")) {
      out.push("same must be the id of a city entry");
    }
    return out;
  }

  /*
   * Reads places.js ({ countries, cities, landmarks, capitals }). Entries with
   * problems, or a repeated id, are left out (the validator reports them).
   *   { all, byId, byType: { country, city, landmark }, countryName(id),
   *     capitals, capitalById }
   */
  function loadPlaces(data, world) {
    var places = { all: [], byId: {}, byType: { country: [], city: [], landmark: [] }, names: {} };
    data = data && typeof data === "object" ? data : {};
    [["countries", "country"], ["cities", "city"], ["landmarks", "landmark"]].forEach(function (group) {
      (Array.isArray(data[group[0]]) ? data[group[0]] : []).forEach(function (raw) {
        if (!raw || raw.type !== group[1] || placeProblems(raw, world).length || places.byId[raw.id]) return;
        var p = {
          id: raw.id,
          name: raw.name,
          type: raw.type,
          at: [raw.lon, raw.lat],
          country: raw.country,
          features: raw.type === "country" ? (raw.features || [raw.country]).slice() : null,
          difficulty: raw.difficulty,
          fact: raw.fact,
          clue: raw.clue || "",
          alt: raw.alt || [],
          pop: raw.pop || null
        };
        places.all.push(p);
        places.byId[p.id] = p;
        places.byType[p.type].push(p);
        if (p.type === "country") places.names[p.country] = p.name;
      });
    });
    // National capitals, for the Capital mode. They're kept apart from
    // all and byType, so the original daily five never changes.
    places.capitals = [];
    places.capitalById = {};
    (Array.isArray(data.capitals) ? data.capitals : []).forEach(function (raw) {
      if (capitalProblems(raw, places, world).length) return;
      var from = raw.city ? places.byId[raw.city] : null;
      var c = from ? {
        id: from.id, name: from.name, at: from.at.slice(), country: from.country, difficulty: from.difficulty,
        fact: from.fact, pop: from.pop, city: from.id
      } : {
        id: raw.id, name: raw.name, at: [raw.lon, raw.lat], country: raw.country, difficulty: raw.difficulty,
        fact: raw.fact, pop: raw.pop, city: raw.same || null
      };
      if (places.capitalById[c.id]) return;
      c.type = "capital";
      places.capitals.push(c);
      places.capitalById[c.id] = c;
    });
    places.countryName = function (id) {
      if (places.names[id]) return places.names[id];
      var f = world && world.byId[id];
      return f ? f.ne : id;
    };
    return places;
  }

  /*
   * A country's name as it reads after "in": "the United States", "the
   * Netherlands", but "France".
   */
  var THE = ["Netherlands", "Philippines", "Bahamas", "Gambia", "Maldives", "Seychelles", "Comoros", "Isle of Man"];
  function inName(name) {
    if (THE.indexOf(name) !== -1 || /^(United|Republic|Democratic|Central African|Dominican|Czech Republic)\b/.test(name) || /\b(Islands|Emirates)$/.test(name)) return "the " + name;
    return name;
  }

  // ==========================================================================
  // Guesses
  // ==========================================================================

  /*
   * Scores a pin for a place.
   *   { km, inside, how, target, points, band, hinted }
   * km is to the place's point, or to the nearest border for a country (0
   * inside it). target is the point the reveal's arc ends at, or null when
   * the pin is inside the country.
   */
  function scoreGuess(world, place, pin, hinted) {
    var r;
    if (place.type === "country") {
      var d = countryDistance(world, place.features, pin);
      r = { km: d.km, inside: d.inside, how: d.how, target: d.inside ? null : d.nearest };
    } else {
      r = { km: distanceKm(pin, place.at), inside: false, how: "point", target: place.at.slice() };
    }
    r.hinted = !!hinted;
    r.points = r.inside ? Math.max(0, C.MAX - (hinted ? C.HINT.cost : 0)) : roundPoints(r.km, hinted);
    r.band = band(r.km, r.inside);
    return r;
  }

  // An Endless run's strike: farther off than ENDLESS.strikeKm.
  function isStrike(result) {
    return !result.inside && result.km > C.ENDLESS.strikeKm;
  }

  // ==========================================================================
  // The daily five
  // ==========================================================================

  /*
   * How many of each type a day has, in the order country, city, landmark.
   * The pattern repeats every three days, so each type gets five rounds
   * every three days and every day has at least one of each.
   */
  var DAY_MIX = [[2, 2, 1], [2, 1, 2], [1, 2, 2]];
  var MAX_HARD = 2;

  function mod(a, n) {
    return ((a % n) + n) % n;
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  // How many places of kind index t the days before `day` use, for a mix
  // of daily counts that repeats every mix.length days.
  function usedBefore(day, t, mix) {
    var len = mix.length;
    var perCycle = 0;
    mix.forEach(function (m) { perCycle += m[t]; });
    var n = Math.floor(day / len) * perCycle;
    for (var d = 0; d < mod(day, len); d++) n += mix[d][t];
    return n;
  }

  /*
   * A shuffled order in which easy, medium, and hard places are spread
   * evenly, so a day rarely gets several hard ones of a type at once.
   * Each difficulty's places are shuffled, then dealt into evenly spaced
   * slots with a little jitter.
   */
  function spreadByDifficulty(list, rand) {
    var groups = { 1: [], 2: [], 3: [] };
    list.slice().sort(function (a, b) { return a.id < b.id ? -1 : 1; }).forEach(function (p) { groups[p.difficulty].push(p.id); });
    var keyed = [];
    [1, 2, 3].forEach(function (d) {
      var ids = shuffle(groups[d], rand);
      ids.forEach(function (id, k) {
        keyed.push({ id: id, key: (k + 0.25 + rand() * 0.5) / ids.length });
      });
    });
    keyed.sort(function (a, b) { return a.key - b.key; });
    return keyed.map(function (e) { return e.id; });
  }

  /*
   * One pass of a type's sequence: its places in a shuffled order seeded
   * by the pass number. Places from the last third of the previous pass
   * are moved out of the first third of this one, so a place never comes
   * back soon after its turn.
   */
  function passOrder(cache, list, type, pass, seed) {
    var key = type + ":" + pass;
    if (cache[key]) return cache[key];
    var n = list.length;
    var order = spreadByDifficulty(list, mulberry32(hash(seed + type + ":" + pass)));
    if (pass > 0 && n >= 3) {
      var prev = passOrder(cache, list, type, pass - 1, seed);
      var m = Math.floor(n / 3);
      var tail = {};
      prev.slice(n - m).forEach(function (id) { tail[id] = true; });
      var j = n - 1;
      for (var i = 0; i < m; i++) {
        if (!tail[order[i]]) continue;
        while (j >= m && tail[order[j]]) j--;
        if (j < m) break;
        var t = order[i];
        order[i] = order[j];
        order[j] = t;
        j--;
      }
    }
    cache[key] = order;
    return order;
  }

  // The place at position pos of a type's endless sequence of passes.
  function sequenceAt(cache, list, type, pos, seed) {
    var n = list.length;
    return passOrder(cache, list, type, Math.floor(pos / n), seed)[mod(pos, n)];
  }

  /*
   * The daily picks are worked out day by day from day 0, so that a place
   * skipped because it doesn't fit (its country is already in that day,
   * or the day has its two hard places) waits for the next day instead of
   * being lost or repeated. The days worked out are kept on the pool, per
   * plan, so later calls only add the days since.
   *
   * pool: { byId, byType: { kind: [places] } }, places with id, country,
   *       and difficulty
   * plan: { key, kinds, mix, seed }  mix lists each day's count per kind
   *       and repeats; seed starts every random seed (it keeps each
   *       mode's days its own)
   */
  function simulate(pool, plan, upTo) {
    var all = pool._daily || (pool._daily = {});
    var sim = all[plan.key];
    var from = Math.min(0, upTo);
    if (!sim || sim.from !== from) {
      sim = all[plan.key] = { from: from, days: [], cache: {}, state: plan.kinds.map(function (type, t) {
        return { pos: usedBefore(from, t, plan.mix), waiting: [], used: {} };
      }) };
    }
    while (sim.from + sim.days.length <= upTo) {
      var day = sim.from + sim.days.length;
      var mix = plan.mix[mod(day, plan.mix.length)];
      var picks = [];
      var countries = {};
      var hard = 0;
      // A day takes one place per country and at most MAX_HARD hard ones.
      var fits = function (p) {
        return !countries[p.country] && picks.indexOf(p.id) === -1 && (p.difficulty < 3 || hard < MAX_HARD);
      };
      plan.kinds.forEach(function (type, t) {
        var list = pool.byType[type] || [];
        var st = sim.state[t];
        if (!list.length) return;
        for (var k = 0; k < mix[t]; k++) {
          var chosen = null;
          // Places that waited go first, if they fit today.
          for (var w = 0; w < st.waiting.length && !chosen; w++) {
            var wp = pool.byId[st.waiting[w]];
            if (fits(wp)) {
              chosen = wp;
              st.waiting.splice(w, 1);
            }
          }
          var guard = 0;
          while (!chosen && guard++ < list.length * 2) {
            var id = sequenceAt(sim.cache, list, type, st.pos++, plan.seed);
            // Already waiting, or shown lately after waiting: this turn is
            // skipped.
            if (st.waiting.indexOf(id) !== -1 || picks.indexOf(id) !== -1) continue;
            if (st.used[id] !== undefined && st.pos - st.used[id] < list.length / 3) continue;
            var p = pool.byId[id];
            if (fits(p)) chosen = p;
            else st.waiting.push(id);
          }
          if (!chosen) chosen = pool.byId[st.waiting.shift() || sequenceAt(sim.cache, list, type, st.pos++, plan.seed)];
          st.used[chosen.id] = st.pos;
          picks.push(chosen.id);
          countries[chosen.country] = true;
          if (chosen.difficulty === 3) hard++;
        }
      });
      sim.days.push(picks);
    }
    return sim.days[upTo - sim.from];
  }

  /*
   * The place ids for a day number and plan: the same for everyone on the
   * same local date. Two places from one country never share a day, a day
   * has at most two hard places, nothing repeats until every place of its
   * kind has had a turn, and the rounds run from easiest to hardest.
   * orderSeed seeds the order of places of equal difficulty.
   */
  function dailyPicks(pool, plan, day, orderSeed) {
    if (typeof day !== "number" || !isFinite(day)) throw new Error("dailyPicks needs a day number");
    var picks = simulate(pool, plan, Math.floor(day)).slice();
    // Easiest first; ties keep a fixed, shuffled order for the day.
    var order = shuffle(picks, mulberry32(hash(orderSeed + day)));
    return order.slice().sort(function (a, b) {
      var d = pool.byId[a].difficulty - pool.byId[b].difficulty;
      return d || order.indexOf(a) - order.indexOf(b);
    });
  }

  // The original daily five (countries, cities, and landmarks), which the
  // Variety mode still uses.
  var CLASSIC_PLAN = { key: "classic", kinds: TYPES, mix: DAY_MIX, seed: "bearings:" };

  function dailyIds(places, day) {
    if (typeof day !== "number" || !isFinite(day)) throw new Error("dailyIds needs a day number");
    return dailyPicks(places, CLASSIC_PLAN, day, "bearings:order:");
  }

  // ==========================================================================
  // Unlimited
  // ==========================================================================

  var KINDS = { all: TYPES, countries: ["country"], cities: ["city"], landmarks: ["landmark"] };

  function poolFor(places, kinds) {
    var types = KINDS[kinds] || TYPES;
    return places.all.filter(function (p) { return types.indexOf(p.type) !== -1; });
  }

  /*
   * Deals the next Unlimited place. seen lists ids already dealt; nothing
   * repeats until every place of the chosen kinds has been seen, and then
   * those kinds start over. Avoids the previous place's country when it
   * can.
   *   { id, seen }
   */
  function dealUnlimited(places, seen, kinds, previous, rand) {
    var pool = poolFor(places, kinds);
    var seenSet = {};
    (seen || []).forEach(function (id) { seenSet[id] = true; });
    var fresh = pool.filter(function (p) { return !seenSet[p.id]; });
    var nextSeen = (seen || []).slice();
    if (!fresh.length) {
      var inPool = {};
      pool.forEach(function (p) { inPool[p.id] = true; });
      nextSeen = nextSeen.filter(function (id) { return !inPool[id]; });
      fresh = pool.filter(function (p) { return p.id !== previous; });
      if (!fresh.length) fresh = pool;
    }
    var prev = previous && places.byId[previous];
    var away = prev ? fresh.filter(function (p) { return p.country !== prev.country; }) : fresh;
    var from = away.length ? away : fresh;
    var pick = from[Math.floor(rand() * from.length)];
    nextSeen.push(pick.id);
    return { id: pick.id, seen: nextSeen };
  }

  // How many places of the chosen kinds haven't been dealt yet.
  function unseenCount(places, seen, kinds) {
    var seenSet = {};
    (seen || []).forEach(function (id) { seenSet[id] = true; });
    return poolFor(places, kinds).filter(function (p) { return !seenSet[p.id]; }).length;
  }

  // ==========================================================================
  // Saved games
  // ==========================================================================

  function cleanPoint(p) {
    if (!Array.isArray(p) || p.length !== 2 || !num(p[0]) || !num(p[1])) return null;
    if (p[0] < -180 || p[0] > 180 || p[1] < -90 || p[1] > 90) return null;
    return [p[0], p[1]];
  }

  /*
   * Checks a saved run and returns a clean copy, or null if it can't be
   * used. A run:
   *   { ids, guesses: [{ pin, hint }], acked, pending: { pin, hint } }
   * acked counts the results the player has moved on from. Daily runs
   * also carry day; Unlimited runs carry length (0 for Endless), kinds,
   * and seed.
   */
  function cleanRun(raw, places) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.ids) || !Array.isArray(raw.guesses)) return null;
    if (!raw.ids.every(function (id) { return typeof id === "string" && places.byId[id]; })) return null;
    if (raw.guesses.length > raw.ids.length) return null;
    var guesses = [];
    for (var i = 0; i < raw.guesses.length; i++) {
      var g = raw.guesses[i];
      var pin = g && cleanPoint(g.pin);
      if (!pin) return null;
      guesses.push({ pin: pin, hint: g.hint === true });
    }
    var acked = Math.floor(raw.acked);
    if (!num(raw.acked) || acked < 0 || acked > guesses.length) acked = guesses.length;
    var pending = raw.pending && typeof raw.pending === "object" ? raw.pending : {};
    var run = {
      ids: raw.ids.slice(),
      guesses: guesses,
      acked: acked,
      pending: { pin: cleanPoint(pending.pin), hint: pending.hint === true }
    };
    if (num(raw.day)) run.day = raw.day;
    if (raw.length !== undefined) {
      if (C.RUN_LENGTHS.indexOf(raw.length) === -1 || !KINDS[raw.kinds]) return null;
      run.length = raw.length;
      run.kinds = raw.kinds;
      run.seed = num(raw.seed) ? raw.seed : 0;
    }
    return run;
  }

  // ==========================================================================
  // Results
  // ==========================================================================

  // Distribution bucket for a daily total (config DIST_LIMITS).
  function bucket(total) {
    var b = 0;
    C.DIST_LIMITS.forEach(function (limit) { if (total >= limit) b++; });
    return b;
  }

  function verdictTitle(total, max) {
    var share = max ? total / max : 0;
    if (share >= 0.9) return "Right on the map";
    if (share >= 0.7) return "Well traveled";
    if (share >= 0.5) return "Good sense of direction";
    if (share >= 0.3) return "Still finding your bearings";
    return "Lost at sea";
  }

  // One emoji per round, by distance band, for sharing.
  function shareRow(results) {
    return results.map(function (r) { return C.BANDS[r.band].emoji; }).join("");
  }

  // ==========================================================================
  // Flags (flags.js)
  // ==========================================================================

  var FLAG_LAYERS = { h: 2, v: 2, rect: 6, poly: 3, circle: 5, semi: 6, star: 5, band: 7 };

  function fmt(n) {
    return String(Math.round(n * 10000) / 10000);
  }

  function pointsAttr(pts) {
    return pts.map(function (p) { return fmt(p[0]) + "," + fmt(p[1]); }).join(" ");
  }

  function starPoints(cx, cy, r, turn) {
    var inner = r * 0.381966; // a regular five-pointed star
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = ((turn || 0) + i * 36) * Math.PI / 180;
      var d = i % 2 ? inner : r;
      pts.push([cx + d * Math.sin(a), cy - d * Math.cos(a)]);
    }
    return pts;
  }

  function stripes(colors, weights, total) {
    var w = weights || colors.map(function () { return 1; });
    var sum = w.reduce(function (a, b) { return a + b; }, 0);
    var at = 0;
    return colors.map(function (c, i) {
      var from = at / sum * total;
      at += w[i];
      return { from: from, color: c };
    });
  }

  /*
   * The shapes of a flag from flags.js, as SVG elements: { width, height,
   * nodes: [{ tag, attrs }] } in the flag's own units, bottom first. Each
   * stripe runs to the far edge, under the next one, so no seam shows
   * between stripes. Returns null for a spec it can't read.
   */
  function flagShapes(spec) {
    if (!spec || !Array.isArray(spec.size) || !Array.isArray(spec.draw)) return null;
    var W = spec.size[0], H = spec.size[1];
    var nodes = [];
    function rect(x, y, w, h, fill) {
      nodes.push({ tag: "rect", attrs: { x: fmt(x), y: fmt(y), width: fmt(w), height: fmt(h), fill: fill } });
    }
    function poly(pts, fill) {
      nodes.push({ tag: "polygon", attrs: { points: pointsAttr(pts), fill: fill } });
    }
    for (var i = 0; i < spec.draw.length; i++) {
      var l = spec.draw[i];
      if (!Array.isArray(l) || !FLAG_LAYERS[l[0]] || l.length < FLAG_LAYERS[l[0]]) return null;
      if (l[0] === "h") stripes(l[1], l[2], H).forEach(function (s) { rect(0, s.from, W, H - s.from, s.color); });
      else if (l[0] === "v") stripes(l[1], l[2], W).forEach(function (s) { rect(s.from, 0, W - s.from, H, s.color); });
      else if (l[0] === "rect") rect(l[1], l[2], l[3], l[4], l[5]);
      else if (l[0] === "poly") poly(l[1], l[2]);
      else if (l[0] === "circle") nodes.push({ tag: "circle", attrs: { cx: fmt(l[1]), cy: fmt(l[2]), r: fmt(l[3]), fill: l[4] } });
      else if (l[0] === "semi") {
        // Half a disc: "top" or "bottom".
        var sweep = l[5] === "top" ? 1 : 0;
        nodes.push({ tag: "path", attrs: {
          d: "M" + fmt(l[1] - l[3]) + "," + fmt(l[2]) + " A" + fmt(l[3]) + "," + fmt(l[3]) + " 0 0," + sweep + " " + fmt(l[1] + l[3]) + "," + fmt(l[2]) + " Z",
          fill: l[4] } });
      } else if (l[0] === "star") poly(starPoints(l[1], l[2], l[3], l[5]), l[4]);
      else if (l[0] === "band") {
        // Runs past both ends so it reaches the flag's corners.
        var dx = l[3] - l[1], dy = l[4] - l[2], len = Math.sqrt(dx * dx + dy * dy);
        var ux = dx / len, uy = dy / len, nx = -uy * l[5] / 2, ny = ux * l[5] / 2;
        var ex = ux * l[5], ey = uy * l[5];
        poly([[l[1] - ex + nx, l[2] - ey + ny], [l[3] + ex + nx, l[4] + ey + ny],
          [l[3] + ex - nx, l[4] + ey - ny], [l[1] - ex - nx, l[2] - ey - ny]], l[6]);
      }
    }
    return { width: W, height: H, nodes: nodes };
  }

  // The same flag as SVG markup (scripts and tests).
  function flagMarkup(spec, px) {
    var f = flagShapes(spec);
    if (!f) return "";
    var h = px ? Math.round(px * f.height / f.width) : 0;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + fmt(f.width) + " " + fmt(f.height) + '"' +
      (px ? ' width="' + px + '" height="' + h + '" preserveAspectRatio="none"' : "") + ">" +
      f.nodes.map(function (n) {
        return "<" + n.tag + Object.keys(n.attrs).map(function (k) { return " " + k + '="' + n.attrs[k] + '"'; }).join("") + "/>";
      }).join("") + "</svg>";
  }

  return {
    config: C,
    KM_PER_MILE: KM_PER_MILE,
    flagShapes: flagShapes,
    flagMarkup: flagMarkup,
    distanceKm: distanceKm,
    toMiles: toMiles,
    destination: destination,
    decodeArc: decodeArc,
    loadBorders: loadBorders,
    inRing: inRing,
    inFeature: inFeature,
    featureAt: featureAt,
    zonesAt: zonesAt,
    edgeDistanceKm: edgeDistanceKm,
    nearestEdge: nearestEdge,
    countryDistance: countryDistance,
    loadShape: loadShape,
    fillPolygons: fillPolygons,
    signedArea: signedArea,
    inShape: inShape,
    shapeDistance: shapeDistance,
    curve: curve,
    curveWith: curveWith,
    roundPoints: roundPoints,
    hintRadiusDeg: hintRadiusDeg,
    hintCircle: hintCircle,
    band: band,
    formatDistance: formatDistance,
    withCommas: withCommas,
    hash: hash,
    mulberry32: mulberry32,
    TYPES: TYPES,
    TYPE_NAMES: TYPE_NAMES,
    inName: inName,
    KINDS: KINDS,
    DAY_MIX: DAY_MIX,
    placeProblems: placeProblems,
    capitalProblems: capitalProblems,
    loadPlaces: loadPlaces,
    scoreGuess: scoreGuess,
    isStrike: isStrike,
    dailyIds: dailyIds,
    dailyPicks: dailyPicks,
    shuffle: shuffle,
    dealUnlimited: dealUnlimited,
    unseenCount: unseenCount,
    cleanRun: cleanRun,
    bucket: bucket,
    verdictTitle: verdictTitle,
    shareRow: shareRow
  };
});
