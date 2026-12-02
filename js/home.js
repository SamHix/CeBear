/*
 * Home page: game cards with today's status, plus the about, statistics,
 * and settings dialogs.
 */
(function () {
  "use strict";

  var registry = window.BB_REGISTRY;
  var core = window.BBCore;
  var shell = window.BBShell;
  var site = registry.site;

  shell.injectIcons();

  var today = 0;

  // Works out today's puzzle number and shows today's date.
  function refreshDay() {
    var now = new Date();
    today = core.dayIndex(now, site.launch);
    document.querySelector("[data-today]").textContent = now.toLocaleDateString(undefined, {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric"
    });
  }

  // ---------- Cards ----------

  function todayStatus(game) {
    var saved = shell.store.get(game.id + ":state", null);
    if (!saved || saved.day !== today || !Array.isArray(saved.guesses) || !saved.guesses.length) {
      return "Not started";
    }
    var n = saved.guesses.length;
    if (saved.status === "won") return "Solved in " + n + (n === 1 ? " guess" : " guesses");
    if (saved.status === "lost") return "Not solved today";
    return "In progress, " + n + " of " + game.maxGuesses + " guesses used";
  }

  function renderCards() {
    var list = document.querySelector("[data-cards]");
    list.innerHTML = "";
    registry.games.forEach(function (game) {
      var li = document.createElement("li");
      li.className = "card";

      var name = document.createElement("h2");
      name.className = "card__name";
      name.textContent = game.name;

      var tagline = document.createElement("p");
      tagline.className = "card__tagline";
      tagline.textContent = game.tagline;

      var meta = document.createElement("p");
      meta.className = "card__status";
      var number = document.createElement("span");
      number.className = "card__number";
      number.textContent = "No. " + (today + 1);
      var state = document.createElement("span");
      state.textContent = todayStatus(game);
      meta.appendChild(number);
      meta.appendChild(state);

      var foot = document.createElement("div");
      foot.className = "card__foot";
      var play = document.createElement("a");
      play.className = "btn";
      play.href = "play.html?game=" + encodeURIComponent(game.id);
      play.textContent = "Play";
      play.setAttribute("aria-label", "Play " + game.name);
      foot.appendChild(play);

      li.appendChild(name);
      li.appendChild(tagline);
      li.appendChild(meta);
      li.appendChild(foot);
      list.appendChild(li);
    });
  }

  // ---------- Dialogs ----------

  var help = shell.createDialog("help", "About " + site.name);
  [
    site.name + " is a set of daily word puzzles. Every game gets a new puzzle at midnight, your local time.",
    "Choose a game and press Play. There's no account to create. Your progress and stats are saved in this browser, so keep using the same one to keep your streak."
  ].forEach(function (text) {
    var p = document.createElement("p");
    p.textContent = text;
    help.body.appendChild(p);
  });

  var stats = shell.createDialog("stats", "Statistics");
  stats.onOpen = function () {
    var table = document.createElement("table");
    table.className = "stats-table";
    table.innerHTML =
      "<caption class=\"visually-hidden\">Statistics for each game</caption>" +
      "<thead><tr><th scope=\"col\">Game</th><th scope=\"col\">Played</th><th scope=\"col\">Win %</th>" +
      "<th scope=\"col\">Streak</th><th scope=\"col\">Best</th></tr></thead>";
    var body = document.createElement("tbody");
    registry.games.forEach(function (game) {
      var s = core.cleanStats(shell.store.get(game.id + ":stats", null), game.maxGuesses);
      var row = document.createElement("tr");
      var cells = [game.name, s.played, core.winPercent(s), core.visibleStreak(s, today), s.maxStreak];
      cells.forEach(function (value, i) {
        var cell = document.createElement(i === 0 ? "th" : "td");
        if (i === 0) cell.scope = "row";
        cell.textContent = String(value);
        row.appendChild(cell);
      });
      body.appendChild(row);
    });
    table.appendChild(body);
    stats.body.innerHTML = "";
    stats.body.appendChild(table);
  };

  var settings = shell.buildSettings();
  var open = { help: help, stats: stats, settings: settings };

  Array.prototype.forEach.call(document.querySelectorAll("[data-open]"), function (button) {
    button.addEventListener("click", function () {
      open[button.getAttribute("data-open")].open();
    });
  });

  // ---------- Start ----------

  function refresh() {
    refreshDay();
    renderCards();
  }

  refresh();

  // Coming back from a game (or another tab), or past midnight: refresh.
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) refresh();
  });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") refresh();
  });
  window.addEventListener("storage", renderCards);
})();
