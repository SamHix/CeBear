// Unit tests for Fulcrum: the objects, the physics of letting go, scoring,
// and dealing rounds.
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../games/fulcrum/fulcrum-core.js");
const DATA = require("../games/fulcrum/objects.js");

const bank = F.load(DATA);

function box(p) {
  const [x0, x1] = F.xRange(p);
  const hh = p.s === "r" ? p.h / 2 : p.s === "t" ? Math.max(p.h1, p.h2) / 2 : p.s === "e" ? p.ry : p.r;
  return { x0, x1, y0: p.y - hh, y1: p.y + hh };
}

test("fulcrum: 60+ complete objects with known materials", () => {
  assert.ok(DATA.objects.length >= 60, DATA.objects.length + " objects");
  assert.equal(bank.all.length, DATA.objects.length, "nothing dropped when loading");
  assert.equal(bank.keys.length, bank.all.length * 2, "every object can be mirrored");
  const ids = new Set();
  const names = new Set();
  DATA.objects.forEach((o) => {
    assert.ok(!ids.has(o.id), "repeated id " + o.id);
    ids.add(o.id);
    assert.ok(!names.has(o.name), "repeated name " + o.name);
    names.add(o.name);
    assert.ok(o.name.length <= 40, o.id + " name fits");
  });
  const mixed = DATA.objects.filter((o) => new Set(o.parts.map((p) => p.m)).size >= 2).length;
  assert.ok(mixed >= 60, "60+ objects mix materials: " + mixed);
  DATA.materials.forEach((m) => {
    assert.ok(m.density > 0 && m.notes.length > 5, m.id + " has a density and a source note");
  });
});

test("fulcrum: parts never overlap and leave no gaps along the length", () => {
  bank.all.forEach((id) => {
    const obj = bank.byId[id];
    obj.parts.forEach((a, i) => {
      const b = box(a);
      const step = Math.min(b.x1 - b.x0, b.y1 - b.y0) / 10;
      obj.parts.forEach((c, j) => {
        if (i === j) return;
        for (let x = b.x0 + step / 2; x < b.x1; x += step) {
          for (let y = b.y0 + step / 2; y < b.y1; y += step) {
            assert.ok(!(F.inside(a, x, y) && F.inside(c, x, y)), id + " parts " + i + " and " + j + " overlap");
          }
        }
      });
    });
    for (let k = 0; k <= 400; k++) {
      assert.notEqual(F.bottomAt(obj, obj.length * k / 400), null, id + " has a gap at " + k / 4 + "%");
    }
  });
});

test("fulcrum: balance points are spread out and never at the very ends", () => {
  let low = 0;
  let high = 0;
  bank.all.forEach((id) => {
    const b = bank.byId[id].balance;
    assert.ok(b >= 0.08 && b <= 0.92, id + " balances at " + b);
    if (b < 0.45) low++;
    if (b > 0.55) high++;
  });
  assert.ok(low >= 10 && high >= 10, "balance points on both sides: " + low + " / " + high);
});

test("fulcrum: a mirrored object balances on the other side", () => {
  bank.all.forEach((id) => {
    const obj = F.get(bank, id);
    const m = F.get(bank, id + F.MIRROR);
    assert.ok(Math.abs(m.balance - (1 - obj.balance)) < 1e-9, id);
    assert.equal(m.name, obj.name);
    assert.ok(Math.abs(m.mass - obj.mass) < 1e-9);
  });
  assert.equal(F.get(bank, "nope"), null);
  assert.equal(F.get(bank, 5), null);
});

test("fulcrum: letting go balances, tips toward the heavy side, and lands on the table", () => {
  let fell = 0;
  let drops = 0;
  bank.keys.forEach((key) => {
    const obj = F.get(bank, key);
    const level = F.release(obj, obj.balance);
    assert.ok(level.balanced && level.angle === 0, key + " stays level on its balance point");
    assert.ok(F.release(obj, obj.balance + 0.019).balanced, key + " within 2% still balances");
    for (let p = 0; p <= 1.0001; p += 0.05) {
      const res = F.release(obj, p);
      if (res.balanced) continue;
      drops++;
      assert.equal(res.dir, obj.balance > p ? 1 : -1, key + " tips toward the heavy side");
      assert.ok(res.angle > 0 && res.angle <= 75 * Math.PI / 180 + 1e-9, key + " turns a sensible amount");
      assert.ok(res.pivot.y >= obj.minY - 1e-9 && res.pivot.y > obj.tableY, key + " rests on the support");
      const t = F.tipTime(obj, res);
      assert.ok(t >= 0.45 && t <= 1.6, key + " tip time " + t);
      if (res.fell) {
        fell++;
        assert.ok(res.drop > 0);
      } else assert.equal(res.drop, 0);
    }
  });
  assert.ok(fell / drops < 0.02, "few drops slide off: " + fell + " of " + drops);
});

