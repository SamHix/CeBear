// Unit tests for Bearings: great-circle distance, which country a point is
// in (islands, enclaves, the 180° meridian), distance to a border, and the
// scoring curve, hints, and bands.
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../games/bearings/bearings-core.js");
const C = require("../games/bearings/bearings-config.js");
const world = B.loadBorders(require("../games/bearings/borders.js"));

/*
 * Vincenty's inverse formula on the WGS84 ellipsoid: an independent,
 * more exact distance to check the haversine against. Returns km.
 */
function vincentyKm(p1, p2) {
  const a = 6378137, f = 1 / 298.257223563, b = a * (1 - f);
  const rad = Math.PI / 180;
  const L = (p2[0] - p1[0]) * rad;
  const U1 = Math.atan((1 - f) * Math.tan(p1[1] * rad));
  const U2 = Math.atan((1 - f) * Math.tan(p2[1] * rad));
  const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1), sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);
  let lambda = L, prev, sinSigma, cosSigma, sigma, cos2Alpha, cos2SigmaM, iter = 0;
  do {
    const sinL = Math.sin(lambda), cosL = Math.cos(lambda);
    sinSigma = Math.sqrt((cosU2 * sinL) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosL) ** 2);
    if (sinSigma === 0) return 0;
    cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosL;
    sigma = Math.atan2(sinSigma, cosSigma);
    const sinAlpha = cosU1 * cosU2 * sinL / sinSigma;
    cos2Alpha = 1 - sinAlpha * sinAlpha;
    cos2SigmaM = cos2Alpha ? cosSigma - 2 * sinU1 * sinU2 / cos2Alpha : 0;
    const Cc = f / 16 * cos2Alpha * (4 + f * (4 - 3 * cos2Alpha));
    prev = lambda;
    lambda = L + (1 - Cc) * f * sinAlpha * (sigma + Cc * sinSigma * (cos2SigmaM + Cc * cosSigma * (-1 + 2 * cos2SigmaM ** 2)));
  } while (Math.abs(lambda - prev) > 1e-12 && ++iter < 200);
  const u2 = cos2Alpha * (a * a - b * b) / (b * b);
  const A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
  const Bv = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dSigma = Bv * sinSigma * (cos2SigmaM + Bv / 4 * (cosSigma * (-1 + 2 * cos2SigmaM ** 2) - Bv / 6 * cos2SigmaM * (-3 + 4 * sinSigma ** 2) * (-3 + 4 * cos2SigmaM ** 2)));
  return b * A * (sigma - dSigma) / 1000;
}

// [lon, lat] of city centers.
const CITY = {
  london: [-0.1276, 51.5072],
  paris: [2.3522, 48.8566],
  newYork: [-74.006, 40.7128],
  losAngeles: [-118.2437, 34.0522],
  tokyo: [139.6917, 35.6895],
  sydney: [151.2093, -33.8688],
  capeTown: [18.4241, -33.9249],
  buenosAires: [-58.3816, -34.6037],
  anchorage: [-149.9003, 61.2181],
  suva: [178.4419, -18.1416],
  reykjavik: [-21.9426, 64.1466],
  singapore: [103.8198, 1.3521]
};

test("bearings: haversine distance for known city pairs", () => {
  // Well-known great-circle distances, to the nearest few km.
  const known = [
    ["london", "paris", 344, 3],
    ["london", "newYork", 5570, 15],
    ["newYork", "losAngeles", 3940, 15],
    ["sydney", "tokyo", 7820, 25]
  ];
  known.forEach(([a, b, km, tol]) => {
    const d = B.distanceKm(CITY[a], CITY[b]);
    assert.ok(Math.abs(d - km) <= tol, `${a}–${b}: ${d.toFixed(1)} km, expected about ${km}`);
  });
});

test("bearings: haversine stays within 0.5% of the ellipsoid (Vincenty)", () => {
  const names = Object.keys(CITY);
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) {
      const p = CITY[names[i]], q = CITY[names[j]];
      const h = B.distanceKm(p, q), v = vincentyKm(p, q);
      assert.ok(Math.abs(h - v) / v < 0.005, `${names[i]}–${names[j]}: ${h.toFixed(1)} vs ${v.toFixed(1)}`);
    }
  }
});

test("bearings: distance edge cases", () => {
  assert.equal(B.distanceKm(CITY.paris, CITY.paris), 0);
  // Antipodes: half the circumference, the most there is.
  assert.ok(Math.abs(B.distanceKm([0, 0], [180, 0]) - C.HALF_KM) < 1e-6);
  assert.ok(Math.abs(B.distanceKm([0, 90], [0, -90]) - C.HALF_KM) < 1e-6);
  // Across the 180° meridian is the short way round.
  assert.ok(Math.abs(B.distanceKm([179.5, 0], [-179.5, 0]) - 111.2) < 0.5);
  // Symmetric.
  assert.equal(B.distanceKm(CITY.tokyo, CITY.capeTown), B.distanceKm(CITY.capeTown, CITY.tokyo));
  assert.ok(Math.abs(B.toMiles(1.609344) - 1) < 1e-12);
});

