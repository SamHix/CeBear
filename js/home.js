/*
 * Home page: greeting, "continue" card, week tracker, and a card for each
 * of today's puzzles.
 * Illustrations are inline SVG drawn here; colors come from CSS classes in
 * css/home.css so they follow the theme and each card's --accent.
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
    },
    hearsay: function () {
      var s = '<rect x="22" y="18" width="156" height="78" rx="16" class="art-soft"/>';
      s += '<path d="M42 94v22l24-22z" class="art-soft"/>';
      s += '<text x="40" y="50" class="art-quote" font-size="46" text-anchor="middle">\u201C</text>';
      s += '<rect x="60" y="34" width="98" height="9" rx="4.5" class="art-accent-soft"/>';
      s += '<rect x="38" y="52" width="120" height="9" rx="4.5" class="art-accent-soft"/>';
      s += '<rect x="38" y="70" width="76" height="9" rx="4.5" class="art-accent-soft"/>';
      s += '<g transform="rotate(-8 188 100)"><rect x="146" y="82" width="84" height="36" rx="7" class="art-stamp"/>';
      s += '<rect x="150" y="86" width="76" height="28" rx="4" fill="none" class="art-stamp-line"/>';
      s += letter(188, 100.5, "True", "art-stamp-text", 17) + "</g>";
      return s;
    },
    ballpark: function () {
      // A log ruler with the answer and a guess, and a points tile.
      var s = '<rect x="20" y="70" width="200" height="8" rx="4" class="art-soft"/>';
      s += '<rect x="70" y="70" width="100" height="8" rx="4" class="art-accent-soft"/>';
      [20, 70, 120, 170, 220].forEach(function (x) {
        s += '<rect x="' + (x - 1) + '" y="84" width="2" height="9" rx="1" class="art-tick"/>';
      });
      s += '<rect x="111" y="44" width="18" height="18" rx="3" transform="rotate(45 120 53)" class="art-accent"/>';
      s += '<circle cx="152" cy="74" r="9" class="art-guess"/>';
      s += '<rect x="24" y="14" width="64" height="40" rx="10" class="art-accent"/>';
      s += letter(56, 34.5, "+87", "art-letter", 19);
      s += '<rect x="148" y="104" width="72" height="22" rx="7" class="art-soft"/>';
      s += '<rect x="20" y="104" width="118" height="22" rx="7" class="art-soft"/>';
      return s;
    },

    yearmark: function () {
      // An event card above a timeline, with the real year and a guess.
      var s = '<rect x="20" y="16" width="200" height="40" rx="10" class="art-soft"/>';
      s += '<rect x="34" y="28" width="120" height="6" rx="3" class="art-tick"/>';
      s += '<rect x="34" y="40" width="80" height="6" rx="3" class="art-tick"/>';
      s += '<rect x="20" y="96" width="200" height="8" rx="4" class="art-soft"/>';
      [40, 85, 130, 175, 220].forEach(function (x) {
        s += '<rect x="' + (x - 21) + '" y="110" width="2" height="9" rx="1" class="art-tick"/>';
      });
      s += '<rect x="104" y="70" width="18" height="18" rx="3" transform="rotate(45 113 79)" class="art-accent"/>';
      s += '<circle cx="146" cy="100" r="9" class="art-guess"/>';
      return s;
    },

    stature: function () {
      // A small person beside a tall object, its dashed guess, and the
      // corner handle that sizes it.
      var s = '<rect x="18" y="122" width="204" height="3" rx="1.5" class="art-tick"/>';
      s += '<circle cx="62" cy="83" r="6" class="art-soft"/>';
      s += '<path d="M56 92 H68 L70 112 H64 L63 122 H61 L60 112 H54 Z" class="art-soft"/>';
      s += '<rect x="92" y="62" width="44" height="60" rx="5" class="art-guess art-dashed"/>';
      s += '<path d="M104 122 V44 Q104 26 122 22 L150 16 Q170 14 170 34 V122 Z" class="art-accent"/>';
      s += '<circle cx="174" cy="18" r="11" class="art-guess"/>';
      s += '<path d="M168 24 180 12 M174 12 H180 V18" fill="none" class="art-line"/>';
      return s;
    },
    bearings: function () {
      // A globe with a dotted arc from a dropped pin to the true spot.
      var s = '<circle cx="120" cy="72" r="58" class="art-soft"/>';
      s += '<ellipse cx="120" cy="72" rx="24" ry="58" fill="none" class="art-ring"/>';
      s += '<path d="M62 72 H178 M70 44 H170 M70 100 H170" fill="none" class="art-ring"/>';
      s += '<path d="M90 52 Q128 26 158 92" fill="none" class="art-line art-dashed"/>';
      s += '<circle cx="158" cy="92" r="13" class="art-accent-soft"/>';
      s += '<circle cx="158" cy="92" r="6" class="art-accent"/>';
      s += '<path d="M90 52 C87 46 79 41 79 33 A11 11 0 0 1 101 33 C101 41 93 46 90 52 Z" class="art-guess"/>';
      return s;
    },
    fulcrum: function () {
      // A plank tipping off its support, with a dashed outline of the
      // support where it would have balanced.
      var s = '<rect x="14" y="112" width="212" height="3" rx="1.5" class="art-tick"/>';
      s += '<path d="M176 28 V108" class="art-guess art-dashed"/>';
      s += '<path d="M176 76 L162 112 H190 Z" class="art-guess art-dashed"/>';
      s += '<path d="M84 92 L70 112 H98 Z" class="art-accent"/>';
      s += '<g transform="rotate(8 84 92)">';
      s += '<rect x="24" y="82" width="192" height="10" rx="3" class="art-guess"/>';
      s += '<rect x="180" y="60" width="34" height="22" rx="3" class="art-accent"/>';
      s += '</g>';
      return s;
    },
    twine: function () {
      // A board of tiles with a thread through the ones in a word.
      var on = { 0: true, 5: true, 6: true, 11: true };
      var s = "";
      var centers = {};
      for (var i = 0; i < 16; i++) {
        var x = 64 + (i % 4) * 28;
        var y = 13 + Math.floor(i / 4) * 28;
        centers[i] = [x + 11, y + 11];
        s += '<rect x="' + x + '" y="' + y + '" width="22" height="22" rx="5" class="' + (on[i] ? "art-accent" : "art-soft") + '"/>';
      }
      var d = [0, 5, 6, 11].map(function (i, k) { return (k ? "L" : "M") + centers[i][0] + " " + centers[i][1]; }).join("");
      s += '<path d="' + d + '" class="art-thread"/>';
      s += '<circle cx="' + centers[0][0] + '" cy="' + centers[0][1] + '" r="4" class="art-knot"/>';
      return s;
    },
    budge: function () {
      // A lot seen from above: your car, a truck in its way, and the gap
      // on the right where it drives out.
      var x0 = 63;
      var y0 = 13;
      var c = 19;
      var gapTop = y0 + 2 * c;
      var s = '<path d="M' + (x0 + 6 * c) + " " + gapTop + "V" + (y0 + 6) + "a6 6 0 0 0-6-6H" + (x0 + 6) + "a6 6 0 0 0-6 6V" + (y0 + 6 * c - 6) +
        "a6 6 0 0 0 6 6H" + (x0 + 6 * c - 6) + "a6 6 0 0 0 6-6V" + (gapTop + c) + '" fill="none" class="art-frame"/>';
      s += '<path d="M' + (x0 + 2 * c + 6) + " " + (gapTop + c / 2) + "H" + (x0 + 6 * c + 16) + '" class="art-line art-dashed"/>';
      // [row, column, length, across]
      [[0, 0, 2, false], [0, 1, 2, true], [1, 3, 3, false], [1, 5, 2, false], [4, 0, 3, true], [5, 3, 2, true]].forEach(function (v) {
        var w = v[3] ? v[2] * c : c;
        var h = v[3] ? c : v[2] * c;
        s += '<rect x="' + (x0 + v[1] * c + 2) + '" y="' + (y0 + v[0] * c + 2) + '" width="' + (w - 4) + '" height="' + (h - 4) + '" rx="4" class="art-soft"/>';
      });
      s += '<rect x="' + (x0 + 2) + '" y="' + (gapTop + 2) + '" width="' + (2 * c - 4) + '" height="' + (c - 4) + '" rx="4" class="art-accent"/>';
      s += '<path d="M' + (x0 + 16) + " " + (gapTop + 5) + "l6 4.5-6 4.5z" + '" class="art-dot"/>';
      s += '<path d="M' + (x0 + 6 * c + 12) + " " + (gapTop + 3) + "l7 6.5-7 6.5" + '" class="art-line"/>';
      return s;
    },
    slipkey: function () {
      // A room with walls, a puck that has slid along a dashed track,
      // two numbered keys, and the open door in the right wall.
      var x0 = 66;
      var y0 = 10;
      var c = 15;
      var s = '<rect x="' + x0 + '" y="' + y0 + '" width="' + 8 * c + '" height="' + 8 * c + '" rx="6" class="art-soft"/>';
      [[1, 2], [4, 1], [6, 3], [2, 5], [5, 6]].forEach(function (b) {
        s += '<rect x="' + (x0 + b[0] * c + 1) + '" y="' + (y0 + b[1] * c + 1) + '" width="' + (c - 2) + '" height="' + (c - 2) + '" rx="3" class="art-wall"/>';
      });
      s += '<path d="M' + (x0 + 8 * c - 3) + " " + (y0 + 4 * c) + "h6v" + c + "h-6z" + '" class="art-accent"/>';
      s += '<path d="M' + (x0 + 1.5 * c) + " " + (y0 + 7.5 * c) + "V" + (y0 + 4.5 * c) + "H" + (x0 + 6.5 * c) + '" class="art-line art-dashed"/>';
      s += '<circle cx="' + (x0 + 1.5 * c) + '" cy="' + (y0 + 1.5 * c) + '" r="5" class="art-warm"/>';
      s += '<circle cx="' + (x0 + 6.5 * c) + '" cy="' + (y0 + 6.5 * c) + '" r="5" class="art-warm"/>';
      s += '<circle cx="' + (x0 + 6.5 * c) + '" cy="' + (y0 + 4.5 * c) + '" r="6.5" class="art-accent"/>';
      return s;
    },
    scurry: function () {
      // A maze of hedges with coins in it: you, with round ears, heading
      // for a coin along a dashed path, and the chaser, with pointed ears,
      // in the far corner.
      var s = '<rect x="64" y="8" width="124" height="124" rx="8" class="art-soft"/>';
      [[92, 8, 10, 62], [92, 60, 50, 10], [132, 28, 10, 42], [64, 94, 60, 10], [152, 90, 10, 42]].forEach(function (b) {
        s += '<rect x="' + b[0] + '" y="' + b[1] + '" width="' + b[2] + '" height="' + b[3] + '" rx="4" class="art-wall"/>';
      });
      s += '<path d="M115 82H168V36" class="art-line art-dashed"/>';
      [[78, 30], [168, 26], [118, 118]].forEach(function (c) {
        s += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="5.5" class="art-warm"/>';
      });
      s += '<circle cx="108.5" cy="75" r="4" class="art-accent"/><circle cx="121.5" cy="75" r="4" class="art-accent"/>';
      s += '<circle cx="115" cy="83" r="8" class="art-accent"/>';
      s += '<path d="M168 104l3 5h5l3-5 1 7v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7z" class="art-guess"/>';
      return s;
    },
    snug: function () {
      // A corner of the board with a nearly full row, and an L-shaped piece
      // dropping into the gap that will clear it.
      var x0 = 60;
      var y0 = 14;
      var c = 16;
      var s = '<rect x="' + (x0 - 4) + '" y="' + (y0 - 4) + '" width="' + (7 * c + 8) + '" height="' + (7 * c + 8) + '" rx="8" class="art-soft"/>';
      var filled = [[0, 6], [1, 6], [2, 6], [5, 6], [6, 6], [0, 5], [1, 5], [6, 5], [0, 4], [6, 4], [5, 5], [0, 3]];
      filled.forEach(function (f) {
        s += '<rect x="' + (x0 + f[0] * c + 1.5) + '" y="' + (y0 + f[1] * c + 1.5) + '" width="' + (c - 3) + '" height="' + (c - 3) + '" rx="3.5" class="art-wall"/>';
      });
      // The L-shaped gap the piece fits, as one dashed outline.
      s += '<path d="M' + (x0 + 3 * c + 1.5) + " " + (y0 + 6 * c + 1.5) + "H" + (x0 + 4 * c + 1.5) + "V" + (y0 + 5 * c + 1.5) + "H" + (x0 + 5 * c - 1.5) +
        "V" + (y0 + 7 * c - 1.5) + "H" + (x0 + 3 * c + 1.5) + 'Z" class="art-line art-dashed"/>';
      [[3, 2], [4, 2], [4, 1]].forEach(function (f) {
        s += '<rect x="' + (x0 + f[0] * c + 1.5) + '" y="' + (y0 + f[1] * c + 1.5) + '" width="' + (c - 3) + '" height="' + (c - 3) + '" rx="3.5" class="art-accent"/>';
      });
      s += '<path d="M' + (x0 + 4 * c) + " " + (y0 + 3.4 * c) + "v" + (1.2 * c) + "m-5-5 5 5 5-5" + '" class="art-line"/>';
      return s;
    },
    hightail: function () {
      // A ridge and the ground, a log, and the bear at the top of its
      // leap, with the dashed arc it is following.
      var s = '<path d="M28 112l34-30 22 16 30-34 34 30 24-18 40 36z" class="art-soft"/>';
      s += '<path d="M24 118H216" class="art-line"/>';
      s += '<rect x="112" y="102" width="44" height="14" rx="7" class="art-wall"/>';
      s += '<path d="M62 116Q122 6 192 116" class="art-line art-dashed"/>';
      // The bear: body, head, ears, and legs tucked up.
      s += '<rect x="104" y="40" width="40" height="24" rx="12" class="art-accent"/>';
      s += '<circle cx="146" cy="44" r="11" class="art-accent"/>';
      s += '<circle cx="141" cy="33" r="4" class="art-accent"/><circle cx="152" cy="34" r="4" class="art-accent"/>';
      s += '<rect x="108" y="58" width="9" height="12" rx="4.5" class="art-accent"/><rect x="131" y="58" width="9" height="12" rx="4.5" class="art-accent"/>';
      return s;
    }
  };

  function art(id) {
    var draw = ART[id];
    return '<svg class="card__svg" viewBox="0 0 240 140" aria-hidden="true" focusable="false">' + (draw ? draw() : "") + "</svg>";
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

  // ---------- Today's cards, continue card, and week tracker ----------

  var STATUS_TEXT = { new: "New today", playing: "In progress", won: "Solved today", lost: "Played today" };
  var ACTION_TEXT = { new: "Play", playing: "Continue", won: "See result", lost: "See result" };
  var WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

  function icon(name) {
    return el("span", { className: "icon-wrap", html: CB.ui.icon(name), "aria-hidden": "true" });
  }

  function gameCard(g, daily, streak) {
    var finished = daily.status === "won" || daily.status === "lost";
    var card = el("a", { className: "card card--" + daily.status, href: CB.gameUrl(g.id) });
    card.style.setProperty("--accent", g.accent);
    card.appendChild(el("span", { className: "card__art", html: art(g.id) }));
    var meta = el("span", { className: "card__meta" }, [
      el("span", { className: "card__status" }, [
        finished ? icon("check") : null,
        finished && daily.detail ? daily.detail
          : daily.status === "playing" && daily.progress !== null ? STATUS_TEXT.playing + ", " + daily.progress + "%"
            : STATUS_TEXT[daily.status]
      ])
    ]);
    if (streak > 0) {
      meta.appendChild(el("span", { className: "card__streak", title: streak + "-day streak" }, [
        icon("flame"),
        el("span", { "aria-hidden": "true", text: String(streak) }),
        el("span", { className: "visually-hidden", text: streak + "-day streak" })
      ]));
    }
    card.appendChild(el("span", { className: "card__body" }, [
      el("span", { className: "card__title" }, [
        el("span", { className: "card__glyph", html: CB.ui.icon("g-" + g.id), "aria-hidden": "true" }),
        el("span", { className: "card__name", text: g.name })
      ]),
      el("span", { className: "card__tagline", text: g.tagline }),
      meta,
      el("span", { className: "card__play", "aria-hidden": "true" }, [ACTION_TEXT[daily.status], icon("play")])
    ]));
    return card;
  }

  function renderResume(list) {
    var box = document.querySelector("[data-resume]");
    box.innerHTML = "";
    var playing = list.filter(function (x) { return x.daily.status === "playing"; });
    playing.sort(function (a, b) { return b.daily.at - a.daily.at; });
    var fresh = list.filter(function (x) { return x.daily.status === "new"; });
    var pick = playing[0] || fresh[0] || null;

    if (!pick) {
      box.className = "resume resume--done";
      box.appendChild(el("h2", { className: "resume__label", id: "resume-title", text: "All done for today" }));
      box.appendChild(el("p", { className: "resume__text", text: "New daily puzzles arrive at midnight. Practice mode in any game has as many puzzles as you like." }));
      return;
    }
    var g = pick.game;
    var isPlaying = pick.daily.status === "playing";
    box.className = "resume";
    box.style.setProperty("--accent", g.accent);
    box.appendChild(el("h2", { className: "resume__label", id: "resume-title", text: isPlaying ? "Continue where you left off" : "Up next" }));
    var row = el("div", { className: "resume__row" });
    row.appendChild(el("span", { className: "resume__glyph", html: CB.ui.icon("g-" + g.id), "aria-hidden": "true" }));
    var text = el("div", { className: "resume__copy" }, [
      el("p", { className: "resume__name", text: g.name }),
      el("p", { className: "resume__text", text: isPlaying ? (pick.daily.detail || "In progress") : g.tagline })
    ]);
    if (isPlaying && pick.daily.progress !== null) {
      var bar = el("span", { className: "resume__fill" });
      bar.style.setProperty("--pct", pick.daily.progress + "%");
      text.appendChild(el("div", { className: "resume__bar", role: "img", "aria-label": pick.daily.progress + "% done" }, [bar]));
    }
    row.appendChild(text);
    var go = el("a", { className: "btn btn--accent resume__go", href: CB.gameUrl(g.id) }, [isPlaying ? "Continue" : "Play"]);
    go.setAttribute("aria-label", (isPlaying ? "Continue " : "Play ") + g.name);
    go.appendChild(icon("play"));
    row.appendChild(go);
    box.appendChild(row);
  }

  function renderWeek(today) {
    var days = CB.stats.activeDays();
    var count = {};
    days.forEach(function (d) { count[d] = (count[d] || 0) + 1; });
    var streak = CB.stats.activeStreak(days, today);
    document.querySelector("[data-week-streak]").textContent = streak
      ? streak + (streak === 1 ? " day" : " days") + " in a row"
      : "Finish a puzzle to start a run";
    var list = document.querySelector("[data-week]");
    list.innerHTML = "";
    var now = new Date();
    var weekday = (now.getDay() + 6) % 7; // Monday = 0
    for (var k = 0; k < 7; k++) {
      var day = today - weekday + k;
      var n = count[day] || 0;
      var state = day > today ? "future" : n ? "done" : day === today ? "today" : "missed";
      var label = WEEKDAYS[k] + (day === today ? " (today)" : "") + ": " +
        (state === "future" ? "coming up" : n ? n + (n === 1 ? " puzzle" : " puzzles") + " finished" : "nothing finished");
      list.appendChild(el("li", { className: "week__day week__day--" + state + (day === today ? " week__day--now" : "") }, [
        el("span", { className: "week__letter", "aria-hidden": "true", text: WEEKDAYS[k].charAt(0) }),
        el("span", { className: "week__dot", "aria-hidden": "true" }, [n ? String(n) : ""]),
        el("span", { className: "visually-hidden", text: label })
      ]));
    }
  }

  function render() {
    var today = CB.time.dayNumber(new Date());
    var holder = document.querySelector("[data-card-groups]");
    holder.innerHTML = "";
    var done = 0;
    var list = [];

    CB.gameGroups().forEach(function (gr) {
      var hid = "group-" + gr.id;
      var cards = el("ul", { className: "cards", "aria-labelledby": hid });
      gr.games.forEach(function (g) {
        var daily = CB.daily.status(g.id, today);
        if (daily.status === "won" || daily.status === "lost") done += 1;
        var streak = CB.stats.visibleStreak(CB.stats.load(g.id, 1), today);
        list.push({ game: g, daily: daily });
        cards.appendChild(el("li", null, [gameCard(g, daily, streak)]));
      });
      holder.appendChild(el("section", { className: "card-group" }, [
        el("h3", { className: "card-group__title", id: hid, text: gr.name }),
        cards
      ]));
    });

    renderResume(list);
    renderWeek(today);

    document.querySelector("[data-today-summary]").textContent = done === games.length
      ? "All " + games.length + " done"
      : done + " of " + games.length + " done";

    leadEl.textContent = done === 0
      ? games.length + " fresh daily games are waiting. Pick one and settle in."
      : done === games.length
        ? "You've cleared every daily game. Practice mode is open any time."
        : (games.length - done) + (games.length - done === 1 ? " daily game is" : " daily games are") + " still waiting for you.";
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
