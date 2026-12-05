/*
 * Mosaic: pick two tiles to peel away every layer they share.
 * Rules live in mosaic-core.js; this file draws the tiles, handles input,
 * and saves progress.
 *
 * Each tile is a small SVG "sticker" with three layers. Every layer uses
 * its own set of five shapes (and a matching color), so a kind can always
 * be told apart by shape alone, not only by color.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var M = window.MosaicCore;
  var BANK = window.CB_MOSAIC_PUZZLES;
  var el = CB.ui.el;

  var BASE_NAMES = ["square", "circle", "hexagon", "diamond", "octagon"];
  var MID_NAMES = ["ring", "triangle", "cross", "bars", "frame"];
  var CENTER_NAMES = ["dot", "star", "gem", "plus", "pill"];
  var LAYER_WORDS = ["base", "middle", "center"];

  CB.shell.init({ page: "game", gameId: "mosaic" });

  var boardEl = document.querySelector("[data-board]");
  var statusEl = document.querySelector("[data-status]");
  var lineEl = document.querySelector("[data-line]");

  // ---------- State ----------

  var start = [];      // the board as it began
  var tiles = [];      // the board now
  var misses = 0;
  var matches = 0;
  var hints = 0;
  var picked = -1;     // first tile of a pair, or -1
  var hinted = null;   // [i, j] while a hint is showing
  var busy = false;    // true while a match animates
  var focusIndex = 0;  // the tile that takes Tab focus

  var frame = CB.game.setup({
    id: "mosaic",
    helpBuild: buildHelp,
    distTitle: "Hearts lost in wins",
    distLabels: ["0", "1", "2"],
    tools: [
      { id: "new", label: "New puzzle", icon: "refresh", onClick: newPractice, title: "Start a new practice puzzle" },
      { id: "hint", label: "Hint", icon: "hint", onClick: useHint, title: "Show two tiles that match" }
    ],
    canSwitch: function () { return !busy; },
    onMode: function () { loadPuzzle(); },
    onNewDay: function () { loadPuzzle(); },
    onPractice: newPractice
  });

  function won() {
    return tiles.length === M.TILES && M.isWon(tiles);
  }

  function lost() {
    return !won() && misses >= M.HEARTS;
  }

  function locked() {
    return won() || lost();
  }

  // ---------- Drawing a tile ----------

  var BASE_SHAPES = [
    '<rect x="10" y="10" width="80" height="80" rx="18"/>',
    '<circle cx="50" cy="50" r="42"/>',
    '<polygon points="50,6 89,28 89,72 50,94 11,72 11,28"/>',
    '<polygon points="50,4 96,50 50,96 4,50"/>',
    '<polygon points="31,8 69,8 92,31 92,69 69,92 31,92 8,69 8,31"/>'
  ];
  var MID_SHAPES = [
    '<circle cx="50" cy="50" r="25"/>',
    '<polygon points="50,22 76,68 24,68"/>',
    '<path d="M28 28 L41 41 M59 59 L72 72 M72 28 L59 41 M41 59 L28 72"/>',
    '<path d="M27 37 H73 M27 63 H73"/>',
    '<rect x="27" y="27" width="46" height="46" rx="5"/>'
  ];
  var CENTER_SHAPES = [
    '<circle cx="50" cy="50" r="8.5"/>',
    '<polygon points="50,37 53.5,45.5 62.5,46 55.5,52 58,61 50,56 42,61 44.5,52 37.5,46 46.5,45.5"/>',
    '<polygon points="50,37 63,50 50,63 37,50"/>',
    '<path d="M46 37 H54 V46 H63 V54 H54 V63 H46 V54 H37 V46 H46 Z"/>',
    '<rect x="37" y="45" width="26" height="10" rx="5"/>'
  ];

  function tileSvg(t) {
    var s = '<svg viewBox="0 0 100 100" class="mo-art" aria-hidden="true" focusable="false">';
    if (t[0] !== M.EMPTY) s += '<g data-layer="0" class="mo-base mo-k' + t[0] + '">' + BASE_SHAPES[+t[0]] + "</g>";
    if (t[1] !== M.EMPTY) {
      s += '<g data-layer="1" class="mo-mid mo-k' + t[1] + '">' +
        '<g class="mo-mid__halo">' + MID_SHAPES[+t[1]] + "</g>" +
        '<g class="mo-mid__line">' + MID_SHAPES[+t[1]] + "</g></g>";
    }
    if (t[2] !== M.EMPTY) s += '<g data-layer="2" class="mo-center mo-k' + t[2] + '">' + CENTER_SHAPES[+t[2]] + "</g>";
    return s + "</svg>";
  }

  function describe(t) {
    var parts = [];
    if (t[0] !== M.EMPTY) parts.push(BASE_NAMES[+t[0]] + " " + LAYER_WORDS[0]);
    if (t[1] !== M.EMPTY) parts.push(MID_NAMES[+t[1]] + " " + LAYER_WORDS[1]);
    if (t[2] !== M.EMPTY) parts.push(CENTER_NAMES[+t[2]] + " " + LAYER_WORDS[2]);
    return parts.length ? parts.join(", ") : "cleared";
  }

  // ---------- Board ----------

  var tileBtns = [];
  var drawn = [];      // the tile string each button currently shows

  function buildBoard() {
    boardEl.innerHTML = "";
    tileBtns = [];
    drawn = [];
    for (var i = 0; i < M.TILES; i++) {
      var b = el("button", { type: "button", className: "mo-tile", tabindex: "-1", dataset: { i: String(i) }, "aria-pressed": "false" });
      tileBtns.push(b);
      drawn.push("");
      boardEl.appendChild(b);
    }
  }

  function columns() {
    var tracks = window.getComputedStyle(boardEl).gridTemplateColumns;
    var n = tracks && tracks !== "none" ? tracks.split(" ").length : 6;
    return n > 0 ? n : 6;
  }

  function renderBoard() {
    var cols = columns();
    var off = locked();
    tileBtns.forEach(function (b, i) {
      var t = tiles[i];
      if (drawn[i] !== t) {
        b.innerHTML = tileSvg(t);
        drawn[i] = t;
      }
      var cleared = M.isCleared(t);
      var cls = "mo-tile";
      if (cleared) cls += " mo-tile--cleared";
      if (i === picked) cls += " mo-tile--picked";
      if (hinted && hinted.indexOf(i) !== -1) cls += " mo-tile--hint";
      if (b.className !== cls) b.className = cls;
      b.setAttribute("aria-pressed", String(i === picked));
      b.setAttribute("aria-disabled", String(cleared || off));
      b.setAttribute("tabindex", i === focusIndex ? "0" : "-1");
      b.setAttribute("aria-label", "Row " + (Math.floor(i / cols) + 1) + ", column " + ((i % cols) + 1) + ": " + describe(t));
    });
    boardEl.classList.toggle("mo-board--locked", off);
  }

  function renderStatus() {
    statusEl.innerHTML = "";
    var hearts = el("span", { className: "mo-hearts" }, [el("span", { className: "visually-hidden", text: "Hearts left: " + (M.HEARTS - misses) + " of " + M.HEARTS })]);
    for (var k = 0; k < M.HEARTS; k++) {
      hearts.appendChild(el("span", { className: "mo-heart" + (k < M.HEARTS - misses ? "" : " mo-heart--lost"), html: CB.ui.icon("heart"), "aria-hidden": "true" }));
    }
    statusEl.appendChild(hearts);
    statusEl.appendChild(el("span", { className: "mo-stat" }, [el("strong", { text: String(M.layersLeft(tiles)) }), " layers left"]));
    statusEl.appendChild(el("span", { className: "mo-stat" }, [el("strong", { text: String(matches) }), matches === 1 ? " match" : " matches"]));
  }

  function renderLine() {
    var text;
    if (won()) text = "Board cleared in " + matches + (matches === 1 ? " match." : " matches.");
    else if (lost()) text = "Out of hearts with " + M.layersLeft(tiles) + " layers left.";
    else if (hinted) text = "The two glowing tiles share a layer.";
    else if (picked >= 0) text = "Now pick a tile that shares a layer with it.";
    else text = "Pick two tiles that share a layer.";
    lineEl.textContent = text;
  }

  function updateControls() {
    var hard = frame.hardMode();
    var left = M.MAX_HINTS - hints;
    var hintBtn = frame.toolButtons.hint;
    hintBtn.disabled = hard || locked() || left <= 0;
    hintBtn.title = hard ? "Hints are off in hard mode" : left > 0 ? "Show two tiles that match (" + left + " left)" : "No hints left";
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  function render() {
    renderBoard();
    renderStatus();
    renderLine();
    updateControls();
    if (tiles.length) frame.setProgress(M.TILES * M.LAYERS - M.layersLeft(tiles), M.TILES * M.LAYERS);
  }

  // ---------- Playing ----------

  // Keep the roving focus spot on whichever tile has focus (Tab, a click,
  // or a screen reader moving focus).
  boardEl.addEventListener("focusin", function (event) {
    var b = event.target.closest(".mo-tile");
    if (!b) return;
    var i = Number(b.dataset.i);
    if (i === focusIndex) return;
    tileBtns[focusIndex].setAttribute("tabindex", "-1");
    b.setAttribute("tabindex", "0");
    focusIndex = i;
  });

  boardEl.addEventListener("click", function (event) {
    var b = event.target.closest(".mo-tile");
    if (!b) return;
    pick(Number(b.dataset.i));
  });

  function pick(i) {
    if (locked() || busy) return;
    focusIndex = i;
    if (M.isCleared(tiles[i])) {
      render();
      return;
    }
    if (picked === -1) {
      picked = i;
      CB.sound.play("select");
      render();
      return;
    }
    if (picked === i) {
      picked = -1;
      CB.sound.play("tap");
      render();
      return;
    }
    resolve(picked, i);
  }

  function resolve(a, b) {
    var res = M.play(tiles, a, b);
    if (res.cleared.length) {
      busy = true;
      var fades = [];
      [a, b].forEach(function (i) {
        res.cleared.forEach(function (layer) {
          var g = tileBtns[i].querySelector('[data-layer="' + layer + '"]');
          if (g) fades.push(CB.fx.animate(g, [
            { opacity: 1, transform: "scale(1)" },
            { opacity: 0, transform: "scale(1.25)" }
          ], { duration: 260, easing: "ease-out" }));
        });
      });
      CB.sound.play("good");
      if (res.cleared.length === 2) CB.ui.toast("Double!", 1000);
      else if (res.cleared.length === 3) CB.ui.toast("Triple match!", 1200);
      Promise.all(fades).then(function () {
        tiles = res.tiles;
        matches += 1;
        picked = -1;
        hinted = null;
        busy = false;
        afterMove();
      });
    } else {
      misses += 1;
      picked = -1;
      CB.sound.play("bad");
      CB.fx.shake(tileBtns[a]);
      CB.fx.shake(tileBtns[b]);
      var left = M.HEARTS - misses;
      if (left > 0) CB.ui.toast("Nothing in common. " + (left === 1 ? "1 heart left" : left + " hearts left"), 1600);
      afterMove();
    }
  }

  function afterMove() {
    saveProgress();
    render();
    if (locked()) {
      finish(false);
    } else {
      frame.markPlaying(M.layersLeft(tiles) + " layers left");
    }
  }

  function useHint() {
    if (locked() || busy) return;
    if (frame.hardMode()) {
      CB.ui.toast("Hints are off in hard mode");
      return;
    }
    if (hints >= M.MAX_HINTS) {
      CB.ui.toast("No hints left for this puzzle");
      return;
    }
    var pair = M.bestPair(tiles);
    if (!pair) return;
    hints += 1;
    hinted = pair;
    picked = -1;
    focusIndex = pair[0];
    CB.sound.play("select");
    saveProgress();
    render();
    tileBtns[pair[0]].focus({ preventScroll: true });
  }

  // ---------- Results ----------

  function finish(silent) {
    var win = won();
    var heartsLeft = M.HEARTS - misses;
    var extras = [];
    if (hints) extras.push(hints === 1 ? "1 hint" : hints + " hints");
    if (frame.hardMode()) extras.push("hard mode");
    var heartRow = "";
    for (var k = 0; k < M.HEARTS; k++) heartRow += k < heartsLeft ? "💚" : "🖤";
    var share = [
      frame.shareTitle() + (extras.length ? " (" + extras.join(", ") + ")" : ""),
      win ? "Cleared in " + matches + " matches" : "Not cleared (" + M.layersLeft(tiles) + " layers left)",
      heartRow,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: win,
      bucket: win ? Math.min(misses, 2) : undefined,
      title: win ? (misses ? "Cleared!" : "Spotless!") : "Out of hearts",
      text: win
        ? "You cleared the board in " + matches + " matches" + (misses ? " and lost " + (misses === 1 ? "1 heart." : misses + " hearts.") : " without losing a heart.")
        : M.layersLeft(tiles) + " layers were still on the board.",
      share: share,
      detail: win ? "Cleared, " + heartsLeft + (heartsLeft === 1 ? " heart left" : " hearts left") : "Out of hearts",
      silent: silent,
      delay: win ? 700 : 600
    });
  }

  // ---------- Saving and loading ----------

  function saveProgress() {
    var data = { start: start.join(""), tiles: tiles.slice(), misses: misses, matches: matches, hints: hints };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("mosaic:daily", data);
    } else {
      CB.store.set("mosaic:practice", data);
    }
  }

  function parseStart(s) {
    if (typeof s !== "string" || s.length !== M.TILES * 3) return null;
    var list = s.match(/.{3}/g);
    if (!M.isBoard(list) || !M.balanced(list) || s.indexOf(M.EMPTY) !== -1) return null;
    return list;
  }

  function freshPractice() {
    return M.generate(Math.random);
  }

  function loadPuzzle() {
    var saved;
    var usable = false;
    if (frame.mode === "daily") {
      var code = BANK[frame.today % BANK.length];
      start = parseStart(code);
      saved = CB.store.get("mosaic:daily", null);
      usable = !!(saved && typeof saved === "object" && saved.day === frame.today && saved.start === code);
      frame.setLabel(frame.dailyLabel());
    } else {
      saved = CB.store.get("mosaic:practice", null);
      var s = saved && typeof saved === "object" ? parseStart(saved.start) : null;
      if (s) {
        start = s;
        usable = true;
      } else {
        start = freshPractice();
      }
      frame.setLabel("Practice puzzle");
    }
    var p = M.cleanProgress(usable ? saved : null, start);
    tiles = p.tiles;
    misses = p.misses;
    matches = p.matches;
    hints = p.hints;
    picked = -1;
    hinted = null;
    busy = false;
    focusIndex = 0;
    buildBoard();
    frame.clearFinished();
    saveProgress();
    render();
    if (locked()) finish(true);
  }

  function newPractice() {
    if (busy) return;
    CB.store.set("mosaic:practice", { start: freshPractice().join(""), tiles: [], misses: 0, matches: 0, hints: 0 });
    if (frame.mode !== "practice") frame.setMode("practice");
    else loadPuzzle();
    boardEl.focus({ preventScroll: true });
  }

  // ---------- Keyboard ----------

  function moveFocus(key) {
    var cols = columns();
    var rows = Math.ceil(M.TILES / cols);
    var r = Math.floor(focusIndex / cols), c = focusIndex % cols;
    if (key === "ArrowUp") r = (r + rows - 1) % rows;
    else if (key === "ArrowDown") r = (r + 1) % rows;
    else if (key === "ArrowLeft") c = (c + cols - 1) % cols;
    else c = (c + 1) % cols;
    var next = r * cols + c;
    if (next >= M.TILES) next = M.TILES - 1;
    focusIndex = next;
    renderBoard();
    tileBtns[next].focus({ preventScroll: true });
  }

  document.addEventListener("keydown", function (event) {
    if (CB.ui.shouldIgnoreKey(event)) return;
    var inBoard = boardEl.contains(event.target);
    if (/^Arrow(Up|Down|Left|Right)$/.test(event.key)) {
      if (!inBoard && CB.ui.onControl(event)) return;
      event.preventDefault();
      moveFocus(event.key);
    } else if (event.key === "Escape" && picked >= 0) {
      event.preventDefault();
      picked = -1;
      render();
    }
  });

  document.addEventListener("cb:settings", updateControls);
  CB.ui.setFocusFallback(boardEl);

  // The number of columns changes with the screen shape; keep labels right.
  window.addEventListener("resize", function () {
    if (tiles.length) renderBoard();
  });

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Each tile has up to three layers: a big base shape, a middle outline, and a small center mark." }));
    var list = el("ul", { className: "mo-help-list" });
    [
      "Pick two tiles. Every layer they share, in the same position, is peeled off both.",
      "Two tiles with nothing in common cost a heart. Lose three and the puzzle ends.",
      "Clear every layer to win.",
      "Arrow keys move, Space or Enter picks, Escape lets go."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
  }

  // ---------- Start ----------

  loadPuzzle();
  if (!frame.firstVisit() && locked()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen()) boardEl.focus({ preventScroll: true });
})();
