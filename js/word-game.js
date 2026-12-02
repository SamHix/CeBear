/*
 * Word game page (play.html?game=<id>). The game's settings come from
 * js/registry.js; its word list is loaded from data/.
 */
(function () {
  "use strict";

  var registry = window.BB_REGISTRY;
  var core = window.BBCore;
  var shell = window.BBShell;
  var site = registry.site;

  var FLIP_MS = 320;
  var STAGGER_MS = 200;
  var NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
  var STATE_LABEL = { correct: "correct", present: "in the word, wrong spot", absent: "not in the word" };
  var PRAISE = ["Unbelievable!", "Brilliant!", "Excellent!", "Nicely done!", "Good work!", "Just in time!"];
  var KEY_ROWS = ["qwertyuiop", "asdfghjkl", "zxcvbnm"];

  shell.injectIcons();

  var el = {
    title: document.querySelector("[data-game-title]"),
    main: document.querySelector("[data-game]"),
    board: document.querySelector("[data-board]"),
    keyboard: document.querySelector("[data-keyboard]"),
    announce: document.querySelector("[data-announce]")
  };

  var settingsDialog = shell.buildSettings();
  document.querySelector('[data-open="settings"]').addEventListener("click", function () {
    settingsDialog.open();
  });

  var gameId = new URLSearchParams(window.location.search).get("game");
  var game = registry.games.filter(function (g) { return g.id === gameId; })[0];

  // ---------- Missing or broken game ----------

  function showMessage(text) {
    el.main.innerHTML = "";
    var box = document.createElement("div");
    box.className = "game-message";
    var p = document.createElement("p");
    p.textContent = text;
    var link = document.createElement("a");
    link.className = "btn";
    link.href = "index.html";
    link.textContent = "See all games";
    box.appendChild(p);
    box.appendChild(link);
    el.main.appendChild(box);
    Array.prototype.forEach.call(document.querySelectorAll('[data-open="help"], [data-open="stats"]'), function (b) {
      b.hidden = true;
    });
  }

  if (!game || game.type !== "word") {
    document.title = "Game not found | " + site.name;
    el.title.textContent = site.name;
    showMessage("We couldn't find that game.");
    return;
  }

  // ---------- Game state ----------

  var N = game.length;
  var MAX = game.maxGuesses;
  var STATE_KEY = game.id + ":state";
  var STATS_KEY = game.id + ":stats";
  var HELP_KEY = game.id + ":help-seen";

  var words = null;
  var valid = null;
  var today = 0;
  var answer = "";
  var guesses = [];
  var current = "";
  var status = "playing";
  var keyStates = {};
  var stats = core.cleanStats(shell.store.get(STATS_KEY, null), MAX);
  var ready = false;
  var busy = false;

  document.title = game.name + " | " + site.name;
  el.title.textContent = game.name;

  // ---------- Board ----------

  var rows = [];
  el.board.style.setProperty("--rows", String(MAX));
  el.board.style.setProperty("--cols", String(N));

  for (var r = 0; r < MAX; r++) {
    var rowEl = document.createElement("div");
    rowEl.className = "board-row";
    rowEl.setAttribute("role", "img");
    var tiles = [];
    for (var c = 0; c < N; c++) {
      var tile = document.createElement("div");
      tile.className = "tile";
      tile.setAttribute("data-state", "empty");
      tile.setAttribute("aria-hidden", "true");
      rowEl.appendChild(tile);
      tiles.push(tile);
    }
    el.board.appendChild(rowEl);
    rows.push({ el: rowEl, tiles: tiles });
  }

  function labelRow(index) {
    var label = "Guess " + (index + 1) + " of " + MAX + ": ";
    if (index < guesses.length) {
      var guess = guesses[index];
      var result = core.evaluate(guess, answer);
      label += guess.split("").map(function (letter, i) {
        return letter.toUpperCase() + " " + STATE_LABEL[result[i]];
      }).join(", ");
    } else if (index === guesses.length && current) {
      label += current.toUpperCase().split("").join(" ") + ", not submitted";
    } else {
      label += "empty";
    }
    rows[index].el.setAttribute("aria-label", label);
  }

  function paintBoard() {
    rows.forEach(function (row, index) {
      var guess = index < guesses.length ? guesses[index] : index === guesses.length ? current : "";
      var result = index < guesses.length ? core.evaluate(guess, answer) : null;
      row.tiles.forEach(function (t, i) {
        t.textContent = guess[i] || "";
        t.setAttribute("data-state", result ? result[i] : guess[i] ? "tbd" : "empty");
      });
      labelRow(index);
    });
  }

  // ---------- On-screen keyboard ----------

  var keyButtons = {};

  function makeKey(key, label, wide) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "key" + (wide ? " key--wide" : "");
    b.setAttribute("data-key", key);
    if (key === "backspace") {
      b.innerHTML = shell.icon("backspace");
      b.setAttribute("aria-label", "Backspace");
    } else {
      b.textContent = label;
      b.setAttribute("aria-label", label.length === 1 ? label.toUpperCase() : label);
    }
    return b;
  }

  KEY_ROWS.forEach(function (letters, i) {
    var row = document.createElement("div");
    row.className = "keyboard-row";
    if (i === 1) row.appendChild(spacer());
    if (i === 2) row.appendChild(makeKey("enter", "Enter", true));
    letters.split("").forEach(function (letter) {
      var b = makeKey(letter, letter, false);
      keyButtons[letter] = b;
      row.appendChild(b);
    });
    if (i === 2) row.appendChild(makeKey("backspace", "", true));
    if (i === 1) row.appendChild(spacer());
    el.keyboard.appendChild(row);
  });

  function spacer() {
    var s = document.createElement("div");
    s.className = "key-spacer";
    s.setAttribute("aria-hidden", "true");
    return s;
  }

  function paintKeyboard() {
    Object.keys(keyButtons).forEach(function (letter) {
      var b = keyButtons[letter];
      var state = keyStates[letter];
      if (state) {
        b.setAttribute("data-state", state);
        b.setAttribute("aria-label", letter.toUpperCase() + ", " + STATE_LABEL[state]);
      } else {
        b.removeAttribute("data-state");
        b.setAttribute("aria-label", letter.toUpperCase());
      }
    });
  }

  // Clicking a key with the mouse shouldn't move focus onto it; otherwise
  // the next physical Enter would press that key instead of submitting.
  el.keyboard.addEventListener("mousedown", function (event) {
    if (event.target.closest(".key")) event.preventDefault();
  });

  el.keyboard.addEventListener("click", function (event) {
    var b = event.target.closest(".key");
    if (!b) return;
    var key = b.getAttribute("data-key");
    if (key === "enter") submit();
    else if (key === "backspace") removeLetter();
    else addLetter(key);
  });

  // ---------- Animation helpers ----------

  function animate(node, frames, options) {
    if (shell.reducedMotion() || typeof node.animate !== "function") return Promise.resolve();
    try {
      return node.animate(frames, options).finished.catch(function () {});
    } catch (e) {
      return Promise.resolve();
    }
  }

  function pop(tile) {
    animate(tile, [{ transform: "scale(1)" }, { transform: "scale(1.08)" }, { transform: "scale(1)" }], { duration: 100, easing: "ease-out" });
  }

  function shake(row) {
    return animate(row, [
      { transform: "translateX(0)" },
      { transform: "translateX(-6px)" },
      { transform: "translateX(6px)" },
      { transform: "translateX(-5px)" },
      { transform: "translateX(5px)" },
      { transform: "translateX(-2px)" },
      { transform: "translateX(0)" }
    ], { duration: 380, easing: "ease-in-out" });
  }

  // Tiles flip one at a time; each changes color when it's edge-on.
  function reveal(index, result) {
    var tiles = rows[index].tiles;
    var done = tiles.map(function (t, i) {
      var reduced = shell.reducedMotion() || typeof t.animate !== "function";
      if (reduced) {
        t.setAttribute("data-state", result[i]);
        return Promise.resolve();
      }
      var half = FLIP_MS / 2;
      var first;
      try {
        first = t.animate([{ transform: "rotateX(0deg)" }, { transform: "rotateX(-90deg)" }], {
          duration: half, delay: i * STAGGER_MS, easing: "ease-in", fill: "forwards"
        });
      } catch (e) {
        t.setAttribute("data-state", result[i]);
        return Promise.resolve();
      }
      return first.finished.then(function () {
        t.setAttribute("data-state", result[i]);
        var second = t.animate([{ transform: "rotateX(-90deg)" }, { transform: "rotateX(0deg)" }], { duration: half, easing: "ease-out" });
        first.cancel();
        return second.finished;
      }).catch(function () {
        t.setAttribute("data-state", result[i]);
      });
    });
    return Promise.all(done).then(function () {
      tiles.forEach(function (t, i) { t.setAttribute("data-state", result[i]); });
    });
  }

  // A small celebration: the winning row hops, one tile after another.
  function celebrate(index) {
    return Promise.all(rows[index].tiles.map(function (t, i) {
      return animate(t, [
        { transform: "translateY(0)" },
        { transform: "translateY(-28%)", offset: 0.4 },
        { transform: "translateY(4%)", offset: 0.7 },
        { transform: "translateY(0)" }
      ], { duration: 480, delay: i * 90, easing: "ease-out" });
    }));
  }

  // ---------- Announcements for screen readers ----------

  function announce(text) {
    el.announce.textContent = "";
    window.setTimeout(function () { el.announce.textContent = text; }, 50);
  }

  // ---------- Input ----------

  function canType() {
    return ready && !busy && status === "playing";
  }

  function addLetter(letter) {
    if (!canType() || current.length >= N) return;
    current += letter;
    var row = guesses.length;
    var t = rows[row].tiles[current.length - 1];
    t.textContent = letter;
    t.setAttribute("data-state", "tbd");
    pop(t);
    labelRow(row);
  }

  function removeLetter() {
    if (!canType() || !current.length) return;
    var row = guesses.length;
    var t = rows[row].tiles[current.length - 1];
    t.textContent = "";
    t.setAttribute("data-state", "empty");
    current = current.slice(0, -1);
    labelRow(row);
  }

  function reject(message) {
    shell.toast(message, 1300);
    shake(rows[guesses.length].el);
  }

  function saveState() {
    shell.store.set(STATE_KEY, { day: today, puzzle: core.puzzleId(answer), guesses: guesses, status: status });
  }

  function submit() {
    if (!canType()) return;
    if (current.length < N) {
      reject("Not enough letters");
      return;
    }
    if (!valid.has(current)) {
      reject("Not in word list");
      return;
    }

    var guess = current;
    var index = guesses.length;
    var result = core.evaluate(guess, answer);
    current = "";
    guesses.push(guess);
    status = core.statusOf(guesses, answer, MAX);

    // Save right away so a refresh mid-animation loses nothing.
    if (status !== "playing") {
      stats = core.recordResult(stats, today, status === "won", guesses.length);
      shell.store.set(STATS_KEY, stats);
    }
    saveState();

    busy = true;
    reveal(index, result).then(function () {
      keyStates = core.mergeKeyStates(keyStates, guess, result);
      paintKeyboard();
      labelRow(index);

      if (status === "won") {
        var praise = guesses.length === MAX ? PRAISE[PRAISE.length - 1] : PRAISE[Math.min(guesses.length - 1, PRAISE.length - 2)];
        shell.toast(praise, 1800);
        announce(rows[index].el.getAttribute("aria-label") + ". Solved in " + guesses.length + (guesses.length === 1 ? " guess." : " guesses."));
        celebrate(index).then(function () {
          window.setTimeout(function () {
            busy = false;
            statsDialog.open();
          }, 900);
        });
      } else if (status === "lost") {
        shell.toast("The word was " + answer.toUpperCase(), 3000);
        announce(rows[index].el.getAttribute("aria-label") + ". Out of guesses. The word was " + answer + ".");
        window.setTimeout(function () {
          busy = false;
          statsDialog.open();
        }, 2200);
      } else {
        busy = false;
        announce(rows[index].el.getAttribute("aria-label"));
      }
    });
  }

  function focusBoard() {
    el.board.focus({ preventScroll: true });
  }

  document.addEventListener("keydown", function (event) {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    if (shell.anyDialogOpen()) return;
    var target = event.target;
    if (target && target.closest && target.closest("input, textarea, select, [contenteditable]")) return;
    var onControl = !!(target && target !== el.board && target.closest && target.closest("button, a"));

    if (event.key === "Enter") {
      if (onControl) return; // let the focused button or link do its job
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      if (onControl) focusBoard();
      removeLetter();
    } else if (event.key.length === 1 && /^[a-z]$/i.test(event.key)) {
      event.preventDefault();
      if (onControl) focusBoard();
      addLetter(event.key.toLowerCase());
    }
  });

  shell.setFocusFallback(el.board);

  // ---------- Help ----------

  var helpDialog = shell.createDialog("help", "How to play");
  helpDialog.onOpen = function () {
    var hc = shell.settings().highContrast;
    var lengthWord = (NUMBER_WORDS[N] || String(N)) + "-letter";
    var triesWord = NUMBER_WORDS[MAX] || String(MAX);
    var body = helpDialog.body;
    body.innerHTML = "";

    var intro = document.createElement("p");
    intro.textContent = "Guess the " + lengthWord + " word in " + triesWord + " tries. Each guess must be a real " +
      lengthWord + " word. Type it and press Enter.";
    var after = document.createElement("p");
    after.textContent = "After each guess, the tiles change color to show how close you were.";

    var legend = document.createElement("ul");
    legend.className = "legend";
    [
      ["correct", (hc ? "Orange" : "Green") + ": the letter is in the word, in the right spot."],
      ["present", (hc ? "Blue" : "Yellow") + ": the letter is in the word, in a different spot."],
      ["absent", "Gray: the letter isn't in the word."]
    ].forEach(function (item) {
      var li = document.createElement("li");
      var sw = document.createElement("span");
      sw.className = "swatch swatch--" + item[0];
      sw.setAttribute("aria-hidden", "true");
      var text = document.createElement("span");
      text.textContent = item[1];
      li.appendChild(sw);
      li.appendChild(text);
      legend.appendChild(li);
    });

    var daily = document.createElement("p");
    daily.textContent = "A new puzzle arrives every day at midnight.";

    body.appendChild(intro);
    body.appendChild(after);
    body.appendChild(legend);
    body.appendChild(daily);
  };

  // ---------- Statistics ----------

  var statsDialog = shell.createDialog("stats", "Statistics");
  var countdownTimer = null;

  function statBlock(value, label) {
    var div = document.createElement("div");
    var v = document.createElement("span");
    v.className = "stat__value";
    v.textContent = String(value);
    var l = document.createElement("span");
    l.className = "stat__label";
    l.textContent = label;
    div.appendChild(v);
    div.appendChild(l);
    return div;
  }

  function renderStats() {
    var body = statsDialog.body;
    body.innerHTML = "";

    var numbers = document.createElement("div");
    numbers.className = "stat-row";
    numbers.appendChild(statBlock(stats.played, "Played"));
    numbers.appendChild(statBlock(core.winPercent(stats), "Win %"));
    numbers.appendChild(statBlock(core.visibleStreak(stats, today), "Current streak"));
    numbers.appendChild(statBlock(stats.maxStreak, "Max streak"));
    body.appendChild(numbers);

    var heading = document.createElement("h3");
    heading.className = "section-title";
    heading.textContent = "Guess distribution";
    body.appendChild(heading);

    if (!stats.wins) {
      var empty = document.createElement("p");
      empty.className = "stats-empty";
      empty.textContent = "Solve a puzzle to start your chart.";
      body.appendChild(empty);
    } else {
      var list = document.createElement("ol");
      list.className = "dist";
      var most = Math.max.apply(null, stats.distribution);
      stats.distribution.forEach(function (count, i) {
        var li = document.createElement("li");
        li.className = "dist__row";
        if (status === "won" && i === guesses.length - 1) li.className += " dist__row--current";
        var n = document.createElement("span");
        n.className = "dist__n";
        n.textContent = String(i + 1);
        var track = document.createElement("span");
        track.className = "dist__track";
        var bar = document.createElement("span");
        bar.className = "dist__bar";
        bar.style.width = "calc((100% - 3em) * " + (most ? count / most : 0) + ")";
        var num = document.createElement("span");
        num.className = "dist__count";
        num.textContent = String(count);
        var sr = document.createElement("span");
        sr.className = "visually-hidden";
        sr.textContent = (i === 0 ? " guess: " : " guesses: ") + count + (count === 1 ? " win" : " wins");
        n.appendChild(sr);
        num.setAttribute("aria-hidden", "true");
        track.appendChild(bar);
        track.appendChild(num);
        li.appendChild(n);
        li.appendChild(track);
        list.appendChild(li);
      });
      body.appendChild(list);
    }

    if (status !== "playing") {
      var foot = document.createElement("div");
      foot.className = "result-foot";

      var countdown = document.createElement("div");
      var label = document.createElement("div");
      label.className = "countdown__label";
      label.textContent = "Next puzzle in";
      var time = document.createElement("div");
      time.className = "countdown__time";
      time.setAttribute("data-countdown", "");
      time.textContent = core.formatCountdown(core.msUntilTomorrow(new Date()));
      countdown.appendChild(label);
      countdown.appendChild(time);

      var share = document.createElement("button");
      share.type = "button";
      share.className = "btn";
      share.setAttribute("data-share", "");
      share.innerHTML = '<span data-share-label>Share</span>' + shell.icon("share");
      share.addEventListener("click", shareResult);

      foot.appendChild(countdown);
      foot.appendChild(share);
      body.appendChild(foot);
    }
  }

  function tickCountdown() {
    var node = statsDialog.body.querySelector("[data-countdown]");
    if (node) node.textContent = core.formatCountdown(core.msUntilTomorrow(new Date()));
    checkDay();
  }

  statsDialog.onOpen = function () {
    renderStats();
    window.clearInterval(countdownTimer);
    countdownTimer = window.setInterval(tickCountdown, 1000);
  };
  statsDialog.onClose = function () {
    window.clearInterval(countdownTimer);
    countdownTimer = null;
  };

  function shareResult() {
    var url = /^https?:$/.test(window.location.protocol)
      ? window.location.origin + window.location.pathname + "?game=" + encodeURIComponent(game.id)
      : "";
    var text = core.shareText({
      name: game.name,
      day: today,
      maxGuesses: MAX,
      answer: answer,
      guesses: guesses,
      status: status,
      dark: shell.isDark(),
      highContrast: shell.settings().highContrast,
      url: url
    });
    var label = statsDialog.body.querySelector("[data-share-label]");
    shell.copyText(text).then(function () {
      if (label) label.textContent = "Copied";
      shell.toast("Copied results to clipboard", 1800);
    }, function () {
      shell.toast("Couldn't copy. Try again.", 1800);
    }).then(function () {
      window.setTimeout(function () { if (label) label.textContent = "Share"; }, 2000);
    });
  }

  // ---------- Header buttons ----------

  document.querySelector('[data-open="help"]').addEventListener("click", function () { helpDialog.open(); });
  document.querySelector('[data-open="stats"]').addEventListener("click", function () { statsDialog.open(); });

  // ---------- Days ----------

  function startDay(day) {
    today = day;
    answer = core.answerFor(words.answers, day);
    var saved = core.cleanState(shell.store.get(STATE_KEY, null), day, N, MAX, function (w) { return valid.has(w); }, core.puzzleId(answer));
    guesses = saved.guesses;
    current = "";
    status = core.statusOf(guesses, answer, MAX);
    keyStates = {};
    guesses.forEach(function (g) { keyStates = core.mergeKeyStates(keyStates, g, core.evaluate(g, answer)); });
    // If the page closed before the result was recorded, record it now.
    if (status !== "playing" && stats.lastPlayedDay !== day) {
      stats = core.recordResult(stats, day, status === "won", guesses.length);
      shell.store.set(STATS_KEY, stats);
    }
    paintBoard();
    paintKeyboard();
  }

  function checkDay() {
    if (!ready || busy) return;
    var day = core.dayIndex(new Date(), site.launch);
    if (day === today) return;
    startDay(day);
    saveState();
    if (statsDialog.el.open) renderStats();
    shell.toast("A new puzzle is ready", 2000);
  }

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "visible") checkDay();
  });
  window.addEventListener("focus", checkDay);
  window.setInterval(checkDay, 30000);

  // Keep in step with the same game open in another tab.
  window.addEventListener("storage", function (event) {
    if (!ready || busy) return;
    if (event.key === "bb:v1:" + STATS_KEY) stats = core.cleanStats(shell.store.get(STATS_KEY, null), MAX);
    if (event.key === "bb:v1:" + STATE_KEY) startDay(today);
  });

  // ---------- Load the word list and start ----------

  function loadWords() {
    var have = window.BB_WORDS && window.BB_WORDS[N];
    if (have) return Promise.resolve(have);
    return new Promise(function (resolve, reject) {
      var script = document.createElement("script");
      script.src = game.words;
      script.onload = function () {
        var list = window.BB_WORDS && window.BB_WORDS[N];
        if (list) resolve(list);
        else reject(new Error("word list missing"));
      };
      script.onerror = function () { reject(new Error("word list failed to load")); };
      document.head.appendChild(script);
    });
  }

  paintBoard();

  loadWords().then(function (list) {
    words = list;
    valid = new Set(list.answers.concat(list.guesses));
    startDay(core.dayIndex(new Date(), site.launch));
    ready = true;

    if (!shell.store.get(HELP_KEY, false)) {
      shell.store.set(HELP_KEY, true);
      helpDialog.open();
    } else if (status !== "playing") {
      window.setTimeout(function () {
        if (!shell.anyDialogOpen()) statsDialog.open();
      }, 400);
    }
    if (!shell.anyDialogOpen()) focusBoard();
  }, function () {
    showMessage("The word list didn't load. Refresh the page to try again.");
  });
})();
