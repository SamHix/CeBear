/*
 * Fulcrum rules, with no page code, so they can be tested in Node.
 *
 * Each object is a flat side view made of parts. A part weighs its area
 * times its material's density, so the balance point is the weighted
 * average of the parts' centers. The player slides a support along the
 * object and lets go: within 2 percent of the length it stays level,
 * otherwise it tips toward the heavy side until it hits the table.
 *
 * Objects can be dealt mirrored (key "fc-001~m"), which moves the balance
 * point to the other side.
 *
 * Saved round: { ids: [5 keys], picks: [support positions, 0 to 1] }
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.FulcrumCore = api;
})(this, function () {
  "use strict";

  var ROUND = 5;
  var PER = 200;
  var MAX_ROUND = ROUND * PER;
  // Within this fraction of the length, it balances and scores full marks.
  var BALANCED = 0.02;
  // This far off (as a fraction of the length), or more, scores 0.
  var ZERO_AT = 0.3;
  // The table sits this fraction of the length below the object's lowest
  // point, so tipping objects turn a visible amount before they land.
  var CLEARANCE = 0.1;
  // Objects that would turn further than this have fallen off the support.
  var MAX_TILT = 75 * Math.PI / 180;
  var MIRROR = "~m";
  // Real tips last a tenth of a second or so; this slows them to watch.
  var SLOW = 4;

  // Same seeded helpers as js/core.js, kept here so this file stands alone.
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

  function num(n) {
    return typeof n === "number" && isFinite(n);
  }

  function pos(n) {
    return num(n) && n > 0;
  }

  // ---------- Part geometry ----------

  function validPart(p, mats) {
    if (!p || typeof p !== "object" || !mats[p.m] || !num(p.x) || !num(p.y)) return false;
    if (p.s === "r") return pos(p.w) && pos(p.h);
    if (p.s === "t") return pos(p.w) && pos(p.h1) && pos(p.h2);
    if (p.s === "c") return pos(p.r);
    if (p.s === "e") return pos(p.rx) && pos(p.ry);
    if (p.s === "o") return pos(p.r) && pos(p.t) && p.t < p.r;
    return false;
  }

  function area(p) {
    if (p.s === "r") return p.w * p.h;
    if (p.s === "t") return p.w * (p.h1 + p.h2) / 2;
    if (p.s === "c") return Math.PI * p.r * p.r;
    if (p.s === "e") return Math.PI * p.rx * p.ry;
    return Math.PI * (p.r * p.r - (p.r - p.t) * (p.r - p.t));
  }

  // Center of area. A taper's center leans toward its taller end.
  function centroid(p) {
    if (p.s === "r") return { x: p.x + p.w / 2, y: p.y };
    if (p.s === "t") return { x: p.x + p.w * (p.h1 + 2 * p.h2) / (3 * (p.h1 + p.h2)), y: p.y };
    return { x: p.x, y: p.y };
  }

  function xRange(p) {
    if (p.s === "r" || p.s === "t") return [p.x, p.x + p.w];
    if (p.s === "e") return [p.x - p.rx, p.x + p.rx];
    return [p.x - p.r, p.x + p.r];
  }

  // Half the part's height at a point along it, or -1 outside it.
  function halfHeight(p, x) {
    var range = xRange(p);
    if (x < range[0] - 1e-9 || x > range[1] + 1e-9) return -1;
    if (p.s === "r") return p.h / 2;
    if (p.s === "t") return (p.h1 + (p.h2 - p.h1) * (x - p.x) / p.w) / 2;
    if (p.s === "e") return p.ry * Math.sqrt(Math.max(0, 1 - Math.pow((x - p.x) / p.rx, 2)));
    return Math.sqrt(Math.max(0, p.r * p.r - (x - p.x) * (x - p.x)));
  }

  // Strictly inside a part (edges don't count), for the overlap check.
  function inside(p, x, y) {
    var dx = x - p.x;
    var dy = y - p.y;
    if (p.s === "c") return dx * dx + dy * dy < p.r * p.r - 1e-9;
    if (p.s === "e") return (dx * dx) / (p.rx * p.rx) + (dy * dy) / (p.ry * p.ry) < 1 - 1e-9;
    if (p.s === "o") {
      var d2 = dx * dx + dy * dy;
      return d2 < p.r * p.r - 1e-9 && d2 > (p.r - p.t) * (p.r - p.t) + 1e-9;
    }
    var hh = halfHeight(p, x);
    return x > p.x + 1e-9 && x < p.x + p.w - 1e-9 && Math.abs(dy) < hh - 1e-9;
  }

  // Points around a part's outline, used to find where it hits the table.
  function outline(p) {
    var pts = [];
    var i;
    if (p.s === "r" || p.s === "t") {
      var hl = p.s === "r" ? p.h : p.h1;
      var hr = p.s === "r" ? p.h : p.h2;
      pts.push({ x: p.x, y: p.y - hl / 2 }, { x: p.x, y: p.y + hl / 2 }, { x: p.x + p.w, y: p.y - hr / 2 }, { x: p.x + p.w, y: p.y + hr / 2 });
    } else {
      var rx = p.s === "e" ? p.rx : p.r;
      var ry = p.s === "e" ? p.ry : p.r;
      for (i = 0; i < 24; i++) {
        var a = i / 24 * Math.PI * 2;
        pts.push({ x: p.x + rx * Math.cos(a), y: p.y + ry * Math.sin(a) });
      }
    }
    return pts;
  }

  function mirrorPart(p, len) {
    var q = {};
    for (var k in p) q[k] = p[k];
    if (p.s === "r") q.x = len - p.x - p.w;
    else if (p.s === "t") {
      q.x = len - p.x - p.w;
      q.h1 = p.h2;
      q.h2 = p.h1;
    } else q.x = len - p.x;
    return q;
  }

  // ---------- Objects ----------

  // Works out an object's size, weight, and balance point, with x moved so
  // the object starts at 0. Returns null if any part is broken.
  function prepare(raw, mats) {
    if (!raw || typeof raw !== "object" || typeof raw.id !== "string" || typeof raw.name !== "string" || !Array.isArray(raw.parts) || !raw.parts.length) return null;
    if (!raw.parts.every(function (p) { return validPart(p, mats); })) return null;
    var minX = Infinity;
    var maxX = -Infinity;
    raw.parts.forEach(function (p) {
      var range = xRange(p);
      minX = Math.min(minX, range[0]);
      maxX = Math.max(maxX, range[1]);
    });
    var parts = raw.parts.map(function (p) {
      var q = {};
      for (var k in p) q[k] = p[k];
      q.x = p.x - minX;
      return q;
    });
    return measure({ id: raw.id, name: raw.name, parts: parts, length: maxX - minX });
  }

  function measure(obj) {
    var mass = 0;
    var mx = 0;
    var my = 0;
    var minY = Infinity;
    var maxY = -Infinity;
    obj.parts.forEach(function (p) {
      var w = area(p) * p.density;
      var c = centroid(p);
      mass += w;
      mx += w * c.x;
      my += w * c.y;
      outline(p).forEach(function (pt) {
        minY = Math.min(minY, pt.y);
        maxY = Math.max(maxY, pt.y);
      });
    });
    obj.mass = mass;
    obj.com = { x: mx / mass, y: my / mass };
    obj.balance = obj.com.x / obj.length;
    obj.minY = minY;
    obj.maxY = maxY;
    obj.tableY = minY - CLEARANCE * obj.length;
    return obj;
  }

  function mirror(obj) {
    return measure({
      id: obj.id + MIRROR,
      name: obj.name,
      mirrored: true,
      parts: obj.parts.map(function (p) { return mirrorPart(p, obj.length); }),
      length: obj.length
    });
  }

  // { materials: { id: material }, byId: { id: object }, all: [ids],
  //   keys: [ids and mirrored ids] }. Broken objects are skipped.
  function load(data) {
    var bank = { materials: {}, byId: {}, all: [], keys: [] };
    if (!data || typeof data !== "object") return bank;
    (Array.isArray(data.materials) ? data.materials : []).forEach(function (m) {
      if (m && typeof m.id === "string" && typeof m.name === "string" && pos(m.density)) bank.materials[m.id] = m;
    });
    (Array.isArray(data.objects) ? data.objects : []).forEach(function (raw) {
      if (!raw || bank.byId[raw.id]) return;
      var withDensity = raw && Array.isArray(raw.parts) ? {
        id: raw.id,
        name: raw.name,
        parts: raw.parts.map(function (p) {
          var q = {};
          for (var k in p) q[k] = p[k];
          if (p && bank.materials[p.m]) q.density = bank.materials[p.m].density;
          return q;
        })
      } : raw;
      var obj = prepare(withDensity, bank.materials);
      if (!obj) return;
      bank.byId[obj.id] = obj;
      bank.all.push(obj.id);
    });
    bank.all.forEach(function (id) { bank.keys.push(id, id + MIRROR); });
    return bank;
  }

  var cache = {};

  // The object for a key, mirrored if the key says so.
  function get(bank, key) {
    if (typeof key !== "string") return null;
    var mirrored = key.slice(-MIRROR.length) === MIRROR;
    var base = bank.byId[mirrored ? key.slice(0, -MIRROR.length) : key];
    if (!base) return null;
    if (!mirrored) return base;
    if (!cache[key] || cache[key].source !== base) cache[key] = { source: base, obj: mirror(base) };
    return cache[key].obj;
  }

  // The underside of the object at x (y of its lowest edge there), or
  // null where nothing covers that point.
  function bottomAt(obj, x) {
    var low = null;
    obj.parts.forEach(function (p) {
      var hh = halfHeight(p, x);
      if (hh < 0) return;
      var y = p.y - hh;
      if (low === null || y < low) low = y;
    });
    return low;
  }

  // ---------- Letting go ----------

  // What happens when the support is at `pick` (0 to 1 along the length).
  // { balanced, dir (1 = right end drops, -1 = left), angle (radians),
  //   fell (true if it slid off the support), drop (how far it then
  //   slides down), pivot: { x, y }, gap }
  function release(obj, pick) {
    var p = Math.max(0, Math.min(1, pick));
    var px = p * obj.length;
    var py = bottomAt(obj, px);
    if (py === null) py = 0;
    var gap = Math.abs(p - obj.balance);
    var result = { balanced: gap <= BALANCED, dir: obj.com.x >= px ? 1 : -1, angle: 0, fell: false, drop: 0, pivot: { x: px, y: py }, gap: gap };
    if (result.balanced) return result;
    var pts = [];
    obj.parts.forEach(function (part) { pts = pts.concat(outline(part)); });
    var dir = result.dir;
    function lowest(theta) {
      var s = Math.sin(theta);
      var co = Math.cos(theta);
      var low = Infinity;
      pts.forEach(function (pt) {
        var dx = pt.x - px;
        var dy = pt.y - py;
        low = Math.min(low, py - dir * dx * s + dy * co);
      });
      return low;
    }
    // Too close to the heavy end to land: it turns as far as it can and
    // slides down off the support onto the table.
    if (lowest(MAX_TILT) > obj.tableY) {
      result.angle = MAX_TILT;
      result.fell = true;
      result.drop = lowest(MAX_TILT) - obj.tableY;
      return result;
    }
    var lo = 0;
    var hi = MAX_TILT;
    for (var i = 0; i < 40; i++) {
      var mid = (lo + hi) / 2;
      if (lowest(mid) > obj.tableY) lo = mid;
      else hi = mid;
    }
    result.angle = hi;
    return result;
  }

  // How long the tip takes, in seconds, from a simple model: the object
  // swings about the support under its own weight. Shown in slow motion
  // and kept between 0.45 and 1.6 seconds, so a near miss tips slowly and
  // a big miss falls fast.
  function tipTime(obj, res) {
    if (res.balanced) return 0;
    var inertia = 0;
    obj.parts.forEach(function (p) {
      var c = centroid(p);
      var w = area(p) * p.density;
      inertia += w * (Math.pow(c.x - res.pivot.x, 2) + Math.pow(c.y - res.pivot.y, 2));
    });
    var torque = obj.mass * 981 * Math.abs(obj.com.x - res.pivot.x);
    var accel = torque / Math.max(inertia, 1e-9);
    var t = SLOW * Math.sqrt(2 * res.angle / accel);
    return Math.max(0.45, Math.min(1.6, t));
  }

  // Where the support starts for an object: a spot picked from its key,
  // between 10 and 90 percent, that says nothing about the answer.
  function startPick(key) {
    return Math.round((0.1 + 0.8 * mulberry32(hash("fulcrum:start:" + key))()) * 1000) / 1000;
  }

  // ---------- Scoring ----------

  function points(gap) {
    if (!num(gap) || gap < 0) return 0;
    if (gap <= BALANCED) return PER;
    return Math.min(PER - 1, Math.round(PER * Math.pow(Math.max(0, 1 - gap / ZERO_AT), 1.5)));
  }

  function pickPoints(obj, pick) {
    return points(Math.abs(pick - obj.balance));
  }

  function percent(f) {
    return Math.max(1, Math.round(f * 100));
  }

  // "Balanced!" or "The balance point was 6% of the length to the right."
  function verdict(obj, pick) {
    var gap = Math.abs(pick - obj.balance);
    if (gap <= BALANCED) return "Balanced!";
    return "The balance point was " + percent(gap) + "% of the length to the " + (obj.balance > pick ? "right" : "left") + ".";
  }

  function total(round, bank) {
    var sum = 0;
    round.picks.forEach(function (pick, i) {
      var obj = get(bank, round.ids[i]);
      if (obj) sum += pickPoints(obj, pick);
    });
    return sum;
  }

  function bucket(sum) {
    return Math.max(0, Math.min(4, Math.floor(sum / 200)));
  }

  function emoji(p) {
    return p >= 160 ? "🟩" : p >= 100 ? "🟨" : p >= 40 ? "🟧" : "🟥";
  }

  function shareRow(round, bank) {
    return round.ids.map(function (id, i) {
      var obj = get(bank, id);
      return i < round.picks.length && obj ? emoji(pickPoints(obj, round.picks[i])) : "⬜";
    }).join("");
  }

  function verdictTitle(sum) {
    return sum >= 900 ? "Perfectly poised!" : sum >= 700 ? "Steady hands" : sum >= 500 ? "Mostly balanced" : sum >= 300 ? "A bit wobbly" : "Timber!";
  }

  // Describes how heavy a material is, for the legend.
  function heaviness(density) {
    if (density < 0.1) return { dots: 1, word: "very light" };
    if (density < 0.6) return { dots: 2, word: "light" };
    if (density < 1.5) return { dots: 3, word: "medium" };
    if (density < 4) return { dots: 4, word: "heavy" };
    return { dots: 5, word: "very heavy" };
  }

  // Materials in an object, lightest first.
  function materialsOf(obj, bank) {
    var seen = {};
    var list = [];
    obj.parts.forEach(function (p) {
      if (seen[p.m]) return;
      seen[p.m] = true;
      list.push(bank.materials[p.m]);
    });
    return list.sort(function (a, b) { return a.density - b.density; });
  }

  // ---------- Dealing ----------

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  // Daily rounds deal every object once in a shuffled order, five a day;
  // each one is mirrored or not by the same seed.
  function dailyIds(bank, day) {
    var perCycle = Math.floor(bank.all.length / ROUND);
    if (perCycle < 1) return bank.all.slice(0, ROUND);
    var cycle = Math.floor(day / perCycle);
    var rand = mulberry32(hash("fulcrum:" + cycle));
    var order = shuffle(bank.all, rand).map(function (id) { return rand() < 0.5 ? id + MIRROR : id; });
    var start = mod(day, perCycle) * ROUND;
    return order.slice(start, start + ROUND);
  }

  function knownKeys(list, bank) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    return list.filter(function (key) {
      if (!get(bank, key) || seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function validPick(n) {
    return num(n) && n >= 0 && n <= 1;
  }

  function cleanRound(raw, bank) {
    if (!raw || typeof raw !== "object" || !Array.isArray(raw.ids) || raw.ids.length !== ROUND) return null;
    var ids = knownKeys(raw.ids, bank);
    if (ids.length !== ROUND) return null;
    var picks = [];
    if (Array.isArray(raw.picks)) {
      for (var i = 0; i < raw.picks.length && i < ROUND; i++) {
        if (!validPick(raw.picks[i])) break;
        picks.push(raw.picks[i]);
      }
    }
    return { ids: ids, picks: picks };
  }

  function sameIds(a, b) {
    return a.length === b.length && a.every(function (id, i) { return id === b[i]; });
  }

  function done(round) {
    return round.picks.length >= round.ids.length;
  }

  // Practice deals every object, both ways round, before anything repeats.
  function cleanDeck(raw, bank, rand) {
    if (raw && typeof raw === "object" && Array.isArray(raw.order) && typeof raw.pos === "number") {
      var order = knownKeys(raw.order, bank);
      if (order.length === bank.keys.length && raw.order.length === order.length && raw.pos >= 0 && raw.pos <= order.length && Math.floor(raw.pos) === raw.pos) {
        return { order: order, pos: raw.pos };
      }
    }
    return { order: spread(shuffle(bank.keys, rand)), pos: 0 };
  }

  // Keeps an object and its mirror image out of the same round.
  function spread(order) {
    var out = order.slice();
    for (var i = 0; i < out.length; i++) {
      var start = i - (i % ROUND);
      var base = out[i].replace(MIRROR, "");
      for (var j = start; j < i; j++) {
        if (out[j].replace(MIRROR, "") === base) {
          for (var k = start + ROUND; k < out.length; k++) {
            var other = out[k].replace(MIRROR, "");
            var clash = false;
            for (var n = start; n < start + ROUND && n < out.length; n++) {
              if (n !== i && out[n].replace(MIRROR, "") === other) clash = true;
            }
            if (!clash) {
              var tmp = out[i];
              out[i] = out[k];
              out[k] = tmp;
              break;
            }
          }
          break;
        }
      }
    }
    return out;
  }

  function dealPractice(deck, bank, rand) {
    var ids = deck.order.slice(deck.pos, deck.pos + ROUND);
    var pos = deck.pos + ids.length;
    var order = deck.order;
    if (ids.length < ROUND) {
      var used = ids.map(function (k) { return k.replace(MIRROR, ""); });
      var rest = shuffle(bank.keys.filter(function (k) { return used.indexOf(k.replace(MIRROR, "")) === -1; }), rand);
      var more = [];
      rest.forEach(function (k) {
        var b = k.replace(MIRROR, "");
        if (more.length + ids.length < ROUND && used.indexOf(b) === -1) {
          more.push(k);
          used.push(b);
        }
      });
      ids = ids.concat(more);
      order = ids.concat(spread(shuffle(bank.keys.filter(function (k) { return ids.indexOf(k) === -1; }), rand)));
      pos = ROUND;
    }
    return { ids: ids, deck: { order: order, pos: pos } };
  }

  return {
    ROUND: ROUND,
    PER: PER,
    MAX_ROUND: MAX_ROUND,
    BALANCED: BALANCED,
    MIRROR: MIRROR,
    hash: hash,
    mulberry32: mulberry32,
    area: area,
    centroid: centroid,
    inside: inside,
    xRange: xRange,
    outline: outline,
    halfHeight: halfHeight,
    load: load,
    get: get,
    bottomAt: bottomAt,
    release: release,
    tipTime: tipTime,
    startPick: startPick,
    points: points,
    pickPoints: pickPoints,
    verdict: verdict,
    total: total,
    bucket: bucket,
    emoji: emoji,
    shareRow: shareRow,
    verdictTitle: verdictTitle,
    heaviness: heaviness,
    materialsOf: materialsOf,
    dailyIds: dailyIds,
    cleanRound: cleanRound,
    sameIds: sameIds,
    done: done,
    cleanDeck: cleanDeck,
    dealPractice: dealPractice
  };
});
