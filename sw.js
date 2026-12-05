/*
 * cebear's service worker: lets the installed app (and the site) open and
 * play offline, and moves players to a new version only when they agree.
 *
 * - Install: every page, script, stylesheet, data file and icon in
 *   PRECACHE is saved under a cache named for this VERSION.
 * - Pages (HTML): network first, so a new deploy shows up at once; the
 *   saved copy is used when offline or when the network takes more than
 *   NETWORK_WAIT ms. A page whose HTML is newer than the saved copy also
 *   gets its scripts and styles from the network, so it never runs new
 *   HTML with old scripts.
 * - Everything else: cache first, then the network (and saved for next
 *   time).
 * - A new version installs in the background and waits. The page shows
 *   "Update available" (js/cebear.js); only when the player taps Reload
 *   does the page send SKIP_WAITING, and the new version takes over.
 * - Activate: caches from older versions are deleted.
 *
 * Saved games and settings live in localStorage, which this file never
 * touches. The block between the markers is written by
 * scripts/build-sw.js (npm run sw) from the files the pages use; VERSION
 * is a hash of all of them, so any change to the site renames the cache.
 */
"use strict";

// <generated>
var VERSION = "b04763afa34f";
var PRECACHE = [
  "404.html",
  "about.html",
  "assets/favicon.svg",
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
  "credits.html",
  "css/cebear.css",
  "css/crossword.css",
  "css/fonts.css",
  "css/game.css",
  "css/home.css",
  "css/modes.css",
  "css/tokens.css",
  "data/clues.js",
  "data/dict-common.js",
  "data/dict-extra.js",
  "games/ballpark/ballpark-config.js",
  "games/ballpark/ballpark-core.js",
  "games/ballpark/ballpark-modes.js",
  "games/ballpark/ballpark.css",
  "games/ballpark/ballpark.js",
  "games/ballpark/index.html",
  "games/ballpark/questions.js",
  "games/bearings/bearings-config.js",
  "games/bearings/bearings-core.js",
  "games/bearings/bearings-globe.js",
  "games/bearings/bearings-modes.js",
  "games/bearings/bearings.css",
  "games/bearings/bearings.js",
  "games/bearings/borders.js",
  "games/bearings/clues.js",
  "games/bearings/flags.js",
  "games/bearings/geo.js",
  "games/bearings/index.html",
  "games/bearings/places.js",
  "games/budge/budge-core.js",
  "games/budge/budge.css",
  "games/budge/budge.js",
  "games/budge/index.html",
  "games/budge/puzzles.js",
  "games/feast/feast.js",
  "games/feast/index.html",
  "games/feast/puzzles.js",
  "games/fulcrum/fulcrum-core.js",
  "games/fulcrum/fulcrum.css",
  "games/fulcrum/fulcrum.js",
  "games/fulcrum/index.html",
  "games/fulcrum/objects.js",
  "games/hearsay/claims.js",
  "games/hearsay/hearsay-core.js",
  "games/hearsay/hearsay.css",
  "games/hearsay/hearsay.js",
  "games/hearsay/index.html",
  "games/hightail/hightail-art.js",
  "games/hightail/hightail-audio.js",
  "games/hightail/hightail-config.js",
  "games/hightail/hightail-core.js",
  "games/hightail/hightail.css",
  "games/hightail/hightail.js",
  "games/hightail/index.html",
  "games/honeypot/honeypot-core.js",
  "games/honeypot/honeypot.css",
  "games/honeypot/honeypot.js",
  "games/honeypot/index.html",
  "games/honeypot/puzzles.js",
  "games/huddle/huddle-core.js",
  "games/huddle/huddle.css",
  "games/huddle/huddle.js",
  "games/huddle/index.html",
  "games/huddle/puzzles.js",
  "games/hunch/hunch-core.js",
  "games/hunch/hunch.css",
  "games/hunch/hunch.js",
  "games/hunch/index.html",
  "games/hunch/words.js",
  "games/kindred/answers.js",
  "games/kindred/index.html",
  "games/kindred/kindred-core.js",
  "games/kindred/kindred.css",
  "games/kindred/kindred.js",
  "games/kindred/vectors.js",
  "games/meander/index.html",
  "games/meander/meander-core.js",
  "games/meander/meander.css",
  "games/meander/meander.js",
  "games/meander/puzzles.js",
  "games/mosaic/index.html",
  "games/mosaic/mosaic-core.js",
  "games/mosaic/mosaic.css",
  "games/mosaic/mosaic.js",
  "games/mosaic/puzzles.js",
  "games/nibble/index.html",
  "games/nibble/nibble.js",
  "games/nibble/puzzles.js",
  "games/ninefold/index.html",
  "games/ninefold/ninefold-core.js",
  "games/ninefold/ninefold.css",
  "games/ninefold/ninefold.js",
  "games/ninefold/puzzles.js",
  "games/ringside/index.html",
  "games/ringside/puzzles.js",
  "games/ringside/ringside-core.js",
  "games/ringside/ringside.css",
  "games/ringside/ringside.js",
  "games/scurry/index.html",
  "games/scurry/levels.js",
  "games/scurry/scurry-core.js",
  "games/scurry/scurry.css",
  "games/scurry/scurry.js",
  "games/sizewise/index.html",
  "games/slipkey/index.html",
  "games/slipkey/levels.js",
  "games/slipkey/slipkey-core.js",
  "games/slipkey/slipkey.css",
  "games/slipkey/slipkey.js",
  "games/snug/index.html",
  "games/snug/snug-core.js",
  "games/snug/snug.css",
  "games/snug/snug.js",
  "games/stature/index.html",
  "games/stature/stature-config.js",
  "games/stature/stature-core.js",
  "games/stature/stature-draw.js",
  "games/stature/stature-modes.js",
  "games/stature/stature-objects.js",
  "games/stature/stature-scene.js",
  "games/stature/stature-shapes.js",
  "games/stature/stature.css",
  "games/stature/stature.js",
  "games/twine/index.html",
  "games/twine/twine-core.js",
  "games/twine/twine.css",
  "games/twine/twine.js",
  "games/yearmark/events.js",
  "games/yearmark/index.html",
  "games/yearmark/yearmark-core.js",
  "games/yearmark/yearmark.css",
  "games/yearmark/yearmark.js",
  "index.html",
  "js/cebear.js",
  "js/core.js",
  "js/crossword-core.js",
  "js/crossword.js",
  "js/games.js",
  "js/home.js",
  "js/modes-core.js",
  "js/page.js",
  "js/theme-boot.js",
  "js/vendor/d3-geo.js",
  "manifest.webmanifest"
];
// </generated>

