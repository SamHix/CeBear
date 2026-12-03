/*
 * cebear core: pure logic with no page access, shared by every page and
 * loaded by the Node tests in tests/. Exposed as window.CBCore.
 *
 *   Names     sanitizeName
 *   Time      dayNumber, msUntilMidnight, formatCountdown, formatClock,
 *             greetingWord, greeting
 *   Random    hashString, mulberry32, randInt, shuffle, pick
 *   Stats     cleanStats, applyResult, visibleStreak, winPercent
 */
(function (root) {
  "use strict";

  // ---------- Names ----------

  var NAME_MAX = 20;

  // Keeps letters (any language), numbers, spaces, apostrophes, hyphens and
  // periods. Everything else, including < > & " and control characters, is
  // dropped. Names are also only ever shown with textContent, never as HTML.
  function sanitizeName(raw) {
    var text = typeof raw === "string" ? raw : "";
    if (text.normalize) text = text.normalize("NFC");
    var cleaned;
    try {
      cleaned = text.replace(new RegExp("[^\\p{L}\\p{M}\\p{N} '\\u2019.\\-]", "gu"), "");
    } catch (e) {
      cleaned = text.replace(/[^A-Za-z0-9À-ɏ '.\-]/g, "");
    }
    cleaned = cleaned.replace(/\s+/g, " ").trim();
    return Array.from(cleaned).slice(0, NAME_MAX).join("").trim();
  }

  // ---------- Time ----------

  var DAY_MS = 86400000;

  // Days since the launch date ("YYYY-MM-DD") by the local calendar: 0 on
  // launch day, never negative. Using the local year, month and day in UTC
  // math keeps daylight saving changes from skipping or repeating a day.
  function dayNumber(date, launch) {
    var p = String(launch).split("-").map(Number);
    var start = Date.UTC(p[0], p[1] - 1, p[2]);
    var n = Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / DAY_MS);
    return n < 0 ? 0 : n;
  }

  function msUntilMidnight(now) {
    var d = now || new Date();
    var next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    return Math.max(0, next.getTime() - d.getTime());
  }

  function pad2(n) {
    return (n < 10 ? "0" : "") + n;
  }

  // 3723000 ms -> "01:02:03"
  function formatCountdown(ms) {
    var total = Math.max(0, Math.ceil(ms / 1000));
    return pad2(Math.floor(total / 3600)) + ":" + pad2(Math.floor((total % 3600) / 60)) + ":" + pad2(total % 60);
  }

  // 75 -> "1:15", 3725 -> "1:02:05"
  function formatClock(seconds) {
    var s = Math.max(0, Math.floor(seconds));
    var h = Math.floor(s / 3600);
    var m = Math.floor((s % 3600) / 60);
    return (h ? h + ":" + pad2(m) : String(m)) + ":" + pad2(s % 60);
  }

  // Morning 5:00-11:59, afternoon 12:00-16:59, evening 17:00-20:59, and
  // late night 21:00-4:59, by the device's local time.
  function greetingWord(date) {
    var h = date.getHours();
    if (h >= 5 && h < 12) return "Good morning";
    if (h >= 12 && h < 17) return "Good afternoon";
    if (h >= 17 && h < 21) return "Good evening";
    return "Still up";
  }

  function greeting(date, name) {
    var word = greetingWord(date || new Date());
    var clean = sanitizeName(name || "");
    var end = word === "Still up" ? "?" : ".";
    return clean ? word + ", " + clean + end : word + end;
  }

  // ---------- Seeded random numbers ----------

  // FNV-1a: turns a string into a 32-bit seed.
  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }

  // Small, fast, repeatable random number generator. Returns 0 <= x < 1.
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

  function randInt(n, rand) {
    return Math.floor((rand || Math.random)() * n);
  }

  function shuffle(list, rand) {
    var a = list.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1, rand);
      var t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function pick(list, rand) {
    return list[randInt(list.length, rand)];
  }

  // ---------- Stats ----------

  function isObject(v) {
    return !!v && typeof v === "object" && !Array.isArray(v);
  }

  // Shape: { played, wins, streak, maxStreak, lastWonDay, dist: [], recorded: [],
  //         best, total }
  // best and total are only used by scored games (best score so far, and the
  // sum of every daily score for the average); they are null and 0 otherwise.
  // Any missing or corrupted field is repaired. "recorded" remembers which
  // daily puzzles were already counted, so a refresh never counts one twice.
  function cleanStats(raw, buckets) {
    var s = isObject(raw) ? raw : {};
    function count(v) {
      return typeof v === "number" && isFinite(v) && v >= 0 ? Math.floor(v) : 0;
    }
    var dist = [];
    for (var i = 0; i < buckets; i++) dist.push(Array.isArray(s.dist) ? count(s.dist[i]) : 0);
    var out = {
      played: count(s.played),
      wins: count(s.wins),
      streak: count(s.streak),
      maxStreak: count(s.maxStreak),
      lastWonDay: typeof s.lastWonDay === "number" && isFinite(s.lastWonDay) ? Math.floor(s.lastWonDay) : null,
      dist: dist,
      recorded: Array.isArray(s.recorded) ? s.recorded.filter(function (k) { return typeof k === "string"; }).slice(-60) : [],
      best: typeof s.best === "number" && isFinite(s.best) && s.best >= 0 ? s.best : null,
      total: typeof s.total === "number" && isFinite(s.total) && s.total >= 0 ? s.total : 0
    };
    if (out.wins > out.played) out.wins = out.played;
    if (out.maxStreak < out.streak) out.maxStreak = out.streak;
    return out;
  }

  // Adds one finished daily puzzle. result: { day, won, bucket, slot,
  // score, lowerBetter }. With lowerBetter (a time, say), the best score
  // is the lowest.
  // A win continues the streak if the last win was yesterday (or earlier
  // today, for games with several daily puzzles). A loss ends the streak
  // unless there was already a win today.
  function applyResult(stats, result) {
    var key = result.day + ":" + (result.slot || "main");
    if (stats.recorded.indexOf(key) !== -1) return stats;
    var next = cleanStats(JSON.parse(JSON.stringify(stats)), stats.dist.length);
    next.recorded.push(key);
    next.recorded = next.recorded.slice(-60);
    next.played += 1;
    if (typeof result.score === "number" && isFinite(result.score) && result.score >= 0) {
      next.total += result.score;
      if (next.best === null || (result.lowerBetter ? result.score < next.best : result.score > next.best)) next.best = result.score;
    }
    if (result.won) {
      next.wins += 1;
      if (next.lastWonDay !== result.day) {
        next.streak = next.lastWonDay === result.day - 1 ? next.streak + 1 : 1;
        next.lastWonDay = result.day;
      }
      if (next.streak > next.maxStreak) next.maxStreak = next.streak;
      if (typeof result.bucket === "number" && result.bucket >= 0 && result.bucket < next.dist.length) {
        next.dist[result.bucket] += 1;
      }
    } else if (next.lastWonDay !== result.day) {
      next.streak = 0;
    }
    return next;
  }

  // The streak only shows if the last win was today or yesterday.
  function visibleStreak(stats, today) {
    if (stats.lastWonDay === null) return 0;
    return today - stats.lastWonDay <= 1 ? stats.streak : 0;
  }

  // Days in a row with at least one daily puzzle finished, counting back
  // from today (or from yesterday, if today hasn't been played yet).
  // days: day numbers, in any order, duplicates allowed.
  function activeStreak(days, today) {
    var seen = {};
    days.forEach(function (d) { seen[d] = true; });
    var d = seen[today] ? today : today - 1;
    var n = 0;
    while (seen[d]) {
      n += 1;
      d -= 1;
    }
    return n;
  }

  // Average daily score, rounded, for scored games.
  function averageScore(stats) {
    return stats.played ? Math.round(stats.total / stats.played) : 0;
  }

  function winPercent(stats) {
    return stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  }

  var api = {
    NAME_MAX: NAME_MAX,
    sanitizeName: sanitizeName,
    dayNumber: dayNumber,
    msUntilMidnight: msUntilMidnight,
    formatCountdown: formatCountdown,
    formatClock: formatClock,
    greetingWord: greetingWord,
    greeting: greeting,
    hashString: hashString,
    mulberry32: mulberry32,
    randInt: randInt,
    shuffle: shuffle,
    pick: pick,
    cleanStats: cleanStats,
    applyResult: applyResult,
    visibleStreak: visibleStreak,
    activeStreak: activeStreak,
    averageScore: averageScore,
    winPercent: winPercent
  };

  if (typeof module === "object" && module.exports) module.exports = api;
  else root.CBCore = api;
})(typeof self !== "undefined" ? self : this);
