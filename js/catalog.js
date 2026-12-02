/*
 * Catalog logic: cleans up the game list and answers search/filter/sort
 * questions. It has no DOM code, so it runs in the browser (as
 * window.FFCatalog) and in Node for tests and the data checker.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) {
    module.exports = api;
  } else {
    root.FFCatalog = api;
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  function slugify(text) {
    return String(text || "")
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  }

  // Returns the URL as a string if it is a well-formed http(s) address,
  // otherwise null. Blocks javascript:, data:, and other schemes.
  function safeUrl(value) {
    if (typeof value !== "string" || !value.trim()) return null;
    var parsed;
    try {
      parsed = new URL(value.trim());
    } catch (e) {
      return null;
    }
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    return parsed.href;
  }

  function domainOf(url) {
    var safe = safeUrl(url);
    if (!safe) return "";
    return new URL(safe).hostname.replace(/^www\./, "");
  }

  function asText(value) {
    return typeof value === "string" ? value.trim() : "";
  }

  function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    var time = Date.parse(value + "T00:00:00Z");
    return isNaN(time) ? null : time;
  }

  /*
   * Turns the raw list from data/games.js into clean game objects.
   * Entries that can't be shown (no title or no usable link) are skipped.
   * Every issue found is reported in `problems` so it can be fixed.
   */
  function normalizeGames(rawGames, config) {
    var subjects = (config && config.subjects) || [];
    var gradeBands = (config && config.gradeBands) || [];
    var subjectIds = subjects.map(function (s) { return s.id; });
    var gradeIds = gradeBands.map(function (g) { return g.id; });
    var games = [];
    var problems = [];
    var seenIds = {};

    if (!Array.isArray(rawGames)) {
      return { games: games, problems: ["The game list is not an array."] };
    }

    rawGames.forEach(function (raw, index) {
      var where = "Game #" + (index + 1);
      if (!raw || typeof raw !== "object") {
        problems.push(where + " is not an object.");
        return;
      }

      var title = asText(raw.title);
      if (title) where += ' ("' + title + '")';
      if (!title) {
        problems.push(where + " has no title, so it was skipped.");
        return;
      }

      var url = safeUrl(raw.url);
      if (!url) {
        problems.push(where + " needs a link that starts with https://, so it was skipped.");
        return;
      }
      if (url.indexOf("http:") === 0) {
        problems.push(where + " uses http://. Use https:// if the site supports it.");
      }

      var id = slugify(asText(raw.id) || title);
      if (!id) {
        problems.push(where + " has no usable id, so it was skipped.");
        return;
      }
      if (seenIds[id]) {
        problems.push(where + ' has the same id as another game ("' + id + '"), so it was skipped.');
        return;
      }
      seenIds[id] = true;

      var subject = asText(raw.subject);
      if (subject && subjectIds.indexOf(subject) === -1) {
        problems.push(where + ' has an unknown subject "' + subject + '".');
        subject = "";
      }
      if (!subject) {
        problems.push(where + " has no subject.");
      }

      var grades = [];
      (Array.isArray(raw.grades) ? raw.grades : []).forEach(function (grade) {
        if (gradeIds.indexOf(grade) === -1) {
          problems.push(where + ' has an unknown grade band "' + grade + '".');
        } else if (grades.indexOf(grade) === -1) {
          grades.push(grade);
        }
      });
      grades.sort(function (a, b) { return gradeIds.indexOf(a) - gradeIds.indexOf(b); });

      var image = null;
      if (raw.image !== undefined && raw.image !== "") {
        image = safeUrl(raw.image);
        if (!image) problems.push(where + " has an image link that isn't a valid https:// address.");
      }

      var added = null;
      if (raw.added !== undefined) {
        added = parseDate(raw.added);
        if (added === null) problems.push(where + ' has an "added" date that isn\'t in YYYY-MM-DD form.');
      }

      var skills = (Array.isArray(raw.skills) ? raw.skills : [])
        .map(asText)
        .filter(Boolean);

      games.push({
        id: id,
        title: title,
        url: url,
        domain: domainOf(url),
        source: asText(raw.source) || domainOf(url),
        description: asText(raw.description),
        subject: subject,
        grades: grades,
        skills: skills,
        image: image,
        embed: raw.embed === true,
        added: added,
        order: index
      });
    });

    return { games: games, problems: problems };
  }

  function subjectName(subjectId, config) {
    var subjects = (config && config.subjects) || [];
    for (var i = 0; i < subjects.length; i++) {
      if (subjects[i].id === subjectId) return subjects[i].name;
    }
    return "";
  }

  function searchText(game, config) {
    return [
      game.title,
      game.description,
      game.source,
      game.domain,
      subjectName(game.subject, config),
      game.skills.join(" ")
    ].join(" ").toLowerCase();
  }

  function queryTokens(query) {
    return String(query || "").toLowerCase().split(/\s+/).filter(Boolean);
  }

  // True when `token` appears at the start of a word in `haystack`,
  // so "frac" finds "fractions" but "add" doesn't find "ladder".
  function hasWordStart(haystack, token) {
    var from = 0;
    var index;
    while ((index = haystack.indexOf(token, from)) !== -1) {
      if (index === 0 || !/[a-z0-9]/.test(haystack.charAt(index - 1))) return true;
      from = index + 1;
    }
    return false;
  }

  function matchesQuery(game, query, config) {
    var tokens = queryTokens(query);
    if (!tokens.length) return true;
    var haystack = searchText(game, config);
    return tokens.every(function (token) { return hasWordStart(haystack, token); });
  }

  /*
   * filters: { query, subject, grade, savedOnly, savedIds }
   * Empty values mean "no filter".
   */
  function filterGames(games, filters, config) {
    var f = filters || {};
    var saved = f.savedIds || [];
    return games.filter(function (game) {
      if (f.subject && game.subject !== f.subject) return false;
      if (f.grade && game.grades.indexOf(f.grade) === -1) return false;
      if (f.savedOnly && saved.indexOf(game.id) === -1) return false;
      return matchesQuery(game, f.query, config);
    });
  }

  function byTitle(a, b) {
    return a.title.localeCompare(b.title, undefined, { sensitivity: "base", numeric: true });
  }

  function sortGames(games, sortKey) {
    var list = games.slice();
    if (sortKey === "newest") {
      list.sort(function (a, b) {
        var aTime = a.added === null ? -Infinity : a.added;
        var bTime = b.added === null ? -Infinity : b.added;
        if (aTime !== bTime) return bTime - aTime;
        return byTitle(a, b);
      });
    } else {
      list.sort(byTitle);
    }
    return list;
  }

  function countBySubject(games) {
    var counts = {};
    games.forEach(function (game) {
      if (!game.subject) return;
      counts[game.subject] = (counts[game.subject] || 0) + 1;
    });
    return counts;
  }

  return {
    slugify: slugify,
    safeUrl: safeUrl,
    domainOf: domainOf,
    normalizeGames: normalizeGames,
    subjectName: subjectName,
    matchesQuery: matchesQuery,
    filterGames: filterGames,
    sortGames: sortGames,
    countBySubject: countBySubject
  };
});
