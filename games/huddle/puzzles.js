/*
 * Huddle puzzle bank. Every puzzle and category here was written for cebear.
 *
 * Each puzzle has four groups, listed from easiest (first) to trickiest
 * (last). Each group has a name and exactly four words. All sixteen words in
 * a puzzle must be different, and no word should fit a second group in the
 * same puzzle. Keep words to 10 letters or fewer, with no spaces, so they fit
 * the tiles on a phone.
 *
 * To add a puzzle, append it to the end of the list. The daily puzzle is
 * chosen by date from this list, so appending never changes past days.
 * `npm test` checks the format of every puzzle.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_HUDDLE_PUZZLES = data;
})(this, function () {
  "use strict";

  function g(name, words) {
    return { name: name, words: words };
  }

  return [
    [
      g("Kitchen utensils", ["WHISK", "LADLE", "TONGS", "SPATULA"]),
      g("___fly", ["BUTTER", "DRAGON", "FIRE", "HOUSE"]),
      g("Card games", ["RUMMY", "SNAP", "POKER", "BRIDGE"]),
      g("Hidden animals", ["SCOWL", "PLANTER", "CAPE", "BEARD"])
    ],
    [
      g("Shades of blue", ["NAVY", "COBALT", "AZURE", "TEAL"]),
      g("Things with shells", ["EGG", "OYSTER", "TURTLE", "PEANUT"]),
      g("___cake", ["CUP", "PAN", "CHEESE", "SPONGE"]),
      g("Anagrams of body parts", ["EARTH", "INCH", "ONES", "GEL"])
    ],
    [
      g("Garden gear", ["HOSE", "RAKE", "TROWEL", "SHED"]),
      g("Ways to laugh", ["GIGGLE", "CHUCKLE", "SNORT", "CACKLE"]),
      g("Parts of a tree", ["BARK", "TRUNK", "BRANCH", "TWIG"]),
      g("___ball", ["SNOW", "FOOT", "MEAT", "EYE"])
    ],
    [
      g("Breakfast foods", ["TOAST", "CEREAL", "OATMEAL", "BAGEL"]),
      g("Weather", ["SLEET", "HAIL", "DRIZZLE", "FOG"]),
      g("Chess pieces", ["KING", "QUEEN", "BISHOP", "ROOK"]),
      g("Sound like letters", ["BEE", "PEA", "JAY", "YEW"])
    ],
    [
      g("Musical instruments", ["FLUTE", "CELLO", "BANJO", "HARP"]),
      g("Things with teeth", ["COMB", "SAW", "ZIPPER", "GEAR"]),
      g("Long stretches of time", ["EPOCH", "DECADE", "CENTURY", "FORTNIGHT"]),
      g("Hidden numbers", ["OFTEN", "STONE", "FREIGHT", "NETWORK"])
    ],
    [
      g("Fruits", ["MANGO", "PLUM", "FIG", "PAPAYA"]),
      g("Shades of green", ["JADE", "MINT", "SAGE", "EMERALD"]),
      g("Things with wings", ["PLANE", "ANGEL", "HOSPITAL", "STAGE"]),
      g("Add an S to the front", ["TRAP", "HOVEL", "WORD", "MILE"])
    ],
    [
      g("In the bathroom", ["TOWEL", "SINK", "MIRROR", "TUB"]),
      g("Dances", ["TANGO", "WALTZ", "SALSA", "POLKA"]),
      g("Planets", ["MARS", "VENUS", "SATURN", "MERCURY"]),
      g("Hidden body parts", ["SHINY", "CHARM", "PEARS", "CHIPS"])
    ],
    [
      g("Pasta shapes", ["PENNE", "FUSILLI", "ORZO", "RIGATONI"]),
      g("Hairstyles", ["BOB", "MULLET", "CREW", "PIXIE"]),
      g("Can be flat", ["TIRE", "NOTE", "FEET", "RATE"]),
      g("Hidden vehicles", ["SCARF", "BUSY", "SUBTLE", "CANVAS"])
    ],
    [
      g("At the beach", ["SAND", "SHELL", "TOWEL", "BUCKET"]),
      g("Body language", ["NOD", "SHRUG", "WINK", "BOW"]),
      g("Kinds of tea", ["GREEN", "MINT", "CHAI", "OOLONG"]),
      g("___print", ["FOOT", "FINGER", "PAW", "BLUE"])
    ],
    [
      g("Office supplies", ["STAPLER", "ENVELOPE", "BINDER", "MARKER"]),
      g("Sandwich fillings", ["HAM", "LETTUCE", "CHEESE", "TOMATO"]),
      g("Bodies of water", ["LAGOON", "BAY", "FJORD", "STRAIT"]),
      g("New words backward", ["STRAW", "LIVE", "REWARD", "DIAPER"])
    ],
    [
      g("Insects", ["BEETLE", "MOTH", "WASP", "FLEA"]),
      g("Racket sports", ["TENNIS", "SQUASH", "BADMINTON", "PICKLEBALL"]),
      g("Things you draw", ["CURTAINS", "BATH", "SWORD", "BREATH"]),
      g("___nut", ["DOUGH", "PEA", "CHEST", "WING"])
    ],
    [
      g("Shapes", ["OVAL", "HEXAGON", "RHOMBUS", "CRESCENT"]),
      g("Breads", ["BAGUETTE", "BRIOCHE", "PITA", "NAAN"]),
      g("Things that ring", ["PHONE", "BELL", "ALARM", "EARS"]),
      g("Hidden colors", ["BREADTH", "TANGLE", "PROSE", "SCREAM"])
    ],
    [
      g("Footwear", ["SANDAL", "LOAFER", "CLOG", "SLIPPER"]),
      g("Car parts", ["HORN", "CLUTCH", "BUMPER", "AXLE"]),
      g("Cheeses", ["BRIE", "FETA", "GOUDA", "CHEDDAR"]),
      g("___light", ["SPOT", "MOON", "FLASH", "HEAD"])
    ],
    [
      g("Sea creatures", ["OCTOPUS", "SQUID", "WALRUS", "DOLPHIN"]),
      g("Very hot things", ["LAVA", "SAUNA", "OVEN", "EMBER"]),
      g("Furniture", ["SOFA", "DRESSER", "STOOL", "BENCH"]),
      g("Sound like numbers", ["ATE", "WON", "FOR", "TOO"])
    ],
    [
      g("Herbs", ["BASIL", "THYME", "PARSLEY", "OREGANO"]),
      g("At the circus", ["CLOWN", "TRAPEZE", "JUGGLER", "RINGMASTER"]),
      g("Things with spines", ["BOOK", "CACTUS", "HEDGEHOG", "PORCUPINE"]),
      g("___ship", ["FRIEND", "HARD", "SCHOLAR", "LEADER"])
    ],
    [
      g("Metals", ["COPPER", "SILVER", "NICKEL", "ZINC"]),
      g("Striped things", ["ZEBRA", "TIGER", "BARCODE", "BUMBLEBEE"]),
      g("Things you fold", ["LAUNDRY", "ORIGAMI", "NAPKIN", "MAP"]),
      g("Animals spelled backward", ["GOD", "FLOW", "TAB", "TAR"])
    ],
    [
      g("Vegetables", ["CARROT", "CELERY", "TURNIP", "LEEK"]),
      g("Up in the sky", ["CLOUD", "KITE", "COMET", "RAINBOW"]),
      g("Things with a crust", ["PIE", "PIZZA", "EARTH", "BREAD"]),
      g("Add a P to the front", ["EARL", "LACE", "LUMBER", "RANK"])
    ],
    [
      g("Desserts", ["PUDDING", "SORBET", "TART", "FUDGE"]),
      g("Things with buttons", ["SHIRT", "REMOTE", "ELEVATOR", "CALCULATOR"]),
      g("Really big", ["HUGE", "VAST", "JUMBO", "GIANT"]),
      g("___pot", ["JACK", "HOT", "TEA", "CRACK"])
    ],
    [
      g("Winter wear", ["MITTENS", "SCARF", "BEANIE", "PARKA"]),
      g("Quick", ["RAPID", "SWIFT", "BRISK", "HASTY"]),
      g("Things that brew", ["COFFEE", "BEER", "STORM", "TEA"]),
      g("Hidden bugs", ["PANTRY", "MOTHER", "SIGNATURE", "SLICED"])
    ],
    [
      g("Camping gear", ["TENT", "LANTERN", "CANTEEN", "HAMMOCK"]),
      g("Rodents", ["HAMSTER", "GERBIL", "BEAVER", "SQUIRREL"]),
      g("Things with a face", ["CLOCK", "CLIFF", "CUBE", "COIN"]),
      g("Rhymes with mouse", ["HOUSE", "BLOUSE", "GROUSE", "SPOUSE"])
    ],
    [
      g("Jewelry", ["NECKLACE", "BROOCH", "BANGLE", "ANKLET"]),
      g("Gemstones", ["RUBY", "OPAL", "TOPAZ", "GARNET"]),
      g("Things that bounce", ["BALL", "RUBBER", "CHECK", "ECHO"]),
      g("___worm", ["BOOK", "SILK", "EARTH", "GLOW"])
    ],
    [
      g("Kitchen appliances", ["TOASTER", "BLENDER", "KETTLE", "FRIDGE"]),
      g("Rivers", ["NILE", "DANUBE", "THAMES", "GANGES"]),
      g("Can be sharp", ["KNIFE", "CHEDDAR", "MIND", "TURN"]),
      g("Hidden drinks", ["STEAK", "SWINE", "SPORT", "SCALE"])
    ],
    [
      g("Farm animals", ["GOAT", "PIG", "SHEEP", "DONKEY"]),
      g("Shades of red", ["SCARLET", "CRIMSON", "RUBY", "CHERRY"]),
      g("Poker moves", ["BLUFF", "FOLD", "RAISE", "CALL"]),
      g("Fruit anagrams", ["REAP", "MILE", "LUMP", "CHEAP"])
    ],
    [
      g("Sewing kit", ["NEEDLE", "THIMBLE", "THREAD", "BUTTON"]),
      g("In the desert", ["CACTUS", "MIRAGE", "DUNE", "OASIS"]),
      g("Things with keys", ["PIANO", "MAP", "LOCK", "FLORIDA"]),
      g("___back", ["HUMP", "PAPER", "HORSE", "FULL"])
    ],
    [
      g("Trees", ["OAK", "MAPLE", "BIRCH", "WILLOW"]),
      g("Things that sting", ["NETTLE", "WASP", "JELLYFISH", "SCORPION"]),
      g("Can be frozen", ["GLACIER", "YOGURT", "PEAS", "SCREEN"]),
      g("Hidden trees", ["FIRM", "SPINE", "CLASH", "TEAKETTLE"])
    ],
    [
      g("Ways to cook", ["BAKE", "ROAST", "STEAM", "FRY"]),
      g("Ways to steal", ["ROB", "SWIPE", "PINCH", "LIFT"]),
      g("Things with rings", ["SATURN", "TREE", "CIRCUS", "OLYMPICS"]),
      g("___stick", ["LIP", "JOY", "DRUM", "CHOP"])
    ],
    [
      g("Ice cream flavors", ["VANILLA", "CHOCOLATE", "PISTACHIO", "STRAWBERRY"]),
      g("Things that erupt", ["VOLCANO", "GEYSER", "CROWD", "APPLAUSE"]),
      g("Trick someone", ["CON", "DUPE", "SWINDLE", "FOOL"]),
      g("Rhymes with cone", ["BONE", "PHONE", "LOAN", "GROAN"])
    ],
    [
      g("Fish", ["SALMON", "TROUT", "COD", "HALIBUT"]),
      g("In the toolbox", ["HAMMER", "WRENCH", "PLIERS", "CHISEL"]),
      g("Things you cast", ["SPELL", "VOTE", "NET", "SHADOW"]),
      g("___board", ["SKATE", "SURF", "CARD", "CLIP"])
    ],
    [
      g("Out in space", ["GALAXY", "NEBULA", "ASTEROID", "ORBIT"]),
      g("Things you blow", ["BUBBLE", "WHISTLE", "KISS", "TRUMPET"]),
      g("Things with pockets", ["JEANS", "KANGAROO", "APRON", "PITA"]),
      g("___fish", ["SWORD", "JELLY", "GOLD", "CAT"])
    ],
    [
      g("Sauces", ["PESTO", "SALSA", "GRAVY", "AIOLI"]),
      g("In the classroom", ["DESK", "CHALK", "GLOBE", "PROJECTOR"]),
      g("Noble titles", ["DUKE", "BARON", "EARL", "COUNT"]),
      g("___fall", ["WATER", "LAND", "PIT", "NIGHT"])
    ],
    [
      g("At the playground", ["SWING", "SLIDE", "SANDBOX", "SEESAW"]),
      g("Golf scores", ["BIRDIE", "EAGLE", "BOGEY", "PAR"]),
      g("Play___", ["GROUND", "MATE", "LIST", "WRIGHT"]),
      g("Hidden birds", ["CROWD", "SWANKY", "TOWELS", "WHEN"])
    ],
    [
      g("Coffee orders", ["LATTE", "MOCHA", "ESPRESSO", "CORTADO"]),
      g("Worn out", ["WEARY", "DROWSY", "SLEEPY", "BEAT"]),
      g("Things with a beat", ["HEART", "DRUM", "SONG", "POLICE"]),
      g("Sun___", ["FLOWER", "DIAL", "BURN", "GLASSES"])
    ],
    [
      g("Dog breeds", ["POODLE", "BEAGLE", "BOXER", "PUG"]),
      g("Parts of a shoe", ["SOLE", "HEEL", "LACE", "TONGUE"]),
      g("Things that fly", ["TIME", "KITE", "SPARKS", "FLAG"]),
      g("___guard", ["LIFE", "SHIN", "MOUTH", "BODY"])
    ],
    [
      g("Brass instruments", ["TRUMPET", "TUBA", "TROMBONE", "BUGLE"]),
      g("Chili peppers", ["JALAPENO", "HABANERO", "CAYENNE", "POBLANO"]),
      g("Things that wave", ["FLAG", "OCEAN", "HAND", "BANNER"]),
      g("Hidden kitchenware", ["CUPID", "BOWLER", "SPOTLESS", "SPANNER"])
    ]
  ].map(function (groups) {
    return { groups: groups };
  });
});
