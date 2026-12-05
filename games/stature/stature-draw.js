/*
 * Stature shape builder. Shapes are drawn in code from a few primitives,
 * in each shape's own units with y pointing UP from the ground (y = 0 is
 * where the thing stands). build() turns them into SVG path strings with
 * y pointing down and the top-left corner at (0, 0), ready to scale.
 *
 * A shape: def(id, w, h, parts)
 *   w, h    the drawing's true proportions: its full width and height in
 *           its own units. The validator checks the drawing fills exactly
 *           this box (within 3 percent), so a stray point can't quietly
 *           change an object's proportions.
 *   parts   a list made with fill(), detail(), line() and dline():
 *     fill(...prims)          the silhouette, in the object's ink
 *     detail(...prims)        filled in the detail color, on top
 *     line(width, ...prims)   stroked in ink (legs, antennas, cables)
 *     dline(width, ...prims)  stroked in the detail color
 *
 * Primitives (all in the shape's units, y up):
 *   rect(x, y, w, h, r)        r rounds the corners (optional)
 *   circle(cx, cy, r)
 *   ellipse(cx, cy, rx, ry)
 *   poly(x1, y1, x2, y2, ...)  straight sides, closed
 *   blob(x1, y1, x2, y2, ...)  a smooth closed curve through the points
 *   open(x1, y1, ...)          a straight open line, for line() parts
 *   curve(x1, y1, ...)         a smooth open line through the points
 *   ring(cx, cy, rx, ry, t)    an elliptical band t thick (with a hole)
 *   path("M ... Z")            raw SVG path data, y up; commands M L H V
 *                              C Q Z, upper or lower case
 *
 * Every closed outline in a fill is turned to wind the same way, so
 * overlapping primitives join into one solid shape (ring() keeps its hole).
 *
 * No drawing here: this runs in the browser and in Node (validator, tests).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.StatureDraw = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  // ---------- Commands ----------
  // A primitive is a list of subpaths; a subpath is
  //   { pts: [[x, y], ...], segs: [["L"] | ["C", c1x, c1y, c2x, c2y]], closed, hole }
  // where segs[i] goes from pts[i] to pts[i + 1] (or back to pts[0]).

  function sub(closed, hole) {
    return { pts: [], segs: [], closed: closed, hole: !!hole };
  }

  function num(v) {
    return typeof v === "number" && isFinite(v);
  }

  function pairs(args) {
    var flat = Array.prototype.slice.call(args);
    var out = [];
    for (var i = 0; i + 1 < flat.length; i += 2) out.push([flat[i], flat[i + 1]]);
    return out;
  }

  function polySub(points, closed) {
    var s = sub(closed);
    points.forEach(function (p, i) {
      s.pts.push(p);
      if (i < points.length - 1 || closed) s.segs.push(["L"]);
    });
    return s;
  }

  // Catmull-Rom through the points, as cubic Béziers. tension 1 is the
  // usual curve; lower is tighter.
  function smoothSub(points, closed) {
    var s = sub(closed);
    var n = points.length;
    var T = 1 / 6;
    function at(i) {
      if (closed) return points[(i + n) % n];
      return points[Math.max(0, Math.min(n - 1, i))];
    }
    var segCount = closed ? n : n - 1;
    for (var i = 0; i < n; i++) s.pts.push(points[i]);
    for (var k = 0; k < segCount; k++) {
      var p0 = at(k - 1), p1 = at(k), p2 = at(k + 1), p3 = at(k + 2);
      s.segs.push(["C",
        p1[0] + (p2[0] - p0[0]) * T, p1[1] + (p2[1] - p0[1]) * T,
        p2[0] - (p3[0] - p1[0]) * T, p2[1] - (p3[1] - p1[1]) * T]);
    }
    return s;
  }

  // Four Béziers, starting at the right and going counterclockwise (y up).
  var KAPPA = 0.5522847498;
  function ellipseSub(cx, cy, rx, ry, hole) {
    var s = sub(true, hole);
    var kx = rx * KAPPA, ky = ry * KAPPA;
    s.pts = [[cx + rx, cy], [cx, cy + ry], [cx - rx, cy], [cx, cy - ry]];
    s.segs = [
      ["C", cx + rx, cy + ky, cx + kx, cy + ry],
      ["C", cx - kx, cy + ry, cx - rx, cy + ky],
      ["C", cx - rx, cy - ky, cx - kx, cy - ry],
      ["C", cx + kx, cy - ry, cx + rx, cy - ky]
    ];
    return s;
  }

  function rectSub(x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    if (!r) return polySub([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
    var s = sub(true);
    var k = r * (1 - KAPPA);
    var x2 = x + w, y2 = y + h;
    s.pts = [[x + r, y], [x2 - r, y], [x2, y + r], [x2, y2 - r], [x2 - r, y2], [x + r, y2], [x, y2 - r], [x, y + r]];
    s.segs = [
      ["L"],
      ["C", x2 - k, y, x2, y + k],
      ["L"],
      ["C", x2, y2 - k, x2 - k, y2],
      ["L"],
      ["C", x + k, y2, x, y2 - k],
      ["L"],
      ["C", x, y + k, x + k, y]
    ];
    return s;
  }

  // ---------- Raw paths ----------

  var NUM = /[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g;
  var ARGS = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, Z: 0 };

  function parsePath(d) {
    if (typeof d !== "string") throw new Error("path data must be a string");
    var tokens = d.match(/[MLHVCQZmlhvcqz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
    var rest = d.replace(/[MLHVCQZmlhvcqz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?|[\s,]+/g, "");
    if (rest) throw new Error("unsupported path data: " + rest.slice(0, 20));
    var out = [];
    var cur = null;
    var x = 0, y = 0, sx = 0, sy = 0;
    var i = 0;
    var cmd = null;
    while (i < tokens.length) {
      if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
      else if (!cmd) throw new Error("path data must start with a command");
      var up = cmd.toUpperCase();
      var rel = cmd !== up;
      var n = ARGS[up];
      if (up === "Z") {
        if (cur) {
          cur.closed = true;
          cur.segs.push(["L"]);
          x = sx;
          y = sy;
          cur = null;
        }
        cmd = null;
        continue;
      }
      var a = [];
      for (var k = 0; k < n; k++) {
        var t = tokens[i++];
        if (t === undefined || /^[A-Za-z]$/.test(t)) throw new Error("missing numbers after " + cmd);
        a.push(parseFloat(t));
      }
      if (up === "M") {
        if (rel) { a[0] += x; a[1] += y; }
        cur = sub(false);
        out.push(cur);
        cur.pts.push([a[0], a[1]]);
        x = sx = a[0];
        y = sy = a[1];
        cmd = rel ? "l" : "L"; // more pairs after M are lines
        continue;
      }
      if (!cur) throw new Error("path data must start with M");
      var nx, ny;
      if (up === "L") { nx = a[0] + (rel ? x : 0); ny = a[1] + (rel ? y : 0); cur.segs.push(["L"]); }
      else if (up === "H") { nx = a[0] + (rel ? x : 0); ny = y; cur.segs.push(["L"]); }
      else if (up === "V") { nx = x; ny = a[0] + (rel ? y : 0); cur.segs.push(["L"]); }
      else if (up === "C") {
        var ox = rel ? x : 0, oy = rel ? y : 0;
        cur.segs.push(["C", a[0] + ox, a[1] + oy, a[2] + ox, a[3] + oy]);
        nx = a[4] + ox;
        ny = a[5] + oy;
      } else if (up === "Q") {
        var qx = a[0] + (rel ? x : 0), qy = a[1] + (rel ? y : 0);
        nx = a[2] + (rel ? x : 0);
        ny = a[3] + (rel ? y : 0);
        cur.segs.push(["C", x + (qx - x) * 2 / 3, y + (qy - y) * 2 / 3, nx + (qx - nx) * 2 / 3, ny + (qy - ny) * 2 / 3]);
      }
      cur.pts.push([nx, ny]);
      x = nx;
      y = ny;
    }
    // A closed subpath ends where it began: drop the repeated last point
    // so pts and segs line up (segs[last] closes back to pts[0]).
    // (The closing line Z added is then zero length, so it goes too, and
    // the last drawn segment runs back to pts[0].)
    out.forEach(function (s) {
      if (!s.closed || s.pts.length < 3) return;
      var last = s.pts[s.pts.length - 1];
      var first = s.pts[0];
      if (Math.abs(last[0] - first[0]) < 1e-9 && Math.abs(last[1] - first[1]) < 1e-9) {
        s.pts.pop();
        s.segs.pop();
      }
    });
    return out.filter(function (s) { return s.pts.length > 0; });
  }

  // ---------- Primitives ----------

  var prim = {
    rect: function (x, y, w, h, r) { return [rectSub(x, y, w, h, r)]; },
    circle: function (cx, cy, r) { return [ellipseSub(cx, cy, r, r)]; },
    ellipse: function (cx, cy, rx, ry) { return [ellipseSub(cx, cy, rx, ry)]; },
    poly: function () { return [polySub(pairs(arguments), true)]; },
    blob: function () { return [smoothSub(pairs(arguments), true)]; },
    open: function () { return [polySub(pairs(arguments), false)]; },
    curve: function () { return [smoothSub(pairs(arguments), false)]; },
    ring: function (cx, cy, rx, ry, t) { return [ellipseSub(cx, cy, rx, ry), ellipseSub(cx, cy, rx - t, ry - t, true)]; },
    path: function (d) { return parsePath(d); }
  };

  function part(kind, width, prims) {
    var subs = [];
    prims.forEach(function (p) {
      if (!Array.isArray(p)) throw new Error("not a primitive");
      p.forEach(function (s) { subs.push(s); });
    });
    return { kind: kind, width: width, subs: subs };
  }

  function fill() { return part("fill", 0, Array.prototype.slice.call(arguments)); }
  function detail() { return part("detail", 0, Array.prototype.slice.call(arguments)); }
  function line(width) { return part("line", width, Array.prototype.slice.call(arguments, 1)); }
  function dline(width) { return part("dline", width, Array.prototype.slice.call(arguments, 1)); }

  // ---------- Geometry ----------

  function segPoint(a, seg, b, t) {
    if (seg[0] === "L") return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    var u = 1 - t;
    var w0 = u * u * u, w1 = 3 * u * u * t, w2 = 3 * u * t * t, w3 = t * t * t;
    return [w0 * a[0] + w1 * seg[1] + w2 * seg[3] + w3 * b[0], w0 * a[1] + w1 * seg[2] + w2 * seg[4] + w3 * b[1]];
  }

  // Points along a subpath, for areas and bounding boxes.
  function sample(s, per) {
    var out = [];
    var n = s.segs.length;
    for (var i = 0; i < n; i++) {
      var a = s.pts[i];
      var b = s.pts[(i + 1) % s.pts.length];
      var seg = s.segs[i];
      var steps = seg[0] === "L" ? 1 : per;
      for (var k = 0; k < steps; k++) out.push(segPoint(a, seg, b, k / steps));
    }
    if (!s.closed && s.pts.length) out.push(s.pts[s.pts.length - 1]);
    return out;
  }

  function signedArea(s) {
    var p = sample(s, 12);
    var a = 0;
    for (var i = 0; i < p.length; i++) {
      var q = p[(i + 1) % p.length];
      a += p[i][0] * q[1] - q[0] * p[i][1];
    }
    return a / 2;
  }

  function reverse(s) {
    var n = s.pts.length;
    var r = sub(s.closed, s.hole);
    if (s.closed) {
      // segs[i] runs pts[i] -> pts[i+1]; reversed, start at pts[0] and go
      // backwards: pts[0] <- segs[n-1] - pts[n-1] <- segs[n-2] ...
      r.pts.push(s.pts[0]);
      for (var i = n - 1; i >= 1; i--) r.pts.push(s.pts[i]);
      for (var j = n - 1; j >= 0; j--) r.segs.push(flipSeg(s.segs[j]));
    } else {
      for (var k = n - 1; k >= 0; k--) r.pts.push(s.pts[k]);
      for (var m = s.segs.length - 1; m >= 0; m--) r.segs.push(flipSeg(s.segs[m]));
    }
    return r;
  }

  function flipSeg(seg) {
    return seg[0] === "L" ? ["L"] : ["C", seg[3], seg[4], seg[1], seg[2]];
  }

  // Fills wind counterclockwise (y up); holes clockwise.
  function orient(s) {
    if (!s.closed) return s;
    var a = signedArea(s);
    var wantPositive = !s.hole;
    return (a > 0) === wantPositive || a === 0 ? s : reverse(s);
  }

  function fmt(v) {
    var r = Math.round(v * 1000) / 1000;
    return String(r === 0 ? 0 : r);
  }

  // y up -> y down, origin top-left
  function toSvg(subs, h) {
    var d = "";
    subs.forEach(function (s) {
      if (!s.pts.length) return;
      var P = function (x, y) { return fmt(x) + " " + fmt(h - y); };
      d += "M" + P(s.pts[0][0], s.pts[0][1]);
      for (var i = 0; i < s.segs.length; i++) {
        var seg = s.segs[i];
        var b = s.pts[(i + 1) % s.pts.length];
        if (s.closed && i === s.segs.length - 1 && seg[0] === "L") break; // Z closes it
        if (seg[0] === "L") d += "L" + P(b[0], b[1]);
        else d += "C" + P(seg[1], seg[2]) + " " + P(seg[3], seg[4]) + " " + P(b[0], b[1]);
      }
      if (s.closed) d += "Z";
    });
    return d;
  }

  function bboxOf(parts) {
    var box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    parts.forEach(function (p) {
      if (p.kind === "detail" || p.kind === "dline") return; // drawn on top, inside
      var pad = p.kind === "line" ? p.width / 2 : 0;
      p.subs.forEach(function (s) {
        sample(s, 24).forEach(function (q) {
          box.x0 = Math.min(box.x0, q[0] - pad);
          box.x1 = Math.max(box.x1, q[0] + pad);
          box.y0 = Math.min(box.y0, q[1] - pad);
          box.y1 = Math.max(box.y1, q[1] + pad);
        });
      });
    });
    return box;
  }

  /*
   * build(shape) -> { id, w, h, fill, detail, lines: [{ width, d, tone }],
   *                   box }
   *   fill and detail are SVG path strings in a w × h box, y down.
   *   box is the drawing's own bounding box, y up, for the validator.
   */
  function build(shape) {
    var out = { id: shape.id, w: shape.w, h: shape.h, fill: "", detail: "", lines: [], box: null };
    shape.parts.forEach(function (p) {
      if (p.kind === "fill") out.fill += toSvg(p.subs.map(orient), shape.h);
      else if (p.kind === "detail") out.detail += toSvg(p.subs.map(orient), shape.h);
      else out.lines.push({ width: p.width, d: toSvg(p.subs, shape.h), tone: p.kind === "line" ? "ink" : "detail" });
    });
    out.box = bboxOf(shape.parts);
    return out;
  }

  // ---------- Library ----------

  function library() {
    var shapes = {};
    var order = [];
    return {
      def: function (id, w, h, parts) {
        if (shapes[id]) throw new Error("shape defined twice: " + id);
        shapes[id] = { id: id, w: w, h: h, parts: parts };
        order.push(id);
      },
      get: function (id) { return shapes[id] || null; },
      ids: function () { return order.slice(); }
    };
  }

  // Checks one shape: sizes, finite numbers, and that the drawing fills
  // its declared box. Returns a list of problems (empty when fine).
  var FIT = 0.03;
  function check(shape) {
    var problems = [];
    if (!shape || typeof shape !== "object") return ["missing"];
    if (!num(shape.w) || !num(shape.h) || shape.w <= 0 || shape.h <= 0) problems.push("w and h must be positive numbers");
    if (!Array.isArray(shape.parts) || !shape.parts.some(function (p) { return p.kind === "fill" || p.kind === "line"; })) problems.push("no fill or line parts");
    if (problems.length) return problems;
    var bad = false;
    shape.parts.forEach(function (p) {
      p.subs.forEach(function (s) {
        s.pts.forEach(function (q) { if (!num(q[0]) || !num(q[1])) bad = true; });
        s.segs.forEach(function (g) { for (var i = 1; i < g.length; i++) if (!num(g[i])) bad = true; });
        if (s.pts.length < 2) bad = true;
      });
    });
    if (bad) return ["a point is missing or not a number"];
    var b = bboxOf(shape.parts);
    var tx = FIT * shape.w, ty = FIT * shape.h;
    if (Math.abs(b.x0) > tx) problems.push("left edge at " + fmt(b.x0) + ", not 0");
    if (Math.abs(b.x1 - shape.w) > tx) problems.push("right edge at " + fmt(b.x1) + ", not " + shape.w);
    if (Math.abs(b.y0) > ty) problems.push("bottom at " + fmt(b.y0) + ", not 0");
    if (Math.abs(b.y1 - shape.h) > ty) problems.push("top at " + fmt(b.y1) + ", not " + shape.h);
    var built = build(shape);
    if (!/^M/.test(built.fill || built.lines.map(function (l) { return l.d; }).join(""))) problems.push("empty path");
    return problems;
  }

  return {
    rect: prim.rect,
    circle: prim.circle,
    ellipse: prim.ellipse,
    poly: prim.poly,
    blob: prim.blob,
    open: prim.open,
    curve: prim.curve,
    ring: prim.ring,
    path: prim.path,
    fill: fill,
    detail: detail,
    line: line,
    dline: dline,
    build: build,
    library: library,
    check: check,
    parsePath: parsePath,
    FIT: FIT
  };
});
