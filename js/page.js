/*
 * Content pages (About, Credits): builds the shared navigation and footer.
 * The page name comes from <body data-page="...">.
 */
(function () {
  "use strict";
  var page = document.body.getAttribute("data-page") || "";
  window.CB.shell.init({ page: page });

  // About page: the list of games comes from the registry.
  var roster = document.querySelector("[data-roster]");
  if (roster) {
    var el = window.CB.ui.el;
    window.CB.registry.games.forEach(function (g) {
      var a = el("a", { href: window.CB.gameUrl(g.id) });
      var glyph = el("span", { className: "nav__glyph", html: window.CB.ui.icon("g-" + g.id) });
      glyph.style.setProperty("--link-accent", g.accent);
      a.appendChild(glyph);
      a.appendChild(el("span", null, [el("strong", { text: g.name }), el("span", { className: "roster__tag", text: g.tagline })]));
      roster.appendChild(el("li", null, [a]));
    });
  }
})();
