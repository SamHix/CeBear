#!/usr/bin/env node
/*
 * Builds games/bearings/geo.js: the seas, lakes, islands, mountain ranges,
 * rivers, and peaks for the Water, Island, and Peaks and rivers modes.
 *
 *   node scripts/build-bearings-geo.js [--offline]
 *
 * Shapes and points come from Natural Earth (public domain), downloaded
 * into .cache/ the first time like scripts/build-bearings.js does. The
 * lists below choose which features are asked and give each a name,
 * difficulty (1 easy to 3 hard), and a one-line fact written for cebear.
 *
 * Left out on purpose (see NEEDS_REVIEW.md): bodies of water and islands
 * whose name or ownership is disputed.
 *
 * Shapes are simplified (Douglas-Peucker on a 0.001° grid) and encoded the
 * same way as the borders, with rings wound so d3 fills their inside.
 */
"use strict";

var fs = require("fs");
var path = require("path");
var childProcess = require("child_process");
var shared = require("./build-bearings.js");

var ROOT = path.join(__dirname, "..");
var Q = shared.Q;
var SOURCES = {
  marine: "ne_10m_geography_marine_polys.geojson",
  lakes: "ne_50m_lakes.geojson",
  regions: "ne_10m_geography_regions_polys.geojson",
  rivers: "ne_10m_rivers_lake_centerlines.geojson",
  peaks: "ne_10m_geography_regions_elevation_points.geojson"
};

