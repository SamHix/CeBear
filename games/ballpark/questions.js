/*
 * Ballpark questions. Every question and note here was written for cebear.
 *
 * Each question is b(id, question, answer, unit, explain, notes):
 *   id        Unique and never reused, e.g. "bp-111". Saved progress uses it.
 *   question  Asks for one number. Name the unit in the question.
 *   answer    A positive number. Round it to what the sources agree on.
 *   unit      Shown after the player's number, e.g. "meters". Use "" for a
 *             plain count that the question already explains.
 *   explain   One sentence shown after answering.
 *   notes     Where to check it. Not shown in the game.
 *
 * Only numbers that don't change from year to year belong here: no
 * populations, prices, or records likely to be broken soon. Leave out any
 * figure that sources disagree on by more than a few percent. Scores are
 * on a log scale, so a close round number is fine. `npm test` checks the
 * format.
 */
(function (root, factory) {
  var data = factory();
  if (typeof module === "object" && module.exports) module.exports = data;
  else root.CB_BALLPARK_QUESTIONS = data;
})(this, function () {
  "use strict";

  function b(id, question, answer, unit, explain, notes) {
    return { id: id, question: question, answer: answer, unit: unit, explain: explain, notes: notes };
  }

  return [
    // ---------- Body ----------
    b("bp-001", "How many bones are in an adult human body?", 206, "bones", "Babies start with around 300; many fuse as they grow.", "Human anatomy texts; Britannica, human skeleton."),
    b("bp-002", "How many bones are in one human hand, including the wrist?", 27, "bones", "8 wrist bones, 5 palm bones, and 14 finger bones.", "Human anatomy texts; Cleveland Clinic, hand bones."),
    b("bp-003", "How many bones make up the adult human skull?", 22, "bones", "8 form the cranium around the brain and 14 form the face.", "Human anatomy texts; Britannica, skull."),
    b("bp-004", "How many chromosomes are in a typical human body cell?", 46, "chromosomes", "That's 23 pairs, one set from each parent.", "NIH National Human Genome Research Institute."),
    b("bp-005", "About how many neurons are in the human brain?", 86000000000, "neurons", "A careful count in 2009 put it at about 86 billion.", "Azevedo et al. 2009, Journal of Comparative Neurology."),
    b("bp-006", "About how many liters of blood are in an average adult?", 5, "liters", "Roughly 7 to 8 percent of body weight is blood.", "American Red Cross; physiology texts."),
    b("bp-007", "About how many days does a red blood cell live?", 120, "days", "Old cells are filtered out, mainly by the spleen and liver.", "Physiology texts; NIH MedlinePlus."),
    b("bp-008", "About how many kilograms does an adult human brain weigh?", 1.4, "kilograms", "It's about 2 percent of body weight but uses about 20 percent of its energy.", "Neuroscience texts; Britannica, brain."),
    b("bp-009", "About what percent of an adult's body weight is water?", 60, "percent", "It varies with age and build, from about 50 to 65 percent.", "US Geological Survey Water Science School."),
    b("bp-010", "About how many hairs are on a typical human scalp?", 100000, "hairs", "Most people lose 50 to 100 of them a day, which is normal.", "American Academy of Dermatology."),
    b("bp-011", "About how many times does a resting adult heart beat in one day?", 100000, "beats", "At 70 beats a minute, that's about 100,800 a day.", "Arithmetic from a typical resting rate; American Heart Association."),
    b("bp-012", "How many permanent teeth does an adult human have, including wisdom teeth?", 32, "teeth", "Children have 20 baby teeth.", "American Dental Association."),
    b("bp-013", "About how long, in meters, is the DNA in one human cell if stretched end to end?", 2, "meters", "It's packed into a nucleus a few thousandths of a millimeter wide.", "NIH National Human Genome Research Institute; biology texts."),
    b("bp-014", "About how many base pairs are in the human genome?", 3000000000, "base pairs", "That's one copy; most cells carry two.", "NIH National Human Genome Research Institute."),
    b("bp-015", "How many different amino acids are used to build proteins in the human body?", 20, "amino acids", "The standard genetic code spells out 20 of them.", "Biochemistry texts; NIH."),

    // ---------- Animals ----------
    b("bp-016", "How many teeth does an adult dog have?", 42, "teeth", "Puppies have 28 baby teeth.", "American Veterinary Dental College; AKC."),
    b("bp-017", "How many teeth does an adult cat have?", 30, "teeth", "Kittens have 26 baby teeth.", "Cornell Feline Health Center."),
    b("bp-018", "How many eyes does a honeybee have?", 5, "eyes", "Two large compound eyes and three small simple eyes on top of the head.", "University extension entomology services."),
    b("bp-019", "How many legs does a lobster have?", 10, "legs", "Lobsters are decapods, which means ten-footed; the front pair are claws.", "NOAA Fisheries; Britannica, decapod."),
    b("bp-020", "About how many months does an African elephant pregnancy last?", 22, "months", "It's the longest pregnancy of any land mammal.", "Smithsonian's National Zoo; San Diego Zoo."),
    b("bp-021", "About how many grams does a newborn giant panda weigh?", 100, "grams", "That's about 1/900 of its mother's weight.", "Smithsonian's National Zoo, giant panda facts."),
    b("bp-022", "The wandering albatross has the widest wings of any living bird. Up to about how many meters across?", 3.5, "meters", "It can glide for hours over the ocean without flapping.", "Britannica, albatross; Australian Antarctic Division."),
    b("bp-023", "About how many grams does a bee hummingbird, the smallest bird, weigh?", 2, "grams", "It lives in Cuba and is about 5 to 6 centimeters long.", "Britannica, bee hummingbird."),
    b("bp-024", "About how many kilograms does an ostrich egg weigh?", 1.4, "kilograms", "It's the largest egg of any living bird.", "San Diego Zoo Wildlife Alliance; Britannica."),
    b("bp-025", "About how many centimeters long is a giraffe's tongue?", 50, "centimeters", "It's dark and tough, which helps with thorny acacia branches.", "Smithsonian's National Zoo; San Diego Zoo."),
    b("bp-026", "About how many kilograms did the heart of a blue whale studied in 2014 weigh?", 180, "kilograms", "The preserved heart is on display at the Royal Ontario Museum.", "Royal Ontario Museum, blue whale heart."),
    b("bp-027", "How many neck bones does a giraffe have?", 7, "bones", "The same as people; each one can be over 25 centimeters long.", "Smithsonian's National Zoo; mammal anatomy texts."),

    // ---------- Earth ----------
    b("bp-028", "How tall is Mount Everest, in meters?", 8849, "meters", "China and Nepal announced 8,848.86 meters after a joint 2020 survey.", "Joint China–Nepal announcement, December 2020; Britannica."),
    b("bp-029", "How tall is Mount Kilimanjaro, in meters?", 5895, "meters", "It's Africa's highest mountain and a dormant volcano.", "Britannica, Kilimanjaro; Tanzania National Parks."),
    b("bp-030", "About how deep is the deepest known point in the ocean, in meters?", 10935, "meters", "Challenger Deep in the Mariana Trench; estimates differ by a few dozen meters.", "NOAA; Greenaway et al. 2021 depth survey."),
    b("bp-031", "How deep is Lake Baikal, the world's deepest lake, in meters?", 1642, "meters", "It holds about a fifth of the world's unfrozen fresh surface water.", "UNESCO World Heritage, Lake Baikal; Britannica."),
    b("bp-032", "How tall is Angel Falls in Venezuela, the world's highest waterfall, in meters?", 979, "meters", "Its longest single drop is about 807 meters.", "Britannica, Angel Falls."),
    b("bp-033", "How long is Earth's equator, in kilometers?", 40075, "kilometers", "The meter was first defined from the size of Earth, which is why this is so close to 40,000.", "NASA Earth fact sheet; Britannica."),
    b("bp-034", "How wide is Earth through the middle, on average, in kilometers?", 12742, "kilometers", "It's about 43 kilometers wider at the equator than pole to pole.", "NASA Earth fact sheet."),
    b("bp-035", "About how many square kilometers does Russia cover?", 17100000, "square kilometers", "It's the largest country by area, spanning 11 time zones.", "Britannica, Russia; CIA World Factbook."),
    b("bp-036", "About how many square kilometers does Vatican City cover?", 0.44, "square kilometers", "It's the smallest independent country in the world.", "Britannica, Vatican City."),
    b("bp-037", "About how many square kilometers does Lake Superior cover?", 82100, "square kilometers", "It's the largest freshwater lake by area.", "Britannica, Lake Superior; US EPA Great Lakes facts."),
    b("bp-038", "About how many square kilometers does the Sahara Desert cover?", 9200000, "square kilometers", "That's roughly the size of the United States or China.", "Britannica, Sahara."),
    b("bp-039", "About how many square kilometers does the Pacific Ocean cover?", 165000000, "square kilometers", "It's larger than all of Earth's land put together.", "Britannica, Pacific Ocean; NOAA."),
    b("bp-040", "How many countries are in Africa?", 54, "countries", "That counts the members of the United Nations.", "United Nations member list; Britannica."),
    b("bp-041", "How many countries border China?", 14, "countries", "Its neighbors run from North Korea in the east to Afghanistan in the west.", "Britannica, China; CIA World Factbook."),
    b("bp-042", "How many independent countries are in South America?", 12, "countries", "French Guiana is part of France, so it isn't counted.", "Britannica, South America."),
    b("bp-043", "How tall is Hyperion, the tallest known living tree, in meters?", 116, "meters", "It's a coast redwood in California; its exact spot is kept secret.", "Redwood National and State Parks; Britannica."),
    b("bp-044", "About how wide is Victoria Falls, in meters?", 1708, "meters", "It's on the Zambezi River between Zambia and Zimbabwe.", "UNESCO World Heritage; Britannica, Victoria Falls."),
    b("bp-045", "About how many lightning flashes happen on Earth every second?", 44, "flashes", "That adds up to over a billion a year.", "NOAA National Severe Storms Laboratory, from satellite data."),
    b("bp-046", "Earth's axis is tilted by about how many degrees?", 23.4, "degrees", "The tilt is what gives us seasons.", "NASA Earth fact sheet."),
    b("bp-047", "How fast does Earth's surface move at the equator as the planet spins, in km/h?", 1670, "km/h", "At the poles you'd hardly move at all.", "Arithmetic from Earth's circumference and day length; NASA."),
    b("bp-048", "About how fast does Earth travel around the Sun, in km/h?", 107000, "km/h", "That's nearly 30 kilometers every second.", "NASA Earth fact sheet, orbital velocity 29.78 km/s."),

    // ---------- Space ----------
    b("bp-049", "How fast does light travel, in kilometers per second?", 299792, "km/s", "It's exactly 299,792,458 meters per second, by definition.", "SI definition of the meter; NIST."),
    b("bp-050", "About how far is the Moon from Earth on average, in kilometers?", 384400, "kilometers", "All the other planets could fit in the gap side by side.", "NASA Moon fact sheet."),
    b("bp-051", "About how far is Earth from the Sun on average, in kilometers?", 149600000, "kilometers", "This distance is called one astronomical unit.", "NASA; International Astronomical Union."),
    b("bp-052", "About how many kilometers are in one light-year?", 9460000000000, "kilometers", "It's the distance light travels in a year.", "International Astronomical Union; NASA."),
    b("bp-053", "About how old is the universe, in years?", 13800000000, "years", "The estimate comes mainly from the cosmic microwave background.", "NASA; Planck Collaboration 2018 results."),
    b("bp-054", "About how old is Earth, in years?", 4540000000, "years", "The oldest meteorites and Moon rocks help pin this down.", "US Geological Survey; Dalrymple, 'The Age of the Earth'."),
    b("bp-055", "How wide is Jupiter at its equator, in kilometers?", 142984, "kilometers", "About 11 Earths would fit across it.", "NASA Jupiter fact sheet."),
    b("bp-056", "How wide is the Moon, in kilometers?", 3475, "kilometers", "That's a little over a quarter of Earth's width.", "NASA Moon fact sheet."),
    b("bp-057", "About how many Earths could fit inside the Sun?", 1300000, "Earths", "That's by volume, if you could pour them in.", "NASA Sun facts."),
    b("bp-058", "About how hot is the surface of the Sun, in °C?", 5500, "°C", "The core is far hotter, about 15 million °C.", "NASA Sun facts."),
    b("bp-059", "About how hot is the core of the Sun, in °C?", 15000000, "°C", "That heat and pressure fuse hydrogen into helium.", "NASA Sun facts."),
    b("bp-060", "How many Earth days long is a year on Mars?", 687, "days", "That's almost two Earth years.", "NASA Mars fact sheet."),
    b("bp-061", "How many Earth years does Neptune take to orbit the Sun once?", 165, "years", "It finished its first full orbit since its discovery in 2011.", "NASA Neptune fact sheet."),
    b("bp-062", "How many Earth years does Jupiter take to orbit the Sun once?", 11.86, "years", "It moves through about one zodiac constellation per year.", "NASA Jupiter fact sheet."),
    b("bp-063", "How far away is Proxima Centauri, the nearest star after the Sun, in light-years?", 4.24, "light-years", "That's about 40 trillion kilometers.", "NASA; European Southern Observatory."),
    b("bp-064", "About how many light-years across is the Milky Way's disk?", 100000, "light-years", "Our Sun sits about halfway out from the center.", "NASA Science, Milky Way."),
    b("bp-065", "How many people have walked on the Moon?", 12, "people", "All on Apollo missions between 1969 and 1972.", "NASA history office."),
    b("bp-066", "About how many kilograms does the International Space Station weigh on Earth?", 420000, "kilograms", "That's about as much as 320 cars.", "NASA, ISS facts and figures."),
    b("bp-067", "About how fast does the International Space Station travel, in km/h?", 28000, "km/h", "That's about 8 kilometers every second.", "NASA, ISS facts and figures."),
    b("bp-068", "About how fast is Voyager 1 moving away from the Sun, in km/h?", 61000, "km/h", "About 17 kilometers per second, in interstellar space.", "NASA JPL Voyager mission status."),
    b("bp-069", "About how many seconds does light take to travel from the Moon to Earth?", 1.3, "seconds", "From the Sun it takes about 8 minutes 20 seconds.", "Arithmetic from the Earth–Moon distance and the speed of light."),
    b("bp-070", "How tall is Olympus Mons on Mars, in kilometers?", 22, "kilometers", "It's the tallest volcano known in the solar system.", "NASA Mars facts; USGS Astrogeology."),

    // ---------- Built things ----------
    b("bp-071", "How tall is the Burj Khalifa in Dubai, in meters?", 828, "meters", "It has been the world's tallest building since it opened in 2010.", "Council on Tall Buildings and Urban Habitat; Burj Khalifa official site."),
    b("bp-072", "How many floors does the Burj Khalifa have?", 163, "floors", "That counts the floors people can use above ground.", "Council on Tall Buildings and Urban Habitat."),
    b("bp-073", "How tall is the Statue of Liberty from its feet to the tip of the torch, in meters?", 46, "meters", "With its pedestal and foundation it's about 93 meters.", "US National Park Service, Statue of Liberty statistics."),
    b("bp-074", "About how tall was the Great Pyramid of Giza when it was finished, in meters?", 146.6, "meters", "It has lost about 8 meters from the top since then.", "Britannica, Pyramids of Giza."),
    b("bp-075", "How long is the main span of San Francisco's Golden Gate Bridge, in meters?", 1280, "meters", "It was the longest suspension span in the world when it opened in 1937.", "Golden Gate Bridge, Highway and Transportation District."),
    b("bp-076", "About how long is the Channel Tunnel between England and France, in kilometers?", 50.5, "kilometers", "About 38 kilometers of it run under the sea.", "Getlink (Eurotunnel); Britannica."),
    b("bp-077", "About how long is the Panama Canal, in kilometers?", 82, "kilometers", "Locks lift ships about 26 meters above sea level.", "Panama Canal Authority."),
    b("bp-078", "About how many kilometers is it from New York City to London, flying direct?", 5570, "kilometers", "A flight takes about seven hours going east.", "Great-circle distance between JFK and Heathrow."),

    // ---------- Measures ----------
    b("bp-079", "How many kilometers long is a marathon?", 42.195, "kilometers", "The odd distance was fixed in 1921 after the 1908 London Olympics route.", "World Athletics; Britannica, marathon."),
    b("bp-080", "How many feet are in a mile?", 5280, "feet", "That's 1,760 yards.", "NIST, US customary units."),
    b("bp-081", "How many meters are in a nautical mile?", 1852, "meters", "It's based on one minute of latitude.", "International Hydrographic Organization; NIST."),
    b("bp-082", "How many liters are in a US gallon?", 3.785, "liters", "A UK gallon is bigger, about 4.546 liters.", "NIST Handbook 44."),
    b("bp-083", "About how many pounds does one US gallon of water weigh?", 8.34, "pounds", "That's at room temperature; it's about 3.78 kilograms.", "US Geological Survey Water Science School."),
    b("bp-084", "How many grams are in one ounce?", 28.35, "grams", "A pound is 16 ounces, or about 454 grams.", "NIST, US customary units."),
    b("bp-085", "How many tablespoons are in one US cup?", 16, "tablespoons", "And there are 3 teaspoons in a tablespoon.", "NIST, cooking measurement equivalents."),
    b("bp-086", "About how many grams of sugar are in a level teaspoon?", 4, "grams", "A 12-ounce can of soda can hold close to 10 teaspoons.", "USDA FoodData Central, granulated sugar."),
    b("bp-087", "How many food calories are in one gram of fat?", 9, "calories", "Protein and carbohydrate each have about 4.", "USDA; Atwater factors."),
    b("bp-088", "How many food calories are in one gram of alcohol?", 7, "calories", "That's nearly as much as fat.", "USDA; Atwater factors."),
    b("bp-089", "What internal temperature should cooked chicken reach to be safe, in °F?", 165, "°F", "That's about 74 °C.", "USDA Food Safety and Inspection Service."),
    b("bp-090", "About what percent of a watermelon is water?", 92, "percent", "Hence the name.", "USDA FoodData Central, watermelon, raw."),
    b("bp-091", "About how many pounds of milk does it take to make one pound of cheddar cheese?", 10, "pounds", "Most of the milk drains away as whey.", "University dairy science extension services."),
    b("bp-092", "How many millimeters wide is a standard bank card?", 85.6, "millimeters", "Bank cards, ID cards, and many licenses share this ISO size.", "ISO/IEC 7810, ID-1 format."),
    b("bp-093", "How many millimeters wide is a sheet of A4 paper?", 210, "millimeters", "It's 297 millimeters tall.", "ISO 216."),
    b("bp-094", "How many square meters is one sheet of A0 paper?", 1, "square meters", "Each size down, A1, A2, and so on, is half the one before.", "ISO 216."),
    b("bp-095", "About how many millimeters thick is a sheet of ordinary printer paper?", 0.1, "millimeters", "A 500-sheet ream is about 5 centimeters tall.", "Paper industry specifications for 80 g/m² paper."),
    b("bp-096", "How many grams does a US nickel weigh?", 5, "grams", "A penny made since 1982 weighs 2.5 grams.", "United States Mint coin specifications."),
    b("bp-097", "How many ridges are around the edge of a US quarter?", 119, "ridges", "A dime has 118.", "United States Mint coin specifications."),
    b("bp-098", "About how many grams does a US dollar bill weigh?", 1, "grams", "So a million dollars in $1 bills weighs about a tonne.", "US Bureau of Engraving and Printing."),

    // ---------- Sport and games ----------
    b("bp-099", "How many meters high is a regulation basketball hoop?", 3.05, "meters", "That's 10 feet, the same since the game began in 1891.", "FIBA and NBA rules."),
    b("bp-100", "About how many liters does an Olympic pool hold at its minimum depth?", 2500000, "liters", "50 by 25 by 2 meters.", "World Aquatics (FINA) facility rules."),
    b("bp-101", "How many players does each rugby union team have on the field?", 15, "players", "Rugby league uses 13 and rugby sevens uses 7.", "World Rugby laws of the game."),
    b("bp-102", "How many meters long is a cricket pitch between the wickets?", 20.12, "meters", "That's 22 yards, an old English measure called a chain.", "MCC Laws of Cricket."),
    b("bp-103", "How many kilograms does a men's shot put weigh?", 7.26, "kilograms", "That's 16 pounds; the women's shot is 4 kilograms.", "World Athletics rules."),
    b("bp-104", "How many meters high is a men's volleyball net?", 2.43, "meters", "The women's net is 2.24 meters.", "FIVB official volleyball rules."),
    b("bp-105", "How many different first moves can White make in chess?", 20, "moves", "16 pawn moves and 4 knight moves.", "Rules of chess; FIDE handbook."),
    b("bp-106", "How many panels are on a classic black-and-white soccer ball?", 32, "panels", "12 pentagons and 20 hexagons.", "Geometry of the truncated icosahedron."),
    b("bp-107", "How many colored stickers are on a standard 3×3 puzzle cube?", 54, "stickers", "9 on each of 6 faces.", "Arithmetic."),
    b("bp-108", "About how many different ways can a standard 3×3 puzzle cube be scrambled?", 43000000000000000000, "positions", "Exactly 43,252,003,274,489,856,000.", "Group theory of the 3×3×3 cube; Rokicki et al. 2010."),
    b("bp-109", "How many dots are there in total on a pair of standard dice?", 42, "dots", "Each die has 1 + 2 + 3 + 4 + 5 + 6 = 21.", "Arithmetic."),
    b("bp-110", "How many black keys does a standard piano have?", 36, "keys", "There are 52 white keys, for 88 in all.", "Piano construction standards."),
    b("bp-111", "How many strings does a concert pedal harp usually have?", 47, "strings", "The red strings are all Cs and the dark ones are all Fs, to help harpists find their place.", "Britannica, harp; major harp makers' specifications."),

    // ---------- Numbers ----------
    b("bp-112", "How many seconds are in a day?", 86400, "seconds", "24 × 60 × 60.", "Arithmetic."),
    b("bp-113", "How many minutes are in a week?", 10080, "minutes", "7 × 24 × 60.", "Arithmetic."),
    b("bp-114", "About how many days is one million seconds?", 11.6, "days", "A billion seconds is nearly 32 years.", "Arithmetic."),
    b("bp-115", "About how many years is one billion seconds?", 31.7, "years", "A trillion seconds is about 31,700 years.", "Arithmetic."),
    b("bp-116", "How many prime numbers are there below 100?", 25, "primes", "From 2 up to 97.", "Arithmetic."),
    b("bp-117", "How many different ways can 10 books be lined up on a shelf?", 3628800, "ways", "That's 10 × 9 × 8 × … × 1, written 10!.", "Arithmetic."),
    b("bp-118", "What is 2 multiplied by itself 20 times (2 to the 20th power)?", 1048576, "", "Just over a million; it's why a megabyte is sometimes 1,048,576 bytes.", "Arithmetic."),
    b("bp-119", "About how many different IPv4 internet addresses are possible?", 4294967296, "addresses", "That's 2 to the 32nd power, which is why the newer IPv6 was needed.", "IETF RFC 791; arithmetic."),
    b("bp-120", "How many pixels are on a 4K UHD screen?", 8294400, "pixels", "3,840 across by 2,160 down.", "ITU-R BT.2020; arithmetic."),
    b("bp-121", "The angles inside a pentagon add up to how many degrees?", 540, "degrees", "Any polygon's angles add up to 180 × (sides − 2).", "Geometry."),
    b("bp-122", "How many faces does an icosahedron have?", 20, "faces", "Each face is a triangle.", "Geometry."),

    // ---------- Science ----------
    b("bp-123", "At what temperature does iron melt, in °C?", 1538, "°C", "Steel melts a bit lower, depending on its mix.", "Royal Society of Chemistry periodic table, iron."),
    b("bp-124", "At what temperature does gold melt, in °C?", 1064, "°C", "Gold is soft enough that pure gold jewelry bends easily.", "Royal Society of Chemistry periodic table, gold."),
    b("bp-125", "How many grams does one cubic centimeter of gold weigh?", 19.3, "grams", "A standard gold bar of about 12.4 kilograms is small enough to hold in two hands.", "Royal Society of Chemistry periodic table, gold."),
    b("bp-126", "How many chemical elements have been named and confirmed?", 118, "elements", "The last four names were approved in 2016.", "IUPAC, periodic table."),
    b("bp-127", "About how fast does sound travel through air at room temperature, in meters per second?", 343, "m/s", "That's about a kilometer every three seconds.", "Physics references, speed of sound at 20 °C."),
    b("bp-128", "What was Usain Bolt's average speed over his 2009 100 m world record, in km/h?", 37.58, "km/h", "He ran it in 9.58 seconds; his top speed was close to 45 km/h.", "World Athletics records; arithmetic."),
    b("bp-129", "About how fast do the fastest nerve signals in the human body travel, in meters per second?", 120, "m/s", "That's over 400 km/h.", "Physiology texts; Britannica, nerve conduction."),
    b("bp-130", "How many official languages does the United Nations have?", 6, "languages", "Arabic, Chinese, English, French, Russian, and Spanish.", "United Nations, official languages.")
  ];
});
