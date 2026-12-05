/*
 * Stature's scene: the person, the object, the ground, the camera, the
 * drag handle, and the reveal. Draws an SVG inside `container`.
 *
 *   var scene = StatureScene.create(container, {
 *     onInput(logS, how)   the guess changed ("drag", "key", "wheel")
 *     onConfirm()          Enter on the handle
 *     onLimit(edge)        the guess hit the smallest or largest it can be
 *     reduceMotion()       true to skip animations
 *     human                the built "human" shape (StatureDraw.build)
 *   });
 *   scene.setRound({ shape, axis, logS, range, fixedCamera, name })
 *     shape   a built shape (StatureDraw.build)
 *     axis    "h" (height) or "w" (length, width, diameter)
 *     logS    the starting guess, log10 meters along the measure
 *     range   [lo, hi] log10 meters the guess stays within
 *     fixedCamera  Easy: the person never changes size
 *   scene.guess()             the current guess (log10 meters)
 *   scene.setGuess(logS)
 *   scene.lock(on)            no input (between Confirm and the next round)
 *   scene.reveal(truthLog, { guessLog, first }) -> Promise
 *   scene.showResult(truthLog, guessLog)   the revealed state, no animation
 *   scene.clear()             back to just the person
 *   scene.resize()
 *   scene.setInsets({ top, right, bottom })   px covered by the page's cards
 *   scene.handle              the focusable handle element
 *
 * Every coordinate is worked out in screen pixels here, in double
 * precision. World sizes (10^-10 to 10^27 m) never go into the SVG, so
 * they can't hit its float limits.
 *
 * What the camera shows depends only on the guess and the drawing's
 * proportions, never on the answer: nothing on screen during a round can
 * give the true size away. Labels, units and the scale bar appear only in
 * the revealed state.
 */
