/*
 * Rules for the word games, with no page code so they can be unit tested:
 * scoring a guess, the daily puzzle number, stats and streaks, and the
 * share text. Loaded in the browser as window.BBCore and in Node via require.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BBCore = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var DAY_MS = 86400000;
  var RANK = { absent: 1, present: 2, correct: 3 };

  /*
   * Scores a guess against the answer. Returns one of "correct", "present",
   * or "absent" per letter. Repeated letters are only marked "present" as
   * many times as they appear in the answer and aren't already correct.
   */
  function evaluate(guess, answer) {
    var result = new Array(guess.length);
    var remaining = {};
    var i;

    for (i = 0; i < answer.length; i++) {
      if (guess[i] === answer[i]) {
        result[i] = "correct";
      } else {
        remaining[answer[i]] = (remaining[answer[i]] || 0) + 1;
      }
    }
    for (i = 0; i < guess.length; i++) {
      if (result[i]) continue;
      if (remaining[guess[i]] > 0) {
        result[i] = "present";
        remaining[guess[i]] -= 1;
      } else {
        result[i] = "absent";
      }
    }
    return result;
  }

  // Keyboard colors only ever improve: absent < present < correct.
  function mergeKeyStates(keyStates, guess, result) {
    var next = {};
    Object.keys(keyStates || {}).forEach(function (k) { next[k] = keyStates[k]; });
    for (var i = 0; i < guess.length; i++) {
      var letter = guess[i];
      if (!next[letter] || RANK[result[i]] > RANK[next[letter]]) next[letter] = result[i];
    }
    return next;
  }

  // Days since the launch date, counted on the player's local calendar.
  // Launch day is 0. Dates before launch also count as 0.
  function dayIndex(date, launchIso) {
    var parts = launchIso.split("-").map(Number);
    var launch = Date.UTC(parts[0], parts[1] - 1, parts[2]);
    var today = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return Math.max(0, Math.round((today - launch) / DAY_MS));
  }

  function answerFor(answers, day) {
    return answers[((day % answers.length) + answers.length) % answers.length];
  }

  function msUntilTomorrow(now) {
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return Math.max(0, next.getTime() - now.getTime());
  }

  function formatCountdown(ms) {
    var total = Math.ceil(ms / 1000);
    var h = Math.floor(total / 3600);
    var m = Math.floor((total % 3600) / 60);
    var s = total % 60;
    var pad = function (n) { return (n < 10 ? "0" : "") + n; };
    return pad(h) + ":" + pad(m) + ":" + pad(s);
  }

  // ---------- Stats ----------

  function emptyStats(maxGuesses) {
    var distribution = [];
    for (var i = 0; i < maxGuesses; i++) distribution.push(0);
    return {
      played: 0,
      wins: 0,
      currentStreak: 0,
      maxStreak: 0,
      distribution: distribution,
      lastPlayedDay: null,
      lastWonDay: null
    };
  }

  function isCount(n) {
    return typeof n === "number" && isFinite(n) && n >= 0 && Math.floor(n) === n;
  }

  // Accepts whatever was in storage and returns valid stats.
  function cleanStats(raw, maxGuesses) {
    var stats = emptyStats(maxGuesses);
    if (!raw || typeof raw !== "object") return stats;
    ["played", "wins", "currentStreak", "maxStreak"].forEach(function (key) {
      if (isCount(raw[key])) stats[key] = raw[key];
    });
    ["lastPlayedDay", "lastWonDay"].forEach(function (key) {
      if (isCount(raw[key])) stats[key] = raw[key];
    });
    if (Array.isArray(raw.distribution)) {
      for (var i = 0; i < maxGuesses; i++) {
        if (isCount(raw.distribution[i])) stats.distribution[i] = raw.distribution[i];
      }
    }
    if (stats.wins > stats.played) stats.wins = stats.played;
    if (stats.maxStreak < stats.currentStreak) stats.maxStreak = stats.currentStreak;
    return stats;
  }

  // Records one finished puzzle. Recording the same day twice changes nothing.
  function recordResult(stats, day, won, guessCount) {
    var next = cleanStats(stats, stats.distribution.length);
    if (next.lastPlayedDay === day) return next;
    next.played += 1;
    if (won) {
      next.wins += 1;
      next.distribution[guessCount - 1] += 1;
      next.currentStreak = next.lastWonDay === day - 1 ? next.currentStreak + 1 : 1;
      next.maxStreak = Math.max(next.maxStreak, next.currentStreak);
      next.lastWonDay = day;
    } else {
      next.currentStreak = 0;
    }
    next.lastPlayedDay = day;
    return next;
  }

  // A streak only counts if the last win was today or yesterday.
  function visibleStreak(stats, today) {
    if (stats.lastWonDay === today || stats.lastWonDay === today - 1) return stats.currentStreak;
    return 0;
  }

  function winPercent(stats) {
    return stats.played ? Math.round((stats.wins / stats.played) * 100) : 0;
  }

  // ---------- Saved progress ----------

  // A short fingerprint of the answer, saved with progress. If the word list
  // is ever rebuilt mid-day, old guesses aren't scored against a new answer.
  // (It doesn't reveal the answer.)
  function puzzleId(answer) {
    var h = 2166136261;
    for (var i = 0; i < answer.length; i++) {
      h ^= answer.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(36);
  }

  function cleanState(raw, day, length, maxGuesses, isWord, puzzle) {
    var fresh = { day: day, guesses: [] };
    if (!raw || typeof raw !== "object" || raw.day !== day || !Array.isArray(raw.guesses)) return fresh;
    if (puzzle && raw.puzzle !== undefined && raw.puzzle !== puzzle) return fresh;
    var guesses = [];
    for (var i = 0; i < raw.guesses.length && i < maxGuesses; i++) {
      var g = raw.guesses[i];
      if (typeof g !== "string" || g.length !== length || !/^[a-z]+$/.test(g) || !isWord(g)) return fresh;
      guesses.push(g);
    }
    return { day: day, guesses: guesses };
  }

  function statusOf(guesses, answer, maxGuesses) {
    if (guesses.length && guesses[guesses.length - 1] === answer) return "won";
    if (guesses.length >= maxGuesses) return "lost";
    return "playing";
  }

  // ---------- Sharing ----------

  function shareText(opts) {
    var marks = opts.highContrast
      ? { correct: "🟧", present: "🟦" }
      : { correct: "🟩", present: "🟨" };
    marks.absent = opts.dark ? "⬛" : "⬜";
    var score = opts.status === "won" ? opts.guesses.length : "X";
    var lines = [opts.name + " #" + (opts.day + 1) + " " + score + "/" + opts.maxGuesses, ""];
    opts.guesses.forEach(function (guess) {
      lines.push(evaluate(guess, opts.answer).map(function (r) { return marks[r]; }).join(""));
    });
    if (opts.url) lines.push("", opts.url);
    return lines.join("\n");
  }

  return {
    evaluate: evaluate,
    mergeKeyStates: mergeKeyStates,
    dayIndex: dayIndex,
    answerFor: answerFor,
    msUntilTomorrow: msUntilTomorrow,
    formatCountdown: formatCountdown,
    emptyStats: emptyStats,
    cleanStats: cleanStats,
    recordResult: recordResult,
    visibleStreak: visibleStreak,
    winPercent: winPercent,
    puzzleId: puzzleId,
    cleanState: cleanState,
    statusOf: statusOf,
    shareText: shareText
  };
});