test("fulcrum: the support starts somewhere fair and repeatable", () => {
  bank.keys.forEach((key) => {
    const s = F.startPick(key);
    assert.ok(s >= 0.1 && s <= 0.9, key + " starts at " + s);
    assert.equal(F.startPick(key), s);
  });
  const near = bank.keys.filter((k) => Math.abs(F.startPick(k) - F.get(bank, k).balance) <= F.BALANCED).length;
  assert.ok(near / bank.keys.length < 0.1, "the start rarely gives the answer away: " + near);
});

test("fulcrum: scoring rewards close supports", () => {
  assert.equal(F.points(0), 200);
  assert.equal(F.points(0.02), 200);
  assert.ok(F.points(0.021) < 200 && F.points(0.021) > 170, "just missing still scores well");
  assert.ok(F.points(0.05) > F.points(0.1));
  assert.equal(F.points(0.3), 0);
  assert.equal(F.points(0.9), 0);
  assert.equal(F.points(NaN), 0);
  assert.equal(F.points(-1), 0);
  const obj = bank.byId[bank.all[0]];
  const side = obj.balance > 0.5 ? "left" : "right";
  assert.equal(F.verdict(obj, obj.balance), "Balanced!");
  assert.match(F.verdict(obj, obj.balance > 0.5 ? obj.balance + 0.06 : obj.balance - 0.06), /^The balance point was 6% of the length to the (left|right)\.$/);
  assert.ok(F.verdict(obj, obj.balance + 0.1).endsWith("left."), side);
  assert.equal(F.bucket(0), 0);
  assert.equal(F.bucket(999), 4);
  assert.equal(F.bucket(1000), 4);
  assert.equal(F.verdictTitle(1000), "Perfectly poised!");
  assert.equal(F.verdictTitle(0), "Timber!");
});

test("fulcrum: totals and the share row", () => {
  const ids = F.dailyIds(bank, 0);
  const perfect = { ids, picks: ids.map((k) => F.get(bank, k).balance) };
  assert.equal(F.total(perfect, bank), 1000);
  assert.equal(F.shareRow(perfect, bank), "🟩🟩🟩🟩🟩");
  const far = F.get(bank, ids[0]).balance > 0.5 ? 0 : 1;
  assert.equal(F.shareRow({ ids, picks: [far] }, bank), "🟥⬜⬜⬜⬜");
});

test("fulcrum: daily rounds repeat by day and use every object before any repeat", () => {
  const per = Math.floor(bank.all.length / 5);
  const seen = new Set();
  for (let day = 0; day < per; day++) {
    const ids = F.dailyIds(bank, day);
    assert.equal(ids.length, 5);
    assert.deepEqual(F.dailyIds(bank, day), ids);
    ids.forEach((k) => {
      const base = k.replace(F.MIRROR, "");
      assert.ok(!seen.has(base), base + " repeated");
      seen.add(base);
      assert.ok(F.get(bank, k));
    });
  }
  assert.equal(F.dailyIds(bank, -3).length, 5, "dates before launch still work");
});

test("fulcrum: saved rounds and practice decks are checked", () => {
  const ids = F.dailyIds(bank, 4);
  assert.equal(F.cleanRound(null, bank), null);
  assert.equal(F.cleanRound({ ids: ids.slice(0, 4) }, bank), null);
  assert.equal(F.cleanRound({ ids: ids.slice(0, 4).concat("fc-999") }, bank), null);
  assert.deepEqual(F.cleanRound({ ids, picks: [0.4, 1.2, 0.5] }, bank), { ids, picks: [0.4] });
  assert.deepEqual(F.cleanRound({ ids, picks: [0, 1, "0.5"] }, bank).picks, [0, 1]);
  assert.deepEqual(F.cleanRound({ ids, picks: "x" }, bank).picks, []);
  const rand = F.mulberry32(9);
  let deck = F.cleanDeck({ order: ["x"], pos: 0 }, bank, rand);
  assert.equal(deck.order.length, bank.keys.length);
  const seen = new Set();
  for (let r = 0; r < Math.floor(bank.keys.length / 5); r++) {
    const dealt = F.dealPractice(deck, bank, rand);
    assert.equal(dealt.ids.length, 5);
    const bases = new Set(dealt.ids.map((k) => k.replace(F.MIRROR, "")));
    assert.equal(bases.size, 5, "an object and its mirror never share a round");
    dealt.ids.forEach((k) => { assert.ok(!seen.has(k), k + " dealt twice"); seen.add(k); });
    deck = dealt.deck;
  }
  const wrap = F.dealPractice(deck, bank, rand);
  assert.equal(new Set(wrap.ids.map((k) => k.replace(F.MIRROR, ""))).size, 5);
  assert.deepEqual(F.cleanDeck(deck, bank, rand), deck, "a good deck is kept");
});
