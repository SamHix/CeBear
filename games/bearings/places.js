/* Bearings places: filled in stage 3. */
(function (root) {
  "use strict";
  var places = { countries: [], cities: [], landmarks: [] };
  if (typeof module === "object" && module.exports) module.exports = places;
  else root.CB_BEARINGS_PLACES = places;
})(typeof self !== "undefined" ? self : this);