(function (root) {
  "use strict";

  var C = root.STATURE_CONFIG;
  var S = root.StatureCore;
  var CAM = C.CAMERA;
  var NS = "http://www.w3.org/2000/svg";
  var LOG_HUMAN = S.log10(C.HUMAN_HEIGHT);

  function svg(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function f2(v) {
    return (Math.round(v * 100) / 100).toString();
  }

  var uid = 0;

  function create(container, opts) {
    opts = opts || {};
    var id = "st" + (++uid);
    var reduce = typeof opts.reduceMotion === "function" ? opts.reduceMotion : function () { return false; };

    // ---------- DOM ----------
    var root = document.createElement("div");
    root.className = "st-scene";
    container.appendChild(root);

    var el = svg("svg", { "class": "st-scene__svg", "aria-hidden": "true", focusable: "false" }, root);
    var defs = svg("defs", null, el);
    var grad = svg("linearGradient", { id: id + "-sky", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    svg("stop", { offset: "0", "class": "st-sky-top" }, grad);
    svg("stop", { offset: "1", "class": "st-sky-bottom" }, grad);
    // Hatching for the guess's ghost. A pattern lives in the space of the
    // shape that uses it, so each ghost gets its own, scaled back to 8 px.
    function hatchPattern(name) {
      var pat = svg("pattern", { id: id + "-" + name, width: "8", height: "8", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, defs);
      svg("rect", { width: "8", height: "8", "class": "st-ghost-bg" }, pat);
      svg("rect", { width: "3", height: "8", "class": "st-ghost-line" }, pat);
      return pat;
    }
    var hatchMain = hatchPattern("hatch");
    var hatchInset = hatchPattern("hatch-inset");

    var sky = svg("rect", { x: "0", y: "0", fill: "url(#" + id + "-sky)" }, el);
    var gridG = svg("g", { "class": "st-grid" }, el);
    var groundR = svg("rect", { "class": "st-ground" }, el);
    var horizon = svg("line", { "class": "st-horizon" }, el);

    // The person, its height marker, and its speck.
    var humanShape = opts.human; // the built "human" shape, in meters
    var humanG = svg("g", { "class": "st-human" }, el);
    var humanPath = svg("path", { d: humanShape.fill }, humanG);
    var markerG = svg("g", { "class": "st-marker" }, el);
    var markerLine = svg("path", null, markerG);
    var markerText = svg("text", { "class": "st-label st-label--marker", "text-anchor": "end" }, markerG);
    var speckG = svg("g", { "class": "st-speck" }, el);
    var speckDot = svg("circle", { r: "2.5" }, speckG);
    var speckCaret = svg("path", { "class": "st-speck__caret" }, speckG);

    // The object, then the guess's ghost on top (after Confirm), hatched
    // so the true size shows through it.
    var objG = svg("g", { "class": "st-object" }, el);
    var objFill = svg("path", { "class": "st-ink" }, objG);
    var objLines = svg("g", null, objG);
    var objDetail = svg("path", { "class": "st-detail" }, objG);
    var objSpeck = svg("circle", { r: "2.5", "class": "st-ink" }, el);
    var ghostG = svg("g", { "class": "st-ghost" }, el);
    var ghostPath = svg("path", { fill: "url(#" + id + "-hatch)" }, ghostG);
    var ghostEdge = svg("path", { "class": "st-ghost-edge" }, ghostG);
    var ghostSpeck = svg("circle", { r: "3", "class": "st-ghost-speck" }, el);

    // The magnified inset for objects too small to see.
    var insetG = svg("g", { "class": "st-inset" }, el);
    var leader = svg("path", { "class": "st-inset__leader" }, insetG);
    var panel = svg("rect", { rx: "14", "class": "st-inset__panel" }, insetG);
    var insetGround = svg("line", { "class": "st-inset__ground" }, insetG);
    var lensIcon = svg("path", { "class": "st-inset__lens", d: "M0 0" }, insetG);
    var insetGhost = svg("path", { fill: "url(#" + id + "-hatch-inset)", "class": "st-inset__ghost" }, insetG);
    var insetObj = svg("g", null, insetG);
    var insetFill = svg("path", { "class": "st-ink" }, insetObj);
    var insetLines = svg("g", null, insetObj);
    var insetDetail = svg("path", { "class": "st-detail" }, insetObj);

    // Revealed state: the scale bar and the legend.
    var barG = svg("g", { "class": "st-scalebar" }, el);
    var barPath = svg("path", null, barG);
    var barText = svg("text", { "class": "st-label", "text-anchor": "middle" }, barG);

    // The handle: an HTML element over the SVG so it can take focus,
    // show a focus ring, and speak as a slider.
    var handle = document.createElement("div");
    handle.className = "st-handle";
    handle.setAttribute("role", "slider");
    handle.setAttribute("tabindex", "0");
    handle.setAttribute("aria-label", "Size");
    handle.setAttribute("aria-valuemin", "0");
    handle.setAttribute("aria-valuemax", "1000");
    handle.setAttribute("aria-orientation", "vertical");
    handle.innerHTML = '<svg class="st-handle__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 16 16 8M10.5 8H16v5.5M8 10.5V16h5.5"/></svg>';
    root.appendChild(handle);

    // ---------- State ----------
    var W = 0, H = 0;           // scene size, px
    var groundY = 0, top = 0, usable = 0, anchorX = 0, rightEdge = 0;
    var insets = { top: 0, right: 0, bottom: 0 }; // px the page's cards cover
    var round = null;           // { shape, axis, range, fixedCamera, along }
    var L = 0;                  // the guess, log10 m (the true value of the control)
    var shownL = 0;             // the guess as drawn (eases toward L)
    var camLog = 0;             // log10 px per meter, as drawn
    var camTarget = 0;
    var locked = false;
    var revealed = null;        // { truth, guess } once revealed
    var animating = null;       // { from, to, start, dur, resolve } for the reveal
    var raf = 0;
    var lastT = 0;
    var easyCam = 0;            // Easy's fixed zoom

    // ---------- Layout ----------

    function measure() {
      var r = root.getBoundingClientRect();
      W = Math.max(1, r.width);
      H = Math.max(1, r.height);
      var groundH = Math.max(clamp(H * 0.13, 34, 72), Math.min(insets.bottom, H * 0.6));
      groundY = H - groundH;
      top = Math.max(clamp(H * 0.08, 18, 56), Math.min(insets.top, H * 0.5));
      usable = Math.max(20, groundY - top);
      anchorX = Math.round(W * CAM.anchorX);
      rightEdge = W - Math.max(clamp(W * 0.04, 14, 40), Math.min(insets.right, W * 0.6));
      if (rightEdge - anchorX < 60) anchorX = Math.max(8, Math.round(rightEdge - 60));
      el.setAttribute("width", W);
      el.setAttribute("height", H);
      el.setAttribute("viewBox", "0 0 " + W + " " + H);
      sky.setAttribute("width", W);
      sky.setAttribute("height", H);
      groundR.setAttribute("x", 0);
      groundR.setAttribute("y", f2(groundY));
      groundR.setAttribute("width", W);
      groundR.setAttribute("height", f2(H - groundY));
      horizon.setAttribute("x1", 0);
      horizon.setAttribute("x2", W);
      horizon.setAttribute("y1", f2(groundY + 0.5));
      horizon.setAttribute("y2", f2(groundY + 0.5));
      // The person must fit left of the anchor at rest.
      var baseZ = baseZoom();
      var need = (CAM.gap + humanShape.w) * Math.pow(10, Math.min(baseZ, easyZoom())) + 16;
      if (anchorX < need) anchorX = Math.min(Math.round(need), Math.round(W * 0.5));
    }

    function baseZoom() {
      return S.log10(CAM.humanShare * usable / C.HUMAN_HEIGHT);
    }

    // Easy shows a fixed box of EASY_BOX meters.
    function easyZoom() {
      var box = C.EASY_BOX;
      var aw = CAM.fitWidth * (rightEdge - anchorX);
      return S.log10(Math.min(CAM.fitHeight * usable / box.h, aw / box.w));
    }

    // log10 of the object's drawn width and height in meters at size l.
    function dims(l, rnd) {
      var r = rnd || round;
      var unit = l - S.log10(r.along);
      return { w: unit + S.log10(r.shape.w), h: unit + S.log10(r.shape.h) };
    }

    // Where the camera wants to be for an object at size l (and, when
    // revealed, a second size it must also fit).
    function targetZoom(l, l2) {
      if (!round) return baseZoom();
      if (round.fixedCamera) return easyCam;
      var z = baseZoom();
      var aw = S.log10(CAM.fitWidth * Math.max(40, rightEdge - anchorX));
      var ah = S.log10(CAM.fitHeight * usable);
      [l, l2].forEach(function (v) {
        if (typeof v !== "number") return;
        var d = dims(v);
        z = Math.min(z, ah - d.h, aw - d.w);
      });
      return z;
    }

    // ---------- Drawing ----------

    function px(logMeters) {
      return Math.pow(10, logMeters + camLog);
    }

    function place(g, x, y, k) {
      g.setAttribute("transform", "translate(" + f2(x) + " " + f2(y) + ") scale(" + k.toPrecision(6) + ")");
    }

    function drawShapeInto(fillEl, linesG, detailEl, shape) {
      fillEl.setAttribute("d", shape.fill || "M0 0");
      detailEl.setAttribute("d", shape.detail || "M0 0");
      linesG.innerHTML = "";
      shape.lines.forEach(function (l) {
        svg("path", { d: l.d, "class": l.tone === "ink" ? "st-ink-line" : "st-detail-line", "stroke-width": l.width }, linesG);
      });
    }

    function drawGrid() {
      gridG.innerHTML = "";
      var z = Math.pow(10, camLog);
      // Major lines every power of ten that lands 60 to 600 px apart.
      var step = Math.pow(10, Math.ceil(S.log10(60 / z)));
      var stepPx = step * z;
      var minor = stepPx / 10 >= 14;
      var d = "", dm = "";
      for (var y = groundY - stepPx, i = 1; y > -1 && i < 200; y -= stepPx, i++) d += "M0 " + f2(y) + "H" + f2(W);
      for (var x = anchorX, j = 0; x < W && j < 200; x += stepPx, j++) d += "M" + f2(x) + " 0V" + f2(groundY);
      for (var x2 = anchorX - stepPx, k = 0; x2 > 0 && k < 200; x2 -= stepPx, k++) d += "M" + f2(x2) + " 0V" + f2(groundY);
      if (minor) {
        var sp = stepPx / 10;
        for (var y2 = groundY - sp, m = 1; y2 > -1 && m < 400; y2 -= sp, m++) if (m % 10) dm += "M0 " + f2(y2) + "H" + f2(W);
      }
      svg("path", { d: d || "M0 0", "class": "st-grid__major" }, gridG);
      if (dm) svg("path", { d: dm, "class": "st-grid__minor" }, gridG);
    }

    function drawHuman() {
      var z = Math.pow(10, camLog);
      var hPx = C.HUMAN_HEIGHT * z;
      var k = z; // the person is drawn in meters
      var right = anchorX - CAM.gap * z;
      var left = right - humanShape.w * z;
      var tiny = hPx < CAM.speckPx;
      humanG.style.display = tiny ? "none" : "";
      markerG.style.display = tiny || hPx < 24 ? "none" : "";
      speckG.style.display = tiny ? "" : "none";
      if (!tiny) {
        place(humanG, left, groundY - hPx, k);
        var mx = left - Math.max(6, 0.08 * z);
        markerLine.setAttribute("d", "M" + f2(mx - 4) + " " + f2(groundY - hPx) + "H" + f2(mx + 4) + "M" + f2(mx) + " " + f2(groundY - hPx) + "V" + f2(groundY) + "M" + f2(mx - 4) + " " + f2(groundY) + "H" + f2(mx + 4));
        markerText.setAttribute("x", f2(mx - 8));
        markerText.setAttribute("y", f2(groundY - hPx + 12));
      } else {
        var sx = anchorX - 14;
        speckDot.setAttribute("cx", f2(sx));
        speckDot.setAttribute("cy", f2(groundY - 2.5));
        speckCaret.setAttribute("d", "M" + f2(sx - 6) + " " + f2(groundY - 22) + "L" + f2(sx) + " " + f2(groundY - 12) + "L" + f2(sx + 6) + " " + f2(groundY - 22));
      }
    }

    // Draws an object at size l into the main view, or as a speck. Returns
    // its box in px (x, y, w, h).
    function drawMain(g, l, speck) {
      var d = dims(l);
      var w = px(d.w), h = px(d.h);
      var k = Math.pow(10, l - S.log10(round.along) + camLog);
      var tooSmall = Math.max(w, h) < 0.6;
      g.style.display = tooSmall ? "none" : "";
      speck.style.display = tooSmall ? "" : "none";
      if (!tooSmall) {
        place(g, anchorX, groundY - h, k);
        if (g === ghostG) hatchMain.setAttribute("patternTransform", "scale(" + (1 / k).toPrecision(6) + ") rotate(45)");
      }
      else {
        speck.setAttribute("cx", f2(anchorX + 2));
        speck.setAttribute("cy", f2(groundY - 3));
      }
      return { x: anchorX, y: groundY - h, w: w, h: h };
    }

    // How big the object is drawn in the inset: proportional to the log of
    // its on-screen size, so dragging still visibly changes it.
    function insetSize(maxPx) {
      var e = CAM.insetMax - CAM.insetPerDecade * S.log10(CAM.insetPx / Math.max(maxPx, 1e-300));
      return clamp(e, CAM.insetMin, CAM.insetMax);
    }

    var insetBox = null; // where the inset's object is, px (for the handle)

    function drawInset(main, l, ghostL) {
      var maxPx = Math.max(main.w, main.h);
      var need = maxPx < CAM.insetPx;
      var ghostTiny = false;
      var ghostW = 0;
      if (revealed && typeof ghostL === "number") {
        var gd = dims(ghostL);
        ghostTiny = Math.max(px(gd.w), px(gd.h)) < CAM.insetPx;
        ghostW = px(gd.w);
      }
      // After the reveal, the inset is for the true size only.
      insetG.style.display = need ? "" : "none";
      insetBox = null;
      if (!need) return;
      var pad = 16;
      var size = CAM.insetMax + pad * 2;
      var pw = size, ph = size;
      // right of the object, or of a big ghost when there's room
      var px0 = clamp(anchorX + 36 + (ghostW + pw + 52 < rightEdge - anchorX ? ghostW : 0), 8, W - pw - 8);
      var py0 = clamp(groundY - ph - Math.max(40, usable * 0.25), 8, groundY - ph - 8);
      panel.setAttribute("x", f2(px0));
      panel.setAttribute("y", f2(py0));
      panel.setAttribute("width", f2(pw));
      panel.setAttribute("height", f2(ph));
      var gy = py0 + ph - pad;
      insetGround.setAttribute("x1", f2(px0 + 8));
      insetGround.setAttribute("x2", f2(px0 + pw - 8));
      insetGround.setAttribute("y1", f2(gy));
      insetGround.setAttribute("y2", f2(gy));
      // a small magnifier in the corner
      var lx = px0 + 18, ly = py0 + 18;
      lensIcon.setAttribute("d", "M" + f2(lx + 5) + " " + f2(ly) + "a5 5 0 1 0 0.01 0M" + f2(lx + 8.5) + " " + f2(ly + 8.5) + "l4 4");
      var e = insetSize(maxPx);
      var sh = round.shape;
      var k = e / Math.max(sh.w, sh.h);
      var ow = sh.w * k, oh = sh.h * k;
      var ox = px0 + (pw - ow) / 2;
      var oy = gy - oh;
      place(insetObj, ox, oy, k);
      insetBox = { x: ox, y: oy, w: ow, h: oh };
      // the guess's ghost, when it's tiny too, at its own relative size
      insetGhost.style.display = "none";
      if (revealed && ghostTiny) {
        var ratio = Math.pow(10, ghostL - l);
        var gk = k * ratio;
        var gw = sh.w * gk, gh = sh.h * gk;
        if (gw <= pw - 8 && gh <= ph - pad - 8 && Math.max(gw, gh) > 1) {
          insetGhost.style.display = "";
          insetGhost.setAttribute("d", round.shape.fill);
          place(insetGhost, ox, gy - gh, gk);
          hatchInset.setAttribute("patternTransform", "scale(" + (1 / gk).toPrecision(6) + ") rotate(45)");
        }
      }
      // the leader from the speck to the panel
      var sx = anchorX + Math.max(2, main.w / 2), sy = groundY - Math.max(3, main.h / 2);
      leader.setAttribute("d", "M" + f2(sx) + " " + f2(sy) + "L" + f2(px0 + 10) + " " + f2(py0 + ph - 2));
    }

    function placeHandle(box) {
      var hx = box.x + box.w, hy = box.y;
      var x = clamp(hx + 14, 26, W - 26);
      var y = clamp(hy - 14, 26, groundY - 6);
      handle.style.transform = "translate(" + f2(x) + "px, " + f2(y) + "px)";
    }

    function drawScaleBar() {
      if (!revealed) {
        barG.style.display = "none";
        barText.textContent = "";
        markerText.textContent = "";
        return;
      }
      barG.style.display = "";
      markerText.textContent = S.metric(C.HUMAN_HEIGHT, 3).text;
      var z = Math.pow(10, camLog);
      // a round length 70 to 170 px long
      var lenM = 0, lenPx = 0;
      var base = Math.pow(10, Math.floor(S.log10(70 / z)));
      [1, 2, 5, 10, 20].some(function (m) {
        lenM = base * m;
        lenPx = lenM * z;
        return lenPx >= 70;
      });
      var x1 = rightEdge - lenPx, x2 = rightEdge, y = groundY + (H - groundY) * 0.42;
      barPath.setAttribute("d", "M" + f2(x1) + " " + f2(y - 5) + "V" + f2(y + 5) + "M" + f2(x1) + " " + f2(y) + "H" + f2(x2) + "M" + f2(x2) + " " + f2(y - 5) + "V" + f2(y + 5));
      barText.setAttribute("x", f2((x1 + x2) / 2));
      barText.setAttribute("y", f2(y + 17));
      barText.textContent = S.bothUnits(lenM, 3);
    }

    function draw() {
      if (!W) return;
      drawGrid();
      drawHuman();
      if (!round) {
        objG.style.display = "none";
        objSpeck.style.display = "none";
        ghostG.style.display = "none";
        ghostSpeck.style.display = "none";
        insetG.style.display = "none";
        handle.hidden = true;
        drawScaleBar();
        return;
      }
      var ghostL = revealed ? revealed.guess : null;
      if (revealed) {
        ghostG.style.display = "";
        drawMain(ghostG, ghostL, ghostSpeck);
      } else {
        ghostG.style.display = "none";
        ghostSpeck.style.display = "none";
      }
      var main = drawMain(objG, shownL, objSpeck);
      drawInset(main, shownL, ghostL);
      handle.hidden = locked || !!revealed;
      if (!handle.hidden) placeHandle(insetBox || main);
      drawScaleBar();
    }

    // ---------- Animation loop ----------

    function easeInOut(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function tick(t) {
      raf = 0;
      var dt = lastT ? Math.min(64, t - lastT) : 16;
      lastT = t;
      var busy = false;
      if (animating) {
        var p = clamp((t - animating.start) / animating.dur, 0, 1);
        shownL = animating.from + (animating.to - animating.from) * easeInOut(p);
        if (p >= 1) {
          shownL = animating.to;
          var done = animating.resolve;
          animating = null;
          done();
        } else busy = true;
      } else {
        // Between rounds' changes the drawn size eases to the guess (or,
        // once revealed, stays on the true size).
        var goal = revealed ? revealed.truth : L;
        if (Math.abs(goal - shownL) > 1e-4) {
          shownL += (goal - shownL) * (1 - Math.exp(-dt / 60));
          busy = true;
        } else shownL = goal;
      }
      camTarget = revealed ? targetZoom(revealed.truth, revealed.guess) : targetZoom(shownL);
      if (reduce()) camLog = camTarget;
      else if (Math.abs(camTarget - camLog) > 1e-4) {
        camLog += (camTarget - camLog) * (1 - Math.exp(-dt / CAM.ease));
        busy = true;
      } else camLog = camTarget;
      // The camera may trail a growing object, but never by more than
      // CAM.maxLag: a fast drag would otherwise ask the browser to draw a
      // shape millions of px across, which can hang or crash the page.
      var cap = targetZoom(shownL, revealed ? revealed.guess : undefined) + CAM.maxLag;
      if (camLog > cap) camLog = cap;
      draw();
      if (busy) kick();
      else lastT = 0;
    }

    function kick() {
      if (!raf) raf = window.requestAnimationFrame(tick);
    }

    function snap() {
      shownL = revealed ? revealed.truth : L;
      camTarget = revealed ? targetZoom(revealed.truth, revealed.guess) : targetZoom(L);
      camLog = camTarget;
      draw();
    }

    // ---------- Input ----------

    function setL(v, how, instant) {
      if (!round || locked || revealed) return;
      var lo = round.range[0], hi = round.range[1];
      var next = clamp(v, lo, hi);
      var hit = v < lo - 1e-9 ? "min" : v > hi + 1e-9 ? "max" : null;
      var changed = Math.abs(next - L) > 1e-12;
      L = next;
      if (instant || reduce()) shownL = L;
      updateAria();
      kick();
      // Pushing on at a limit tells the page once, not on every move.
      var now = Date.now();
      if (hit && opts.onLimit && (hit !== lastLimit || now - lastLimitAt > 900)) {
        lastLimit = hit;
        lastLimitAt = now;
        opts.onLimit(hit);
      }
      if (!hit) lastLimit = null;
      if (changed && opts.onInput) opts.onInput(L, how);
    }

    // Spoken position: how the guess compares with the person, without
    // units (the picture shows the same thing).
    // The guess against the person, in words only (see StatureCore.relationText).
    function relation() {
      return S.relationText(Math.pow(10, L - LOG_HUMAN), round.axis);
    }

    function updateAria() {
      if (!round) return;
      var span = round.range[1] - round.range[0];
      handle.setAttribute("aria-valuenow", String(Math.round(((L - round.range[0]) / span) * 1000)));
      handle.setAttribute("aria-valuetext", relation());
    }

    var drag = null;
    var lastLimit = null, lastLimitAt = 0;

    function onDown(e) {
      if (!round || locked || revealed) return;
      if (e.button !== undefined && e.button !== 0) return;
      e.preventDefault();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      try { root.setPointerCapture(e.pointerId); } catch (err) {}
      root.classList.add("is-dragging");
      if (document.activeElement !== handle) handle.focus({ preventScroll: true });
    }

    function onMove(e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX;
      drag.y = e.clientY;
      if (!dx && !dy) return;
      var fine = e.shiftKey ? C.FINE_DRAG : 1;
      setL(L + ((dx - dy) / C.PX_PER_DECADE) * fine, "drag", true);
    }

    function onUp(e) {
      if (!drag || e.pointerId !== drag.id) return;
      drag = null;
      root.classList.remove("is-dragging");
      try { root.releasePointerCapture(e.pointerId); } catch (err) {}
    }

    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);
    root.addEventListener("lostpointercapture", function (e) { if (drag && e.pointerId === drag.id) onUp(e); });

    root.addEventListener("wheel", function (e) {
      if (e.ctrlKey || !round || locked || revealed) return; // Ctrl+wheel stays the browser's zoom
      e.preventDefault();
      var per = e.deltaMode === 1 ? C.WHEEL_PER_LINE : e.deltaMode === 2 ? 1 : C.WHEEL_PER_PX;
      var dl = -e.deltaY * per;
      if (!dl) return;
      setL(L + clamp(dl, -0.5, 0.5), "wheel", false);
    }, { passive: false });

    handle.addEventListener("keydown", function (e) {
      if (!round || e.altKey || e.ctrlKey || e.metaKey) return;
      var k = e.key;
      if (k === "Enter") {
        e.preventDefault();
        if (!locked && !revealed && opts.onConfirm) opts.onConfirm();
        return;
      }
      var step = 0;
      if (k === "ArrowUp" || k === "ArrowRight") step = e.shiftKey ? C.KEY_COARSE : C.KEY_FINE;
      else if (k === "ArrowDown" || k === "ArrowLeft") step = -(e.shiftKey ? C.KEY_COARSE : C.KEY_FINE);
      else if (k === "PageUp") step = C.KEY_PAGE;
      else if (k === "PageDown") step = -C.KEY_PAGE;
      if (!step) return;
      e.preventDefault();
      setL(L + step, "key", false);
    });

    // ---------- API ----------

    var resizeTimer = 0;
    function resize() {
      measure();
      easyCam = easyZoom();
      snap();
    }
    window.addEventListener("resize", function () {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 60);
    });

    var api = {
      handle: handle,
      root: root,
      setRound: function (r) {
        var along = r.axis === "h" ? r.shape.h : r.shape.w;
        round = { shape: r.shape, axis: r.axis, range: r.range.slice(), fixedCamera: !!r.fixedCamera, along: along };
        revealed = null;
        animating = null;
        locked = false;
        L = clamp(r.logS, round.range[0], round.range[1]);
        drawShapeInto(objFill, objLines, objDetail, r.shape);
        drawShapeInto(insetFill, insetLines, insetDetail, r.shape);
        ghostPath.setAttribute("d", r.shape.fill || "M0 0");
        ghostEdge.setAttribute("d", r.shape.fill || "M0 0");
        updateAria();
        if (!W) measure();
        easyCam = easyZoom();
        snap();
      },
      guess: function () { return L; },
      setGuess: function (v) { setL(v, "set", true); snap(); },
      lock: function (on) { locked = !!on; draw(); },
      // Animates the object from the guess to the truth, leaving the guess
      // as a hatched ghost; the camera moves to fit both.
      reveal: function (truthLog) {
        if (!round) return Promise.resolve();
        var guessLog = L;
        revealed = { truth: truthLog, guess: guessLog };
        locked = true;
        if (reduce()) {
          shownL = truthLog;
          snap();
          return Promise.resolve();
        }
        return new Promise(function (resolve) {
          animating = { from: guessLog, to: truthLog, start: performance.now(), dur: CAM.revealMs, resolve: resolve };
          lastT = 0;
          kick();
        });
      },
      // The revealed state at once (restoring a finished round).
      showResult: function (truthLog, guessLog) {
        if (!round) return;
        L = guessLog;
        revealed = { truth: truthLog, guess: guessLog };
        locked = true;
        shownL = truthLog;
        snap();
      },
      clear: function () {
        round = null;
        revealed = null;
        animating = null;
        locked = false;
        snap();
      },
      resize: resize,
      // Space the page's cards cover, in px from each edge: the camera
      // keeps the person and the object out from under them.
      setInsets: function (ins) {
        ins = ins || {};
        var next = { top: Math.max(0, +ins.top || 0), right: Math.max(0, +ins.right || 0), bottom: Math.max(0, +ins.bottom || 0) };
        if (next.top === insets.top && next.right === insets.right && next.bottom === insets.bottom) return;
        insets = next;
        measure();
        easyCam = easyZoom();
        if (reduce() || !round) snap();
        else if (!revealed) {
          // During play the view jumps straight to the new fit: a round
          // opens with the page's cards just laid out, and an eased zoom
          // then would look like the person changing size.
          camTarget = targetZoom(shownL);
          camLog = camTarget;
          draw();
          kick();
        } else kick();
      },
      // For tests: the numbers the camera works from.
      debug: function () {
        return { W: W, H: H, groundY: groundY, anchorX: anchorX, camLog: camLog, camTarget: camTarget, L: L, shownL: shownL };
      }
    };

    measure();
    easyCam = easyZoom();
    snap();
    return api;
  }

  root.StatureScene = { create: create };
})(typeof self !== "undefined" ? self : this);