var PREFIX = "cebear-";
var CACHE = PREFIX + VERSION;
var NETWORK_WAIT = 4000;

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // "reload" skips the browser's HTTP cache, so the new version is
      // saved from the server and not from an older copy.
      return cache.addAll(PRECACHE.map(function (url) { return new Request(url, { cache: "reload" }); }));
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key.indexOf(PREFIX) === 0 && key !== CACHE;
      }).map(function (key) { return caches.delete(key); }));
    }).then(function () { return self.clients.claim(); })
  );
});

// Only the page asks for this, after the player taps Reload.
self.addEventListener("message", function (event) {
  if (event.data && event.data.type === "SKIP_WAITING") self.skipWaiting();
});

function isPage(request) {
  return request.mode === "navigate" || (request.headers.get("accept") || "").indexOf("text/html") !== -1;
}

// The saved copy of a request: a folder address ("games/hunch/") also
// finds its index.html.
function saved(request) {
  return caches.open(CACHE).then(function (cache) {
    return cache.match(request, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      var url = new URL(request.url);
      if (url.pathname.slice(-1) !== "/") return undefined;
      url.pathname += "index.html";
      url.search = "";
      return cache.match(url.href);
    });
  });
}

function keep(request, response) {
  if (!response || !response.ok || response.type !== "basic") return;
  var copy = response.clone();
  caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
}

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
    "<title>Offline | cebear</title></head>" +
    '<body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#120E26;color:#EEEAFE;font:16px/1.5 system-ui,sans-serif;text-align:center">' +
    "<main><h1>You're offline</h1><p>This page wasn't saved for offline play. Your games are still here.</p>" +
    '<p><a href="' + self.registration.scope + '" style="color:#FFB938">Go to the home page</a></p></main></body></html>',
    { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

// Asks the server, past the browser's HTTP cache (hosts such as GitHub
// Pages let pages be cached for 10 minutes), so a new deploy shows at
// once. A page the server redirects (a folder without its "/") is fetched
// the browser's own way, so its address and relative links stay right.
function fromNetwork(request) {
  return fetch(request.url, { cache: "no-cache", credentials: "same-origin" }).then(function (response) {
    return response.redirected ? fetch(request) : response;
  });
}

// Pages showing HTML from a deploy newer than this version (until the
// player taps Reload). Their scripts and styles come from the network too,
// so new HTML never runs with this version's saved scripts. Keyed by the
// page's client id.
var newer = {};

function networkFirst(event) {
  var request = event.request;
  // The network's page, and whether it differs from this version's copy.
  // A copy that's saved stays as it is, so offline pages keep matching
  // their saved scripts.
  var network = fromNetwork(request).then(function (response) {
    return saved(request).then(function (hit) {
      if (!hit) {
        keep(request, response);
        return { response: response };
      }
      if (!response.ok) return { response: response };
      return Promise.all([hit.text(), response.clone().text()]).then(function (text) {
        return { response: response, newer: text[0] !== text[1] };
      });
    });
  });
  // A slow connection doesn't hold the page: after NETWORK_WAIT the saved
  // copy is used if there is one.
  var slow = new Promise(function (resolve) {
    setTimeout(function () { saved(request).then(resolve); }, NETWORK_WAIT);
  });
  return Promise.race([network, slow.then(function (hit) { return hit ? { response: hit } : network; })]).then(function (used) {
    if (used.newer && event.resultingClientId) newer[event.resultingClientId] = true;
    return used.response;
  }).catch(function () {
    return saved(request).then(function (hit) { return hit || offlinePage(); });
  });
}

// For a page with newer HTML: the network's file, not saved (it belongs to
// the next version), or the saved one if the network fails.
function forNewerPage(request) {
  return fromNetwork(request).catch(function () {
    return saved(request).then(function (hit) { return hit || Response.error(); });
  });
}

function cacheFirst(request) {
  return saved(request).then(function (hit) {
    if (hit) return hit;
    return fetch(request).then(function (response) {
      keep(request, response);
      return response;
    });
  });
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  // Only this site's own files, inside this app's folder.
  if (request.url.indexOf(self.registration.scope) !== 0) return;
  if (isPage(request)) event.respondWith(networkFirst(event));
  else if (newer[event.clientId]) event.respondWith(forNewerPage(request));
  else event.respondWith(cacheFirst(request));
});
