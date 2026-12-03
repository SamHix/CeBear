/*
 * Honeypot: make words from seven letters, always using the center one.
 * Rules live in honeypot-core.js; this file draws the letters, the rank
 * track, and the word list, handles input, and saves progress.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var H = window.HoneypotCore;
  var BANK = window.CB_HONEYPOT_PUZZLES;
  var WORDS = window.CB_DICT_COMMON;
  var el = CB.ui.el;

  var MAX_ENTRY = 19;

  CB.shell.init({ page: "game", gameId: "honeypot" });

  var rankEl = document.querySelector("[data-rank]");
  var entryEl = document.querySelector("[data-entry]");
  var flowerEl = document.querySelector("[data-flower]");
  var hintLine = document.querySelector("[data-hint-line]");
  var panelEl = document.querySelector("[data-words-panel]");
  var titleEl = document.querySelector("[data-words-title]");
  var toggleBtn = document.querySelector("[data-words-toggle]");
  var listEl = document.querySelector("[data-word-list]");
  var deleteBtn = document.querySelector('[data-action="delete"]');
  var shuffleBtn = document.querySelector('[data-action="shuffle"]');
  var enterBtn = document.querySelector('[data-action="enter"]');

  // ---------- State ----------

  var letters = "";      // center first
  var answers = [];      // every word that counts
  var answerSet = new Set();
  var maxPoints = 0;
  var found = [];        // in the order found
  var hints = [];        // words a hint has pointed at
  var ended = false;     // the player ended the puzzle
  var entry = "";
  var outer = [];        // the six outer letters in their current order
  var dailyIndex = -1;

  var frame = CB.game.setup({
    id: "honeypot",
    helpBuild: buildHelp,
    distTitle: "Hints used in wins",
    distLabels: ["0", "1", "2", "3"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Show the start of a word" },
      { id: "end", label: "End", icon: "flag", quiet: true, onClick: endPuzzle, title: "End this puzzle and see every word" }
    ],
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  function fillButton(btn, iconName, label) {
    btn.innerHTML = CB.ui.icon(iconName);
    btn.appendChild(el("span", { text: label }));
  }
  fillButton(deleteBtn, "backspace", "Delete");
  fillButton(shuffleBtn, "shuffle", "Shuffle");
  fillButton(enterBtn, "enter", "Enter");
  toggleBtn.innerHTML = CB.ui.icon("chevron");
  toggleBtn.setAttribute("aria-label", "Show found words");

  // ---------- Derived values ----------

  function points() {
    return H.totalScore(found, letters);
  }

  function rank() {
    return H.rankIndex(points(), maxPoints);
  }

  function complete() {
    return found.length === answers.length;
  }

  function locked() {
    return ended || complete();
  }

  // ---------- Letters ----------

  // Petal positions around the center, as percentages of the flower box.
  var PETAL_SPOTS = [];
  for (var a = 0; a < 6; a++) {
    var angle = (-90 + a * 60) * Math.PI / 180;
    PETAL_SPOTS.push({ x: 50 + 34 * Math.cos(angle), y: 50 + 34 * Math.sin(angle) });
  }

  function letterButton(ch, isCenter) {
    var b = el("button", {
      type: "button",
      className: "hp-cell" + (isCenter ? " hp-cell--center" : ""),
      "aria-label": ch.toUpperCase() + (isCenter ? ", center letter" : ""),
      dataset: { letter: ch }
    }, [el("span", { text: ch.toUpperCase(), "aria-hidden": "true" })]);
    return b;
  }

  function renderFlower() {
    flowerEl.innerHTML = "";
    var center = letterButton(letters[0], true);
    center.style.setProperty("--x", "50%");
    center.style.setProperty("--y", "50%");
    flowerEl.appendChild(center);
    outer.forEach(function (ch, i) {
      var b = letterButton(ch, false);
      b.style.setProperty("--x", PETAL_SPOTS[i].x + "%");
      b.style.setProperty("--y", PETAL_SPOTS[i].y + "%");
      flowerEl.appendChild(b);
    });
    var off = locked();
    Array.prototype.forEach.call(flowerEl.children, function (b) { b.disabled = off; });
  }

  flowerEl.addEventListener("mousedown", function (event) {
    // Keep keyboard focus where it was, so Enter still submits.
    if (event.target.closest(".hp-cell")) event.preventDefault();
  });

  flowerEl.addEventListener("click", function (event) {
    var b = event.target.closest(".hp-cell");
    if (!b || b.disabled) return;
    addLetter(b.dataset.letter);
    CB.fx.pop(b, 0.92);
  });

  // ---------- Entry ----------

  function renderEntry() {
    entryEl.innerHTML = "";
    if (!entry) {
      entryEl.appendChild(el("span", { className: "hp-entry__placeholder", text: locked() ? (complete() ? "Every word found" : "Puzzle ended") : "Type or tap letters" }));
    } else {
      entry.split("").forEach(function (ch) {
        entryEl.appendChild(el("span", { className: ch === letters[0] ? "hp-entry__center" : "", text: ch.toUpperCase() }));
      });
    }
    if (!locked()) entryEl.appendChild(el("span", { className: "hp-entry__caret", "aria-hidden": "true" }));
    entryEl.setAttribute("aria-label", entry ? "Current word: " + entry.toUpperCase().split("").join(" ") : "No letters typed");
  }

  function addLetter(ch) {
    if (locked()) return;
    if (letters.indexOf(ch) === -1) {
      CB.fx.shake(entryEl);
      return;
    }
    if (entry.length >= MAX_ENTRY) return;
    entry += ch;
    CB.sound.play("tap");
    renderEntry();
    updateControls();
  }

  function removeLetter() {
    if (!entry || locked()) return;
    entry = entry.slice(0, -1);
    renderEntry();
    updateControls();
  }

  function shuffleLetters() {
    if (locked()) return;
    outer = CB.rng.shuffle(outer);
    renderFlower();
    CB.sound.play("select");
    Array.prototype.forEach.call(flowerEl.querySelectorAll(".hp-cell:not(.hp-cell--center)"), function (b, i) {
      CB.fx.animate(b, [{ opacity: 0, transform: "scale(0.6)" }, { opacity: 1, transform: "scale(1)" }], { duration: 240, delay: i * 25, easing: "ease-out" });
    });
  }

  function praise(word) {
    if (H.isFullPot(word, letters)) return "Full pot!";
    if (word.length >= 7) return "Superb!";
    if (word.length >= 5) return "Great!";
    return "Nice!";
  }

  function submit() {
    if (locked() || !entry) return;
    var word = entry;
    var verdict = H.check(word, letters, answerSet, found);
    if (!verdict.ok) {
      CB.ui.toast(verdict.message, 1500);
      CB.sound.play("bad");
      CB.fx.shake(entryEl);
      entry = "";
      window.setTimeout(function () { renderEntry(); updateControls(); }, 260);
      return;
    }
    var before = rank();
    found.push(word);
    entry = "";
    saveProgress();
    var gained = H.score(word, letters);
    var after = rank();
    // One toast per word; a rank change rides along with it.
    var rankNote = after > before && after !== H.WIN_RANK ? " New rank: " + H.RANKS[after][0] + "." : "";
    CB.ui.toast(praise(word) + " +" + gained + "." + rankNote, rankNote ? 2000 : 1400);
    CB.sound.play(H.isFullPot(word, letters) ? "win" : "good");
    renderAll();
    var newItem = listEl.querySelector('[data-word="' + word + '"]');
    if (newItem) CB.fx.pop(newItem, 1.15);
    frame.markPlaying(H.RANKS[after][0] + ", " + found.length + (found.length === 1 ? " word" : " words"));

    if (after > before) CB.fx.pop(rankEl.querySelector(".hp-rank__name"), 1.12);
    if (before < H.WIN_RANK && after >= H.WIN_RANK) {
      finishWin(false);
    } else if (complete()) {
      CB.ui.toast("Every word found. Legend!", 2400);
      finishEnded(false);
    }
  }

  // ---------- Rank track ----------

  function renderRank() {
    var pts = points();
    var idx = rank();
    var t = H.thresholds(maxPoints);
    rankEl.innerHTML = "";
    var nextText = idx < H.RANKS.length - 1
      ? (t[idx + 1] - pts) + " to " + H.RANKS[idx + 1][0]
      : "Top rank";
    rankEl.appendChild(el("div", { className: "hp-rank__top" }, [
      el("p", { className: "hp-rank__name", text: H.RANKS[idx][0] }),
      el("p", { className: "hp-rank__points" }, [
        el("strong", { text: String(pts) }),
        " " + (pts === 1 ? "point" : "points"),
        el("span", { className: "hp-rank__next", text: nextText })
      ])
    ]));
    var track = el("div", {
      className: "hp-rank__track",
      role: "progressbar",
      "aria-label": "Rank",
      "aria-valuemin": "0",
      "aria-valuemax": String(H.RANKS.length - 1),
      "aria-valuenow": String(idx),
      "aria-valuetext": H.RANKS[idx][0] + ", " + pts + " of " + maxPoints + " points"
    });
    var fill = el("span", { className: "hp-rank__fill" });
    fill.style.setProperty("--fill", (idx / (H.RANKS.length - 1)) * 100 + "%");
    track.appendChild(fill);
    H.RANKS.forEach(function (r, i) {
      var dot = el("span", { className: "hp-rank__dot" + (i <= idx ? " is-reached" : "") + (i === H.WIN_RANK ? " is-goal" : "") });
      dot.style.setProperty("--at", (i / (H.RANKS.length - 1)) * 100 + "%");
      track.appendChild(dot);
    });
    rankEl.appendChild(track);
  }

  // ---------- Word list ----------

  function renderWords() {
    var n = found.length;
    titleEl.textContent = n === 1 ? "1 word found" : n + " words found";
    listEl.innerHTML = "";
    var show = locked() ? answers.slice() : found.slice().sort();
    if (!show.length) {
      listEl.appendChild(el("li", { className: "hp-words__empty", text: "Words you find appear here." }));
      return;
    }
    show.forEach(function (w) {
      var missed = found.indexOf(w) === -1;
      var full = H.isFullPot(w, letters);
      var li = el("li", {
        className: "hp-word" + (full ? " hp-word--full" : "") + (missed ? " hp-word--missed" : ""),
        dataset: { word: w }
      });
      if (full) li.innerHTML = CB.ui.icon("star");
      li.appendChild(el("span", { text: w }));
      if (missed) li.appendChild(el("span", { className: "visually-hidden", text: " (missed)" }));
      else if (full) li.appendChild(el("span", { className: "visually-hidden", text: " (uses all seven letters)" }));
      listEl.appendChild(li);
    });
  }

  toggleBtn.addEventListener("click", function () {
    var open = panelEl.getAttribute("data-open") !== "true";
    panelEl.setAttribute("data-open", String(open));
    toggleBtn.setAttribute("aria-expanded", String(open));
    toggleBtn.setAttribute("aria-label", open ? "Hide found words" : "Show found words");
  });

  // ---------- Hints ----------

  function renderHints() {
    var open = hints.filter(function (w) { return found.indexOf(w) === -1; });
    if (!open.length || locked()) {
      hintLine.textContent = "";
      return;
    }
    hintLine.textContent = (open.length === 1 ? "Hint: " : "Hints: ") + open.map(function (w) {
      return w.slice(0, 2).toUpperCase() + "… (" + w.length + " letters)";
    }).join(", ");
  }

  function useHint() {
    if (locked()) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (hints.length >= H.MAX_HINTS) {
      CB.ui.toast("No hints left for this puzzle");
      return;
    }
    var w = H.nextHint(answers, found, hints);
    if (!w) return;
    hints.push(w);
    saveProgress();
    renderHints();
    updateControls();
    CB.sound.play("select");
  }

  // ---------- Controls ----------

  function updateControls() {
    var off = locked();
    deleteBtn.disabled = off || !entry;
    shuffleBtn.disabled = off;
    enterBtn.disabled = off || !entry;
    var hard = frame.hardMode();
    var hintBtn = frame.toolButtons.hint;
    var left = H.MAX_HINTS - hints.length;
    hintBtn.disabled = hard || off || left <= 0 || !H.nextHint(answers, found, hints);
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Show the start of a word (" + left + " left)" : "No hints left";
    frame.toolButtons.end.disabled = off;
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  deleteBtn.addEventListener("click", removeLetter);
  shuffleBtn.addEventListener("click", shuffleLetters);
  enterBtn.addEventListener("click", submit);

  function renderAll() {
    renderRank();
    renderEntry();
    renderFlower();
    renderWords();
    renderHints();
    updateControls();
  }

  // ---------- Ending ----------

  function shareText() {
    var idx = rank();
    var bar = "";
    for (var i = 0; i < H.RANKS.length; i++) bar += i <= idx ? "🍯" : "⬜";
    var extras = [];
    if (hints.length) extras.push(hints.length === 1 ? "1 hint" : hints.length + " hints");
    if (frame.hardMode()) extras.push("hard mode");
    return [
      frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      "Rank: " + H.RANKS[idx][0],
      bar,
      found.length + (found.length === 1 ? " word, " : " words, ") + points() + " points",
      frame.shareUrl()
    ].filter(Boolean).join("\n");
  }

  function finishWin(silent) {
    frame.finish({
      won: true,
      bucket: Math.min(hints.length, 3),
      title: "Big Bear!",
      text: "You reached Big Bear with " + points() + " points. Keep going for Grizzly and Legend.",
      share: shareText(),
      detail: "Big Bear reached",
      silent: silent,
      delay: 900
    });
  }

  function finishEnded(silent) {
    var won = rank() >= H.WIN_RANK;
    frame.finish({
      won: won,
      bucket: won ? Math.min(hints.length, 3) : undefined,
      title: won ? H.RANKS[rank()][0] + "!" : "Puzzle ended",
      text: "You found " + found.length + " of " + answers.length + " words and reached " + H.RANKS[rank()][0] + ".",
      share: shareText(),
      detail: won ? H.RANKS[rank()][0] + " reached" : "Ended at " + H.RANKS[rank()][0],
      silent: silent,
      delay: 500
    });
  }

  function endPuzzle() {
    if (locked()) return;
    CB.ui.confirm({
      title: "End this puzzle?",
      text: rank() >= H.WIN_RANK
        ? "You'll see every word, and you can't add more to this puzzle."
        : "You'll see every word and this puzzle will count as unfinished, since you haven't reached Big Bear.",
      confirmLabel: "End puzzle"
    }).then(function (yes) {
      if (!yes || locked()) return;
      ended = true;
      entry = "";
      saveProgress();
      renderAll();
      finishEnded(false);
    });
  }

  // ---------- Saving and loading ----------

  function saveProgress() {
    var data = { letters: letters, found: found, hints: hints, ended: ended };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("honeypot:daily", data);
    } else {
      CB.store.set("honeypot:practice", data);
    }
  }

  function usablePractice(l) {
    return H.isPuzzle(l) && H.answers(l, WORDS).length >= H.MIN_WORDS;
  }

  function freshPractice() {
    var made = H.generate(WORDS, Math.random);
    // The generator almost never fails; the bank is a safe fallback.
    return made ? made.letters : BANK[CB.rng.randInt(BANK.length)];
  }

  function loadPuzzle() {
    entry = "";
    var saved;
    var usable = false;
    if (frame.mode === "daily") {
      dailyIndex = frame.today % BANK.length;
      letters = BANK[dailyIndex];
      saved = CB.store.get("honeypot:daily", null);
      usable = !!(saved && saved.day === frame.today && saved.letters === letters);
      frame.setLabel(frame.dailyLabel());
    } else {
      saved = CB.store.get("honeypot:practice", null);
      if (saved && typeof saved.letters === "string" && usablePractice(saved.letters)) {
        letters = saved.letters;
        usable = true;
      } else {
        letters = freshPractice();
        usable = false;
      }
      frame.setLabel("Practice puzzle");
    }
    answers = H.answers(letters, WORDS);
    answerSet = new Set(answers);
    maxPoints = H.totalScore(answers, letters);
    var progress = H.cleanProgress(usable ? saved : null, answerSet);
    found = progress.found;
    hints = progress.hints;
    ended = progress.ended;
    outer = CB.rng.shuffle(letters.slice(1).split(""));
    saveProgress();
    frame.clearFinished();
    renderAll();
    // Restore a finished state quietly after a refresh.
    if (ended || complete()) finishEnded(true);
    else if (rank() >= H.WIN_RANK) finishWin(true);
  }

  function newPractice() {
    CB.store.set("honeypot:practice", { letters: freshPractice(), found: [], hints: [], ended: false });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    entryEl.focus({ preventScroll: true });
  }

  // ---------- Keyboard ----------

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var onControl = CB.ui.onControl(event, entryEl);
    if (event.key === "Enter") {
      if (onControl) return;
      event.preventDefault();
      if (!event.repeat) submit();
    } else if (event.key === "Backspace") {
      event.preventDefault();
      // Typing takes focus back from any button, so Enter submits next.
      if (onControl) entryEl.focus({ preventScroll: true });
      removeLetter();
    } else if (event.key === " ") {
      if (onControl) return;
      event.preventDefault();
      shuffleLetters();
    } else if (/^[a-zA-Z]$/.test(event.key)) {
      event.preventDefault();
      if (onControl) entryEl.focus({ preventScroll: true });
      addLetter(event.key.toLowerCase());
    }
  });

  document.addEventListener("cb:settings", updateControls);
  CB.ui.setFocusFallback(entryEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Make words from the seven letters. Every word needs the center letter and at least four letters. Letters can repeat." }));
    var list = el("ul", { className: "howto-list" });
    [
      ["1", "Four-letter words score 1 point."],
      ["5+", "Longer words score a point per letter."],
      ["+7", "Use all seven letters for a full pot bonus."]
    ].forEach(function (item) {
      list.appendChild(el("li", null, [
        el("span", { className: "swatch hp-swatch", "aria-hidden": "true", text: item[0] }),
        el("span", { text: item[1] })
      ]));
    });
    body.appendChild(list);
    body.appendChild(el("p", { text: "Reach Big Bear to win the day, then keep going. Type or tap letters, Enter submits, Space shuffles." }));
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) entryEl.focus({ preventScroll: true });
})();
