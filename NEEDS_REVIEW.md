# Needs review

These are facts and choices I couldn't settle with certainty, so I left them out, worded them cautiously, or want a person to check them. Each entry says what was done about it.

## Left out of Bearings on purpose

These names or places are disputed, or their naming is contested. They aren't in any mode's pool.

- **Water.** Sea of Japan / East Sea, Persian Gulf / Arabian Gulf, Gulf of Mexico (renamed in some official US usage in 2025), and the South China Sea (overlapping claims). The Sea of Azov is also left out, because who controls its coast is disputed. The validator fails any water name or fact that uses one of these names.
- **Islands.** Falkland Islands / Islas Malvinas, the Kuril Islands, the Spratly and Paracel Islands, Senkaku / Diaoyu, Dokdo / Takeshima, and Taiwan. Also left out: the Chagos Archipelago (sovereignty agreed to pass to Mauritius, not yet settled when this was written), South Georgia and the South Sandwich Islands (claimed by Argentina), Socotra (contested control within Yemen), Mayotte (claimed by Comoros), Bougainville (moving toward independence from Papua New Guinea), the islands of Antarctica (under territorial claims), and Fraser Island (renamed K'gari in 2023, and both names are in use). The validator fails any island name or fact that uses one of these names.
- **Capitals.** The Capital mode has no round for these countries:
  - *Split between cities:* Bolivia (Sucre and La Paz), South Africa (Pretoria, Cape Town and Bloemfontein), the Netherlands (Amsterdam, with the government in The Hague), Benin (Porto-Novo and Cotonou), Côte d'Ivoire (Yamoussoukro and Abidjan), Sri Lanka (Sri Jayawardenepura Kotte and Colombo), Malaysia (Kuala Lumpur and Putrajaya), Eswatini (Mbabane and Lobamba).
  - *Moved, or moving:* Tanzania (Dodoma; Natural Earth still marks Dar es Salaam), Burundi (Gitega; Natural Earth marks Bujumbura), Myanmar (Naypyidaw), Indonesia (Nusantara), Egypt (the New Administrative Capital), Equatorial Guinea (Ciudad de la Paz), Palau (Ngerulmud, in Melekeok state).
  - *Disputed or held by rival governments:* Israel, Palestine, Kosovo, Taiwan, Somaliland, Western Sahara, Yemen, Sudan, and Cyprus (Nicosia is divided).
  - *No capital in law, or the capital is the whole country:* Switzerland (Bern is the "federal city"), Monaco, Singapore, Vatican City.
  - South Sudan has no Country round either, so it has no Capital round.
- **Capitals kept, worth a check.** Tarawa (Kiribati; often given as South Tarawa), Podgorica (Montenegro; Cetinje keeps the title of old royal capital), Tripoli (Libya; rival governments, but Tripoli is the capital both name). New Delhi is its own round, at Natural Earth's point, and City no longer asks for Delhi.

## Facts written for new capitals

Thirty-five capitals that weren't already cities in Bearings got a one-line fact (in `games/bearings/places.js`, under `capitals`). Each states something I'm confident of (a river, a coast, an island, a founding date). Worth a second look: Belmopan (built after Hurricane Hattie in 1961), Lilongwe (capital from 1975), Nouakchott (chosen as capital in the late 1950s), and Andorra la Vella ("about 1,000 m", Europe's highest capital).

## Neutral wording in facts

Facts that named a contested sea now avoid it: "the Gulf" for the Persian / Arabian Gulf (Bahrain, Iran, Kuwait, Qatar), and other wording for the UAE, Abu Dhabi, Mérida (Gulf of Mexico) and Vladivostok (Sea of Japan / East Sea).

## Water mode

- **Shapes are Natural Earth's.** Where a sea ends is a convention, and Natural Earth's lines don't always match the International Hydrographic Organization's. A pin is scored against Natural Earth's shape, and the result draws that shape, so what you see is what was scored.
- **Left out for the data, not the name:** the Drake Passage (Natural Earth's shape has no area at this scale).
- **Lake Maracaibo** is in Natural Earth's marine areas rather than its lakes; it's used from there.
- **Facts worth a second look:** the Southern Ocean ("carried by the largest ocean current on Earth"), Lake Baikal, Lake Titicaca, Lake Volta ("one of the largest reservoirs in the world by area") and the Bay of Fundy (tides). Each is something I'm confident of, but they're the claims most worth checking.

## Island mode

- **Island groups are Natural Earth's envelopes.** For a group (the Azores, the Galápagos, Polynesia), Natural Earth draws an outline around the islands and the sea between them, and a pin anywhere inside it counts. The result draws that outline, so what you see is what was scored.
- **Islands named like a country round are left out** (Iceland, Madagascar, Cuba, Sri Lanka, Jamaica, Cyprus, Malta, Mauritius, Puerto Rico, Greenland, Ireland, Trinidad, and island countries as groups, such as Japan or Fiji), so Island never repeats a Country round. The validator fails any island that shares a country round's name.
- **Natural Earth "islands" that aren't** are left out: Labrador, Nova Scotia, the Darién Gap and the Peloponnese.
- **Facts worth a second look:** Banks Island ("a large share of the world's musk oxen"), Marajó ("about the size of Switzerland"), the Bijagós ("about 88 islands"), the Marquesas ("among the island groups farthest from any continent"), the Tuamotus ("the largest chain of atolls in the world") and the Aleutians ("about 1,900 km").

## Mountains and rivers mode

- **River lines end where Natural Earth's do.** Natural Earth stops a river's line where it widens into an estuary. The Amazon's line ends near Almeirim, about 300 km above the open mouth, and the Congo's near Matadi, about 100 km above its mouth; a pin in either estuary scores by its distance to the drawn line. The build checks every other river reaches within 60 km of its mouth or confluence (80 km for the Elbe, 100 km for the Mekong's delta).
- **Left out for the data:** the St. Lawrence, Hudson, Uruguay and Yenisey (their lines stop well short of their mouths), and stretches Natural Earth labels wrongly (a stretch of the Snake is labelled "Columbia"; rivers are chosen by Natural Earth's river number, not by name).
- **Left out on purpose:** Antarctica's ranges and peaks (under territorial claims), Yu Shan (Taiwan), Paektu-san / Changbai (named differently across a border), the Jordan. Peaks in Kashmir (K2, Nanga Parbat) name the range, not a country.
- **Peak positions** are Natural Earth's elevation points, which can sit a few kilometres from the true summit (Everest's is about 4.5 km off). Full marks reach 15 km, so this doesn't cost points.
- **Facts worth a second look:** the Amazon ("about a fifth of all the river water reaching the oceans"), the Mississippi ("about two-fifths of the contiguous United States"), the Danube ("ten countries"), the Nile ("eleven countries"), the Congo ("the deepest river in the world"), Gangkhar Puensum ("thought to be the highest unclimbed mountain"), Mount Pinatubo ("cooled the whole planet slightly for about a year"), and the Rocky Mountains ("about 4,800 km").

## Flag mode

- **Flags are drawn from shape descriptions** in `games/bearings/flags.js`, not copied from any image. Stripe order, colors and official ratios were checked by eye and by a pixel comparison against an MIT-licensed reference set (`country-flag-icons`, used offline only and not shipped). Star and disc sizes and positions were matched to that set where I didn't know the official construction sheet. These are worth a closer look: the stars of Somalia, Myanmar, Burkina Faso, Ghana, Cameroon, Senegal, Panama, Chile, Djibouti and Guinea-Bissau; the discs of Niger, Palau and North Korea; Georgia's four small crosses, which are drawn as plain crosses rather than their flared shape; and the width of Trinidad and Tobago's diagonal band.
- **Shades are approximate.** Colors follow commonly published values, but many countries define their colors loosely or in other systems (Pantone, CMYK).
- **Left out:** flags with coats of arms, seals, writing or detailed emblems (most of the world); near-identical pairs (Chad and Romania, Indonesia and Monaco, Luxembourg against the Netherlands, so none of those five is asked); Syria (its national flag changed after the change of government in December 2024, and sources still differ).
- **Color is the main clue.** Many flags differ only in color or stripe order (Ireland and Côte d'Ivoire, Mali and Guinea). Each round shows a written description of the flag under the question ("Three vertical stripes: green, white, and orange."), so colorblind players can play it; screen readers hear the same description from the picture.

## Clue mode

All 312 clues (104 countries, three each, in `games/bearings/clues.js`) were written for cebear from facts I'm confident of. The validator fails any clue that names its own country, one of its other names, or a word for its people or language. These are the claims most worth a second look:

- **Records and rankings that can change:** Czechia (most beer per person), Somalia ("said to have" the most camels), Chile (largest copper producer), Brazil (largest coffee grower), Colombia (leading emerald source), DR Congo (most of the world's cobalt), Ghana (one of the largest cocoa growers), Malaysia (palm oil), Bangladesh (clothing exports), Venezuela (largest proven oil reserves), Libya (Africa's largest proven oil reserves), France (most international tourists), India (largest population since 2023), Uganda (about half the world's mountain gorillas), Sudan (more pyramids than Egypt).
- **History and firsts:** Costa Rica abolished its army in 1948; New Zealand's women's vote in 1893; Haiti's independence in 1804; Japan's first high-speed railway; Thailand never colonized by a European power; Santo Domingo as the oldest European-founded city in the Americas still lived in; Mansa Musa "often called the richest person in history".
- **Other details:** Zimbabwe's name from the Shona for "houses of stone"; Georgia's 8,000 years of wine-making; Namibia's coastal desert as the oldest on Earth; Singapore's chewing gum rule; Nepal's flag as the only non-rectangular national flag; the United Kingdom's monarch as head of state of "several other countries".
- **Left out on purpose:** clues that would need a contested sea name, and clues about borders under dispute (Kashmir). Sudan's clues avoid naming a capital (see Capitals above).

## Hightail

Hightail has no facts in it, but some design choices deserve a look:

- **The jump numbers differ from PLAN.md.** The plan's own numbers disagreed with each other (its takeoff speed alone rose higher than it said a full jump should). The game uses a 900 px/s takeoff, a 0.08–0.18 s hold, and a 560 px/s cut, which give a tap about 120 px and a full jump about 210 px. See the header of `games/hightail/hightail-config.js`.
- **Distance in stats** counts one point as one metre (40 px). That's a game unit, not a claim about how fast bears run.
- **The Daily Run counts as "done" for the home page after one run,** with the day's best shown on the card. Later tries still improve the best. The site's streak and week tracker count the day from the first finished run.
- **Practice runs can start up to 2,000 points in.** By about 1,000 points every obstacle type is in play and the bear is at top speed, so later starts would only change the scenery.

## Stature

Every object has a source in `games/stature/stature-objects.js`. These are the ones where sources disagree, the value is a typical figure rather than a fixed one, or a claim deserves a second look. Each has a reason, and none is a guess.

- **The name "Stature".** I can't search trademarks from here; worth checking before the site is promoted.
- **Typical sizes, not fixed ones.** These vary between individuals, brands or sources, so the game uses a representative value and says so in its note:
  - *Body and cells:* white blood cell 12 µm (sources give 10–15), hair 75 µm (50–100), heart 12 cm, femur 48 cm, brain 167 mm long, foot 26.3 cm.
  - *Animals:* cat flea 2.5 mm (females; males are smaller), blue whale 25 m, Great Dane 0.8 m (the standards set a minimum, not a size), Chihuahua 0.2 m (its standard sets weight, not height), newborn giraffe 1.8 m, newborn elephant 1 m, newborn blue whale 7 m.
  - *Food and home:* hen's egg 57 mm, spaghetti 25 cm, baguette 65 cm, claw hammer 33 cm, wine bottle, violin, dining table, marble, oil drum, skateboard, flying disc, tortilla, contact lens 14 mm.
  - *Vehicles:* road bike 1.72 m, family car 4.3 m (class average), school bus 12.2 m, double-decker bus 4.4 m, monster truck tire.
  - *Other:* phone box, ostrich eye.
- **Figures that differ between sources or have changed:**
  - Giraffatitan 13.27 m (the 2007 Berlin remount).
  - Taj Mahal 73 m (sources give 73–75, depending on the finial).
  - Mont Blanc 4,806 m (it is re-measured every two years and moves).
  - Mauna Kea 10,210 m from base to peak.
  - El Capitan 914 m (the Park Service says "about 3,000 ft").
  - Olympus Mons 600 km wide (some give 624 km).
  - Hyperion 116.07 m (the 2019 measurement; it is still growing).
  - Milky Way 100,000 light-years (NASA's figure; newer studies suggest it is larger).
  - Sirius A at 1.711 times the Sun's radius.
  - A typical neutron star 20 km across.
  - Sagittarius A*'s event horizon of 24.5 million km, worked out from its mass.
  - 16-car N700 Shinkansen 404.7 m.
  - The Shard 309.6 m to its tip (the CTBUH lists 306 m as its architectural height).
  - Cologne Cathedral's west front drawn 61.5 m wide.
  - Tower Bridge's 244 m length, used only for the drawing.
  - Angkor Wat's central tower about 65 m.
  - Lincoln statue 5.8 m (the Park Service's 19 ft for the seated figure).
- **Claims to check:**
  - Rafflesia about 1 m across.
  - A poppy head with over 1,000 seeds.
  - Sesame seed 3.5 mm.
  - An acorn measured with its cap, and oaks fruiting at about 40 years.
  - A CD's 74 minutes chosen for Beethoven's Ninth (worded "often said").
  - The wind turbine's "one turn powers a UK home for two days" (worded as the maker's claim).
  - The Great Barrier Reef as the largest structure built by living things.
  - Valles Marineris spanning about as far as the US coast to coast.
  - Spruce Goose's single 1947 flight "about a mile".
  - Seawise Giant's five names.
  - Ingenuity's 72 flights.
  - The Willis Tower Ledge at 412 m.
- **Left out on purpose, because the size is ambiguous** (which end? which version?): the Great Wall of China, the Panama Canal, yeast cells, a basketball hoop and rim, rugby posts, a golf hole, a roll of duct tape, and Sputnik (its 0.58 m sphere can't be drawn honestly with its 2.9 m antennas).

## Ballpark

Ballpark grew from 130 to 356 questions (bp-131 to bp-356 are new). Every answer has a source in its `notes`, and the game scores on a log scale, so being a few percent off doesn't change a score much. These are the figures where sources disagree, or where the number is an estimate rather than a measurement:

- **Estimates that vary by source:**
  - Water to produce 1 kg of beef, 15,400 L, and one cup of coffee, 140 L (Water Footprint Network averages; other studies differ a lot).
  - Flowers visited for a pound of honey, 2 million (the National Honey Board's figure).
  - Peanuts in a 12-ounce jar of peanut butter, 540 (the National Peanut Board's figure).
  - Caffeine in 8 oz of brewed coffee, 95 mg (USDA; real cups range from about 80 to 100 or more).
  - Folds before a US banknote tears, 4,000 (the Bureau of Engraving and Printing's figure).
  - Life-size terracotta warriors, about 8,000 (an estimate; much of the site is unexcavated).
  - Titanic deaths, 1,500 (counts run from about 1,490 to 1,517).
- **Figures sources give slightly differently:**
  - Lake Victoria, 68,800 km² (sources range from about 59,900 to 69,500).
  - The Nile, 6,650 km (its length, and whether it beats the Amazon, is disputed).
  - The Oregon Trail, 2,170 miles (the Park Service's figure for the historic trail; "about 2,000 miles" is also common).
  - Shakespeare's plays, 38 (37 to 39, depending on shared and lost plays).
  - The Gettysburg Address, about 270 words (the five copies run from 268 to 272).
  - Surviving Gutenberg Bibles, 49 (some counts say 48).
  - Mayflower passengers, 102.
  - The Berlin Wall around West Berlin, 155 km.
  - The Bering Strait, 82 km, and the Strait of Gibraltar, 13 km, at their narrowest (some give 85 km and 14 km).
  - Water boiling on Everest's summit, about 70 °C (68 to 71 °C, with the weather).
  - Popcorn popping at about 180 °C.
  - A Parmigiano Reggiano wheel, about 40 kg.
  - An ice hockey puck, about 165 g (the rules allow 156 to 170 g).
  - Champagne at about 6 times normal air pressure (5 to 6 bar).
- **Wording to check:**
  - The Hundred Years' War "with long truces along the way".
  - Ben Nevis's summit "in cloud on most days of the year".
  - Hawaii's Big Island being "larger than all the others put together".
  - Lake Titicaca as "the highest lake that large ships can sail on".
- **Left out on purpose:** current prices, populations, record times, how many countries use the euro, and which US coins are still minted, because they change.
