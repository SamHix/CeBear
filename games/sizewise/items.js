/*
 * Sizewise items and reference objects. Everything here was written for
 * cebear.
 *
 * Each item is s(id, question, label, meters, explain, notes):
 *   id        Unique and never reused, e.g. "sz-161". Saved progress uses it.
 *   question  Asks for one length: how tall, long, wide, deep, or far.
 *   label     A short name for the comparison picture, e.g. "Giraffe".
 *   meters    The answer in meters. Use a typical size for living things,
 *             or the exact figure for a fixed one.
 *   explain   One sentence shown after answering.
 *   notes     Where to check it. Not shown in the game.
 *
 * Sizes must fit between MIN and MAX in sizewise-core.js (0.1 micrometers
 * to 10 million kilometers). Leave out anything that sources disagree on
 * by more than about 20 percent; scores are on a log scale, so a typical
 * figure is fine. `npm test` checks the format.
 *
 * References are the everyday things the slider compares your guess to.
 * They stay sorted from small to large.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_SIZEWISE = data;
})(this, function () {
  "use strict";

  function s(id, question, label, meters, explain, notes) {
    return { id: id, question: question, label: label, meters: meters, explain: explain, notes: notes };
  }

  function r(name, meters) {
    return { name: name, meters: meters };
  }

  var references = [
    r("a flu virus", 1e-7),
    r("a bacterium", 2e-6),
    r("a red blood cell", 7.5e-6),
    r("the width of a hair", 7e-5),
    r("a grain of salt", 3e-4),
    r("a pinhead", 1.5e-3),
    r("a grain of rice", 6e-3),
    r("a US penny", 0.019),
    r("a golf ball", 0.043),
    r("a bank card", 0.086),
    r("a school ruler", 0.3),
    r("a guitar", 1),
    r("an adult person", 1.7),
    r("a car", 4.5),
    r("a city bus", 12),
    r("a tennis court", 23.8),
    r("an American football field", 110),
    r("the Empire State Building", 381),
    r("the Burj Khalifa", 828),
    r("a mile", 1609),
    r("Mount Everest", 8849),
    r("a marathon", 42195),
    r("the distance from New York City to Washington, DC", 330000),
    r("the width of the United States", 4500000),
    r("Earth", 12742000),
    r("Jupiter", 142984000),
    r("the distance to the Moon", 384400000),
    r("the Sun", 1392700000)
  ];

  var items = [
    // ---------- Tiny living things ----------
    s("sz-001", "How wide is a typical flu virus?", "Flu virus", 1e-7, "Most flu virus particles are about 80 to 120 nanometers across.", "US CDC, influenza virus structure; virology texts."),
    s("sz-002", "How long is an E. coli bacterium?", "E. coli", 2e-6, "About 2 micrometers long and half a micrometer wide.", "Microbiology texts; Britannica, Escherichia coli."),
    s("sz-003", "How wide is a human red blood cell?", "Red blood cell", 7.5e-6, "They're disc-shaped and dented in the middle, about 7 to 8 micrometers across.", "Physiology texts; Britannica, red blood cell."),
    s("sz-004", "How wide is a human egg cell?", "Egg cell", 1e-4, "It's the largest human cell, just about visible to the naked eye.", "Embryology texts; Britannica, ovum."),
    s("sz-005", "How long is a human sperm cell, tail included?", "Sperm cell", 5e-5, "The head is only about 5 micrometers; most of the length is tail.", "Reproductive biology texts."),
    s("sz-006", "How long is a house dust mite?", "Dust mite", 3e-4, "About a quarter to a third of a millimeter, too small to see clearly.", "University extension entomology services."),
    s("sz-007", "How long is a typical adult tardigrade?", "Tardigrade", 5e-4, "Most are under a millimeter; some reach about 1.2 millimeters.", "Britannica, tardigrade; Smithsonian."),
    s("sz-008", "How long is a cat flea?", "Flea", 2.5e-3, "About 1 to 3 millimeters, yet it can jump many times its length.", "University extension entomology services."),
    s("sz-009", "How long is a common fruit fly?", "Fruit fly", 3e-3, "Drosophila melanogaster is about 3 millimeters long.", "Biology texts; Britannica, Drosophila."),
    s("sz-010", "How long is a seven-spot ladybird?", "Ladybird", 6.5e-3, "Usually about 5 to 8 millimeters.", "Natural History Museum, London."),
    s("sz-011", "How long is a worker honeybee?", "Honeybee", 0.013, "Workers are about 12 to 15 millimeters; queens are longer.", "University extension apiculture services."),
    s("sz-012", "How wide are a monarch butterfly's wings, tip to tip?", "Monarch", 0.1, "About 9 to 10 centimeters.", "US Forest Service, monarch butterfly biology."),
    s("sz-013", "How wide are an Atlas moth's wings, tip to tip?", "Atlas moth", 0.25, "It's one of the largest moths, with wings up to about 25 centimeters across.", "Natural History Museum, London; Britannica."),
    s("sz-014", "How wide is the leg span of a Goliath birdeater spider?", "Goliath birdeater", 0.28, "It's the heaviest known spider, from South American rainforests.", "Britannica, Goliath birdeater."),

    // ---------- Animals ----------
    s("sz-015", "How long is a bee hummingbird, the smallest bird?", "Bee hummingbird", 0.055, "About 5 to 6 centimeters, beak and tail included.", "Britannica, bee hummingbird."),
    s("sz-016", "How long is a house mouse's body, not counting the tail?", "House mouse", 0.085, "The tail adds about as much again.", "Britannica, house mouse."),
    s("sz-017", "How long is a large chicken egg?", "Chicken egg", 0.057, "About 5.7 centimeters long and 4.4 wide.", "American Egg Board; USDA egg grading."),
    s("sz-018", "How long is an ostrich egg?", "Ostrich egg", 0.15, "About 15 centimeters, the largest egg of any living bird.", "San Diego Zoo Wildlife Alliance."),
    s("sz-019", "How tall is a Chihuahua at the shoulder?", "Chihuahua", 0.17, "Usually about 13 to 20 centimeters.", "American Kennel Club breed standard."),
    s("sz-020", "How long is an adult house cat's body, not counting the tail?", "House cat", 0.46, "Most are about 45 to 50 centimeters.", "Britannica, cat; veterinary references."),
    s("sz-021", "How tall is a golden retriever at the shoulder?", "Golden retriever", 0.58, "About 55 to 61 centimeters.", "American Kennel Club breed standard."),
    s("sz-022", "How tall is a Great Dane at the shoulder?", "Great Dane", 0.8, "Males are at least 76 centimeters, often more.", "American Kennel Club breed standard."),
    s("sz-023", "How tall is an emperor penguin?", "Emperor penguin", 1.15, "The tallest penguin stands about 1.1 to 1.2 meters.", "Australian Antarctic Division; Britannica."),
    s("sz-024", "How long is a capybara?", "Capybara", 1.2, "The largest living rodent is about 1.1 to 1.3 meters long.", "Smithsonian's National Zoo."),
    s("sz-025", "How tall is a greater flamingo?", "Flamingo", 1.3, "About 1.1 to 1.5 meters, much of it legs and neck.", "Britannica, flamingo."),
    s("sz-026", "How long is a giant panda's body?", "Giant panda", 1.5, "About 1.2 to 1.8 meters from nose to rump.", "Smithsonian's National Zoo; WWF."),
    s("sz-027", "How tall is an adult male gorilla standing upright?", "Gorilla", 1.7, "About as tall as an adult person, but far heavier.", "Smithsonian's National Zoo; WWF."),
    s("sz-028", "How tall is a horse at the shoulder, on average?", "Horse", 1.6, "Horses are measured at the withers, the top of the shoulder.", "Britannica, horse; equine references."),
    s("sz-029", "How tall is a moose at the shoulder?", "Moose", 1.9, "Large bulls can reach over 2 meters.", "Alaska Department of Fish and Game."),
    s("sz-030", "How wide are a bald eagle's wings, tip to tip?", "Bald eagle", 2, "About 1.8 to 2.3 meters.", "Cornell Lab of Ornithology, All About Birds."),
    s("sz-031", "How long is an adult male polar bear, nose to tail?", "Polar bear", 2.5, "Males are about 2.4 to 2.6 meters.", "Polar Bears International."),
    s("sz-032", "How tall is an ostrich?", "Ostrich", 2.5, "About 2.1 to 2.8 meters, the tallest living bird.", "San Diego Zoo Wildlife Alliance."),
    s("sz-033", "How long is an adult Komodo dragon?", "Komodo dragon", 2.6, "Large males reach about 3 meters.", "Smithsonian's National Zoo."),
    s("sz-034", "How long can a narwhal's tusk grow?", "Narwhal tusk", 3, "The tusk is a tooth that spirals out through the upper lip.", "NOAA Fisheries, narwhal."),
    s("sz-035", "How tall is an African bush elephant at the shoulder?", "Elephant", 3.2, "Males are about 3 to 4 meters, females smaller.", "Smithsonian's National Zoo; WWF."),
    s("sz-036", "How long is an adult giraffe's neck?", "Giraffe neck", 1.8, "It can reach about 1.8 meters, with only seven bones.", "Smithsonian's National Zoo."),
    s("sz-037", "How tall is an adult giraffe?", "Giraffe", 5, "Males can reach about 5.5 meters, the tallest of any land animal.", "Smithsonian's National Zoo; Giraffe Conservation Foundation."),
    s("sz-038", "How wide is the leg span of a Japanese spider crab?", "Spider crab", 3.7, "It's the largest leg span of any arthropod.", "Britannica, Japanese spider crab."),
    s("sz-039", "How long is an adult great white shark?", "Great white shark", 4.5, "Females, the larger sex, are often about 4.5 to 5 meters.", "NOAA Fisheries, white shark."),
    s("sz-040", "How long is a large male saltwater crocodile?", "Saltwater crocodile", 5, "It's the largest living reptile.", "Australian Museum; Britannica."),
    s("sz-041", "How long is a giant squid?", "Giant squid", 12, "Including its two long feeding tentacles, it can reach about 12 meters.", "Smithsonian Ocean."),
    s("sz-042", "How long is a typical adult whale shark?", "Whale shark", 12, "The largest fish alive; very big ones may top 18 meters.", "NOAA Fisheries; Smithsonian Ocean."),
    s("sz-043", "How long are the longest blue whales?", "Blue whale", 30, "The largest animal known to have lived; most adults are 24 to 27 meters.", "NOAA Fisheries, blue whale."),
    s("sz-044", "How wide is a giant water lily (Victoria amazonica) leaf?", "Giant lily pad", 3, "Its leaves can reach about 3 meters across.", "Royal Botanic Gardens, Kew."),
    s("sz-045", "How wide is a Rafflesia arnoldii flower?", "Rafflesia", 0.9, "The largest single flower, it smells of rotting meat to attract flies.", "Britannica, Rafflesia; Royal Botanic Gardens, Kew."),

    // ---------- Long ago ----------
    s("sz-046", "How long was Tyrannosaurus rex?", "T. rex", 12.3, "The skeleton known as Sue measures about 12.3 meters.", "Field Museum, Chicago."),
    s("sz-047", "How long was Velociraptor?", "Velociraptor", 1.8, "Much smaller than in films; about the size of a large turkey with a long tail.", "American Museum of Natural History; Britannica."),
    s("sz-048", "How long was Stegosaurus?", "Stegosaurus", 9, "About 9 meters, with a brain roughly the size of a dog's.", "Natural History Museum, London; Smithsonian."),
    s("sz-049", "How long was Triceratops?", "Triceratops", 8.5, "About 8 to 9 meters, with a skull up to 2.5 meters long.", "Smithsonian National Museum of Natural History."),
    s("sz-050", "How tall was a woolly mammoth at the shoulder?", "Woolly mammoth", 3, "About the size of a modern African elephant.", "Natural History Museum, London; Britannica."),

    // ---------- Plants ----------
    s("sz-051", "How tall is Hyperion, the tallest known living tree?", "Hyperion", 116, "A coast redwood in California, about 116 meters tall.", "Redwood National and State Parks."),
    s("sz-052", "How tall is the giant sequoia called General Sherman?", "General Sherman", 83.8, "It's the largest tree on Earth by volume.", "Sequoia and Kings Canyon National Parks."),
    s("sz-053", "How wide is the General Sherman tree at its base?", "Sherman's base", 11.1, "About 11 meters across at the ground.", "Sequoia and Kings Canyon National Parks."),

    // ---------- The human body ----------
    s("sz-054", "How long is a newborn baby?", "Newborn", 0.5, "Most full-term babies are about 46 to 56 centimeters.", "World Health Organization child growth standards."),
    s("sz-055", "How long is an adult human thigh bone (femur)?", "Femur", 0.48, "It's about a quarter of a person's height.", "Human anatomy texts."),
    s("sz-056", "How wide is an adult human eyeball?", "Eyeball", 0.024, "About 24 millimeters, nearly the same in everyone.", "American Academy of Ophthalmology."),
    s("sz-057", "How long is the stapes, the smallest bone in the body?", "Stapes", 3e-3, "It sits in the middle ear and passes sound inward.", "Human anatomy texts; Britannica."),
    s("sz-058", "How long is an adult human heart?", "Heart", 0.12, "Roughly the size of a fist.", "American Heart Association; anatomy texts."),
    s("sz-059", "How much does a hair on your head grow in a year?", "One year of hair", 0.15, "About 1.25 centimeters a month.", "American Academy of Dermatology."),
    s("sz-060", "How much does a fingernail grow in a year?", "One year of nail", 0.042, "About 3.5 millimeters a month.", "American Academy of Dermatology."),

    // ---------- Things to hold ----------
    s("sz-061", "How tall is a sheet of A4 paper?", "A4 sheet", 0.297, "It's 210 by 297 millimeters.", "ISO 216."),
    s("sz-062", "How long is a US dollar bill?", "Dollar bill", 0.156, "All US paper money is the same size.", "US Bureau of Engraving and Printing."),
    s("sz-063", "How long is a new, unsharpened wooden pencil?", "Pencil", 0.19, "Most standard pencils are about 19 centimeters.", "Pencil manufacturer specifications."),
    s("sz-064", "How long is an AA battery?", "AA battery", 0.0505, "50.5 millimeters, set by an international standard.", "IEC 60086 (LR6 size)."),
    s("sz-065", "How wide is a tennis ball?", "Tennis ball", 0.067, "Between 6.54 and 6.86 centimeters by the rules.", "ITF Rules of Tennis."),
    s("sz-066", "How wide is a size 5 soccer ball?", "Soccer ball", 0.22, "Its circumference must be 68 to 70 centimeters.", "IFAB Laws of the Game."),
    s("sz-067", "How wide is a men's basketball?", "Basketball", 0.24, "Size 7 balls are about 24 centimeters across.", "FIBA official basketball rules."),
    s("sz-068", "How tall is a ten-pin bowling pin?", "Bowling pin", 0.381, "Exactly 15 inches.", "United States Bowling Congress specifications."),
    s("sz-069", "How long can a tennis racket be by the rules?", "Tennis racket", 0.737, "Up to 29 inches.", "ITF Rules of Tennis."),
    s("sz-070", "How long is the body of a full-size violin?", "Violin body", 0.356, "About 35.5 centimeters, not counting the neck.", "Violin making standards; Britannica."),
    s("sz-071", "How long is a concert grand piano?", "Concert grand", 2.7, "The biggest concert grands are about 2.7 meters.", "Piano manufacturer specifications."),

    // ---------- Around the house ----------
    s("sz-072", "How tall is a standard interior door in the US?", "Door", 2.03, "80 inches is the usual height.", "US building and door industry standards."),
    s("sz-073", "How long is a US queen-size bed?", "Queen bed", 2.03, "Queen beds are 60 by 80 inches.", "US mattress industry standards."),
    s("sz-074", "How long is a standard bathtub?", "Bathtub", 1.5, "Most are about 60 inches long.", "US plumbing fixture standards."),
    s("sz-075", "How high is a standard kitchen counter?", "Counter", 0.91, "About 36 inches from the floor.", "US kitchen design standards."),

    // ---------- Vehicles ----------
    s("sz-076", "How long is a standard 20-foot shipping container?", "Container", 6.06, "Containers come in standard sizes so they stack on any ship.", "ISO 668."),
    s("sz-077", "How wide were the wings of the Wright brothers' 1903 Flyer?", "Wright Flyer", 12.3, "About the length of a modern city bus.", "Smithsonian National Air and Space Museum."),
    s("sz-078", "How long is the Space Shuttle orbiter?", "Space Shuttle", 37.2, "About the length of a medium passenger jet.", "NASA Space Shuttle facts."),
    s("sz-079", "How long is a Boeing 737-800?", "Boeing 737", 39.5, "One of the most common airliners in the world.", "Boeing airplane characteristics."),
    s("sz-080", "How wide are the wings of a Boeing 747-400?", "Boeing 747", 64.4, "The famous jumbo jet.", "Boeing airplane characteristics."),
    s("sz-081", "How wide are the wings of an Airbus A380?", "Airbus A380", 79.8, "The largest passenger airliner ever built.", "Airbus aircraft characteristics."),
    s("sz-082", "How tall was the Saturn V Moon rocket?", "Saturn V", 110.6, "About 18 meters taller than the Statue of Liberty with its base.", "NASA, Saturn V."),
    s("sz-083", "How long was the Titanic?", "Titanic", 269, "About two and a half American football fields, end zones included.", "Encyclopedia Titanica; Britannica."),
    s("sz-084", "How wide is the International Space Station, end to end?", "Space station", 109, "About the length of an American football field.", "NASA, ISS facts and figures."),
    s("sz-085", "How long is the Hubble Space Telescope?", "Hubble", 13.2, "About the length of a large school bus.", "NASA Hubble facts."),

    // ---------- Buildings and monuments ----------
    s("sz-086", "How tall is the Statue of Liberty from its feet to the torch?", "Statue of Liberty", 46, "About 93 meters with its pedestal and base.", "US National Park Service."),
    s("sz-087", "How tall was the Great Pyramid of Giza when finished?", "Great Pyramid", 146.6, "It was the tallest human-made structure for nearly 4,000 years.", "Britannica, Pyramids of Giza."),
    s("sz-088", "How tall is the Elizabeth Tower, home of Big Ben?", "Elizabeth Tower", 96, "Big Ben is the great bell inside it.", "UK Parliament."),
    s("sz-089", "How tall is the Leaning Tower of Pisa?", "Tower of Pisa", 56, "About 56 meters, a little less on the side it leans toward.", "Opera della Primaziale Pisana; Britannica."),
    s("sz-090", "How tall is the Christ the Redeemer statue in Rio, not counting its base?", "Christ the Redeemer", 30, "Its arms stretch 28 meters across.", "Britannica, Christ the Redeemer."),
    s("sz-091", "How tall is the Gateway Arch in St. Louis?", "Gateway Arch", 192, "It's exactly as wide as it is tall.", "US National Park Service, Gateway Arch."),
    s("sz-092", "How tall is the outer wall of the Colosseum in Rome?", "Colosseum", 48, "About 48 meters, in four stories.", "Britannica, Colosseum."),
    s("sz-093", "How tall is the Taj Mahal, to the top of its dome?", "Taj Mahal", 73, "About 73 meters from the ground.", "Britannica, Taj Mahal; UNESCO World Heritage."),
    s("sz-094", "How tall are the sarsen stones in Stonehenge's outer circle?", "Stonehenge", 4, "About 4 meters above the ground; the tallest stones in the middle stand nearly twice that.", "English Heritage."),
    s("sz-095", "How tall is the Hoover Dam?", "Hoover Dam", 221, "It was the tallest dam in the world when finished in 1936.", "US Bureau of Reclamation."),
    s("sz-096", "How long is the Three Gorges Dam in China?", "Three Gorges Dam", 2335, "The world's largest power station by capacity.", "Britannica, Three Gorges Dam."),

    // ---------- Bridges, canals, tunnels ----------
    s("sz-097", "How long is the main span of the Golden Gate Bridge?", "Golden Gate span", 1280, "The distance between its two towers.", "Golden Gate Bridge, Highway and Transportation District."),
    s("sz-098", "How long is the arch span of the Sydney Harbour Bridge?", "Sydney arch", 503, "It's one of the widest steel arches in the world.", "Transport for NSW; Britannica."),
    s("sz-099", "How long is the Panama Canal?", "Panama Canal", 82000, "About 82 kilometers from ocean to ocean.", "Panama Canal Authority."),
    s("sz-100", "How long is the Channel Tunnel?", "Channel Tunnel", 50450, "About 38 kilometers of it run under the sea.", "Getlink (Eurotunnel)."),

    // ---------- Sport ----------
    s("sz-101", "How long is an Olympic swimming pool?", "Olympic pool", 50, "And 25 meters wide.", "World Aquatics facility rules."),
    s("sz-102", "How long is an NBA basketball court?", "Basketball court", 28.65, "94 feet long and 50 feet wide.", "NBA official rules."),
    s("sz-103", "How long is an NHL ice hockey rink?", "Hockey rink", 61, "200 feet long and 85 feet wide.", "NHL official rules."),
    s("sz-104", "How long is one lap of a standard running track?", "Track lap", 400, "Measured in the inside lane.", "World Athletics rules."),
    s("sz-105", "How long is a cricket pitch, wicket to wicket?", "Cricket pitch", 20.12, "22 yards.", "MCC Laws of Cricket."),
    s("sz-106", "How long is a bowling lane, from the foul line to the head pin?", "Bowling lane", 18.29, "60 feet.", "United States Bowling Congress specifications."),
    s("sz-107", "How far is it from the pitcher's mound to home plate in baseball?", "Pitch distance", 18.44, "60 feet 6 inches, set in 1893.", "MLB Official Baseball Rules."),
    s("sz-108", "How high is a regulation basketball hoop?", "Hoop", 3.05, "10 feet.", "FIBA and NBA rules."),

    // ---------- Mountains and falls ----------
    s("sz-109", "How tall is Mount Kilimanjaro?", "Kilimanjaro", 5895, "Africa's highest mountain.", "Britannica; Tanzania National Parks."),
    s("sz-110", "How tall is Denali in Alaska?", "Denali", 6190, "North America's highest mountain.", "US Geological Survey, 2015 survey."),
    s("sz-111", "How tall is Mount Fuji?", "Mount Fuji", 3776, "Japan's highest mountain.", "Geospatial Information Authority of Japan."),
    s("sz-112", "How tall is the Matterhorn?", "Matterhorn", 4478, "On the border of Switzerland and Italy.", "Swisstopo; Britannica."),
    s("sz-113", "How tall is Mount Vesuvius?", "Vesuvius", 1281, "The volcano that buried Pompeii in AD 79.", "Britannica, Vesuvius."),
    s("sz-114", "How tall is Mauna Kea above sea level?", "Mauna Kea", 4207, "From its base on the sea floor it's over 10,000 meters.", "US Geological Survey; University of Hawaii."),
    s("sz-115", "How tall is Uluru above the plain around it?", "Uluru", 348, "Most of the rock lies underground.", "Parks Australia, Uluru-Kata Tjuta National Park."),
    s("sz-116", "How tall is Table Mountain in Cape Town?", "Table Mountain", 1085, "Its flat top is about 3 kilometers long.", "South African National Parks; Britannica."),
    s("sz-117", "How tall is Angel Falls, the highest waterfall?", "Angel Falls", 979, "In Venezuela; its longest single drop is about 807 meters.", "Britannica, Angel Falls."),
    s("sz-118", "How tall is Victoria Falls?", "Victoria Falls", 108, "And about 1.7 kilometers wide.", "Britannica, Victoria Falls."),

    // ---------- Water and land ----------
    s("sz-119", "How deep is the deepest known point in the ocean?", "Challenger Deep", 10935, "In the Mariana Trench; estimates differ by a few dozen meters.", "NOAA; Greenaway et al. 2021."),
    s("sz-120", "How deep is Lake Baikal?", "Lake Baikal", 1642, "The deepest lake on Earth.", "UNESCO World Heritage; Britannica."),
    s("sz-121", "How long is Lake Baikal?", "Baikal's length", 636000, "About 636 kilometers, shaped like a crescent.", "Britannica, Lake Baikal."),
    s("sz-122", "How long is the Grand Canyon, following the river?", "Grand Canyon", 446000, "About 446 kilometers along the Colorado River.", "US National Park Service, Grand Canyon."),
    s("sz-123", "How wide is the Strait of Gibraltar at its narrowest?", "Strait of Gibraltar", 13000, "Only about 13 kilometers separate Europe and Africa there.", "Britannica, Strait of Gibraltar."),
    s("sz-124", "How wide is the Strait of Dover at its narrowest?", "Strait of Dover", 33000, "On a clear day you can see France from England.", "Britannica, Strait of Dover."),
    s("sz-125", "How large was the largest hailstone measured in the United States?", "Record hailstone", 0.203, "It fell in Vivian, South Dakota, in 2010.", "NOAA National Weather Service."),

    // ---------- Slow motion ----------
    s("sz-126", "How far does the Moon move away from Earth each year?", "Moon's yearly drift", 0.038, "Measured by bouncing lasers off mirrors left by Apollo crews.", "NASA, lunar laser ranging."),
    s("sz-127", "How much does the Atlantic Ocean widen each year?", "Atlantic's yearly growth", 0.025, "About as fast as fingernails grow.", "US Geological Survey, plate tectonics."),

    // ---------- Space ----------
    s("sz-128", "How high is the edge of space, by the usual definition?", "Kármán line", 100000, "The Kármán line is set at 100 kilometers up.", "Fédération Aéronautique Internationale."),
    s("sz-129", "How high does the International Space Station orbit?", "Station's orbit", 400000, "About 400 kilometers up, give or take a few dozen.", "NASA, ISS facts and figures."),
    s("sz-130", "How high is a geostationary orbit above the equator?", "Geostationary orbit", 35786000, "At this height a satellite circles once a day, so it seems to hang still.", "NASA; European Space Agency."),
    s("sz-131", "How wide is a neutron star?", "Neutron star", 20000, "More than the Sun's mass packed into about 20 kilometers.", "NASA Goddard."),
    s("sz-132", "How long is Halley's Comet's solid core?", "Halley's nucleus", 15000, "About 15 kilometers long, measured by the Giotto probe in 1986.", "European Space Agency, Giotto mission."),
    s("sz-133", "How wide is Phobos, the larger moon of Mars?", "Phobos", 22000, "It's lumpy, about 27 by 22 by 18 kilometers.", "NASA, Phobos."),
    s("sz-134", "How tall is Olympus Mons on Mars?", "Olympus Mons", 22000, "The tallest volcano known in the solar system.", "NASA; USGS Astrogeology."),
    s("sz-135", "How wide is Tycho, the bright crater on the Moon?", "Tycho crater", 85000, "Bright streaks of debris spread from it across the Moon.", "NASA Lunar Reconnaissance Orbiter."),
    s("sz-136", "How wide is the asteroid Vesta?", "Vesta", 525000, "About 525 kilometers, visited by the Dawn probe.", "NASA, Vesta."),
    s("sz-137", "How wide is the dwarf planet Ceres?", "Ceres", 940000, "The largest object in the asteroid belt.", "NASA, Ceres."),
    s("sz-138", "How long is Valles Marineris, the great canyon on Mars?", "Valles Marineris", 4000000, "It would stretch across the United States.", "NASA, Mars."),
    s("sz-139", "How wide is Pluto?", "Pluto", 2377000, "Smaller than Earth's Moon.", "NASA, Pluto."),
    s("sz-140", "How wide is Earth's Moon?", "Moon", 3475000, "A little over a quarter of Earth's width.", "NASA Moon fact sheet."),
    s("sz-141", "How wide is Jupiter's moon Europa?", "Europa", 3122000, "Slightly smaller than our Moon, with an ocean under its ice.", "NASA, Europa."),
    s("sz-142", "How wide is Jupiter's moon Io?", "Io", 3643000, "The most volcanic place in the solar system.", "NASA, Io."),
    s("sz-143", "How wide is Mercury?", "Mercury", 4879000, "The smallest planet.", "NASA Mercury fact sheet."),
    s("sz-144", "How wide is Saturn's moon Titan?", "Titan", 5150000, "Bigger than the planet Mercury.", "NASA, Titan."),
    s("sz-145", "How wide is Jupiter's moon Ganymede?", "Ganymede", 5268000, "The largest moon in the solar system.", "NASA, Ganymede."),
    s("sz-146", "How wide is Mars?", "Mars", 6779000, "About half the width of Earth.", "NASA Mars fact sheet."),
    s("sz-147", "How wide is Venus?", "Venus", 12104000, "Almost exactly Earth's size.", "NASA Venus fact sheet."),
    s("sz-148", "How wide is Earth?", "Earth", 12742000, "On average; it's slightly wider at the equator.", "NASA Earth fact sheet."),
    s("sz-149", "How wide is Neptune?", "Neptune", 49528000, "About four Earths across.", "NASA Neptune fact sheet."),
    s("sz-150", "How wide is Uranus?", "Uranus", 51118000, "Slightly wider than Neptune.", "NASA Uranus fact sheet."),
    s("sz-151", "How wide is Saturn at its equator?", "Saturn", 120536000, "Its rings stretch much farther.", "NASA Saturn fact sheet."),
    s("sz-152", "How wide is Jupiter at its equator?", "Jupiter", 142984000, "About 11 Earths across.", "NASA Jupiter fact sheet."),
    s("sz-153", "How far away is the Moon, on average?", "Moon's distance", 384400000, "About 30 Earths laid side by side.", "NASA Moon fact sheet."),
    s("sz-154", "How wide is the Sun?", "Sun", 1392700000, "About 109 Earths across.", "NASA Sun fact sheet."),

    // ---------- More living things ----------
    s("sz-155", "How long is a sea otter?", "Sea otter", 1.2, "About 1.2 meters, tail included.", "Monterey Bay Aquarium."),
    s("sz-156", "How wide is a peregrine falcon's wingspan?", "Peregrine falcon", 1, "About 1 meter; females are larger.", "Cornell Lab of Ornithology."),
    s("sz-157", "How wide is the leg span of a coconut crab?", "Coconut crab", 0.9, "The largest land-living arthropod.", "Britannica, coconut crab."),
    s("sz-158", "How wide are a giant Pacific octopus's arms, tip to tip?", "Giant Pacific octopus", 4, "Large ones span about 4 meters or more.", "Monterey Bay Aquarium; NOAA."),
    s("sz-159", "How long is a red kangaroo's tail?", "Kangaroo tail", 1, "It can be about a meter long, used for balance and as a fifth leg.", "Australian Museum."),
    s("sz-160", "How tall is a mature saguaro cactus, typically?", "Saguaro", 12, "Old saguaros grow to about 12 meters or more over a century or two.", "US National Park Service, Saguaro National Park.")
  ];

  return { items: items, references: references };
});
