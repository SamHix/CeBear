/*
 * Bearings: stage 1, the globe on its own.
 */
(function () {
  "use strict";

  var CB = window.CB;
  var B = window.BearingsCore;
  var el = CB.ui.el;

  CB.shell.init({ page: "game", gameId: "bearings" });

  var $ = function (sel) { return document.querySelector(sel); };
  var stage = $("[data-stage]");
  var canvas = $("[data-globe]");

  CB.game.setup({
    id: "bearings",
    scored: true,
    practiceName: "Unlimited",
    helpBuild: function (body) { body.appendChild(el("p", { text: "Spin the globe and drop a pin." })); },
    distTitle: "Daily totals",
    distLabels: B.config.DIST_LABELS
  });

  var world = B.loadBorders(window.CB_BEARINGS_BORDERS);
  var globe = BearingsGlobe.create(canvas, world, {
    reducedMotion: CB.settings.reducedMotion,
    labelZoom: B.config.LABEL_ZOOM,
    maxZoom: B.config.ZOOM.max,
    zoomStep: B.config.ZOOM.step,
    onPick: function (p) { globe.setPin(p, { drop: true }); }
  });
  globe.setLabels(world.features.filter(function (f) { return f.type !== "Disputed" && f.type !== "Indeterminate"; }).map(function (f) {
    return { id: f.id, name: f.ne, at: f.label, area: f.area };
  }));
  function applySettings() {
    var s = CB.settings.get();
    globe.setOptions({ labels: !s.globeExpert, grid: s.globeGrid });
    globe.refreshColors();
  }
  applySettings();
  document.addEventListener("cb:settings", applySettings);
  Array.prototype.forEach.call(document.querySelectorAll("[data-zoom]"), function (b) {
    b.addEventListener("click", function () { globe.zoomStep(Number(b.getAttribute("data-zoom"))); });
  });
  window.__globe = globe;
  void stage;
})();
