/*
 * Kindred answers: the secret words, one per day in this order. Each one
 * must be in the vocabulary in vectors.js (scripts/build-kindred.js adds
 * every word listed here, so rebuild vectors.js after adding one).
 * Pick familiar, concrete words; abstract ones are much harder to home in on.
 */
(function (root) {
  var answers = [
    "garden", "piano", "volcano", "cookie", "castle", "whale", "thunder", "bicycle", "honey", "library",
    "pirate", "winter", "chess", "banana", "rocket", "forest", "candle", "teacher", "elephant", "coffee",
    "bridge", "penguin", "music", "blanket", "island", "cheese", "camera", "dragon", "beach", "puzzle",
    "kitchen", "tiger", "snow", "guitar", "treasure", "soup", "mountain", "robot", "birthday", "mirror",
    "spider", "train", "flower", "circus", "bread", "ocean", "ladder", "monkey", "painting", "pillow",
    "desert", "football", "magic", "eagle", "tower", "chocolate", "doctor", "umbrella", "river", "rabbit",
    "museum", "summer", "drum", "pizza", "school", "computer", "horse", "poetry", "apple", "dance"
  ];
  if (typeof module === "object" && module.exports) module.exports = answers;
  else root.CB_KINDRED_ANSWERS = answers;
})(typeof self !== "undefined" ? self : this);