function source(name) {
  var file = path.join(shared.CACHE, SOURCES[name]);
  if (!fs.existsSync(file)) {
    if (process.argv.indexOf("--offline") !== -1) throw new Error("Missing " + file);
    fs.mkdirSync(shared.CACHE, { recursive: true });
    console.log("Downloading " + SOURCES[name]);
    childProcess.execFileSync("curl", ["-sSfL", "--max-time", "180", "-o", file, shared.NE + SOURCES[name]]);
  }
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/*
 * Water: [id, name, what, difficulty, Natural Earth names, fact]
 *   what    the prompt's label: Ocean, Sea, Gulf, Bay, Strait, Channel, Lake
 *   names   marine polygons (10m) or, for lakes, 50m lakes; several names
 *           are joined into one shape
 */
var WATER = [
  ["pacific-ocean", "Pacific Ocean", "Ocean", 1, ["North Pacific Ocean", "South Pacific Ocean"], "The Pacific is the largest and deepest ocean, covering about a third of Earth's surface."],
  ["atlantic-ocean", "Atlantic Ocean", "Ocean", 1, ["North Atlantic Ocean", "South Atlantic Ocean"], "The Mid-Atlantic Ridge, an undersea mountain chain, runs down the middle of the Atlantic."],
  ["indian-ocean", "Indian Ocean", "Ocean", 1, ["INDIAN OCEAN"], "The Indian Ocean is the warmest of the world's oceans."],
  ["arctic-ocean", "Arctic Ocean", "Ocean", 1, ["Arctic Ocean"], "The Arctic is the smallest and shallowest ocean, and much of it freezes over each winter."],
  ["southern-ocean", "Southern Ocean", "Ocean", 2, ["SOUTHERN OCEAN"], "The Southern Ocean circles Antarctica, carried by the largest ocean current on Earth."],
  ["mediterranean-sea", "Mediterranean Sea", "Sea", 1, ["Mediterranean Sea"], "The Mediterranean meets the Atlantic at the Strait of Gibraltar, about 14 km wide at its narrowest."],
  ["caribbean-sea", "Caribbean Sea", "Sea", 1, ["Caribbean Sea"], "The Caribbean Sea lies between the islands of the Antilles and the coasts of Central and South America."],
  ["red-sea", "Red Sea", "Sea", 1, ["Red Sea"], "The Red Sea is linked to the Mediterranean by the Suez Canal."],
  ["black-sea", "Black Sea", "Sea", 1, ["Black Sea"], "The Black Sea reaches the Mediterranean through the Bosporus and the Dardanelles."],
  ["caspian-sea", "Caspian Sea", "Sea", 1, ["Caspian Sea"], "The Caspian is the largest lake on Earth by area, though its water is salty."],
  ["north-sea", "North Sea", "Sea", 1, ["North Sea"], "The North Sea lies between Great Britain, Norway, and the coast from France to Denmark."],
  ["baltic-sea", "Baltic Sea", "Sea", 2, ["Baltic Sea"], "The Baltic is brackish: far less salty than the open ocean."],
  ["arabian-sea", "Arabian Sea", "Sea", 2, ["Arabian Sea"], "The Arabian Sea lies between the Arabian Peninsula and India."],
  ["bay-of-bengal", "Bay of Bengal", "Bay", 1, ["Bay of Bengal"], "The Bay of Bengal is often called the largest bay in the world."],
  ["hudson-bay", "Hudson Bay", "Bay", 1, ["Hudson Bay"], "Hudson Bay is a vast inland sea in northern Canada, frozen for much of the year."],
  ["coral-sea", "Coral Sea", "Sea", 2, ["Coral Sea"], "The Coral Sea, off Australia's northeast coast, holds the Great Barrier Reef."],
  ["tasman-sea", "Tasman Sea", "Sea", 2, ["Tasman Sea"], "The Tasman Sea lies between Australia and New Zealand."],
  ["bering-sea", "Bering Sea", "Sea", 2, ["Bering Sea"], "The Bering Sea lies between Alaska and Russia's far east, north of the Aleutian Islands."],
  ["sea-of-okhotsk", "Sea of Okhotsk", "Sea", 3, ["Sea of Okhotsk"], "The Sea of Okhotsk lies off Russia's Pacific coast, west of the Kamchatka Peninsula."],
  ["philippine-sea", "Philippine Sea", "Sea", 2, ["Philippine Sea"], "The Philippine Sea lies east of the Philippines and south of Japan."],
  ["yellow-sea", "Yellow Sea", "Sea", 2, ["Yellow Sea"], "The Yellow Sea, between China and the Korean Peninsula, takes its name from the silt its rivers carry."],
  ["east-china-sea", "East China Sea", "Sea", 2, ["East China Sea"], "The Yangtze River flows into the East China Sea near Shanghai."],
  ["andaman-sea", "Andaman Sea", "Sea", 3, ["Andaman Sea"], "The Andaman Sea lies off Myanmar and Thailand, east of the Andaman and Nicobar Islands."],
  ["java-sea", "Java Sea", "Sea", 3, ["Java Sea"], "The Java Sea lies between Java and Borneo and is mostly shallow."],
  ["celebes-sea", "Celebes Sea", "Sea", 3, ["Celebes Sea"], "The Celebes Sea lies between the southern Philippines and the island of Sulawesi."],
  ["sulu-sea", "Sulu Sea", "Sea", 3, ["Sulu Sea"], "The Sulu Sea lies in the southwestern Philippines, north of Borneo."],
  ["banda-sea", "Banda Sea", "Sea", 3, ["Banda Sea"], "The Banda Sea lies in eastern Indonesia, ringed by the Moluccas and Timor."],
  ["arafura-sea", "Arafura Sea", "Sea", 3, ["Arafura Sea"], "The Arafura Sea lies between northern Australia and New Guinea."],
  ["timor-sea", "Timor Sea", "Sea", 3, ["Timor Sea"], "The Timor Sea lies between the island of Timor and northern Australia."],
  ["norwegian-sea", "Norwegian Sea", "Sea", 2, ["Norwegian Sea"], "The Norwegian Sea, off Norway's coast, is warmed by the North Atlantic Current."],
  ["barents-sea", "Barents Sea", "Sea", 2, ["Barents Sea"], "Warm Atlantic water keeps the southern Barents Sea, off Norway and Russia, free of ice in winter."],
  ["greenland-sea", "Greenland Sea", "Sea", 3, ["Greenland Sea"], "The Greenland Sea lies between Greenland and Svalbard."],
  ["labrador-sea", "Labrador Sea", "Sea", 3, ["Labrador Sea"], "The Labrador Sea lies between the Labrador coast of Canada and southwest Greenland."],
  ["kara-sea", "Kara Sea", "Sea", 3, ["Kara Sea"], "The Kara Sea lies east of Novaya Zemlya, off Russia's Arctic coast."],
  ["laptev-sea", "Laptev Sea", "Sea", 3, ["Laptev Sea"], "The Laptev Sea, off northern Siberia, is frozen for most of the year."],
  ["beaufort-sea", "Beaufort Sea", "Sea", 3, ["Beaufort Sea"], "The Beaufort Sea lies north of Alaska and Canada's Yukon and Northwest Territories."],
  ["chukchi-sea", "Chukchi Sea", "Sea", 3, ["Chukchi Sea"], "The Chukchi Sea lies north of the Bering Strait, between Alaska and Siberia."],
  ["weddell-sea", "Weddell Sea", "Sea", 3, ["Weddell Sea"], "Shackleton's ship Endurance was crushed by ice in the Weddell Sea in 1915."],
  ["ross-sea", "Ross Sea", "Sea", 3, ["Ross Sea"], "The Ross Sea cuts deep into Antarctica and ends at the Ross Ice Shelf."],
  ["sargasso-sea", "Sargasso Sea", "Sea", 3, ["Sargasso Sea"], "The Sargasso Sea has no coastline: ocean currents form its edges."],
  ["adriatic-sea", "Adriatic Sea", "Sea", 2, ["Adriatic Sea"], "The Adriatic Sea separates Italy from the Balkan Peninsula."],
  ["aegean-sea", "Aegean Sea", "Sea", 2, ["Aegean Sea"], "The Aegean Sea lies between Greece and Turkey and is scattered with islands."],
  ["tyrrhenian-sea", "Tyrrhenian Sea", "Sea", 3, ["Tyrrhenian Sea"], "The Tyrrhenian Sea lies west of mainland Italy, ringed by Sardinia, Corsica, and Sicily."],
  ["ionian-sea", "Ionian Sea", "Sea", 3, ["Ionian Sea"], "The Ionian Sea lies between southern Italy and western Greece."],
  ["irish-sea", "Irish Sea", "Sea", 2, ["Irish Sea"], "The Irish Sea lies between Ireland and Great Britain, with the Isle of Man in its middle."],
  ["english-channel", "English Channel", "Channel", 2, ["English Channel"], "The Channel Tunnel runs beneath the English Channel between England and France."],
  ["bay-of-biscay", "Bay of Biscay", "Bay", 2, ["Bay of Biscay"], "The Bay of Biscay, off western France and northern Spain, is known for rough seas."],
  ["white-sea", "White Sea", "Sea", 3, ["White Sea"], "The White Sea is an inlet of the Barents Sea in northwest Russia."],
  ["gulf-of-aden", "Gulf of Aden", "Gulf", 2, ["Gulf of Aden"], "The Gulf of Aden links the Red Sea to the Arabian Sea."],
  ["gulf-of-oman", "Gulf of Oman", "Gulf", 3, ["Gulf of Oman"], "The Gulf of Oman connects the Arabian Sea to the Strait of Hormuz."],
  ["gulf-of-guinea", "Gulf of Guinea", "Gulf", 2, ["Gulf of Guinea"], "The equator and the prime meridian cross in the Gulf of Guinea."],
  ["mozambique-channel", "Mozambique Channel", "Channel", 2, ["Mozambique Channel"], "The Mozambique Channel separates Madagascar from mainland Africa."],
  ["gulf-of-thailand", "Gulf of Thailand", "Gulf", 2, ["Gulf of Thailand"], "The Gulf of Thailand is bordered by Thailand, Cambodia, Vietnam, and Malaysia."],
  ["gulf-of-alaska", "Gulf of Alaska", "Gulf", 2, ["Gulf of Alaska"], "The Gulf of Alaska curves along Alaska's southern coast."],
  ["great-australian-bight", "Great Australian Bight", "Bay", 2, ["Great Australian Bight"], "The Great Australian Bight is a wide, open bay along Australia's southern coast."],
  ["gulf-of-carpentaria", "Gulf of Carpentaria", "Gulf", 3, ["Gulf of Carpentaria"], "The Gulf of Carpentaria is a shallow sea in northern Australia, between Cape York and Arnhem Land."],
  ["gulf-of-california", "Gulf of California", "Gulf", 2, ["Golfo de California"], "The Gulf of California separates the Baja California peninsula from mainland Mexico."],
  ["gulf-of-bothnia", "Gulf of Bothnia", "Gulf", 3, ["Gulf of Bothnia"], "The Gulf of Bothnia, the Baltic's northern arm, lies between Sweden and Finland."],
  ["gulf-of-finland", "Gulf of Finland", "Gulf", 3, ["Gulf of Finland"], "Helsinki, Tallinn, and St. Petersburg all stand on the Gulf of Finland."],
  ["gulf-of-st-lawrence", "Gulf of St. Lawrence", "Gulf", 3, ["Gulf of Saint Lawrence"], "The Gulf of St. Lawrence is where the St. Lawrence River meets the Atlantic."],
  ["bay-of-fundy", "Bay of Fundy", "Bay", 3, ["Bay of Fundy"], "The Bay of Fundy, in eastern Canada, has some of the highest tides on Earth."],
  ["rio-de-la-plata", "Río de la Plata", "Estuary", 3, ["Río de la Plata"], "The Río de la Plata is the wide estuary between Buenos Aires and Montevideo."],
  ["chesapeake-bay", "Chesapeake Bay", "Bay", 3, ["Chesapeake Bay"], "Chesapeake Bay is the largest estuary in the United States."],
  ["strait-of-gibraltar", "Strait of Gibraltar", "Strait", 2, ["Strait of Gibraltar"], "The Strait of Gibraltar separates Spain from Morocco."],
  ["bosporus", "Bosporus", "Strait", 2, ["Bosporus"], "The Bosporus runs through Istanbul, joining the Black Sea to the Sea of Marmara."],
  ["dardanelles", "Dardanelles", "Strait", 3, ["Dardanelles"], "The Dardanelles link the Sea of Marmara to the Aegean Sea."],
  ["sea-of-marmara", "Sea of Marmara", "Sea", 3, ["Sea of Marmara"], "The Sea of Marmara lies wholly within Turkey, between the Bosporus and the Dardanelles."],
  ["strait-of-malacca", "Strait of Malacca", "Strait", 2, ["Strait of Malacca"], "The Strait of Malacca, between the Malay Peninsula and Sumatra, is one of the world's busiest shipping lanes."],
  ["bab-el-mandeb", "Bab el Mandeb", "Strait", 3, ["Bab el Mandeb"], "Bab el Mandeb joins the Red Sea to the Gulf of Aden."],
  ["bass-strait", "Bass Strait", "Strait", 3, ["Bass Strait"], "Bass Strait separates Tasmania from mainland Australia."],
  ["cook-strait", "Cook Strait", "Strait", 3, ["Cook Strait"], "Cook Strait separates New Zealand's North and South Islands."],
  ["torres-strait", "Torres Strait", "Strait", 3, ["Torres Strait"], "Torres Strait lies between Cape York in Australia and New Guinea."],
  ["davis-strait", "Davis Strait", "Strait", 3, ["Davis Strait"], "Davis Strait lies between Greenland and Canada's Baffin Island."],
  ["strait-of-magellan", "Strait of Magellan", "Strait", 3, ["Estrecho de Magellanes"], "The Strait of Magellan cuts through the southern tip of South America."],
  ["denmark-strait", "Denmark Strait", "Strait", 3, ["Denmark Strait"], "Denmark Strait lies between Greenland and Iceland."],
  ["oresund", "Øresund", "Strait", 3, ["Øresund"], "A bridge and tunnel across the Øresund link Copenhagen and Malmö."],
  ["skagerrak", "Skagerrak", "Strait", 3, ["Skagerrak"], "The Skagerrak lies between southern Norway and the northern tip of Denmark."],
  ["kattegat", "Kattegat", "Strait", 3, ["Kattegat"], "The Kattegat lies between Denmark and Sweden."],
  ["korea-strait", "Korea Strait", "Strait", 3, ["Korea Strait"], "The Korea Strait lies between South Korea and the Japanese island of Kyushu."],
  ["straits-of-florida", "Straits of Florida", "Strait", 3, ["Straits of Florida"], "The Straits of Florida lie between the Florida Keys and Cuba."],
  ["lake-superior", "Lake Superior", "Lake", 1, ["Lake Superior"], "Lake Superior is the largest of the Great Lakes, and the largest freshwater lake by area."],
  ["lake-michigan", "Lake Michigan", "Lake", 2, ["Lake Michigan"], "Lake Michigan is the only Great Lake entirely within the United States."],
  ["lake-huron", "Lake Huron", "Lake", 2, ["Lake Huron"], "Lake Huron holds Manitoulin, the largest island in any lake on Earth."],
  ["lake-erie", "Lake Erie", "Lake", 2, ["Lake Erie"], "Lake Erie is the shallowest of the Great Lakes."],
  ["lake-ontario", "Lake Ontario", "Lake", 2, ["Lake Ontario"], "Lake Ontario, the smallest Great Lake by area, drains into the St. Lawrence River."],
  ["lake-victoria", "Lake Victoria", "Lake", 1, ["Lake Victoria"], "Lake Victoria, shared by Uganda, Kenya, and Tanzania, is the largest lake in Africa."],
  ["lake-tanganyika", "Lake Tanganyika", "Lake", 2, ["Lake Tanganyika"], "Lake Tanganyika is the longest freshwater lake in the world."],
  ["lake-baikal", "Lake Baikal", "Lake", 1, ["Lake Baikal"], "Lake Baikal in Siberia is the deepest lake on Earth."],
  ["lake-titicaca", "Lake Titicaca", "Lake", 2, ["Lago Titicaca"], "Lake Titicaca lies about 3,800 m up, on the border of Peru and Bolivia."],
  ["great-bear-lake", "Great Bear Lake", "Lake", 3, ["Great Bear Lake"], "Great Bear Lake is the largest lake entirely within Canada."],
  ["great-slave-lake", "Great Slave Lake", "Lake", 3, ["Great Slave Lake"], "Great Slave Lake is the deepest lake in North America."],
  ["lake-winnipeg", "Lake Winnipeg", "Lake", 3, ["Lake Winnipeg"], "Lake Winnipeg drains north through the Nelson River into Hudson Bay."],
  ["lake-ladoga", "Lake Ladoga", "Lake", 3, ["Lake Ladoga"], "Lake Ladoga, near St. Petersburg, is the largest lake wholly in Europe."],
  ["lake-onega", "Lake Onega", "Lake", 3, ["Lake Onega"], "Lake Onega, in northwest Russia, is the second-largest lake in Europe."],
  ["lake-chad", "Lake Chad", "Lake", 3, ["Lake Chad"], "Lake Chad has shrunk greatly since the 1960s."],
  ["lake-turkana", "Lake Turkana", "Lake", 3, ["Lake Turkana"], "Lake Turkana, in northern Kenya, is the world's largest permanent desert lake."],
  ["lake-nicaragua", "Lake Nicaragua", "Lake", 3, ["Lago de Nicaragua"], "Lake Nicaragua is the largest lake in Central America."],
  ["lake-balkhash", "Lake Balkhash", "Lake", 3, ["Lake Balkhash"], "Lake Balkhash in Kazakhstan is fresh at its western end and salty at its eastern end."],
  ["great-salt-lake", "Great Salt Lake", "Lake", 2, ["Great Salt Lake"], "Utah's Great Salt Lake is far saltier than the ocean."],
  ["lake-geneva", "Lake Geneva", "Lake", 3, ["Lake Geneva"], "Lake Geneva is shared by Switzerland and France."],
  ["lake-volta", "Lake Volta", "Lake", 3, ["Lake Volta"], "Lake Volta in Ghana is one of the largest reservoirs in the world by area."],
  ["vanern", "Lake Vänern", "Lake", 3, ["Vänern"], "Vänern is the largest lake in Sweden."],
  ["lake-maracaibo", "Lake Maracaibo", "Lake", 3, ["Lago de Maracaibo"], "Lake Maracaibo in Venezuela opens to the Caribbean through a narrow strait."],
  ["issyk-kul", "Issyk-Kul", "Lake", 3, ["Issyk-Kul"], "Issyk-Kul, high in Kyrgyzstan's mountains, rarely freezes despite its cold winters."],
  ["lake-kariba", "Lake Kariba", "Lake", 3, ["Lake Kariba"], "Lake Kariba, on the Zambezi between Zambia and Zimbabwe, was made by a dam finished in 1959."]
];

// ---------- Geometry ----------

var R = 6371.0088;
var d3;

function snapRing(coords) {
  var out = [];
  coords.forEach(function (c) {
    var p = [Math.round(c[0] * Q), Math.round(c[1] * Q)];
    var last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  });
  return out;
}

function polygonsOf(g) {
  if (g.type === "Polygon") return [g.coordinates];
  if (g.type === "MultiPolygon") return g.coordinates;
  return [];
}

function linesOf(g) {
  if (g.type === "LineString") return [g.coordinates];
  if (g.type === "MultiLineString") return g.coordinates;
  return [];
}

// Simplification tolerance (degrees) for a shape of this area: big shapes
// can lose more detail.
function tolFor(km2) {
  if (km2 > 2e6) return 0.08;
  if (km2 > 2e5) return 0.03;
  if (km2 > 2e4) return 0.015;
  return 0.006;
}

/*
 * Douglas-Peucker on a closed ring, never moving points on the date line
 * or at the poles: shapes cut along 180° (the Pacific) or closed along a
 * pole (the Arctic) need those corners, and the simplifier, which shrinks
 * longitude near the poles, would drop them.
 */
function simplifyKeeping(ring, tol) {
  var fixed = [];
  for (var i = 0; i < ring.length - 1; i++) {
    if (Math.abs(ring[i][0]) >= 179.99 * Q || Math.abs(ring[i][1]) >= 89.99 * Q) fixed.push(i);
  }
  if (!fixed.length) return shared.simplify(ring, tol);
  var n = ring.length - 1;
  var out = [];
  for (var f = 0; f < fixed.length; f++) {
    var a = fixed[f], b = f + 1 < fixed.length ? fixed[f + 1] : fixed[0] + n;
    var chain = [];
    for (var k = a; k <= b; k++) chain.push(ring[k % n]);
    var simple = chain.length > 2 ? shared.simplify(chain, tol) : chain;
    simple.slice(0, -1).forEach(function (p) { out.push(p); });
  }
  out.push(out[0].slice());
  return out;
}

/*
 * Polygons as encoded rings, simplified, wound for d3 (a polygon whose
 * spherical area is more than half the globe is the wrong way round), and
 * with slivers dropped.
 */
function encodeArea(polys) {
  // Some Natural Earth features hold the same polygon twice (Lake Volta):
  // keep one, or its area doubles and its segments all look shared.
  var seen = {};
  polys = polys.filter(function (poly) {
    var k = poly[0].map(function (p) { return p[0].toFixed(4) + "," + p[1].toFixed(4); }).sort().join(" ");
    if (seen[k]) return false;
    seen[k] = true;
    return true;
  });
  var areas = polys.map(function (p) {
    var a = d3.geoArea({ type: "Polygon", coordinates: p });
    return a > 2 * Math.PI ? 4 * Math.PI - a : a;
  });
  var km2All = areas.reduce(function (s, a) { return s + a; }, 0) * R * R;
  var tol = tolFor(km2All);
  var out = [];
  var kept = [];
  polys.forEach(function (poly, i) {
    // Bits under 0.2% of the shape (and under 50 km²) are dropped.
    if (areas[i] * R * R < Math.min(50, km2All * 0.002)) return;
    var rings = [];
    poly.forEach(function (ring, ri) {
      var r = snapRing(ring);
      if (r.length < 4) return;
      var first = r[0], last = r[r.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) r.push(first.slice());
      var s = simplifyKeeping(r, tol);
      if (s.length < 4) {
        if (ri === 0) rings = null;
        return;
      }
      if (rings) rings.push(s);
    });
    if (!rings || !rings.length) return;
    var geo = { type: "Polygon", coordinates: rings.map(function (r) { return r.map(function (p) { return [p[0] / Q, p[1] / Q]; }); }) };
    if (d3.geoArea(geo) > 2 * Math.PI) rings = rings.map(function (r) { return r.slice().reverse(); });
    out.push(rings.map(shared.encode));
    kept.push(rings.map(function (r) { return r.map(function (p) { return [p[0] / Q, p[1] / Q]; }); }));
  });
  return { encoded: out, polys: kept, km2: Math.round(km2All), edge: realEdges(polys, tol) };
}

/*
 * The shape's real outline, as open lines: every ring segment except
 * those along the date line or a pole (where Natural Earth cuts shapes)
 * and those shared by two of its own polygons (such as the equator between
 * the North and South Pacific). Used for "how far from the edge" and for
 * drawing the outline.
 */
function realEdges(polys, tol) {
  var rings = [];
  polys.forEach(function (poly) {
    poly.forEach(function (ring) {
      var r = snapRing(ring);
      var first = r[0], last = r[r.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) r.push(first.slice());
      if (r.length >= 4) rings.push(r);
    });
  });
  var key = function (a, b) {
    var ka = a[0] + "," + a[1], kb = b[0] + "," + b[1];
    return ka < kb ? ka + "|" + kb : kb + "|" + ka;
  };
  var count = {};
  rings.forEach(function (r) {
    for (var i = 1; i < r.length; i++) { var k = key(r[i - 1], r[i]); count[k] = (count[k] || 0) + 1; }
  });
  var cut = function (a, b) {
    if (Math.abs(a[0]) >= 179.99 * Q && Math.abs(b[0]) >= 179.99 * Q && (a[0] > 0) === (b[0] > 0)) return true;
    if (Math.abs(a[1]) >= 89.99 * Q && Math.abs(b[1]) >= 89.99 * Q) return true;
    return count[key(a, b)] > 1;
  };
  // Most shapes have no cuts: their rings are the outline, so none is
  // stored.
  var anyCut = rings.some(function (r) {
    for (var i = 1; i < r.length; i++) if (cut(r[i - 1], r[i])) return true;
    return false;
  });
  if (!anyCut) return null;
  var chains = [];
  rings.forEach(function (r) {
    var n = r.length - 1;
    // Start the walk at a cut, if the ring has one, so no chain wraps.
    var start = 0;
    for (var s0 = 0; s0 < n; s0++) if (cut(r[s0], r[s0 + 1])) { start = s0 + 1; break; }
    var cur = null;
    for (var j = 0; j < n; j++) {
      var a = r[(start + j) % n], b = r[(start + j + 1) % n];
      if (cut(a, b)) {
        if (cur && cur.length >= 2) chains.push(cur);
        cur = null;
        continue;
      }
      if (!cur) cur = [a];
      cur.push(b);
    }
    if (cur && cur.length >= 2) chains.push(cur);
  });
  return chains.map(function (c) { return shared.encode(shared.simplify(c, tol)); });
}

function inRing(p, ring) {
  var x = p[0], y = p[1], inside = false;
  for (var i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    var xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inPoly(p, poly) {
  if (!inRing(p, poly[0])) return false;
  for (var h = 1; h < poly.length; h++) if (inRing(p, poly[h])) return false;
  return true;
}

// Rough distance (degrees, longitude shrunk) from p to a polygon's edge.
function edgeDeg(p, poly) {
  var best = Infinity;
  var c = Math.cos(p[1] * Math.PI / 180);
  poly.forEach(function (ring) {
    for (var i = 1; i < ring.length; i++) {
      var a = ring[i - 1], b = ring[i];
      var ax = (a[0] - p[0]) * c, ay = a[1] - p[1], bx = (b[0] - p[0]) * c, by = b[1] - p[1];
      var dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
      var u = len ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
      var x = ax + u * dx, y = ay + u * dy;
      best = Math.min(best, Math.sqrt(x * x + y * y));
    }
  });
  return best;
}

/*
 * A label point well inside the largest polygon: a grid search for the
 * spot farthest from the edge, refined once.
 */
function labelPoint(polys) {
  var biggest = polys.slice().sort(function (a, b) {
    return d3.geoArea({ type: "Polygon", coordinates: b }) - d3.geoArea({ type: "Polygon", coordinates: a });
  })[0];
  var xs = biggest[0].map(function (p) { return p[0]; }), ys = biggest[0].map(function (p) { return p[1]; });
  var box = [Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys)];
  var best = null, bestD = -1;
  function search(b, n) {
    for (var i = 0; i <= n; i++) {
      for (var j = 0; j <= n; j++) {
        var p = [b[0] + (b[2] - b[0]) * i / n, b[1] + (b[3] - b[1]) * j / n];
        if (!inPoly(p, biggest)) continue;
        var d = edgeDeg(p, biggest);
        if (d > bestD) { bestD = d; best = p; }
      }
    }
  }
  search(box, 40);
  if (best) {
    var w = (box[2] - box[0]) / 20, h = (box[3] - box[1]) / 20;
    search([best[0] - w, best[1] - h, best[0] + w, best[1] + h], 20);
  }
  if (!best) best = biggest[0][0];
  return [Math.round(best[0] * 100) / 100, Math.round(best[1] * 100) / 100];
}

/*
 * Islands: [id, name, what, difficulty, Natural Earth names, fact, options]
 *   what     the prompt's label: Island or Islands
 *   names    1:10m region polygons (Island and Island group); NAME@REGION
 *            picks one of two features with the same name
 *   options  { the: true } for a name read with "the" (groups always are),
 *            { sub } for a line under the name when the name alone is
 *            ambiguous
 *
 * Left out on purpose: islands that share a name with a country round
 * (Iceland, Madagascar, Cuba, Sri Lanka, Jamaica, Cyprus, Malta,
 * Mauritius, Puerto Rico, Greenland, Ireland, Trinidad, and island
 * countries such as Japan or Fiji as groups), disputed or sensitive ones
 * (Taiwan, the Falklands / Malvinas, the Kurils, the Spratly and Paracel
 * Islands, the Chagos Archipelago, South Georgia and the South Sandwich
 * Islands, Socotra, Mayotte, Bougainville), islands of Antarctica (under
 * territorial claims), Fraser Island (renamed K'gari in 2023), and
 * Natural Earth "islands" that aren't (Labrador, Nova Scotia, the Darién
 * Gap, the Peloponnese).
 */
var ISLANDS = [
  // Large islands
  ["new-guinea", "New Guinea", "Island", 1, ["NEW GUINEA"], "New Guinea is the second-largest island on Earth, shared by Indonesia and Papua New Guinea."],
  ["borneo", "Borneo", "Island", 1, ["BORNEO"], "Borneo is the only island divided among three countries: Indonesia, Malaysia, and Brunei."],
  ["baffin-island", "Baffin Island", "Island", 2, ["BAFFIN ISLAND"], "Baffin Island, in Canada's Arctic, is the fifth-largest island in the world."],
  ["sumatra", "Sumatra", "Island", 1, ["SUMATRA"], "Sumatra is the largest island wholly in Indonesia, and the equator crosses it."],
  ["honshu", "Honshu", "Island", 1, ["HONSH\u00dc"], "Honshu is Japan's largest island, home to Tokyo, Osaka, and Kyoto."],
  ["victoria-island", "Victoria Island", "Island", 3, ["VICTORIA ISLAND"], "Victoria Island, in Canada's Arctic, is split between the Northwest Territories and Nunavut."],
  ["great-britain", "Great Britain", "Island", 1, ["GREAT BRITAIN"], "Great Britain holds England, Scotland, and Wales, and is Europe's largest island."],
  ["ellesmere-island", "Ellesmere Island", "Island", 3, ["ELLESMERE  ISLAND"], "Ellesmere Island is Canada's northernmost island, reaching past 83\u00b0N."],
  ["sulawesi", "Sulawesi", "Island", 2, ["SULAWESI"], "Sulawesi, in Indonesia, has an unusual shape: four long arms reaching into the sea."],
  ["south-island", "South Island", "Island", 2, ["SOUTH ISLAND"], "New Zealand's South Island is the larger of its two main islands, with the Southern Alps along its length.", { the: true, sub: "in New Zealand" }],
  ["java", "Java", "Island", 1, ["JAVA"], "Java, in Indonesia, is the most populous island on Earth, home to Jakarta."],
  ["north-island", "North Island", "Island", 2, ["NORTH ISLAND"], "New Zealand's North Island holds Auckland and the capital, Wellington.", { the: true, sub: "in New Zealand" }],
  ["newfoundland", "Newfoundland", "Island", 2, ["ISLAND OF NEWFOUNDLAND"], "Norse sailors reached Newfoundland about 1,000 years ago, at L'Anse aux Meadows."],
  ["luzon", "Luzon", "Island", 2, ["LUZON"], "Luzon is the largest island of the Philippines and home to Manila."],
  ["mindanao", "Mindanao", "Island", 2, ["MINDANAO"], "Mindanao is the Philippines' second-largest island, in the south of the country."],
  ["hokkaido", "Hokkaido", "Island", 2, ["HOKKAID\u00d6"], "Hokkaido is the northernmost of Japan's main islands; Sapporo is its largest city."],
  ["sakhalin", "Sakhalin", "Island", 2, ["SAKHALIN"], "Sakhalin, north of Japan's Hokkaido, is Russia's largest island."],
  ["hispaniola", "Hispaniola", "Island", 1, ["HISPANIOLA"], "Hispaniola, in the Caribbean, is shared by Haiti and the Dominican Republic."],
  ["banks-island", "Banks Island", "Island", 3, ["BANKS ISLAND"], "Banks Island, in Canada's Arctic, is home to a large share of the world's musk oxen."],
  ["tasmania", "Tasmania", "Island", 1, ["TASMANIA"], "Tasmania is an Australian state, across the Bass Strait from the mainland."],
  ["tierra-del-fuego", "Tierra del Fuego", "Island", 2, ["TIERRA DEL FUEGO"], "Tierra del Fuego, at the southern tip of South America, is shared by Argentina and Chile."],
  ["hainan", "Hainan", "Island", 2, ["HAINAN"], "Hainan is a tropical island province at China's southern edge."],
  ["kyushu", "Kyushu", "Island", 2, ["KY\u00dcSH\u00dc"], "Kyushu is the southernmost of Japan's four main islands."],
  ["shikoku", "Shikoku", "Island", 3, ["SHIKOKU"], "Shikoku is the smallest of Japan's four main islands."],
  ["vancouver-island", "Vancouver Island", "Island", 2, ["Vancouver Island"], "Vancouver Island holds Victoria, the capital of British Columbia; the city of Vancouver is on the mainland."],
  ["timor", "Timor", "Island", 2, ["TIMOR"], "Timor is divided between Timor-Leste and Indonesia."],
  // Europe
  ["sicily", "Sicily", "Island", 1, ["Sicilia"], "Sicily is the largest island in the Mediterranean, and home to Mount Etna."],
  ["sardinia", "Sardinia", "Island", 2, ["Sardegna"], "Sardinia, west of mainland Italy, is the Mediterranean's second-largest island."],
  ["corsica", "Corsica", "Island", 2, ["Corse"], "Corsica is a French island in the Mediterranean, where Napoleon was born."],
  ["crete", "Crete", "Island", 1, ["Crete"], "Crete is Greece's largest island, once the home of the Minoan civilization."],
  ["zealand", "Zealand", "Island", 3, ["Zealand"], "Zealand is Denmark's largest island, and home to Copenhagen."],
  ["mallorca", "Mallorca", "Island", 2, ["Mallorca"], "Mallorca is the largest of Spain's Balearic Islands."],
  ["ibiza", "Ibiza", "Island", 3, ["Ibiza"], "Ibiza is one of Spain's Balearic Islands, south-west of Mallorca."],
  ["gotland", "Gotland", "Island", 3, ["Gotland"], "Gotland is Sweden's largest island, out in the Baltic Sea."],
  ["saaremaa", "Saaremaa", "Island", 3, ["Saaremaa"], "Saaremaa is Estonia's largest island."],
  ["lesbos", "Lesbos", "Island", 3, ["Lesbos"], "Lesbos is a Greek island in the north-east Aegean, close to the coast of Turkey."],
  ["rhodes", "Rhodes", "Island", 2, ["Rhodes"], "Rhodes, a Greek island, was home to the Colossus, one of the Seven Wonders of the Ancient World."],
  ["madeira", "Madeira", "Island", 2, ["Madeira"], "Madeira, a Portuguese island in the Atlantic, gives its name to a fortified wine."],
  ["tenerife", "Tenerife", "Island", 2, ["Tenerife"], "Tenerife is the largest of the Canary Islands, and rises to Mount Teide, Spain's highest peak."],
  ["lofoten", "Lofoten", "Islands", 2, ["Lofoten"], "Lofoten, in northern Norway, is known for steep peaks rising straight from the sea."],
  ["jan-mayen", "Jan Mayen", "Island", 3, ["Jan Mayen"], "Jan Mayen is a remote Norwegian island in the Arctic, crowned by the volcano Beerenberg."],
  ["svalbard", "Svalbard", "Islands", 2, ["SVALBARD"], "Svalbard is a Norwegian archipelago in the Arctic, home to the Global Seed Vault."],
  ["novaya-zemlya", "Novaya Zemlya", "Islands", 3, ["NOVAYA ZEMLYA"], "Novaya Zemlya, in Russia's Arctic, was the site of the largest nuclear test ever, in 1961."],
  ["franz-josef-land", "Franz Josef Land", "Islands", 3, ["FRANZ JOSEF LAND"], "Franz Josef Land is a Russian archipelago, one of the northernmost in the world."],
  ["outer-hebrides", "Outer Hebrides", "Islands", 3, ["Outer Hebrides"], "The Outer Hebrides, off Scotland's west coast, are a stronghold of the Gaelic language."],
  ["shetland", "Shetland", "Islands", 2, ["Shetland Is."], "Shetland is the northernmost part of the United Kingdom."],
  ["orkney", "Orkney", "Islands", 2, ["Orkney Is."], "Orkney, off Scotland's north coast, holds Neolithic sites such as Skara Brae."],
  ["frisian-islands", "Frisian Islands", "Islands", 3, ["Frisian Is."], "The Frisian Islands line the North Sea coast of the Netherlands, Germany, and Denmark."],
  ["cyclades", "Cyclades", "Islands", 2, ["Cyclades"], "The Cyclades are a ring of Greek islands in the Aegean, including Mykonos and Santorini."],
  ["ionian-islands", "Ionian Islands", "Islands", 3, ["Ionian Is."], "The Ionian Islands lie off Greece's west coast; Corfu is the best known."],
  ["azores", "Azores", "Islands", 2, ["A\u00c7ORES"], "The Azores are Portuguese islands in the mid-Atlantic, on the Mid-Atlantic Ridge."],
  ["canary-islands", "Canary Islands", "Islands", 1, ["ISLAS CANARIAS"], "The Canary Islands are a Spanish archipelago off north-west Africa."],
  // Asia
  ["jeju", "Jeju", "Island", 2, ["Cheju I."], "Jeju, off South Korea's south coast, is a volcanic island topped by Hallasan."],
  ["bali", "Bali", "Island", 1, ["Bali"], "Bali is mostly Hindu, unlike the rest of Indonesia."],
  ["lombok", "Lombok", "Island", 3, ["Lombok"], "Lombok lies just east of Bali, across the Lombok Strait."],
  ["flores", "Flores", "Island", 3, ["Flores@Asia"], "Flores lies just east of Komodo, and Komodo dragons live on both.", { sub: "in Indonesia" }],
  ["palawan", "Palawan", "Island", 2, ["Palawan"], "Palawan is the long, thin island at the Philippines' western edge."],
  ["leyte", "Leyte", "Island", 3, ["Leyte"], "Leyte, in the Philippines, gave its name to one of the largest naval battles in history, in 1944."],
  ["phuket", "Phuket", "Island", 2, ["Phuket I."], "Phuket is Thailand's largest island, on the Andaman Sea."],
  ["okinawa", "Okinawa", "Island", 2, ["Okinawa"], "Okinawa is the largest of Japan's Ryukyu Islands."],
  ["ryukyu-islands", "Ryukyu Islands", "Islands", 3, ["RY\u00dcKY\u00dc ISLANDS"], "The Ryukyu Islands stretch about 1,000 km south-west from Kyushu."],
  ["maluku-islands", "Maluku Islands", "Islands", 2, ["MOLUCCAS"], "Indonesia's Maluku Islands are the original Spice Islands, home of nutmeg and cloves."],
  ["andaman-islands", "Andaman Islands", "Islands", 2, ["ANDAMAN ISLANDS"], "The Andaman Islands, in the Bay of Bengal, are part of India."],
  ["nicobar-islands", "Nicobar Islands", "Islands", 3, ["NICOBAR ISLANDS"], "The Nicobar Islands are part of India, south of the Andamans."],
  ["lakshadweep", "Lakshadweep", "Islands", 3, ["Laccadive Islands"], "Lakshadweep, a scatter of coral islands off India's south-west coast, is its smallest union territory."],
  ["wrangel-island", "Wrangel Island", "Island", 3, ["Wrangel I."], "Wrangel Island, in Russia's Arctic, was home to the last known mammoths, about 4,000 years ago."],
  // Africa and the Indian Ocean
  ["zanzibar", "Zanzibar", "Island", 2, ["Zanzibar I."], "Zanzibar, off Tanzania, was long a center of the spice trade, especially in cloves."],
  ["bioko", "Bioko", "Island", 3, ["Bioko"], "Bioko is part of Equatorial Guinea, though it lies much closer to Cameroon."],
  ["reunion", "R\u00e9union", "Island", 2, ["Reunion"], "R\u00e9union, a French island east of Madagascar, has one of the world's most active volcanoes."],
  ["bijagos", "Bijag\u00f3s Islands", "Islands", 3, ["Arquip\u00e9lago dos Bijag\u00f3s"], "The Bijag\u00f3s are an archipelago of about 88 islands off Guinea-Bissau."],
  ["kerguelen", "Kerguelen Islands", "Islands", 3, ["\u00celes Kerguelen"], "The Kerguelen Islands, French islands in the far south of the Indian Ocean, are among the most remote on Earth."],
  // The Americas
  ["long-island", "Long Island", "Island", 2, ["Long I."], "Long Island stretches east from New York City, and holds Brooklyn and Queens."],
  ["cape-breton-island", "Cape Breton Island", "Island", 3, ["Cape Breton Island"], "Cape Breton Island is part of Nova Scotia, on Canada's Atlantic coast."],
  ["prince-edward-island", "Prince Edward Island", "Island", 2, ["Prince Edward I."], "Prince Edward Island is Canada's smallest province, linked to the mainland by the Confederation Bridge."],
  ["kodiak-island", "Kodiak Island", "Island", 3, ["Kodiak Island"], "Kodiak Island, in Alaska, gives its name to the Kodiak bear, one of the largest bears."],
  ["devon-island", "Devon Island", "Island", 3, ["Devon Island"], "Devon Island, in Canada's Arctic, is the largest uninhabited island on Earth."],
  ["haida-gwaii", "Haida Gwaii", "Islands", 3, ["Haida Gwaii"], "Haida Gwaii, off British Columbia, is the homeland of the Haida people."],
  ["alexander-archipelago", "Alexander Archipelago", "Islands", 3, ["Alexander Archipelago"], "The Alexander Archipelago lines the coast of Alaska's panhandle."],
  ["aleutian-islands", "Aleutian Islands", "Islands", 2, ["ALEUTIAN ISLANDS"], "The Aleutian Islands curve west from Alaska for about 1,900 km."],
  ["chiloe", "Chilo\u00e9", "Island", 3, ["Isla de Chilo\u00e9"], "Chilo\u00e9, off southern Chile, is known for its wooden churches."],
  ["marajo", "Maraj\u00f3", "Island", 3, ["Ilha de Maraj\u00f3"], "Maraj\u00f3 sits at the mouth of the Amazon and is about the size of Switzerland."],
  ["galapagos", "Gal\u00e1pagos Islands", "Islands", 1, ["ARCHIPI\u00c9LAGO DE COL\u00d3N"], "The Gal\u00e1pagos Islands, part of Ecuador, shaped Charles Darwin's thinking on evolution."],
  ["juan-fernandez", "Juan Fern\u00e1ndez Islands", "Islands", 3, ["Islas Juan Fernandez"], "Chile's Juan Fern\u00e1ndez Islands were home to the castaway whose story inspired Robinson Crusoe."],
  // The Pacific
  ["hawaii-island", "Hawai\u02bbi Island", "Island", 1, ["Hawai\u2018i"], "Hawai\u02bbi Island, the Big Island, holds the volcanoes Mauna Kea and K\u012blauea."],
  ["maui", "Maui", "Island", 2, ["Maui"], "Maui, in Hawai\u02bbi, rises to the volcano Haleakal\u0101."],
  ["oahu", "O\u02bbahu", "Island", 2, ["O\u2018ahu"], "O\u02bbahu, in Hawai\u02bbi, holds Honolulu and Pearl Harbor."],
  ["kauai", "Kaua\u02bbi", "Island", 3, ["Kaua\u2018i"], "Kaua\u02bbi, Hawai\u02bbi's Garden Isle, is known for the cliffs of the N\u0101 Pali Coast."],
  ["tahiti", "Tahiti", "Island", 2, ["Tahiti"], "Tahiti is the largest island of French Polynesia."],
  ["bora-bora", "Bora Bora", "Island", 2, ["Bora Bora"], "Bora Bora, in French Polynesia, is ringed by a lagoon and a barrier reef."],
  ["tuamotu", "Tuamotu Islands", "Islands", 3, ["ARCHIPEL DES TUAMOTU"], "The Tuamotus, in French Polynesia, are the largest chain of atolls in the world."],
  ["marquesas", "Marquesas Islands", "Islands", 3, ["\u00ceLES MARQUESAS"], "The Marquesas, in French Polynesia, are among the island groups farthest from any continent."],
  ["guadalcanal", "Guadalcanal", "Island", 3, ["Guadalcanal"], "Guadalcanal holds Honiara, the capital of the Solomon Islands."],
  ["viti-levu", "Viti Levu", "Island", 3, ["Viti Levu"], "Viti Levu is Fiji's largest island, and home to the capital, Suva."],
  ["new-britain", "New Britain", "Island", 3, ["NEW BRITAIN"], "New Britain is the largest island of Papua New Guinea's Bismarck Archipelago."],
  ["kangaroo-island", "Kangaroo Island", "Island", 3, ["Kangaroo I."], "Kangaroo Island, off South Australia, is the country's third-largest island."],
  ["chatham-islands", "Chatham Islands", "Islands", 3, ["Chatham Islands"], "The Chatham Islands lie about 800 km east of New Zealand's mainland."],
  ["polynesia", "Polynesia", "Islands", 2, ["POLYNESIA"], "Polynesia is a vast triangle of islands with corners at Hawai\u02bbi, New Zealand, and Easter Island."],
  ["melanesia", "Melanesia", "Islands", 2, ["MELANESIA"], "Melanesia stretches from New Guinea east to Fiji."]
];

// ---------- Building ----------

function byName(features, key) {
  var map = {};
  features.forEach(function (f) {
    var n = f.properties[key];
    if (!n) return;
    (map[n] = map[n] || []).push(f);
  });
  return map;
}

function buildWater(problems) {
  var marine = byName(source("marine").features.filter(function (f) { return f.properties.featurecla !== "river"; }), "name");
  var lakes = byName(source("lakes").features, "name");
  return WATER.map(function (w) {
    var feats = [];
    w[4].forEach(function (n) {
      var list = w[2] === "Lake" ? lakes[n] || marine[n] : marine[n];
      if (!list) problems.push("water " + w[0] + ": no Natural Earth feature named " + n);
      else feats = feats.concat(list);
    });
    var polys = [];
    feats.forEach(function (f) { polys = polys.concat(polygonsOf(f.geometry)); });
    if (!polys.length) return null;
    var area = encodeArea(polys);
    if (!area.encoded.length) {
      problems.push("water " + w[0] + ": nothing left after simplifying");
      return null;
    }
    return {
      id: w[0], name: w[1], what: w[2], difficulty: w[3], fact: w[5],
      // How the name reads in a sentence: "the Ross Sea", but "Lake Volta".
      the: !(w[2] === "Lake" && w[1] !== "Great Salt Lake") || undefined,
      at: labelPoint(area.polys), km2: area.km2, area: area.encoded, edge: area.edge || undefined
    };
  }).filter(Boolean);
}

function buildIslands(problems) {
  var regions = source("regions").features.filter(function (f) { return /^Island/.test(f.properties.FEATURECLA); });
  var named = byName(regions, "NAME");
  return ISLANDS.map(function (w) {
    var opts = w[6] || {};
    var feats = [];
    w[4].forEach(function (n) {
      var parts = n.split("@");
      var list = (named[parts[0]] || []).filter(function (f) { return !parts[1] || f.properties.REGION === parts[1]; });
      if (list.length !== 1) problems.push("islands " + w[0] + ": " + list.length + " Natural Earth features named " + n);
      else feats.push(list[0]);
    });
    var polys = [];
    feats.forEach(function (f) { polys = polys.concat(polygonsOf(f.geometry)); });
    if (!polys.length) return null;
    var area = encodeArea(polys);
    if (!area.encoded.length) {
      problems.push("islands " + w[0] + ": nothing left after simplifying");
      return null;
    }
    // "the Azores", "the Outer Hebrides", but "Svalbard" and "Borneo".
    var the = opts.the !== undefined ? opts.the : w[2] === "Islands" && /(Islands|Archipelago|s)$/.test(w[1]);
    return {
      id: w[0], name: w[1], what: w[2], difficulty: w[3], fact: w[5], sub: opts.sub || undefined,
      the: the || undefined,
      at: labelPoint(area.polys), km2: area.km2, area: area.encoded, edge: area.edge || undefined
    };
  }).filter(Boolean);
}

function main() {
  d3 = require(path.join(ROOT, "node_modules/d3-geo"));
  var problems = [];
  var data = {
    source: "Natural Earth 1:10m marine areas and regions, 1:50m lakes, 1:10m rivers and elevation points (public domain)",
    q: Q,
    water: buildWater(problems),
    islands: buildIslands(problems)
  };
  if (problems.length) {
    console.error(problems.join("\n"));
    process.exit(1);
  }
  var body = JSON.stringify(data);
  var out = [
    "/*",
    " * Bearings: seas, lakes, islands, mountain ranges, rivers, and peaks",
    " * for the Water, Island, and Peaks and rivers modes. Shapes and points",
    " * are from Natural Earth (public domain, naturalearthdata.com); names,",
    " * difficulty, and facts were written for cebear. Made by",
    " * scripts/build-bearings-geo.js. Don't edit by hand: rerun the script.",
    " */",
    "(function (root) {",
    "  \"use strict\";",
    "  var data = " + body + ";",
    "  if (typeof module === \"object\" && module.exports) module.exports = data;",
    "  else root.CB_BEARINGS_GEO = data;",
    "})(typeof self !== \"undefined\" ? self : this);",
    ""
  ].join("\n");
  fs.writeFileSync(path.join(ROOT, "games/bearings/geo.js"), out);
  console.log("Water   " + data.water.length);
  console.log("Islands " + data.islands.length);
  console.log("geo.js  " + (out.length / 1024).toFixed(0) + " KB");
}

main();
