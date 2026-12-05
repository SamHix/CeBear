/*
 * Meander themes. Each theme has:
 *   clue   a short hint shown above the board
 *   span   the word that reaches across the board and names the theme
 *          (at least six letters)
 *   words  the theme words (four letters or more)
 * The span and the words must add up to exactly 48 letters, the size of
 * the board. The board itself is built from these words when the puzzle
 * loads, so adding a theme only needs a new entry here.
 *
 * Daily puzzles go through this list in order, one per day.
 */
(function (root) {
  var themes = [
    { clue: "Rise and shine", span: "breakfast", words: ["cereal", "pancake", "waffle", "omelet", "bacon", "toast", "eggs"] },
    { clue: "Bundle up", span: "coldsnap", words: ["flurry", "blizzard", "sleet", "frost", "icicle", "drift", "slush"] },
    { clue: "Strike up the band", span: "orchestra", words: ["violin", "cello", "flute", "trumpet", "viola", "oboe", "bassoon"] },
    { clue: "Roughing it", span: "campsite", words: ["tent", "lantern", "hammock", "canteen", "compass", "firewood"] },
    { clue: "Fix it yourself", span: "toolbox", words: ["hammer", "wrench", "pliers", "chisel", "mallet", "sander", "drill"] },
    { clue: "Say it with petals", span: "bouquet", words: ["tulip", "daisy", "violet", "orchid", "lilac", "peony", "poppy", "iris"] },
    { clue: "Deep blue neighbors", span: "marine", words: ["octopus", "dolphin", "shark", "whale", "squid", "oyster", "lobster"] },
    { clue: "Look up tonight", span: "astronomy", words: ["planet", "galaxy", "nebula", "orbit", "meteor", "comet", "lunar"] },
    { clue: "Rush hour", span: "traffic", words: ["truck", "sedan", "lorry", "scooter", "minivan", "tractor", "coupe"] },
    { clue: "Bean counter", span: "coffeeshop", words: ["latte", "mocha", "espresso", "barista", "grinder", "filter"] },
    { clue: "Pick of the trees", span: "orchard", words: ["apple", "pear", "olive", "cherry", "peach", "apricot", "nectarine"] },
    { clue: "Artist's choice", span: "palette", words: ["crimson", "scarlet", "magenta", "violet", "amber", "teal", "ochre"] },
    { clue: "Game on", span: "sports", words: ["soccer", "tennis", "hockey", "rugby", "cricket", "boxing", "rowing"] },
    { clue: "Quiet, please", span: "library", words: ["novel", "shelf", "author", "chapter", "index", "fiction", "poetry"] },
    { clue: "Top drawer", span: "utensils", words: ["spatula", "whisk", "ladle", "skewer", "grater", "peeler", "knife"] },
    { clue: "Head to toe", span: "anatomy", words: ["elbow", "ankle", "wrist", "shoulder", "knee", "thumb", "spine", "chin"] },
    { clue: "Take a turn", span: "dancefloor", words: ["tango", "waltz", "salsa", "rumba", "foxtrot", "ballet", "polka"] },
    { clue: "A little kick", span: "seasoning", words: ["pepper", "cumin", "ginger", "nutmeg", "paprika", "thyme", "sage"] },
    { clue: "Something to wear", span: "wardrobe", words: ["jacket", "sweater", "cardigan", "blouse", "trousers", "skirt"] },
    { clue: "Your move", span: "checkmate", words: ["king", "queen", "bishop", "knight", "rook", "pawn", "gambit", "move"] },
    { clue: "Treat yourself", span: "bakesale", words: ["cookie", "brownie", "muffin", "cupcake", "tart", "scone", "fudge"] },
    { clue: "Under the canopy", span: "rainforest", words: ["jaguar", "toucan", "parrot", "chimpanzee", "sloth", "tapir"] },
    { clue: "Make a splash", span: "swimming", words: ["freestyle", "butterfly", "backstroke", "lane", "flippers"] },
    { clue: "Branching out", span: "woodland", words: ["maple", "birch", "cedar", "willow", "spruce", "aspen", "hawthorn"] },
    { clue: "Make some noise", span: "celebrate", words: ["balloon", "confetti", "streamer", "cake", "candles", "gifts"] },
    { clue: "Desk drawer", span: "stationery", words: ["stapler", "pencil", "eraser", "marker", "folder", "notepad"] },
    { clue: "Tough crowd", span: "nutshell", words: ["almond", "walnut", "cashew", "hazelnut", "peanut", "chestnut"] },
    { clue: "What's it doing out there?", span: "forecast", words: ["thunder", "drizzle", "sunshine", "rainbow", "foggy", "breeze"] },
    { clue: "Room to roam", span: "floorplan", words: ["kitchen", "bedroom", "garage", "cellar", "hallway", "pantry"] },
    { clue: "Press play", span: "playlist", words: ["jazz", "blues", "reggae", "opera", "gospel", "disco", "folk", "swing"] },
    { clue: "Look up, not down", span: "birdwatch", words: ["robin", "sparrow", "falcon", "pelican", "heron", "finch", "wren"] },
    { clue: "Get in shape", span: "geometry", words: ["circle", "square", "triangle", "hexagon", "oval", "prism", "cube"] },
    { clue: "Early risers", span: "barnyard", words: ["goat", "sheep", "chicken", "piglet", "donkey", "rooster", "horse"] },
    { clue: "Dim the lights", span: "movienight", words: ["popcorn", "ticket", "screen", "trailer", "sequel", "actors"] },
    { clue: "All hands on deck", span: "seafaring", words: ["anchor", "rudder", "mast", "deck", "hull", "galley", "cabin", "keel"] }
  ];
  if (typeof module === "object" && module.exports) module.exports = themes;
  else root.CB_MEANDER_PUZZLES = themes;
})(this);