test("bearings: destination point round-trips with distance", () => {
  [[0, 0], [2.35, 48.86], [178, -17], [-150, 61]].forEach((p) => {
    [0, 90, 200, 333].forEach((brg) => {
      const q = B.destination(p, 1234, brg);
      assert.ok(Math.abs(B.distanceKm(p, q) - 1234) < 0.01, `${p} ${brg}`);
      assert.ok(q[0] >= -180 && q[0] <= 180);
    });
  });
});

test("bearings: border data loads and decodes", () => {
  assert.ok(world.features.length >= 240, world.features.length + " shapes");
  world.features.forEach((f) => {
    assert.ok(/^[A-Z0-9]{3}$/.test(f.id), "id " + f.id);
    f.polys.forEach((poly) => poly.rings.forEach((r) => {
      assert.ok(r.length >= 4, f.id + " ring has " + r.length + " points");
      assert.deepEqual(r[0], r[r.length - 1], f.id + " ring is closed");
      r.forEach((p) => assert.ok(p[0] >= -180 && p[0] <= 180 && p[1] >= -90 && p[1] <= 90, f.id + " point " + p));
    }));
  });
  assert.equal(new Set(world.features.map((f) => f.id)).size, world.features.length, "ids are unique");
  assert.throws(() => B.decodeArc("!", 1000));
  assert.throws(() => B.loadBorders(null));
});

test("bearings: point in country, including islands, enclaves, and the 180° meridian", () => {
  const cases = [
    [CITY.paris, "FRA"],
    [CITY.london, "GBR"],
    [CITY.tokyo, "JPN"],
    [CITY.buenosAires, "ARG"],
    [[-19.0, 64.8], "ISL"],
    [CITY.singapore, "SGP"],
    [[28.2, -29.6], "LSO"],          // Lesotho, an enclave inside South Africa
    [[25.0, -29.0], "ZAF"],
    [[178.0, -17.8], "FJI"],         // Viti Levu, west of 180°
    [[179.3, -16.5], "FJI"],         // Vanua Levu, running up to 180°
    [[-179.95, -16.8], "FJI"],       // Fiji east of 180°
    [[-175.0, 66.5], "RUS"],         // Chukotka, east of 180°
    [[175.0, 66.0], "RUS"],          // Chukotka, west of 180°
    [[-179.5, 71.3], "RUS"],         // Wrangel Island
    [[-150.0, 64.0], "USA"],         // Alaska
    [[173.2, 52.9], "USA"],          // Attu, the far end of the Aleutians, east longitude
    [[-100, 49.03], "CAN"],          // just north of the 49th parallel
    [[-100, 48.97], "USA"],          // just south of it
    [[30.0, 22.05], "EGY"],          // just north of 22°N
    [[30.0, 21.95], "SDN"],          // just south of it
    [[7.6, 47.56], "CHE"],           // Basel, at three borders
    [[9.52, 47.14], "LIE"]           // Liechtenstein
  ];
  cases.forEach(([p, id]) => {
    const f = B.featureAt(world, p);
    assert.equal(f && f.id, id, `${p} should be in ${id}, got ${f && f.id}`);
  });
  // Lesotho is a hole in South Africa, not part of it.
  assert.equal(B.inFeature([28.2, -29.6], world.byId.ZAF), false);
  // Open sea.
  [[-30, 30], [-150, 0], [80, -30], [0, 0], [-170, -60]].forEach((p) => {
    assert.equal(B.featureAt(world, p), null, `${p} is sea`);
  });
});

test("bearings: distance to a country's nearest border or coast", () => {
  // Central London to the French coast.
  const fr = B.countryDistance(world, ["FRA"], CITY.london);
  assert.equal(fr.inside, false);
  assert.ok(fr.km > 120 && fr.km < 170, fr.km);
  assert.ok(fr.nearest[0] > 1 && fr.nearest[0] < 2.6 && fr.nearest[1] > 50 && fr.nearest[1] < 51.2, "nearest point near Calais " + fr.nearest);
  // Inside scores zero distance.
  assert.deepEqual(B.countryDistance(world, ["FRA"], CITY.paris), { km: 0, inside: true, how: "inside" });
  // Just across a border is just a little way off.
  const us = B.countryDistance(world, ["USA"], [-100, 49.1]);
  assert.ok(!us.inside && us.km > 5 && us.km < 15, us.km);
  // The seam along 180° is not a border: from the sea just east of it,
  // Russia is as far as its real coast, not the meridian.
  const ru = B.countryDistance(world, ["RUS"], [-179.9, 62]);
  assert.ok(ru.km > 50, "Bering Sea to Russia " + ru.km);
  // Far away is far.
  assert.ok(B.countryDistance(world, ["AUS"], CITY.reykjavik).km > 12000);
});

