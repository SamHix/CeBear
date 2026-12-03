/*
 * Hearsay rules, with no page code, so they can be tested in Node.
 *
 * A round is five claims. The daily round takes one claim from each
 * topic's daily list; practice deals from every claim in a shuffled deck,
 * with no repeats until the whole deck has been seen.
 *
 * Saved round: { ids: [5 claim ids], picks: [true|false, ...] }
 * picks[i] is what the player answered for ids[i]; a round is done when
 * every claim has a pick.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HearsayCore = api;
})(this, function () {
  "use strict";

  var ROUND = 5;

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

  function text(v) {
    return typeof v === "string" && v.trim().length > 0;
  }

  function validClaim(c) {
    return !!c && typeof c === "object" && text(c.id) && typeof c.answer === "boolean" && text(c.text) && text(c.explain) && text(c.notes);
  }

  // Turns the data file into { topics: [{ id, name, daily: [ids] }],
  // byId: { id: claim }, all: [ids] }. Broken entries and repeated ids are
  // skipped, so one bad line can't stop the game.
  function load(data) {
    var bank = { topics: [], byId: {}, all: [] };
    if (!Array.isArray(data)) return bank;
    data.forEach(function (topic) {
      if (!topic || !text(topic.id) || !text(topic.name)) return;
      var t = { id: topic.id, name: topic.name, daily: [] };
      [["daily", true], ["practice", false]].forEach(function (part) {
        var list = Array.isArray(topic[part[0]]) ? topic[part[0]] : [];
        list.forEach(function (c) {
          if (!validClaim(c) || bank.byId[c.id]) return;
          bank.byId[c.id] = { id: c.id, topic: t.id, topicName: t.name, answer: c.answer, text: c.text, explain: c.explain, notes: c.notes };
          bank.all.push(c.id);
          if (part[1]) t.daily.push(c.id);
        });
      });
      if (t.daily.length) bank.topics.push(t);
    });
    return bank;
  }

  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  // The daily round for a day number: one claim from each topic. Each
  // topic's daily list is dealt in a shuffled order that only repeats after
  // the whole list has been used. The topics come in a different order
  // each day.
  function dailyIds(bank, day) {
    var picks = bank.topics.map(function (t) {
      var n = t.daily.length;
      var cycle = Math.floor(day / n);
      var order = shuffle(t.daily, mulberry32(hash("hearsay:" + t.id + ":" + cycle)));
      return order[mod(day, n)];
    });
    picks = shuffle(picks, mulberry32(hash("hearsay:order:" + day)));
    return picks.slice(0, ROUND);
  }

  function knownIds(list, bank) {
    if (!Array.isArray(list)) return [];
    var seen = {};
    return list.filter(function (id) {
      if (typeof id !== "string" || !bank.byId[id] || seen[id]) return false;
      seen[id] = true;
      return true;
    });
  }

  // A saved round, checked against the bank. Returns null if it can't be
  // used.
  function cleanRound(raw, bank) {
    if (!raw || typeof raw !== "object") return null;
    var ids = knownIds(raw.ids, bank);
    if (ids.length !== ROUND || !Array.isArray(raw.ids) || raw.ids.length !== ROUND) return null;
    var picks = [];
    if (Array.isArray(raw.picks)) {
      for (var i = 0; i < raw.picks.length && i < ROUND; i++) {
        if (typeof raw.picks[i] !== "boolean") break;
        picks.push(raw.picks[i]);
      }
    }
    return { ids: ids, picks: picks };
  }

  function sameIds(a, b) {
    return a.length === b.length && a.every(function (id, i) { return id === b[i]; });
  }

  // Practice deck: { order: [every id, shuffled], pos } . Starts a fresh
  // shuffle when it's missing, broken, or the bank has changed.
  function cleanDeck(raw, bank, rand) {
    if (raw && typeof raw === "object" && Array.isArray(raw.order) && typeof raw.pos === "number") {
      var order = knownIds(raw.order, bank);
      if (order.length === bank.all.length && raw.order.length === order.length && raw.pos >= 0 && raw.pos <= order.length && Math.floor(raw.pos) === raw.pos) {
        return { order: order, pos: raw.pos };
      }
    }
    return { order: shuffle(bank.all, rand), pos: 0 };
  }

  // Deals the next practice round. When fewer than five claims are left,
  // they're used first, then a new shuffle (without those) fills the rest.
  // Returns { ids, deck }.
  function dealPractice(deck, bank, rand) {
    var ids = deck.order.slice(deck.pos, deck.pos + ROUND);
    var pos = deck.pos + ids.length;
    var order = deck.order;
    if (ids.length < ROUND) {
      var rest = shuffle(bank.all.filter(function (id) { return ids.indexOf(id) === -1; }), rand);
      order = ids.concat(rest);
      pos = ids.length;
      var more = order.slice(pos, pos + ROUND - ids.length);
      ids = ids.concat(more);
      pos += more.length;
    }
    return { ids: ids, deck: { order: order, pos: pos } };
  }

  function score(round, bank) {
    var n = 0;
    round.picks.forEach(function (p, i) {
      var c = bank.byId[round.ids[i]];
      if (c && p === c.answer) n++;
    });
    return n;
  }

  function done(round) {
    return round.picks.length >= round.ids.length;
  }

  // Spoiler-free: shows which claims you got right, not what the answers were.
  function shareRow(round, bank) {
    return round.ids.map(function (id, i) {
      var c = bank.byId[id];
      if (i >= round.picks.length) return "⬜";
      return c && round.picks[i] === c.answer ? "✅" : "❌";
    }).join("");
  }

  function verdictTitle(n) {
    return ["Tough round", "One right", "Two right", "Three right", "Four right", "Perfect round!"][n] || "Round over";
  }

  return {
    ROUND: ROUND,
    hash: hash,
    mulberry32: mulberry32,
    load: load,
    dailyIds: dailyIds,
    cleanRound: cleanRound,
    sameIds: sameIds,
    cleanDeck: cleanDeck,
    dealPractice: dealPractice,
    score: score,
    done: done,
    shareRow: shareRow,
    verdictTitle: verdictTitle
  };
});
