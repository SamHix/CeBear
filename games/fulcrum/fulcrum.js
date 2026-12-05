/*
 * Fulcrum: five objects a day, each built from parts that weigh different
 * amounts. Slide the support to where you think it balances and let go.
 * Rules and physics live in fulcrum-core.js and the objects in objects.js;
 * this file draws the scene, moves the support, plays the tip, and saves.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var F = window.FulcrumCore;
  var el = CB.ui.el;
  var NS = "http://www.w3.org/2000/svg";

  CB.shell.init({ page: "game", gameId: "fulcrum" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var pipsEl = $("[data-pips]");
  var totalEl = $("[data-total]");
  var playEl = $("[data-play]");
  var nameEl = $("[data-name]");
  var legendEl = $("[data-legend]");
  var sceneEl = $("[data-scene]");
  var svgEl = $("[data-svg]");
  var controlsEl = $("[data-controls]");
  var goBtn = $("[data-go]");
  var hintEl = $("[data-hint]");
  var revealEl = $("[data-reveal]");
  var pointsEl = $("[data-points]");
  var verdictEl = $("[data-verdict]");
  var detailEl = $("[data-detail]");
  var nextBtn = $("[data-next]");
  var summaryEl = $("[data-summary]");
  var scoreEl = $("[data-score]");
  var summaryTitle = $("[data-summary-title]");
  var reviewEl = $("[data-review]");
  var againBtn = $("[data-again]");
  var statsBtn = $("[data-show-stats]");
  var nudges = document.querySelectorAll("[data-nudge]");

  var bank = F.load(window.CB_FULCRUM);

  // Arrow keys and the arrow buttons move half a percent of the length;
  // Shift moves five percent, Page Up and Page Down ten.
  var STEP = 0.005;
  var BIG = 0.05;
  var PAGE = 0.1;

  // How each material looks: a fill and a texture, so materials differ by
  // more than color alone.
  var LOOKS = {
    foam: { fill: "#F2EEE4", ink: "#C9C2B0", tex: "dots" },
    cork: { fill: "#C99A66", ink: "#8E6436", tex: "speck" },
    bristle: { fill: "#E3BE58", ink: "#9C7B1F", tex: "vlines" },
    fabric: { fill: "#6F93CC", ink: "#3F5F96", tex: "cross" },
    pine: { fill: "#E6C38C", ink: "#B48A4E", tex: "grain" },
    paper: { fill: "#F7F4EC", ink: "#B9B2A2", tex: "hlines" },
    oak: { fill: "#A8733F", ink: "#71471F", tex: "grain" },
    plastic: { fill: "#E2573F", ink: "#E2573F", tex: "plain" },
    water: { fill: "#86C7E8", ink: "#4E97C0", tex: "hlines" },
    rubber: { fill: "#3B3B40", ink: "#5C5C63", tex: "speck" },
    candy: { fill: "#EA78AE", ink: "#FBE3EF", tex: "stripes" },
    carbon: { fill: "#2F3542", ink: "#55607A", tex: "cross" },
    sand: { fill: "#E7CB8B", ink: "#B8964C", tex: "dots" },
    brick: { fill: "#B5533B", ink: "#E6C2B4", tex: "brick" },
    glass: { fill: "#C4E6EA", ink: "#FFFFFF", tex: "stripes" },
    alu: { fill: "#CDD2DA", ink: "#A1A8B4", tex: "hatch" },
    stone: { fill: "#908B86", ink: "#5F5A55", tex: "speck" },
    iron: { fill: "#4B5059", ink: "#2A2D33", tex: "dots" },
    steel: { fill: "#8D98A6", ink: "#5E6877", tex: "hatch" },
    brass: { fill: "#D2A63A", ink: "#94701B", tex: "hatch" },
    lead: { fill: "#5D6372", ink: "#3A3F4A", tex: "cross" }
  };

  // ---------- State ----------

  var round = null;      // { ids, picks }
  var deck = null;       // practice only
  var revealed = false;  // showing how the latest object landed
  var playing = false;   // the tip is being shown
  var pick = 0.5;        // where the support is now, 0 to 1
  var anim = 0;          // animation frame id
  var view = null;       // the scene's parts, from drawScene

  var frame = CB.game.setup({
    id: "fulcrum",
    scored: true,
    helpBuild: buildHelp,
    distTitle: "Daily totals",
    distLabels: ["0–199", "200–399", "400–599", "600–799", "800–1,000"],
    tools: [
      { id: "new", label: "New round", icon: "refresh", onClick: newPractice, title: "Deal five new objects" }
    ],
    onMode: function () { loadRound(); },
    onNewDay: function () { loadRound(); },
    onPractice: newPractice
  });

  if (bank.all.length < F.ROUND * 2) {
    stage.innerHTML = "";
    stage.appendChild(el("div", { className: "stage-message" }, [
      el("h2", { text: "The objects didn't load" }),
      el("p", { text: "Try reloading the page." })
    ]));
    return;
  }

  function object(i) {
    return F.get(bank, round.ids[i]);
  }

  function finished() {
    return F.done(round);
  }

  function cardIndex() {
    return revealed || playing ? round.picks.length - 1 : round.picks.length;
  }

  function percent(f) {
    return Math.round(f * 100);
  }

  // ---------- SVG drawing ----------

  function s(tag, attrs, kids) {
    var node = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, String(attrs[k]));
    });
    (kids || []).forEach(function (kid) { node.appendChild(kid); });
    return node;
  }

  function n(v) {
    return Math.round(v * 1000) / 1000;
  }

  // One texture tile, u units across, for a material.
  function pattern(id, mat, u) {
    var look = LOOKS[mat] || { fill: "#999999", ink: "#777777", tex: "plain" };
    var wide = look.tex === "brick" ? 2 * u : u;
    var p = s("pattern", { id: id, patternUnits: "userSpaceOnUse", width: n(wide), height: n(u) });
    p.appendChild(s("rect", { width: n(wide), height: n(u), fill: look.fill }));
    var ink = { stroke: look.ink, "stroke-width": n(u * 0.1), fill: "none" };
    var dot = function (x, y, r) { p.appendChild(s("circle", { cx: n(x), cy: n(y), r: n(r), fill: look.ink })); };
    var line = function (d) {
      var a = { d: d };
      Object.keys(ink).forEach(function (k) { a[k] = ink[k]; });
      p.appendChild(s("path", a));
    };
    var h = n(u / 2);
    var w = n(u);
    if (look.tex === "dots") dot(u / 2, u / 2, u * 0.14);
    else if (look.tex === "speck") {
      dot(u * 0.25, u * 0.3, u * 0.09);
      dot(u * 0.72, u * 0.74, u * 0.07);
    } else if (look.tex === "vlines") line("M" + h + " 0V" + w);
    else if (look.tex === "hlines") line("M0 " + h + "H" + w);
    else if (look.tex === "grain") line("M0 " + n(u * 0.35) + "Q" + n(u * 0.5) + " " + n(u * 0.15) + " " + w + " " + n(u * 0.35));
    else if (look.tex === "hatch" || look.tex === "cross" || look.tex === "stripes") {
      if (look.tex === "stripes") ink["stroke-width"] = n(u * 0.22);
      line("M0 " + w + "L" + w + " 0M" + n(-u / 4) + " " + n(u / 4) + "L" + n(u / 4) + " " + n(-u / 4) + "M" + n(u * 0.75) + " " + n(u * 1.25) + "L" + n(u * 1.25) + " " + n(u * 0.75));
      if (look.tex === "cross") line("M0 0L" + w + " " + w + "M" + n(u * 0.75) + " " + n(-u / 4) + "L" + n(u * 1.25) + " " + n(u / 4) + "M" + n(-u / 4) + " " + n(u * 0.75) + "L" + n(u / 4) + " " + n(u * 1.25));
    } else if (look.tex === "brick") {
      line("M0 0H" + n(wide) + "M0 " + h + "H" + n(wide) + "M" + w + " 0V" + h + "M0 " + h + "V" + w + "M" + n(wide) + " " + h + "V" + w);
    }
    return p;
  }

  // Patterns for every material in an object, named with a prefix so two
  // drawings on the page never share an id.
  function patterns(obj, prefix, u) {
    var defs = s("defs");
    F.materialsOf(obj, bank).forEach(function (mat) {
      defs.appendChild(pattern(prefix + mat.id, mat.id, u));
    });
    return defs;
  }

  function partNode(p, prefix) {
    var a = { "class": "fc-part", fill: "url(#" + prefix + p.m + ")" };
    var node;
    if (p.s === "r") node = s("rect", { x: n(p.x), y: n(p.y - p.h / 2), width: n(p.w), height: n(p.h) });
    else if (p.s === "t") {
      node = s("polygon", { points: [
        [p.x, p.y - p.h1 / 2], [p.x, p.y + p.h1 / 2], [p.x + p.w, p.y + p.h2 / 2], [p.x + p.w, p.y - p.h2 / 2]
      ].map(function (pt) { return n(pt[0]) + "," + n(pt[1]); }).join(" ") });
    } else if (p.s === "c") node = s("circle", { cx: n(p.x), cy: n(p.y), r: n(p.r) });
    else if (p.s === "e") node = s("ellipse", { cx: n(p.x), cy: n(p.y), rx: n(p.rx), ry: n(p.ry) });
    else {
      var ring = function (r) {
        return "M" + n(p.x - r) + " " + n(p.y) + "a" + n(r) + " " + n(r) + " 0 1 0 " + n(2 * r) + " 0a" + n(r) + " " + n(r) + " 0 1 0 " + n(-2 * r) + " 0Z";
      };
      node = s("path", { d: ring(p.r) + ring(p.r - p.t), "fill-rule": "evenodd" });
    }
    Object.keys(a).forEach(function (k) { node.setAttribute(k, a[k]); });
    return node;
  }

  function objectGroup(obj, prefix, cls) {
    return s("g", { "class": cls }, obj.parts.map(function (p) { return partNode(p, prefix); }));
  }

  // A support wedge from the table up to the object's underside at x.
  function wedge(obj, x, cls) {
    var top = F.bottomAt(obj, x);
    if (top === null) top = obj.minY;
    var tall = top - obj.tableY;
    var half = Math.max(tall * 0.45, obj.length * 0.025);
    return s("polygon", {
      "class": cls,
      points: n(x) + "," + n(top) + " " + n(x - half) + "," + n(obj.tableY) + " " + n(x + half) + "," + n(obj.tableY)
    });
  }

  function wedgeHalf(obj, x) {
    var top = F.bottomAt(obj, x);
    return Math.max(((top === null ? obj.minY : top) - obj.tableY) * 0.45, obj.length * 0.025);
  }

  // Boxes are in object units with y up: { x0, x1, y0, y1 }.
  function levelBox(obj) {
    var pad = obj.length * 0.05;
    return { x0: -pad, x1: obj.length + pad, y0: obj.tableY - pad * 0.6, y1: obj.maxY + pad };
  }

  // Where the object ends up, as a transform in y-up units.
  function pose(res, angle, slide) {
    var deg = -res.dir * angle * 180 / Math.PI;
    var t = "rotate(" + n(deg) + " " + n(res.pivot.x) + " " + n(res.pivot.y) + ")";
    if (!slide) return t;
    return "translate(" + n(slide.x) + " " + n(-slide.y) + ") " + t;
  }

  function slideOf(obj, res) {
    return res.fell ? { x: res.dir * wedgeHalf(obj, res.pivot.x) * 1.3, y: res.drop } : null;
  }

  function finalBox(obj, res) {
    var box = levelBox(obj);
    if (res.balanced) return box;
    var a = -res.dir * res.angle;
    var sn = Math.sin(a);
    var co = Math.cos(a);
    var sl = slideOf(obj, res) || { x: 0, y: 0 };
    var pad = obj.length * 0.05;
    obj.parts.forEach(function (part) {
      F.outline(part).forEach(function (pt) {
        var dx = pt.x - res.pivot.x;
        var dy = pt.y - res.pivot.y;
        var x = res.pivot.x + dx * co - dy * sn + sl.x;
        var y = res.pivot.y + dx * sn + dy * co - sl.y;
        box.x0 = Math.min(box.x0, x - pad);
        box.x1 = Math.max(box.x1, x + pad);
        box.y1 = Math.max(box.y1, y + pad);
      });
    });
    return box;
  }

  function setView(svg, box) {
    svg.setAttribute("viewBox", [n(box.x0), n(-box.y1), n(box.x1 - box.x0), n(box.y1 - box.y0)].join(" "));
  }

  // Frames the scene on a box and stretches the table across whatever
  // part of the scene shows. The drawing sits on the bottom edge and is
  // centered across, so the table runs from side to side.
  function showBox(box) {
    if (!view) return;
    view.box = box;
    setView(svgEl, box);
    var w = box.x1 - box.x0;
    var h = box.y1 - box.y0;
    var rect = svgEl.getBoundingClientRect();
    var scale = rect.width > 0 && rect.height > 0 ? Math.min(rect.width / w, rect.height / h) : 1;
    var seenW = rect.width > 0 ? rect.width / scale : w * 3;
    var left = box.x0 - (seenW - w) / 2 - 1;
    var y = view.obj.tableY;
    view.table.setAttribute("x", n(left));
    view.table.setAttribute("y", n(box.y0 - 1));
    view.table.setAttribute("width", n(seenW + 2));
    view.table.setAttribute("height", n(Math.max(0, y - box.y0 + 1)));
    view.edge.setAttribute("d", "M" + n(left) + " " + n(y) + "H" + n(left + seenW + 2));
  }

  // Refits the table whenever the scene changes size, such as when the
  // reveal replaces the controls or the window is resized.
  function refit() {
    if (view && view.box) showBox(view.box);
  }

  if (typeof window.ResizeObserver === "function") new window.ResizeObserver(refit).observe(sceneEl);
  else window.addEventListener("resize", refit);

  function mixBox(a, b, k) {
    return {
      x0: a.x0 + (b.x0 - a.x0) * k,
      x1: a.x1 + (b.x1 - a.x1) * k,
      y0: a.y0 + (b.y0 - a.y0) * k,
      y1: a.y1 + (b.y1 - a.y1) * k
    };
  }

  // Draws the scene. With `res`, the object is shown where it landed, with
  // a faint level copy sitting on the true balance point.
  function drawScene(obj, at, res) {
    var L = obj.length;
    var prefix = "fc-p-";
    svgEl.innerHTML = "";
    svgEl.appendChild(patterns(obj, prefix, L / 60));
    var world = s("g", { transform: "scale(1 -1)" });
    var table = s("rect", { "class": "fc-table" });
    var edge = s("path", { "class": "fc-table-edge" });
    world.appendChild(table);
    world.appendChild(edge);
    var ghost = null;
    if (res && !res.balanced) {
      ghost = s("g", { "class": "fc-ghost" }, [
        objectGroup(obj, prefix, "fc-ghost__object"),
        wedge(obj, obj.com.x, "fc-ghost__wedge"),
        s("path", { "class": "fc-ghost__line", d: "M" + n(obj.com.x) + " " + n(obj.tableY) + "V" + n(obj.maxY + L * 0.03) })
      ]);
      world.appendChild(ghost);
    }
    var support = wedge(obj, at * L, "fc-wedge");
    world.appendChild(support);
    var body = objectGroup(obj, prefix, "fc-object");
    if (res && !res.balanced) body.setAttribute("transform", pose(res, res.angle, slideOf(obj, res)));
    world.appendChild(body);
    svgEl.appendChild(world);
    view = { obj: obj, support: support, body: body, table: table, edge: edge, box: null };
    showBox(res ? finalBox(obj, res) : levelBox(obj));
    return view;
  }

  // A small level drawing for the summary, with the support where it was
  // put and a line at the true balance point.
  function thumb(obj, at, prefix) {
    var L = obj.length;
    var svg = s("svg", { "class": "fc-thumb", "aria-hidden": "true", focusable: "false", preserveAspectRatio: "xMidYMid meet" });
    svg.appendChild(patterns(obj, prefix, L / 30));
    var base = obj.minY - L * 0.12;
    var world = s("g", { transform: "scale(1 -1)" }, [
      objectGroup(obj, prefix, "fc-object"),
      s("path", { "class": "fc-thumb__line", d: "M" + n(obj.com.x) + " " + n(base) + "V" + n(obj.maxY + L * 0.04) }),
      s("polygon", { "class": "fc-wedge", points: n(at * L) + "," + n(obj.minY) + " " + n(at * L - L * 0.04) + "," + n(base) + " " + n(at * L + L * 0.04) + "," + n(base) })
    ]);
    svg.appendChild(world);
    setView(svg, { x0: -L * 0.06, x1: L * 1.06, y0: base - L * 0.02, y1: obj.maxY + L * 0.06 });
    return svg;
  }

  // ---------- Moving the support ----------

  function moveSupport(to) {
    if (playing || revealed || !round || finished()) return;
    var p = Math.round(Math.max(0, Math.min(1, to)) * 1000) / 1000;
    if (p === pick) return;
    pick = p;
    if (view) {
      var fresh = wedge(view.obj, pick * view.obj.length, "fc-wedge");
      view.support.parentNode.replaceChild(fresh, view.support);
      view.support = fresh;
    }
    describeSupport();
  }

  function describeSupport() {
    sceneEl.setAttribute("aria-valuenow", (pick * 100).toFixed(1));
    sceneEl.setAttribute("aria-valuetext", (pick * 100).toFixed(1) + "% of the way from the left end");
  }

  function pickFromPointer(event) {
    var ctm = svgEl.getScreenCTM();
    if (!ctm || !view) return;
    var pt = svgEl.createSVGPoint();
    pt.x = event.clientX;
    pt.y = event.clientY;
    moveSupport(pt.matrixTransform(ctm.inverse()).x / view.obj.length);
  }

  var dragging = null;

  sceneEl.addEventListener("pointerdown", function (event) {
    if (playing || revealed || finished() || (event.pointerType === "mouse" && event.button !== 0)) return;
    event.preventDefault();
    dragging = event.pointerId;
    try { sceneEl.setPointerCapture(event.pointerId); } catch (e) { /* not supported */ }
    sceneEl.focus({ preventScroll: true });
    sceneEl.classList.add("fc-scene--dragging");
    pickFromPointer(event);
  });

  sceneEl.addEventListener("pointermove", function (event) {
    if (dragging === event.pointerId) pickFromPointer(event);
  });

  function endDrag(event) {
    if (dragging !== event.pointerId) return;
    dragging = null;
    sceneEl.classList.remove("fc-scene--dragging");
  }

  sceneEl.addEventListener("pointerup", endDrag);
  sceneEl.addEventListener("pointercancel", endDrag);

  sceneEl.addEventListener("keydown", function (event) {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    var k = event.key;
    if (k === "Enter" || k === " ") {
      event.preventDefault();
      letGo();
      return;
    }
    var to = null;
    if (k === "ArrowRight" || k === "ArrowUp") to = pick + (event.shiftKey ? BIG : STEP);
    else if (k === "ArrowLeft" || k === "ArrowDown") to = pick - (event.shiftKey ? BIG : STEP);
    else if (k === "PageUp") to = pick + PAGE;
    else if (k === "PageDown") to = pick - PAGE;
    else if (k === "Home") to = 0;
    else if (k === "End") to = 1;
    if (to === null) return;
    event.preventDefault();
    moveSupport(to);
  });

  // The arrow buttons step once per press, and keep stepping while held.
  Array.prototype.forEach.call(nudges, function (btn) {
    var dir = Number(btn.getAttribute("data-nudge"));
    var timer = 0;
    function stop() {
      window.clearTimeout(timer);
      timer = 0;
    }
    function repeat(wait) {
      timer = window.setTimeout(function () {
        moveSupport(pick + dir * STEP);
        repeat(45);
      }, wait);
    }
    btn.addEventListener("pointerdown", function (event) {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      moveSupport(pick + dir * (event.shiftKey ? BIG : STEP));
      CB.sound.play("tap");
      stop();
      repeat(380);
    });
    ["pointerup", "pointerleave", "pointercancel"].forEach(function (type) { btn.addEventListener(type, stop); });
    // Keyboard presses arrive as clicks with no pointer behind them.
    btn.addEventListener("click", function (event) {
      if (event.detail !== 0) return;
      moveSupport(pick + dir * (event.shiftKey ? BIG : STEP));
      CB.sound.play("tap");
    });
  });

  goBtn.addEventListener("click", letGo);

  // ---------- Letting go ----------

  function stopAnimation() {
    if (anim) window.cancelAnimationFrame(anim);
    anim = 0;
    playing = false;
  }

  function letGo() {
    if (playing || revealed || finished() || !view) return;
    var obj = view.obj;
    var at = pick;
    round.picks.push(at);
    saveRound();
    frame.markPlaying(round.picks.length + " of " + F.ROUND + " placed");
    var res = F.release(obj, at);
    playing = true;
    renderControls();
    if (CB.settings.reducedMotion()) {
      landed();
      return;
    }
    CB.sound.play("tap");
    var body = view.body;
    var from = levelBox(obj);
    var to = finalBox(obj, res);
    var slide = slideOf(obj, res);
    var tip = res.balanced ? 900 : F.tipTime(obj, res) * 1000;
    var fall = slide ? 360 : 0;
    var start = performance.now();
    function step(now) {
      var t = Math.max(0, now - start);
      if (res.balanced) {
        // A small rock either way that settles back to level.
        var k = Math.min(1, t / tip);
        var rock = 1.6 * Math.sin(k * Math.PI * 3) * (1 - k);
        body.setAttribute("transform", "rotate(" + n(rock) + " " + n(res.pivot.x) + " " + n(res.pivot.y) + ")");
      } else {
        var k1 = Math.min(1, t / tip);
        var k2 = fall ? Math.max(0, Math.min(1, (t - tip) / fall)) : 0;
        var sl = slide ? { x: slide.x * k2, y: slide.y * k2 * k2 } : null;
        body.setAttribute("transform", pose(res, res.angle * k1 * k1, sl));
        var cam = k1 * k1 * (3 - 2 * k1);
        showBox(mixBox(from, to, cam));
      }
      if (t < tip + fall) anim = window.requestAnimationFrame(step);
      else {
        anim = 0;
        landed();
      }
    }
    anim = window.requestAnimationFrame(step);
  }

  function landed() {
    playing = false;
    revealed = true;
    var i = round.picks.length - 1;
    var obj = object(i);
    var at = round.picks[i];
    var p = F.pickPoints(obj, at);
    CB.sound.play(p === F.PER ? "good" : p >= 100 ? "select" : "bad");
    render();
    CB.ui.announce(p + " points. " + verdictLine(obj, at) + " " + detailLine(obj, at));
    CB.fx.pop(pointsEl, 1.1);
    nextBtn.focus({ preventScroll: true });
  }

  function verdictLine(obj, at) {
    var res = F.release(obj, at);
    if (res.balanced) return "Balanced!";
    var side = res.dir === 1 ? "right" : "left";
    return res.fell ? "It slid off to the " + side + "." : "It tipped to the " + side + ".";
  }

  function detailLine(obj, at) {
    if (Math.abs(at - obj.balance) <= F.BALANCED) return "You were within 2% of the balance point.";
    return F.verdict(obj, at);
  }

  function next() {
    if (!revealed) return;
    revealed = false;
    if (finished()) {
      render();
      finish(false);
      summaryTitle.focus({ preventScroll: true });
      return;
    }
    render();
    sceneEl.focus({ preventScroll: true });
  }

  nextBtn.addEventListener("click", next);

  document.addEventListener("keydown", function (event) {
    if (!revealed || CB.ui.shouldIgnoreKey(event) || CB.ui.onControl(event)) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      next();
    }
  });

  // ---------- Results ----------

  function finish(silent) {
    var sum = F.total(round, bank);
    var share = [
      frame.shareTitle(),
      F.shareRow(round, bank) + " " + sum + "/" + F.MAX_ROUND,
      frame.shareUrl()
    ].filter(Boolean).join("\n");
    frame.finish({
      won: true,
      score: sum,
      bucket: F.bucket(sum),
      title: F.verdictTitle(sum),
      text: "You scored " + sum + " out of " + F.MAX_ROUND + ".",
      share: share,
      detail: "Scored " + sum + "/" + F.MAX_ROUND,
      silent: silent,
      delay: 700
    });
  }

  // ---------- Saving and loading ----------

  function saveRound() {
    var data = { ids: round.ids, picks: round.picks };
    if (frame.mode === "daily") {
      data.day = frame.today;
      CB.store.set("fulcrum:daily", data);
    } else {
      CB.store.set("fulcrum:practice", { deck: deck, round: data });
    }
  }

  function dealPractice() {
    var dealt = F.dealPractice(deck, bank, Math.random);
    deck = dealt.deck;
    round = { ids: dealt.ids, picks: [] };
  }

  function loadRound() {
    stopAnimation();
    revealed = false;
    if (frame.mode === "daily") {
      deck = null;
      var ids = F.dailyIds(bank, frame.today);
      var saved = CB.store.get("fulcrum:daily", null);
      var clean = saved && typeof saved === "object" && saved.day === frame.today ? F.cleanRound(saved, bank) : null;
      round = clean && F.sameIds(clean.ids, ids) ? clean : { ids: ids, picks: [] };
      frame.setLabel(frame.dailyLabel());
    } else {
      var raw = CB.store.get("fulcrum:practice", null);
      raw = raw && typeof raw === "object" ? raw : {};
      deck = F.cleanDeck(raw.deck, bank, Math.random);
      round = F.cleanRound(raw.round, bank);
      if (!round) dealPractice();
      frame.setLabel("Practice round");
    }
    frame.clearFinished();
    saveRound();
    render();
    if (finished()) finish(true);
  }

  function newPractice() {
    if (frame.mode !== "practice") {
      var raw = CB.store.get("fulcrum:practice", null);
      var old = raw && typeof raw === "object" ? F.cleanRound(raw.round, bank) : null;
      if (old && F.done(old)) {
        deck = F.cleanDeck(raw.deck, bank, Math.random);
        dealPractice();
        CB.store.set("fulcrum:practice", { deck: deck, round: round });
      }
      frame.setMode("practice");
    } else {
      stopAnimation();
      revealed = false;
      dealPractice();
      frame.clearFinished();
      saveRound();
      render();
    }
    if (!finished()) sceneEl.focus({ preventScroll: true });
  }

  // ---------- Drawing the page ----------

  function renderTop() {
    pipsEl.innerHTML = "";
    var now = finished() && !revealed && !playing ? -1 : cardIndex();
    // While the tip plays, its points stay hidden until it lands.
    var shown = playing ? round.picks.length - 1 : round.picks.length;
    round.ids.forEach(function (id, i) {
      var answered = i < shown;
      var p = answered ? F.pickPoints(F.get(bank, id), round.picks[i]) : 0;
      var li = el("li", {
        className: "fc-pip" + (answered ? " fc-pip--done" : "") + (i === now ? " fc-pip--current" : ""),
        "aria-label": "Object " + (i + 1) + ": " + (answered ? p + " points" : i === now ? "now" : "to come"),
        "aria-current": i === now ? "step" : null
      });
      if (answered) li.style.setProperty("--fill", (p / F.PER * 100).toFixed(1) + "%");
      li.appendChild(el("span", { className: "fc-pip__num", text: answered ? String(p) : String(i + 1), "aria-hidden": "true" }));
      pipsEl.appendChild(li);
    });
    var sum = 0;
    for (var i = 0; i < shown; i++) sum += F.pickPoints(object(i), round.picks[i]);
    totalEl.innerHTML = "";
    totalEl.appendChild(el("strong", { text: String(sum) }));
    totalEl.appendChild(el("span", { text: " / " + F.MAX_ROUND.toLocaleString("en-US") }));
    totalEl.setAttribute("aria-label", "Total " + sum + " of " + F.MAX_ROUND);
  }

  function renderLegend(obj) {
    legendEl.innerHTML = "";
    F.materialsOf(obj, bank).forEach(function (mat) {
      var how = F.heaviness(mat.density);
      var swatch = s("svg", { "class": "fc-chip__swatch", viewBox: "0 0 " + n(obj.length / 20) + " " + n(obj.length / 30), "aria-hidden": "true", focusable: "false" }, [
        s("rect", { width: n(obj.length / 20), height: n(obj.length / 30), fill: "url(#fc-p-" + mat.id + ")" })
      ]);
      var dots = el("span", { className: "fc-chip__dots", "aria-hidden": "true" });
      for (var d = 1; d <= 5; d++) dots.appendChild(el("span", { className: d <= how.dots ? "fc-dot fc-dot--on" : "fc-dot" }));
      var li = el("li", { className: "fc-chip", title: mat.name + ": " + how.word });
      li.appendChild(swatch);
      li.appendChild(el("span", { className: "fc-chip__name", text: mat.name }));
      li.appendChild(el("span", { className: "visually-hidden", text: ", " + how.word }));
      li.appendChild(dots);
      legendEl.appendChild(li);
    });
  }

  function renderControls() {
    var busy = playing || revealed;
    controlsEl.hidden = revealed;
    hintEl.hidden = revealed;
    goBtn.disabled = busy;
    Array.prototype.forEach.call(nudges, function (b) { b.disabled = busy; });
    sceneEl.setAttribute("aria-disabled", busy ? "true" : "false");
    sceneEl.tabIndex = busy ? -1 : 0;
    sceneEl.classList.toggle("fc-scene--still", busy);
  }

  function renderCard() {
    var i = cardIndex();
    var obj = object(i);
    nameEl.textContent = obj.name;
    var at = revealed ? round.picks[i] : null;
    if (!revealed) pick = F.startPick(round.ids[i]);
    drawScene(obj, revealed ? at : pick, revealed ? F.release(obj, at) : null);
    renderLegend(obj);
    describeSupport();
    revealEl.hidden = !revealed;
    renderControls();
    if (!revealed) return;
    var p = F.pickPoints(obj, at);
    pointsEl.innerHTML = "";
    pointsEl.appendChild(el("strong", { text: "+" + p }));
    pointsEl.appendChild(el("span", { text: p === 1 ? "point" : "points" }));
    verdictEl.textContent = verdictLine(obj, at);
    detailEl.textContent = detailLine(obj, at);
    nextBtn.textContent = finished() ? "See results" : "Next object";
  }

  function renderSummary() {
    var sum = F.total(round, bank);
    scoreEl.innerHTML = "";
    scoreEl.appendChild(el("strong", { text: String(sum) }));
    scoreEl.appendChild(el("span", { text: "/" + F.MAX_ROUND.toLocaleString("en-US") }));
    scoreEl.setAttribute("aria-label", sum + " out of " + F.MAX_ROUND);
    summaryTitle.textContent = F.verdictTitle(sum);
    reviewEl.innerHTML = "";
    round.ids.forEach(function (id, i) {
      var obj = F.get(bank, id);
      var at = round.picks[i];
      var p = F.pickPoints(obj, at);
      reviewEl.appendChild(el("li", { className: "fc-review__item" }, [
        el("span", { className: "fc-review__points", text: String(p), "aria-label": p + " points" }),
        thumb(obj, at, "fc-t" + i + "-"),
        el("div", { className: "fc-review__body" }, [
          el("p", { className: "fc-review__name", text: obj.name }),
          el("p", { className: "fc-review__a", text: "Balances at " + percent(obj.balance) + "%; you chose " + percent(at) + "%." })
        ])
      ]));
    });
    againBtn.textContent = frame.mode === "practice" ? "Next five objects" : "Play a practice round";
  }

  function render() {
    var over = finished() && !revealed && !playing;
    renderTop();
    playEl.hidden = over;
    summaryEl.hidden = !over;
    if (over) {
      view = null;
      svgEl.innerHTML = "";
      renderSummary();
    } else renderCard();
    frame.setProgress(round.picks.length, F.ROUND);
    frame.toolButtons["new"].hidden = frame.mode !== "practice";
  }

  againBtn.addEventListener("click", newPractice);
  statsBtn.addEventListener("click", function () { frame.openStats(frame.finished); });

  CB.ui.setFocusFallback(sceneEl);

  // ---------- Help ----------

  function buildHelp(body) {
    body.appendChild(el("p", { text: "Each object is made of parts that weigh different amounts. Slide the support to where you think it balances, then let go." }));
    var list = el("ul", { className: "fc-help-list" });
    [
      "Drag the support, or use the arrow buttons or arrow keys. Hold Shift to move faster.",
      "The dots beside each material show how heavy it is.",
      "Within 2% of the balance point, it stays level for 200 points. Otherwise it tips, and a faint copy shows where it balances.",
      "Your total is out of 1,000."
    ].forEach(function (t) { list.appendChild(el("li", { text: t })); });
    body.appendChild(list);
    body.appendChild(el("p", { text: "There are five new objects every day." }));
  }

  // ---------- Start ----------

  loadRound();
  if (!frame.firstVisit() && finished()) {
    window.setTimeout(function () {
      if (!CB.ui.anyDialogOpen()) frame.openStats(frame.finished);
    }, 500);
  }
  if (!CB.ui.anyDialogOpen() && !finished()) sceneEl.focus({ preventScroll: true });
})();