test("bearings: small island countries have a fair zone at sea", () => {
  // 50 km off Funafuti, Tuvalu: open sea, inside the fair zone.
  const tuv = B.countryDistance(world, ["TUV"], B.destination([179.2, -8.52], 50, 120));
  assert.equal(tuv.inside, true);
  assert.equal(tuv.how, "near");
  // Far beyond it, it scores by distance.
  const far = B.countryDistance(world, ["TUV"], [170, -20]);
  assert.equal(far.inside, false);
  assert.ok(far.km > C.SMALL.reachKm);
  // A small mainland country doesn't count a pin on its neighbor's land.
  const slv = B.countryDistance(world, ["SLV"], [-88.2, 14.6]); // Honduras, near El Salvador
  assert.equal(slv.inside, false);
  assert.ok(slv.km < C.SMALL.reachKm, "it's close but not inside: " + slv.km);
});

test("bearings: contested zones count for every claimant", () => {
  const crimea = [34.1, 45.0];
  ["UKR", "RUS"].forEach((id) => {
    const r = B.countryDistance(world, [id], crimea);
    assert.equal(r.inside, true, id);
  });
  assert.equal(B.countryDistance(world, ["TUR"], crimea).inside, false);
  const kashmir = [74.8, 34.08];
  ["IND", "PAK"].forEach((id) => assert.equal(B.countryDistance(world, [id], kashmir).inside, true, id));
  assert.ok(world.zones.length >= 20);
});

test("bearings: scoring curve boundaries", () => {
  assert.equal(B.curve(0), C.MAX);
  assert.equal(B.curve(-5), C.MAX);
  assert.equal(B.curve(C.HALF_KM), 0, "the far side of the planet scores 0");
  assert.equal(B.curve(C.HALF_KM + 1), 0);
  assert.equal(B.curve(NaN), 0);
  assert.equal(B.curve(undefined), 0);
  assert.ok(B.curve(25) >= 195, "very close is nearly full marks: " + B.curve(25));
  assert.ok(B.curve(1) === C.MAX || B.curve(1) === C.MAX - 1);
  // The documented sample values.
  assert.deepEqual([100, 500, 1000, 2000, 5000].map(B.curve), [187, 143, 103, 53, 7]);
  assert.equal(B.curve(10000), 0);
  // Never goes up as you get farther.
  let last = C.MAX;
  for (let km = 0; km <= C.HALF_KM; km += 50) {
    const p = B.curve(km);
    assert.ok(p <= last, `${km} km`);
    assert.ok(Number.isInteger(p) && p >= 0 && p <= C.MAX);
    last = p;
  }
});

test("bearings: hints cost a fixed amount, never below zero", () => {
  assert.equal(B.roundPoints(0, false), C.MAX);
  assert.equal(B.roundPoints(0, true), C.MAX - C.HINT.cost);
  assert.equal(B.roundPoints(8000, true), 0);
  assert.equal(B.roundPoints(1000, true), B.curve(1000) - C.HINT.cost);
});

test("bearings: hint circle covers a tenth of the visible half, off center", () => {
  const deg = B.hintRadiusDeg();
  // Cap area 2πR²(1 − cos θ) is a tenth of the half globe, 2πR².
  assert.ok(Math.abs((1 - Math.cos(deg * Math.PI / 180)) - C.HINT.share) < 1e-12);
  assert.ok(deg > 25 && deg < 27);
  [CITY.paris, CITY.suva, [0, 89], [-179.9, -10]].forEach((p, i) => {
    const h = B.hintCircle(p, "test-" + i);
    const off = B.distanceKm(h.center, p) / h.radiusKm;
    assert.ok(off >= C.HINT.offset[0] - 1e-9 && off <= C.HINT.offset[1] + 1e-9, "offset share " + off);
    assert.deepEqual(B.hintCircle(p, "test-" + i), h, "same round, same circle");
  });
  assert.notDeepEqual(B.hintCircle(CITY.paris, "a").center, B.hintCircle(CITY.paris, "b").center);
});

test("bearings: distance bands and wording", () => {
  assert.equal(B.band(5000, true), 0, "inside a country is the top band");
  assert.equal(B.band(50, false), 0);
  assert.equal(B.band(300, false), 1);
  assert.equal(B.band(1000, false), 2);
  assert.equal(B.band(3000, false), 3);
  assert.equal(B.band(19000, false), C.BANDS.length - 1);
  assert.equal(B.formatDistance(663.5, "mi"), "412 miles");
  assert.equal(B.formatDistance(663.5, "km"), "664 kilometers");
  assert.equal(B.formatDistance(1.609344, "mi"), "1 mile");
  assert.equal(B.formatDistance(0.5, "km"), "less than 1 kilometer");
  assert.equal(B.formatDistance(12345, "km", true), "12,345 km");
});
