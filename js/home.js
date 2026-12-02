/*
 * Home page: greeting, today's progress row, and the illustrated game tiles.
 * Illustrations are inline SVG drawn here; colors come from CSS classes in
 * css/home.css so they follow the theme and each tile's --accent.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var el = CB.ui.el;
  var games = CB.registry.games;

  CB.shell.init({ page: "home" });

  // ---------- Illustrations ----------

  function hexPoints(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = (Math.PI / 180) * (60 * i - 30);
      pts.push((cx + r * Math.cos(a)).toFixed(1) + "," + (cy + r * Math.sin(a)).toFixed(1));
    }
    return pts.join(" ");
  }

  function letter(x, y, ch, cls, size) {
    return '<text x="' + x + '" y="' + y + '" class="' + (cls || "art-letter") + '" font-size="' + (size || 18) + '" text-anchor="middle" dominant-baseline="central">' + ch + "</text>";
  }

  var ART = {
    hunch: function () {
      var rows = [
        { word: "STORM", states: ["miss", "near", "miss", "accent", "miss"] },
        { word: "CUBES", states: ["accent", "accent", "accent", "accent", "accent"] }
      ];
      var s = "";
      rows.forEach(function (row, r) {
        for (var i = 0; i < 5; i++) {
          var x = 22 + i * 41;
          var y = 18 + r * 50;
          s += '<rect x="' + x + '" y="' + y + '" width="36" height="40" rx="8" class="art-' + row.states[i] + '"/>';
          s += letter(x + 18, y + 20, row.word[i], row.states[i] === "miss" ? "art-letter art-letter--light" : "art-letter");
        }
      });
      return s;
    },
    huddle: function () {
      var s = '<rect x="22" y="14" width="196" height="24" rx="7" class="art-accent"/>';
      for (var r = 1; r < 4; r++) {
        for (var c = 0; c < 4; c++) {
          var x = 22 + c * 50;
          var y = 14 + r * 30;
          var picked = (r === 1 && c === 2) || (r === 2 && c === 0) || (r === 3 && c === 3);
          s += '<rect x="' + x + '" y="' + y + '" width="46" height="24" rx="7" class="' + (picked ? "art-soft art-outline" : "art-soft") + '"/>';
        }
      }
      return s;
    },
    meander: function () {
      var path = [[0, 3], [1, 2], [2, 3], [3, 2], [3, 1], [4, 0], [5, 1]];
      var onPath = {};
      path.forEach(function (p) { onPath[p[0] + "," + p[1]] = true; });
      var s = '<polyline fill="none" class="art-stroke" points="' + path.map(function (p) { return (40 + p[0] * 32) + "," + (22 + p[1] * 32); }).join(" ") + '"/>';
      for (var y = 0; y < 4; y++) {
        for (var x = 0; x < 6; x++) {
          s += '<circle cx="' + (40 + x * 32) + '" cy="' + (22 + y * 32) + '" r="11" class="' + (onPath[x + "," + y] ? "art-accent" : "art-soft") + '"/>';
        }
      }
      return s;
    },
    honeypot: function () {
      var cx = 120;
      var cy = 70;
      var r = 24;
      var d = r * Math.sqrt(3);
      var cells = [[0, 0, "E"], [0, -d, "H"], [0, d, "Y"], [d * 0.866, -d / 2, "O"], [d * 0.866, d / 2, "N"], [-d * 0.866, -d / 2, "B"], [-d * 0.866, d / 2, "R"]];
      var s = "";
      cells.forEach(function (c, i) {
        s += '<polygon points="' + hexPoints(cx + c[0], cy + c[1], r - 2) + '" class="' + (i === 0 ? "art-accent" : "art-soft") + '"/>';
        s += letter(cx + c[0], cy + c[1], c[2], i === 0 ? "art-letter" : "art-letter art-letter--light", 17);
      });
      return s;
    },
    nibble: function () {
      var blocks = { "0,0": 1, "4,4": 1 };
      var s = "";
      for (var y = 0; y < 5; y++) {
        for (var x = 0; x < 5; x++) {
          var key = x + "," + y;
          var cls = blocks[key] ? "art-block" : y === 2 ? (x === 2 ? "art-accent" : "art-accent-soft") : "art-cell";
          s += '<rect x="' + (65 + x * 22) + '" y="' + (15 + y * 22) + '" width="22" height="22" class="' + cls + '"/>';
        }
      }
      s += '<rect x="65" y="15" width="110" height="110" rx="3" fill="none" class="art-frame"/>';
      return s;
    },
    feast: function () {
      var size = 9;
      var cell = 12.5;
      var ox = 120 - (size * cell) / 2;
      var oy = 14;
      var blocks = ["0,3", "1,3", "3,0", "3,1", "4,4", "5,7", "5,8", "7,5", "8,5", "2,6", "6,2", "4,0", "4,8", "0,4", "8,4"];
      var set = {};
      blocks.forEach(function (b) { set[b] = true; });
      var s = "";
      for (var y = 0; y < size; y++) {
        for (var x = 0; x < size; x++) {
          var cls = set[x + "," + y] ? "art-block" : y === 1 && x < 3 ? "art-accent-soft" : "art-cell";
          if (y === 1 && x === 1) cls = "art-accent";
          s += '<rect x="' + (ox + x * cell) + '" y="' + (oy + y * cell) + '" width="' + cell + '" height="' + cell + '" class="' + cls + '"/>';
        }
      }
      s += '<rect x="' + ox + '" y="' + oy + '" width="' + size * cell + '" height="' + size * cell + '" rx="3" fill="none" class="art-frame"/>';
      return s;
    },
    ringside: function () {
      var x0 = 72;
      var y0 = 22;
      var w = 96;
      var dots = [];
      [0.2, 0.5, 0.8].forEach(function (t) {
        dots.push([x0 + w * t, y0]);
        dots.push([x0 + w * t, y0 + w]);
        dots.push([x0, y0 + w * t]);
        dots.push([x0 + w, y0 + w * t]);
      });
      var route = [dots[0], dots[5], dots[3], dots[8], dots[6], dots[11]];
      var s = '<rect x="' + x0 + '" y="' + y0 + '" width="' + w + '" height="' + w + '" rx="6" fill="none" class="art-frame"/>';
      s += '<polyline fill="none" class="art-stroke" points="' + route.map(function (p) { return p.join(","); }).join(" ") + '"/>';
      dots.forEach(function (p) {
        var used = route.indexOf(p) !== -1;
        s += '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="7" class="' + (used ? "art-accent" : "art-soft art-ring") + '"/>';
      });
      return s;
    },
    mosaic: function () {
      var s = "";
      var shapes = ["circle", "diamond", "square", "circle", "diamond", "square", "square", "circle"];
      for (var i = 0; i < 8; i++) {
        var x = 34 + (i % 4) * 46;
        var y = 20 + Math.floor(i / 4) * 52;
        var cleared = i === 2 || i === 5;
        s += '<rect x="' + x + '" y="' + y + '" width="40" height="44" rx="9" class="' + (cleared ? "art-cleared" : i === 0 || i === 7 ? "art-accent-soft art-outline" : "art-soft") + '"/>';
        if (cleared) continue;
        var cx = x + 20;
        var cy = y + 22;
        if (shapes[i] === "circle") s += '<circle cx="' + cx + '" cy="' + cy + '" r="10" class="art-accent"/>';
        if (shapes[i] === "diamond") s += '<polygon points="' + cx + "," + (cy - 12) + " " + (cx + 12) + "," + cy + " " + cx + "," + (cy + 12) + " " + (cx - 12) + "," + cy + '" class="art-accent"/>';
        if (shapes[i] === "square") s += '<rect x="' + (cx - 9) + '" y="' + (cy - 9) + '" width="18" height="18" rx="3" class="art-accent"/>';
        s += '<circle cx="' + cx + '" cy="' + cy + '" r="3.5" class="art-dot"/>';
      }
      return s;
    },
    ninefold: function () {
      var cell = 12;
      var ox = 120 - (9 * cell) / 2;
      var oy = 16;
      var digits = { "0,0": 5, "4,0": 7, "8,1": 2, "2,2": 9, "6,3": 4, "1,4": 8, "4,4": 1, "7,5": 6, "3,6": 3, "8,7": 9, "0,8": 4, "5,8": 2 };
      var s = '<rect x="' + ox + '" y="' + oy + '" width="' + 9 * cell + '" height="' + 9 * cell + '" rx="4" class="art-cell"/>';
      for (var i = 1; i < 9; i++) {
        var thick = i % 3 === 0;
        s += '<line x1="' + (ox + i * cell) + '" y1="' + oy + '" x2="' + (ox + i * cell) + '" y2="' + (oy + 9 * cell) + '" class="' + (thick ? "art-grid-thick" : "art-grid") + '"/>';
        s += '<line x1="' + ox + '" y1="' + (oy + i * cell) + '" x2="' + (ox + 9 * cell) + '" y2="' + (oy + i * cell) + '" class="' + (thick ? "art-grid-thick" : "art-grid") + '"/>';
      }
      s += '<rect x="' + (ox + 3 * cell) + '" y="' + (oy + 3 * cell) + '" width="' + 3 * cell + '" height="' + 3 * cell + '" class="art-accent-soft"/>';
      Object.keys(digits).forEach(function (k) {
        var p = k.split(",").map(Number);
        s += letter(ox + p[0] * cell + cell / 2, oy + p[1] * cell + cell / 2 + 0.5, String(digits[k]), "art-digit", 9);
      });
      s += '<rect x="' + ox + '" y="' + oy + '" width="' + 9 * cell + '" height="' + 9 * cell + '" rx="4" fill="none" class="art-frame"/>';
      return s;
    },
    kindred: function () {
      var s = "";
      [52, 38, 24].forEach(function (r) {
        s += '<circle cx="176" cy="70" r="' + r + '" fill="none" class="art-ring-line"/>';
      });
      s += '<circle cx="176" cy="70" r="8" class="art-accent"/>';
      s += '<circle cx="200" cy="52" r="5" class="art-close"/><circle cx="146" cy="90" r="5" class="art-warm"/><circle cx="136" cy="34" r="5" class="art-far"/>';
      var bars = [["art-close", 82], ["art-close", 70], ["art-warm", 52], ["art-warm", 40], ["art-far", 24]];
      bars.forEach(function (b, i) {
        s += '<rect x="22" y="' + (22 + i * 20) + '" width="96" height="12" rx="6" class="art-soft"/>';
        s += '<rect x="22" y="' + (22 + i * 20) + '" width="' + b[1] + '" height="12" rx="6" class="' + b[0] + '"/>';
      });
      return s;
    }
  };

  function art(id) {
    var draw = ART[id];
    return '<svg class="tile__svg" viewBox="0 0 240 140" aria-hidden="true" focusable="false">' + (draw ? draw() : "") + "</svg>";
  }

  // ---------- Greeting and date ----------

  var greetingEl = document.querySelector("[data-greeting]");
  var dateEl = document.querySelector("[data-date]");
  var leadEl = document.querySelector("[data-lead]");

  function renderGreeting() {
    var now = new Date();
    var text = CB.time.greeting(now, CB.profile.get().name);
    if (greetingEl.textContent !== text) greetingEl.textContent = text;
    dateEl.textContent = CB.time.dateLabel(now);
  }

  document.querySelector("[data-hero-art]").innerHTML =
    '<div class="hero__bear">' + CB.ui.brandMark() + "</div>" +
    '<span class="hero__orb hero__orb--a"></span><span class="hero__orb hero__orb--b"></span><span class="hero__orb hero__orb--c"></span>';

  // ---------- Today row and tiles ----------

  var STATUS_TEXT = { new: "New today", playing: "In progress", won: "Done today", lost: "Done today" };

  function render() {
    var today = CB.time.dayNumber(new Date());
    var row = document.querySelector("[data-today-row]");
    var tiles = document.querySelector("[data-tiles]");
    row.innerHTML = "";
    tiles.innerHTML = "";
    var done = 0;

    games.forEach(function (g, index) {
      var daily = CB.daily.status(g.id, today);
      var finished = daily.status === "won" || daily.status === "lost";
      if (finished) done += 1;
      var stats = CB.stats.load(g.id, 1);
      var streak = CB.stats.visibleStreak(stats, today);

      // Today row chip
      var chip = el("a", { className: "today-chip today-chip--" + daily.status, href: CB.gameUrl(g.id) });
      chip.style.setProperty("--accent", g.accent);
      chip.appendChild(el("span", { className: "today-chip__glyph", html: CB.ui.icon("g-" + g.id) }));
      chip.appendChild(el("span", { className: "today-chip__text" }, [
        el("span", { className: "today-chip__name", text: g.name }),
        el("span", { className: "today-chip__state", text: finished && daily.detail ? daily.detail : STATUS_TEXT[daily.status] })
      ]));
      if (finished) chip.appendChild(el("span", { className: "today-chip__check", html: CB.ui.icon("check") }));
      row.appendChild(el("li", null, [chip]));

      // Big tile
      var tile = el("a", { className: "tile" + (index < 2 ? " tile--feature" : ""), href: CB.gameUrl(g.id) });
      tile.style.setProperty("--accent", g.accent);
      var badges = el("span", { className: "tile__badges" });
      badges.appendChild(el("span", { className: "badge badge--" + daily.status }, [
        finished ? el("span", { className: "badge__icon", html: CB.ui.icon("check") }) : null,
        finished ? "Played today" : STATUS_TEXT[daily.status]
      ]));
      if (streak > 0) {
        badges.appendChild(el("span", { className: "badge badge--streak" }, [
          el("span", { className: "badge__icon", html: CB.ui.icon("flame") }),
          streak + "-day streak"
        ]));
      }
      tile.appendChild(el("span", { className: "tile__art", html: art(g.id) }));
      tile.appendChild(el("span", { className: "tile__body" }, [
        badges,
        el("span", { className: "tile__name", text: g.name }),
        el("span", { className: "tile__tagline", text: g.tagline }),
        el("span", { className: "tile__play", "aria-hidden": "true" }, [finished ? "Open" : daily.status === "playing" ? "Continue" : "Play", el("span", { html: CB.ui.icon("play") })])
      ]));
      tiles.appendChild(el("li", { className: index < 2 ? "tiles__feature" : null }, [tile]));
    });

    document.querySelector("[data-today-summary]").textContent = done === games.length
      ? "All " + games.length + " done. See you tomorrow."
      : done + " of " + games.length + " done";

    leadEl.textContent = done === 0
      ? "Ten fresh puzzles are waiting. Pick one and settle in."
      : done === games.length
        ? "You've cleared every daily puzzle. Practice mode is open all night."
        : (games.length - done) + " daily puzzles still waiting for you.";
  }

  renderGreeting();
  render();

  // Keep the greeting current if the page stays open, and refresh progress
  // when the player comes back from a game or another tab.
  window.setInterval(renderGreeting, 30000);
  CB.time.onNewDay(function () {
    renderGreeting();
    render();
  });
  document.addEventListener("cb:profile", renderGreeting);
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
      renderGreeting();
      render();
    }
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") {
      renderGreeting();
      render();
    }
  });
  window.addEventListener("storage", function () {
    renderGreeting();
    render();
  });

  CB.shell.welcome();
})();
