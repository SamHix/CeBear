/*
 * Bearings core: the math, with no drawing. Runs in the browser and in Node
 * (tests and scripts).
 *
 *   Geometry   decode the borders (borders.js), great-circle distance,
 *              point-in-country, distance to the nearest border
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
   * Shortest angle (radians) from point p to the great-circle segment a–b,
   * all unit vectors. If the nearest point of the full circle lies between
   * a and b, it's the distance to the circle; otherwise to the nearer end.
   */
  function segmentAngle(p, a, b) {
    var n = cross(a, b);
    var len = Math.sqrt(dot(n, n));
    if (len < 1e-12) return angle(p, a);
    n = [n[0] / len, n[1] / len, n[2] / len];
    var s = dot(p, n);
    var c = [p[0] - s * n[0], p[1] - s * n[1], p[2] - s * n[2]];
    var cl = Math.sqrt(dot(c, c));
    if (cl > 1e-12) {
      c = [c[0] / cl, c[1] / cl, c[2] / cl];
      if (dot(cross(a, c), n) >= 0 && dot(cross(c, b), n) >= 0) return Math.asin(Math.min(1, Math.abs(s)));
    }
    return Math.min(angle(p, a), angle(p, b));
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

  function arcVectors(world, i) {
    if (!world.vectors[i]) world.vectors[i] = world.arcs[i].map(vec);
    return world.vectors[i];
  }

  // Shortest distance (km) from a point to a country's coast or border.
  function edgeDistanceKm(world, f, p) {
    var v = vec(p);
    var best = Infinity;
    f.edges.forEach(function (ai) {
      var pts = arcVectors(world, ai);
      var raw = world.arcs[ai];
      for (var k = 0; k + 1 < pts.length; k++) {
        // The bottom edge of Antarctica runs along the pole: not a coast.
        if (raw[k][1] <= -89.99 && raw[k + 1][1] <= -89.99) continue;
        var a = segmentAngle(v, pts[k], pts[k + 1]);
        if (a < best) best = a;
      }
    });
    return best * R;
  }

  /*
   * How far a pin is from a country, for scoring.
   *   { km, inside, how }  how: "inside", "zone", "near" (at sea within a
   *   small country's fair zone), or "outside"
   */
  function countryDistance(world, ids, p) {
    var fs = ids.map(function (id) { return world.byId[id]; }).filter(Boolean);
    if (!fs.length) throw new Error("Unknown country " + ids.join("/"));
    for (var i = 0; i < fs.length; i++) if (inFeature(p, fs[i])) return { km: 0, inside: true, how: "inside" };
    var claimed = zonesAt(world, p).some(function (z) {
      return z.claimants.some(function (c) { return ids.indexOf(c) !== -1; });
    });
    if (claimed) return { km: 0, inside: true, how: "zone" };
    var best = Infinity, small = false;
    fs.forEach(function (f) {
      var d = edgeDistanceKm(world, f, p);
      if (d < best) best = d;
      if (f.small) small = true;
    });
    // The fair zone is open sea only: a pin on a neighbor's land never
    // counts as inside a small country.
    if (small && best <= C.SMALL.reachKm && !featureAt(world, p)) return { km: 0, inside: true, how: "near" };
    return { km: best, inside: false, how: "outside" };
  }

  return {
    config: C,
    KM_PER_MILE: KM_PER_MILE,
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
    countryDistance: countryDistance
  };
});
