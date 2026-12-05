// Unit tests for Stature's shape builder (games/stature/stature-draw.js).
const test = require("node:test");
const assert = require("node:assert/strict");
const D = require("../games/stature/stature-draw.js");

function shape(w, h, parts) {
  return { id: "t", w, h, parts };
}

test("stature draw: a rectangle fills its box and flips to y down", () => {
  const s = shape(2, 1, [D.fill(D.rect(0, 0, 2, 1))]);
  assert.deepEqual(D.check(s), []);
  const b = D.build(s);
  assert.match(b.fill, /^M0 1L2 1L2 0L0 0Z$/);
  assert.deepEqual(b.box, { x0: 0, y0: 0, x1: 2, y1: 1 });
});

test("stature draw: every fill outline winds the same way, holes the other", () => {
  // A clockwise triangle over a counterclockwise square: both end up
  // counterclockwise (y up), so the overlap stays filled.
  const cw = D.poly(0, 0, 0, 1, 1, 1);
  const ccw = D.poly(0, 0, 1, 0, 1, 1, 0, 1);
  const b = D.build(shape(1, 1, [D.fill(ccw, cw)]));
  const subs = b.fill.split("Z").filter(Boolean);
  assert.equal(subs.length, 2);
  function area(d) {
    const nums = d.match(/-?\d+(\.\d+)?/g).map(Number);
    const pts = [];
    for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
    let a = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      a += p[0] * q[1] - q[0] * p[1];
    }
    return a;
  }
  assert.equal(Math.sign(area(subs[0])), Math.sign(area(subs[1])), "same direction");
  // ring(): the hole goes the other way
  const r = D.build(shape(2, 2, [D.fill(D.ring(1, 1, 1, 1, 0.3))]));
  assert.equal(r.fill.split("Z").filter(Boolean).length, 2);
});

test("stature draw: the check catches drawings that don't fill their box", () => {
  assert.deepEqual(D.check(shape(2, 1, [D.fill(D.rect(0, 0, 2, 1))])), []);
  assert.ok(D.check(shape(2, 1, [D.fill(D.rect(0, 0, 1.5, 1))])).length, "too narrow");
  assert.ok(D.check(shape(2, 1, [D.fill(D.rect(0, 0, 2, 1.2))])).length, "too tall");
  assert.ok(D.check(shape(2, 1, [D.fill(D.rect(-0.2, 0, 2.2, 1))])).length, "past the left edge");
  assert.deepEqual(D.check(shape(2, 1, [D.fill(D.rect(0, 0, 2.04, 1))])), [], "3 percent slack");
  assert.ok(D.check(shape(0, 1, [D.fill(D.rect(0, 0, 1, 1))])).length, "zero width");
  assert.ok(D.check(shape(1, 1, [D.fill(D.poly(0, 0, NaN, 1, 1, 1))])).length, "bad number");
  assert.ok(D.check(shape(1, 1, [D.detail(D.rect(0, 0, 1, 1))])).length, "details alone aren't a silhouette");
  // a line's width counts toward its box
  assert.deepEqual(D.check(shape(1, 0.1, [D.line(0.1, D.open(0.05, 0.05, 0.95, 0.05))])), []);
});

test("stature draw: raw paths parse, relative and absolute, and reject the unsupported", () => {
  const a = D.parsePath("M0 0 L2 0 L2 1 L0 1 Z");
  const b = D.parsePath("m0 0 l2 0 l0 1 l-2 0 z");
  assert.deepEqual(a[0].pts, b[0].pts);
  assert.equal(a[0].closed, true);
  assert.equal(a[0].pts.length, a[0].segs.length, "one segment per point when closed");
  const h = D.parsePath("M0 0 H3 V2 H0 Z");
  assert.deepEqual(h[0].pts, [[0, 0], [3, 0], [3, 2], [0, 2]]);
  const q = D.parsePath("M0 0 Q1 2 2 0 Z");
  assert.equal(q[0].segs[0][0], "C", "quadratics become cubics");
  assert.throws(() => D.parsePath("M0 0 A1 1 0 0 1 2 2"));
  assert.throws(() => D.parsePath("L1 1"));
  assert.throws(() => D.parsePath("M0"));
  // An explicit last point back at the start doesn't add a zero-length side
  const z = D.parsePath("M0 0 L1 0 L1 1 L0 0 Z");
  assert.equal(z[0].pts.length, 3);
});

test("stature draw: curves and ellipses stay inside sensible bounds", () => {
  const e = D.build(shape(2, 1, [D.fill(D.ellipse(1, 0.5, 1, 0.5))]));
  assert.ok(Math.abs(e.box.x0) < 1e-6 && Math.abs(e.box.x1 - 2) < 1e-6);
  assert.ok(Math.abs(e.box.y0) < 1e-6 && Math.abs(e.box.y1 - 1) < 1e-6);
  const blob = D.build(shape(1, 1, [D.fill(D.blob(0, 0.5, 0.5, 1, 1, 0.5, 0.5, 0))]));
  assert.ok(blob.box.x0 < 0.05 && blob.box.x1 > 0.95);
  assert.doesNotMatch(blob.fill, /NaN|Infinity/);
});

test("stature draw: a library refuses a shape defined twice", () => {
  const lib = D.library();
  lib.def("a", 1, 1, [D.fill(D.rect(0, 0, 1, 1))]);
  assert.throws(() => lib.def("a", 1, 1, []));
  assert.deepEqual(lib.ids(), ["a"]);
  assert.equal(lib.get("b"), null);
});
