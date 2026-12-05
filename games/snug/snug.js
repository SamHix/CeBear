/*
 * Snug: fit the pieces on a 9 by 9 board, clear full rows, columns, and
 * boxes, and keep going until nothing fits. Rules and deals live in
 * snug-core.js; this file draws the board and tray and handles dragging,
 * tapping, clicking, the keyboard, saving, and results.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var S = window.SnugCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "snug" });

  var $ = function (sel) { return document.querySelector(sel); };
  var layoutEl = $("[data-layout]");
  var scoreEl = $("[data-score]");
  var countEl = $("[data-count]");
  var boardEl = $("[data-board]");
  var cellsEl = $("[data-cells]");
  var overEl = $("[data-over]");
  var trayEl = $("[data-tray]");
  var trayNote = $("[data-tray-note]");
  var resultsEl = $("[data-results]");
  var resultsScore = $("[data-results-score]");
  var resultsTitle = $("[data-results-title]");
  var resultsSub = $("[data-results-sub]");
  var resultsFacts = $("[data-results-facts]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");

  var N = S.SIZE;

  // ---------- State ----------

  var game = null;       // see snug-core.js
  var selected = -1;     // tray slot picked up, or -1
  var aim = null;        // { x, y }: where the picked piece's top-left would go
  var aimBy = "";        // "key", "mouse", or "touch": what last moved the aim
  var drag = null;       // a piece being dragged from the tray
  var skipClick = false; // a drag just ended on a tray button
  var ending = false;    // nothing fits; results are on their way
  var cellEls = [];
  var slotEls = [];

  var frame = CB.game.setup({
    id: "snug",
    scored: true,
    formatScore: function (n) { return S.formatScore(n); },
    helpBuild: buildHelp,
    distTitle: "Daily scores",
    distLabels: ["Under 150", "150–399", "400–799", "800–1,499", "1,500 or more"],
    tools: [
      { id: "new", label: "New game", icon: "refresh", onClick: newPractice, title: "Start a new practice game" }
    ],
    canSwitch: function () {
      if (ending) return false;
      cancelDrag();
      saveGame();
      return true;
    },
    onMode: function () { loadGame(); },
    onNewDay: function () { loadGame(); },
    onPractice: newPractice
  });

  function playable() {
    return !!game && !game.over && !ending;
  }

  function plural(n, one, many) {
    return n + " " + (n === 1 ? one : many);
  }

  function pieceIn(slot) {
    return S.PIECES[game.tray[slot]];
  }

  // ---------- Building the board and tray ----------

  function buildBoard() {
    cellsEl.innerHTML = "";
    cellEls = [];
    for (var i = 0; i < N * N; i++) {
      var x = i % N;
      var y = Math.floor(i / N);
      var box = Math.floor(y / 3) * 3 + Math.floor(x / 3);
      var cls = "sn-cell";
      if (box % 2 === 0) cls += " sn-cell--shade";
      if (x % 3 === 2 && x < N - 1) cls += " sn-cell--edge-r";
      if (y % 3 === 2 && y < N - 1) cls += " sn-cell--edge-b";
      var c = el("div", { className: cls });
      cellsEl.appendChild(c);
      cellEls.push(c);
    }
  }

  // A small drawing of a piece: a grid of its squares.
  function pieceArt(piece, cls) {
    var art = el("span", { className: cls, "aria-hidden": "true" });
    art.style.setProperty("--w", String(piece.w));
    art.style.setProperty("--h", String(piece.h));
    piece.rows.forEach(function (row) {
      for (var x = 0; x < row.length; x++) {
        art.appendChild(el("span", { className: row[x] === "#" ? "sn-bit sn-bit--on sn-bit--" + piece.tier : "sn-bit" }));
      }
    });
    return art;
  }

  function buildTray() {
    trayEl.innerHTML = "";
    slotEls = [];
    for (var s = 0; s < S.TRAY; s++) {
      var b = el("button", { type: "button", className: "sn-slot" });
      b.setAttribute("data-slot", String(s));
      trayEl.appendChild(b);
      slotEls.push(b);
      wireSlot(b, s);
    }
  }

  // ---------- Drawing ----------

  // The squares the picked piece would cover at the aim, whether it fits,
  // and which rows, columns, and boxes it would clear.
  function preview() {
    if (selected < 0 || !aim || !playable()) return null;
    var piece = pieceIn(selected);
    var ok = S.fits(game.board, piece, aim.x, aim.y);
    var squares = [];
    piece.cells.forEach(function (c) {
      var x = aim.x + c[0];
      var y = aim.y + c[1];
      if (x >= 0 && y >= 0 && x < N && y < N) squares.push(y * N + x);
    });
    return { piece: piece, ok: ok, squares: squares, units: ok ? S.wouldClear(game.board, piece, aim.x, aim.y) : [] };
  }

  function renderBoard() {
    var pv = preview();
    var ghost = {};
    var clearing = {};
    if (pv) {
      pv.squares.forEach(function (sq) { ghost[sq] = true; });
      pv.units.forEach(function (u) { u.cells.forEach(function (sq) { clearing[sq] = true; }); });
    }
    for (var i = 0; i < N * N; i++) {
      var c = cellEls[i];
      var mark = game ? game.board[i] : 0;
      c.classList.toggle("sn-cell--t1", mark === 1);
      c.classList.toggle("sn-cell--t2", mark === 2);
      c.classList.toggle("sn-cell--t3", mark === 3);
      c.classList.toggle("sn-cell--ghost", !!ghost[i] && pv.ok);
      c.classList.toggle("sn-cell--bad", !!ghost[i] && !pv.ok);
      c.classList.toggle("sn-cell--clear", !!clearing[i]);
    }
    boardEl.classList.toggle("sn-board--aiming", !!pv);
    var filled = game ? game.board.filter(Boolean).length : 0;
    var label = "Board, 9 by 9. " + plural(filled, "square", "squares") + " filled.";
    if (pv) label += " " + aimLine(pv);
    boardEl.setAttribute("aria-label", label);
  }

  function unitName(u) {
    return u.kind + " " + (u.n + 1);
  }

  function listNames(units) {
    var names = units.map(unitName);
    if (names.length < 2) return names.join("");
    return names.slice(0, -1).join(", ") + " and " + names[names.length - 1];
  }

  function aimLine(pv) {
    var where = "Piece " + (selected + 1) + " at row " + (aim.y + 1) + ", column " + (aim.x + 1);
    if (!pv.ok) return where + ": doesn't fit.";
    return where + ": fits" + (pv.units.length ? ", clears " + listNames(pv.units) : "") + ".";
  }

  function renderStatus() {
    scoreEl.textContent = S.formatScore(game.score);
    countEl.innerHTML = "";
    countEl.appendChild(el("span", { className: "sn-count__item" }, [
      el("span", { className: "sn-count__label", text: "Clears " }),
      el("strong", { text: String(game.lines) })
    ]));
    // What the next clear is worth: one more than the current streak.
    countEl.appendChild(el("span", { className: "sn-count__item" + (game.streak > 0 ? " sn-count__item--hot" : "") }, [
      el("span", { className: "sn-count__label", text: "Next clear " }),
      el("strong", { text: "×" + (game.streak + 1) })
    ]));
  }

  function renderTray() {
    var open = S.openSlots(game);
    slotEls.forEach(function (b, s) {
      b.innerHTML = "";
      var used = game.used[s];
      var piece = pieceIn(s);
      var room = !used && S.fitsAnywhere(game.board, piece);
      b.className = "sn-slot" + (used ? " sn-slot--used" : "") + (s === selected ? " sn-slot--picked" : "") + (!used && !room ? " sn-slot--stuck" : "");
      b.disabled = used || !playable();
      b.setAttribute("aria-pressed", s === selected ? "true" : "false");
      if (used) {
        b.appendChild(el("span", { className: "sn-slot__empty", text: "Placed" }));
        b.setAttribute("aria-label", "Piece " + (s + 1) + ": placed");
        return;
      }
      // The key number is drawn by CSS, so the button's visible text matches
      // its name.
      b.appendChild(el("span", { className: "sn-slot__key", "aria-hidden": "true", "data-key": String(s + 1) }));
      b.appendChild(pieceArt(piece, "sn-art"));
      if (!room) b.appendChild(el("span", { className: "sn-slot__tag", "aria-hidden": "true", text: "No room" }));
      b.setAttribute("aria-label", "Piece " + (s + 1) + ": " + S.describe(piece) + (room ? "" : ". No room for it now"));
    });
    trayNote.textContent = game.over ? "" : "Set " + (game.n + 1) + ". " + (open.length === 3 ? "Place all three for a new set." : plural(open.length, "piece", "pieces") + " left in this set.");
  }

  function render() {
    var over = !!game.over && !ending;
    layoutEl.hidden = over;
    resultsEl.hidden = !over;
    if (over) {
      renderResults();
      return;
    }
    overEl.hidden = !ending;
    boardEl.classList.toggle("sn-board--over", ending);
    renderStatus();
    renderBoard();
    renderTray();
  }

  // ---------- Picking and aiming ----------

  function clampAim(piece, x, y) {
    return { x: Math.max(0, Math.min(N - piece.w, x)), y: Math.max(0, Math.min(N - piece.h, y)) };
  }

  // A good first spot for a piece: the place it fits closest to the
  // middle, or the middle if it fits nowhere.
  function startAim(piece) {
    var list = S.spots(game.board, piece);
    var mid = (N - 1) / 2;
    var best = null;
    var bestD = Infinity;
    list.forEach(function (p) {
      var d = Math.abs(p[0] + (piece.w - 1) / 2 - mid) + Math.abs(p[1] + (piece.h - 1) / 2 - mid);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    });
    return best ? { x: best[0], y: best[1] } : clampAim(piece, Math.floor((N - piece.w) / 2), Math.floor((N - piece.h) / 2));
  }

  function pick(slot, byKey) {
    if (!playable() || game.used[slot]) return;
    if (selected === slot && !byKey) {
      unpick();
      return;
    }
    selected = slot;
    var piece = pieceIn(slot);
    if (byKey) {
      aim = aim ? clampAim(piece, aim.x, aim.y) : startAim(piece);
      if (!S.fits(game.board, piece, aim.x, aim.y)) aim = startAim(piece);
      aimBy = "key";
    } else if (aim) {
      aim = clampAim(piece, aim.x, aim.y);
    }
    CB.sound.play("tap");
    renderTray();
    renderBoard();
    var room = S.fitsAnywhere(game.board, piece);
    CB.ui.announce("Picked piece " + (slot + 1) + ", " + S.describe(piece) + "." + (room ? "" : " There's no room for it.") + (aim && aimBy === "key" ? " " + aimLine(preview()) : ""));
  }

  function unpick() {
    if (selected < 0) return;
    var was = selected;
    selected = -1;
    aim = null;
    renderTray();
    renderBoard();
    CB.ui.announce("Put piece " + (was + 1) + " back.");
  }

  function setAim(x, y, by) {
    if (selected < 0) return;
    var next = clampAim(pieceIn(selected), x, y);
    aimBy = by;
    if (aim && aim.x === next.x && aim.y === next.y) return;
    aim = next;
    renderBoard();
  }

  // ---------- Putting pieces down ----------

  function drop(byKey) {
    if (!playable() || selected < 0 || !aim) return false;
    var slot = selected;
    var at = aim;
    var res = S.play(game, slot, at.x, at.y);
    if (!res) {
      CB.fx.shake(boardEl);
      CB.sound.play("bad");
      CB.ui.announce("Piece " + (slot + 1) + " doesn't fit there.");
      return false;
    }
    saveGame();
    selected = -1;
    if (!byKey) aim = null;
    var calm = CB.settings.reducedMotion();
    if (!calm) {
      res.placed.forEach(function (sq) { flash(sq, "sn-cell--new", 260); });
      res.cleared.forEach(function (sq) { flash(sq, "sn-cell--pop", 520); });
    }
    CB.sound.play(res.units.length ? "good" : "select");
    if (res.gained > res.placed.length && !calm) CB.fx.pop(scoreEl, 1.25);
    if (res.newTray && !calm) slotEls.forEach(function (b, i) { window.setTimeout(function () { CB.fx.pop(b, 1.06); }, i * 60); });
    var text = "Placed piece " + (slot + 1) + ".";
    if (res.units.length) text += " Cleared " + listNames(res.units) + (res.streak > 1 ? ", streak ×" + res.streak : "") + ".";
    text += " Plus " + res.gained + ", score " + S.formatScore(game.score) + ".";
    if (res.newTray) text += " A new set of three pieces.";
    if (res.over) {
      ending = true;
      render();
      CB.ui.announce(text + " None of your pieces fits. Game over.");
      window.setTimeout(function () {
        ending = false;
        render();
        finish(false);
        resultsTitle.focus({ preventScroll: true });
      }, calm ? 400 : 1400);
      return true;
    }
    // From the keyboard, the next piece is picked up at once.
    if (byKey) {
      var next = S.openSlots(game).filter(function (s) { return S.fitsAnywhere(game.board, pieceIn(s)); })[0];
      if (next === undefined) next = S.openSlots(game)[0];
      selected = next;
      var piece = pieceIn(next);
      aim = clampAim(piece, at.x, at.y);
      if (!S.fits(game.board, piece, aim.x, aim.y)) aim = startAim(piece);
      text += " Picked piece " + (next + 1) + ", " + S.describe(piece) + ".";
    }
    render();
    frame.markPlaying(S.formatScore(game.score) + " points");
    CB.ui.announce(text);
    return true;
  }

  function flash(sq, cls, ms) {
    var c = cellEls[sq];
    c.classList.remove(cls);
    void c.offsetWidth;
    c.classList.add(cls);
    window.setTimeout(function () { c.classList.remove(cls); }, ms);
  }

  // ---------- The board: pointer and keyboard ----------

  function boardBox() {
    return cellsEl.getBoundingClientRect();
  }

  // The square under a point, or null off the board.
  function squareAt(px, py) {
    var r = boardBox();
    var size = r.width / N;
    var x = Math.floor((px - r.left) / size);
    var y = Math.floor((py - r.top) / size);
    return x >= 0 && y >= 0 && x < N && y < N ? { x: x, y: y } : null;
  }

  // The aim that puts the piece's middle on a square.
  function aimFor(sq) {
    var piece = pieceIn(selected);
    return clampAim(piece, sq.x - Math.floor((piece.w - 1) / 2), sq.y - Math.floor((piece.h - 1) / 2));
  }

  boardEl.addEventListener("pointermove", function (event) {
    if (drag || selected < 0 || event.pointerType !== "mouse" || !playable()) return;
    var sq = squareAt(event.clientX, event.clientY);
    if (!sq) return;
    var a = aimFor(sq);
    setAim(a.x, a.y, "mouse");
  });

  boardEl.addEventListener("pointerleave", function (event) {
    if (drag || event.pointerType !== "mouse" || aimBy !== "mouse" || !aim) return;
    aim = null;
    renderBoard();
  });

  boardEl.addEventListener("pointerdown", function (event) {
    if (!playable() || selected < 0 || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
  });

  // A click puts the piece down where it shows. A tap shows where it would
  // go first; a second tap on the same spot puts it down.
  boardEl.addEventListener("pointerup", function (event) {
    if (drag || !playable() || selected < 0) return;
    var sq = squareAt(event.clientX, event.clientY);
    if (!sq) return;
    var a = aimFor(sq);
    if (event.pointerType === "mouse") {
      aim = a;
      aimBy = "mouse";
      drop(false);
      return;
    }
    if (aim && aimBy === "touch" && aim.x === a.x && aim.y === a.y) {
      drop(false);
      return;
    }
    aim = a;
    aimBy = "touch";
    renderBoard();
    var pv = preview();
    CB.ui.announce(aimLine(pv) + (pv.ok ? " Tap again to put it down." : ""));
  });

  var MOVES = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

  boardEl.addEventListener("keydown", function (event) {
    if (!playable() || CB.ui.shouldIgnoreKey(event)) return;
    var v = MOVES[event.key];
    if (v) {
      event.preventDefault();
      if (selected < 0) {
        var first = S.openSlots(game).filter(function (s) { return S.fitsAnywhere(game.board, pieceIn(s)); })[0];
        pick(first === undefined ? S.openSlots(game)[0] : first, true);
        return;
      }
      if (!aim) aim = startAim(pieceIn(selected));
      setAim(aim.x + v[0], aim.y + v[1], "key");
      CB.ui.announce(aimLine(preview()));
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (selected < 0) {
        CB.ui.announce("Pick a piece first: press 1, 2, or 3.");
        return;
      }
      if (!aim) aim = startAim(pieceIn(selected));
      drop(true);
    } else if (event.key === "Escape" && selected >= 0) {
      event.preventDefault();
      event.stopPropagation();
      var slot = selected;
      unpick();
      if (slotEls[slot]) slotEls[slot].focus({ preventScroll: true });
    }
  });

  // 1, 2, and 3 pick a piece from anywhere on the page.
  document.addEventListener("keydown", function (event) {
    if (!playable() || CB.ui.shouldIgnoreKey(event) || event.ctrlKey || event.metaKey || event.altKey) return;
    var n = ["1", "2", "3"].indexOf(event.key);
    if (n < 0 || game.used[n]) return;
    event.preventDefault();
    pick(n, true);
    boardEl.focus({ preventScroll: true });
  });

  // ---------- The tray: tapping, clicking, and dragging ----------

  function wireSlot(b, s) {
    b.addEventListener("click", function (event) {
      if (skipClick) {
        skipClick = false;
        return;
      }
      if (!playable() || game.used[s]) return;
      // Enter or Space on the button: pick it and go to the board.
      if (event.detail === 0) {
        pick(s, true);
        boardEl.focus({ preventScroll: true });
        return;
      }
      pick(s, false);
    });

    b.addEventListener("pointerdown", function (event) {
      if (!playable() || game.used[s] || (event.pointerType === "mouse" && event.button !== 0)) return;
      var art = b.querySelector(".sn-art");
      if (!art) return;
      var ar = art.getBoundingClientRect();
      drag = {
        slot: s,
        id: event.pointerId,
        x0: event.clientX,
        y0: event.clientY,
        touch: event.pointerType !== "mouse",
        // Where in the piece it was grabbed, as a share of its size.
        fx: Math.max(0, Math.min(1, (event.clientX - ar.left) / ar.width)),
        fy: Math.max(0, Math.min(1, (event.clientY - ar.top) / ar.height)),
        moving: false,
        float: null
      };
      try { b.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
    });

    b.addEventListener("pointermove", function (event) {
      if (!drag || drag.id !== event.pointerId) return;
      if (!drag.moving) {
        if (Math.hypot(event.clientX - drag.x0, event.clientY - drag.y0) < 6) return;
        startDrag();
      }
      moveDrag(event.clientX, event.clientY);
    });

    b.addEventListener("pointerup", function (event) {
      if (!drag || drag.id !== event.pointerId) return;
      if (!drag.moving) {
        drag = null;
        return;
      }
      skipClick = true;
      window.setTimeout(function () { skipClick = false; }, 0);
      endDrag(true);
    });

    b.addEventListener("pointercancel", function () { cancelDrag(); });
  }

  function startDrag() {
    drag.moving = true;
    if (selected !== drag.slot) {
      selected = drag.slot;
      renderTray();
    }
    var piece = pieceIn(drag.slot);
    var cell = boardBox().width / N;
    var f = pieceArt(piece, "sn-art sn-float");
    f.style.setProperty("--cell", cell + "px");
    document.body.appendChild(f);
    drag.float = f;
    drag.cell = cell;
    slotEls[drag.slot].classList.add("sn-slot--lifted");
  }

  function moveDrag(px, py) {
    var piece = pieceIn(drag.slot);
    var cell = drag.cell;
    var w = piece.w * cell;
    var h = piece.h * cell;
    // A finger would hide the piece, so it rides above the finger.
    var left = drag.touch ? px - w / 2 : px - drag.fx * w;
    var top = drag.touch ? py - h - cell * 0.9 : py - drag.fy * h;
    drag.float.style.transform = "translate(" + left + "px, " + top + "px)";
    var r = boardBox();
    var x = Math.round((left - r.left) / cell);
    var y = Math.round((top - r.top) / cell);
    if (x < 0 || y < 0 || x + piece.w > N || y + piece.h > N) {
      if (aim) {
        aim = null;
        renderBoard();
      }
      return;
    }
    setAim(x, y, "drag");
  }

  function endDrag(place) {
    var d = drag;
    drag = null;
    if (!d) return;
    if (d.float) d.float.remove();
    if (slotEls[d.slot]) slotEls[d.slot].classList.remove("sn-slot--lifted");
    if (place && aim && playable() && S.fits(game.board, pieceIn(d.slot), aim.x, aim.y)) {
      drop(false);
      return;
    }
    if (place && playable()) CB.ui.announce("Piece " + (d.slot + 1) + " went back to the tray.");
    selected = -1;
    aim = null;
    if (game) render();
  }

  function cancelDrag() {
    if (drag) endDrag(false);
  }

  window.addEventListener("blur", cancelDrag);

  // ---------- The end ----------

  function finish(silent) {
    var share = [frame.shareTitle(), "🧩 " + S.formatScore(game.score) + " points"].concat(S.shareLines(game), [frame.shareUrl()]).filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: game.score,
      bucket: S.bucket(game.score),
      title: S.verdictTitle(game.score),
      text: "You scored " + S.formatScore(game.score) + " with " + plural(game.lines, "clear", "clears") + " from " + plural(game.moves, "piece", "pieces") + ".",
      share: share,
      detail: S.formatScore(game.score) + " points",
      silent: silent,
      delay: 600
    });
  }

  function renderResults() {
    resultsScore.innerHTML = "";
    resultsScore.appendChild(el("strong", { text: S.formatScore(game.score) }));
    resultsScore.appendChild(el("span", { text: "points" }));
    resultsTitle.textContent = S.verdictTitle(game.score);
    resultsSub.textContent = "No room left for any piece.";
    resultsFacts.innerHTML = "";
    [
      ["Clears", String(game.lines)],
      ["Pieces placed", String(game.moves)],
      ["Best streak", "×" + Math.max(1, game.bestStreak)]
    ].forEach(function (f) {
      resultsFacts.appendChild(el("div", { className: "sn-fact" }, [
        el("dt", { text: f[0] }),
        el("dd", { text: f[1] })
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "New game" : "Play a practice game";
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  // ---------- Saving and loading ----------

  function saveGame() {
    if (!game) return;
    if (frame.mode === "daily") CB.store.set("snug:daily", { day: frame.today, history: game.history });
    else CB.store.set("snug:practice", { seed: game.seed, history: game.history });
  }

  function newSeed() {
    return Math.floor(Math.random() * 2176782336).toString(36);
  }

  function loadGame() {
    cancelDrag();
    ending = false;
    selected = -1;
    aim = null;
    if (frame.mode === "daily") {
      var saved = CB.store.get("snug:daily", null);
      var history = saved && typeof saved === "object" && saved.day === frame.today ? saved.history : "";
      game = S.replay(S.dailySeed(frame.today), history);
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("snug:practice", null);
      var seed = raw && typeof raw === "object" && typeof raw.seed === "string" && /^[0-9a-z]{1,8}$/.test(raw.seed) ? raw.seed : newSeed();
      game = S.replay(seed, raw && raw.seed === seed ? raw.history : "");
      frame.setLabel("Practice game");
    }
    frame.clearFinished();
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
    saveGame();
    render();
    if (game.over) finish(true);
  }

  function newPractice() {
    if (ending) return;
    cancelDrag();
    if (frame.mode !== "practice") {
      var raw = CB.store.get("snug:practice", null);
      if (raw && typeof raw === "object" && typeof raw.seed === "string" && S.replay(raw.seed, raw.history).over) CB.store.set("snug:practice", null);
      frame.setMode("practice");
    } else {
      game = S.replay(newSeed(), "");
      selected = -1;
      aim = null;
      frame.clearFinished();
      saveGame();
      render();
    }
    if (playable()) boardEl.focus({ preventScroll: true });
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(boardEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Fit the pieces on the board. Fill a row, a column, or a 3 by 3 box to clear it." }));
    var list = el("ul", { className: "sn-help-list" });
    [
      "Drag a piece onto the board, or pick it and click or tap where it goes. On a keyboard: 1, 2, or 3 picks a piece, arrows move it, Enter puts it down.",
      "Pieces don't turn. Place all three for a new set.",
      "1 point per square; each clear scores 10 times your streak of clearing moves.",
      "The game ends when nothing fits."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
  }

  // ---------- Start ----------

  buildBoard();
  buildTray();
  loadGame();
  if (!frame.firstVisit() && game.over) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && playable()) boardEl.focus({ preventScroll: true });
})();
