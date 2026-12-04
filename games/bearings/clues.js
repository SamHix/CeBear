/*
 * Bearings: clues for the Clue mode, written for cebear. Each country has
 * three, from vague to nearly a giveaway; a round shows the first and the
 * player can ask for the next two, for fewer points. Clues never name the
 * country itself (the validator checks every name it goes by).
 *
 * Keyed by the country's id in places.js.
 */
(function (root) {
  "use strict";
  var CLUES = {
    // Africa
    "algeria": [
      "Most of it is Sahara desert, and most of its people live along a Mediterranean coast.",
      "It is Africa's largest country by area.",
      "Its capital is Algiers."
    ],
    "democratic-republic-of-the-congo": [
      "It mines most of the world's cobalt.",
      "Africa's second-largest country, with only a short strip of Atlantic coast.",
      "Its capital, Kinshasa, faces another capital across a great river."
    ],
    "egypt": [
      "Almost all its people live close to one river, in a narrow green valley and its delta.",
      "A canal across it links the Mediterranean to the Red Sea.",
      "The Great Pyramid of Giza stands here."
    ],
    "ethiopia": [
      "Coffee is thought to have been discovered here, and it keeps its own calendar.",
      "Africa's most populous landlocked country, in the Horn of Africa.",
      "Its capital is Addis Ababa, home of the African Union."
    ],
    "ghana": [
      "It is one of the world's largest growers of cocoa.",
      "On the Gulf of Guinea, between Côte d'Ivoire and Togo.",
      "Its capital is Accra, and Lake Volta fills much of its east."
    ],
    "kenya": [
      "Its runners have won many Olympic medals in long-distance races.",
      "The equator crosses it, and it borders Tanzania, Uganda, Ethiopia and Somalia, among others.",
      "Its capital is Nairobi, and the Maasai Mara reserve is in its southwest."
    ],
    "libya": [
      "Most of it is desert, and it has Africa's largest proven oil reserves.",
      "It lies on the Mediterranean, between Egypt and Tunisia.",
      "Its capital is Tripoli."
    ],
    "madagascar": [
      "Almost every kind of lemur lives here and nowhere else.",
      "The world's fourth-largest island, off Africa's southeast coast.",
      "Its capital is Antananarivo."
    ],
    "mali": [
      "Mansa Musa, often called the richest person in history, ruled an empire here.",
      "Landlocked in West Africa, with the Niger River curving through it.",
      "Timbuktu is here, and Bamako is its capital."
    ],
    "morocco": [
      "Known for mint tea, tagines, and old walled medinas.",
      "In Africa's northwest corner, it faces Spain across the Strait of Gibraltar.",
      "Marrakesh, Fez and Casablanca are among its cities."
    ],
    "mozambique": [
      "Its flag shows a rifle.",
      "On Africa's southeast coast, facing Madagascar across a wide channel.",
      "Its capital is Maputo."
    ],
    "namibia": [
      "Its coastal desert is thought to be the oldest desert on Earth.",
      "On Africa's southwest coast, between Angola and South Africa.",
      "The red dunes of Sossusvlei and the Skeleton Coast are here."
    ],
    "nigeria": [
      "Its film industry, nicknamed Nollywood, is one of the largest in the world.",
      "Africa's most populous country, on the Gulf of Guinea.",
      "Lagos is its largest city, and Abuja is its capital."
    ],
    "rwanda": [
      "It is known as the land of a thousand hills.",
      "Small and landlocked, between Uganda and Burundi.",
      "Its capital is Kigali, and mountain gorillas live in its northwest."
    ],
    "senegal": [
      "Its capital sits on the westernmost point of mainland Africa.",
      "On Africa's Atlantic coast, almost wrapped around the Gambia.",
      "Its capital is Dakar."
    ],
    "somalia": [
      "It is said to have more camels than any other country.",
      "It has the longest coastline of mainland Africa, around the Horn of Africa.",
      "Its capital is Mogadishu."
    ],
    "south-africa": [
      "It has three capital cities, one for each branch of government.",
      "At the southern tip of the continent, where the Atlantic meets the Indian Ocean.",
      "Table Mountain rises above Cape Town."
    ],
    "sudan": [
      "It has more ancient pyramids than Egypt.",
      "It lies just south of Egypt, with a coast on the Red Sea.",
      "The Blue Nile and the White Nile meet at Khartoum."
    ],
    "tanzania": [
      "Its plains host one of the largest animal migrations on Earth.",
      "On Africa's east coast, it includes the island of Zanzibar.",
      "Mount Kilimanjaro, Africa's highest peak, is here."
    ],
    "tunisia": [
      "Desert villages here were used as filming locations for Star Wars.",
      "Africa's northernmost country, between Algeria and Libya.",
      "The ruins of Carthage are near its capital, Tunis."
    ],
    "uganda": [
      "About half of the world's mountain gorillas live here.",
      "Landlocked in East Africa, on the northern shores of Lake Victoria.",
      "Its capital is Kampala, and the Nile leaves Lake Victoria here."
    ],
    "zambia": [
      "It is one of Africa's largest copper producers.",
      "Landlocked in southern Africa, it is named after the river on its southern border.",
      "Victoria Falls is on its border with Zimbabwe, and Lusaka is its capital."
    ],
    "zimbabwe": [
      "Its name comes from the Shona words for \"houses of stone\".",
      "Landlocked in southern Africa, between the Zambezi and Limpopo rivers.",
      "Victoria Falls is on its border with Zambia, and Harare is its capital."
    ],
    // The Americas
    "argentina": [
      "Its gauchos herd cattle, and grilled beef is at the heart of its cooking.",
      "It stretches over 3,500 km from the subtropics to Tierra del Fuego, with Chile to the west.",
      "Aconcagua, the highest peak in the Americas, and the city of Buenos Aires are here."
    ],
    "bolivia": [
      "Llamas and alpacas graze its high plateau, the Altiplano.",
      "One of only two landlocked countries in South America.",
      "The Salar de Uyuni, the world's largest salt flat, is here."
    ],
    "brazil": [
      "It grows more coffee than any other country.",
      "The only country in South America where Portuguese is the official language.",
      "Rio de Janeiro and most of the Amazon rainforest are here."
    ],
    "canada": [
      "It has the longest coastline of any country.",
      "The world's second-largest country by area, with English and French as official languages.",
      "Its capital is Ottawa, and Toronto is its largest city."
    ],
    "chile": [
      "It produces more copper than any other country.",
      "Long and narrow, it runs about 4,300 km down South America's Pacific coast.",
      "The Atacama Desert and Easter Island belong to it."
    ],
    "colombia": [
      "A major coffee grower, and the world's leading source of emeralds.",
      "The only South American country with coasts on both the Pacific and the Caribbean.",
      "Its capital is Bogotá, high in the Andes."
    ],
    "costa-rica": [
      "It abolished its army in 1948.",
      "In Central America, between Nicaragua and Panama, with coasts on two oceans.",
      "Its capital is San José."
    ],
    "cuba": [
      "Famous for cigars, rum, and 1950s cars still driving its streets.",
      "The largest island in the Caribbean, about 150 km south of Florida.",
      "Its capital is Havana."
    ],
    "dominican-republic": [
      "Baseball is its national passion, and many of its players reach the US major leagues.",
      "It takes up the eastern part of the island of Hispaniola.",
      "Its capital, Santo Domingo, is the oldest city founded by Europeans in the Americas that is still lived in."
    ],
    "ecuador": [
      "The Panama hat is actually woven here.",
      "Its name is the Spanish word for the line that crosses it.",
      "The Galápagos Islands belong to it."
    ],
    "greenland": [
      "About four-fifths of it lies under an ice sheet.",
      "The world's largest island, between the Arctic and Atlantic oceans.",
      "Its capital is Nuuk, and it is part of the Kingdom of Denmark."
    ],
    "guatemala": [
      "Many of its people speak Mayan languages.",
      "In Central America, it borders Mexico, Belize, Honduras and El Salvador.",
      "The ancient Maya city of Tikal is here."
    ],
    "haiti": [
      "After a revolt by enslaved people, it became the first independent nation in the Caribbean, in 1804.",
      "It takes up the western part of the island of Hispaniola.",
      "Its capital is Port-au-Prince."
    ],
    "jamaica": [
      "Reggae music was born here.",
      "A Caribbean island, south of Cuba.",
      "Its capital is Kingston, and Usain Bolt grew up here."
    ],
    "mexico": [
      "Tacos, mariachi bands and the Day of the Dead come from here.",
      "It borders the United States to the north, and Guatemala and Belize to the south.",
      "The pyramids of Teotihuacan and Chichén Itzá are here."
    ],
    "panama": [
      "A famous straw hat is named after it, though the hat is made in Ecuador.",
      "A narrow isthmus joining Central America to South America.",
      "A canal across it links the Atlantic and Pacific oceans."
    ],
    "paraguay": [
      "Most of its people speak Guaraní, an Indigenous language, as well as Spanish.",
      "Landlocked in South America, between Argentina, Brazil and Bolivia.",
      "Its capital is Asunción, and the Itaipu Dam is on its border with Brazil."
    ],
    "peru": [
      "Potatoes were first farmed in its part of the Andes.",
      "On South America's Pacific coast, between Ecuador and Chile.",
      "Machu Picchu is here."
    ],
    "united-states": [
      "Its film industry is centered on Hollywood.",
      "It borders Canada and Mexico, with coasts on the Atlantic and the Pacific.",
      "The Statue of Liberty and the Grand Canyon are here."
    ],
    "uruguay": [
      "It hosted and won the first football World Cup, in 1930.",
      "On the Río de la Plata, between Argentina and Brazil.",
      "Its capital is Montevideo."
    ],
    "venezuela": [
      "It has the largest proven oil reserves in the world.",
      "On South America's Caribbean coast, between Colombia and Guyana.",
      "Angel Falls, the world's highest waterfall, is here."
    ],
    // Asia
    "afghanistan": [
      "Landlocked and mountainous, it sat on old caravan routes between Persia, India and Central Asia.",
      "The Hindu Kush runs across it, and it borders Pakistan, Iran and four other countries.",
      "Its capital is Kabul."
    ],
    "bangladesh": [
      "It is one of the world's biggest makers of clothing for export.",
      "The Ganges and Brahmaputra form a vast delta here, almost surrounded by India.",
      "Its capital is Dhaka."
    ],
    "cambodia": [
      "An ancient temple appears on its national flag.",
      "It lies between Thailand, Laos and Vietnam, around a great lake, the Tonlé Sap.",
      "Angkor Wat is here."
    ],
    "china": [
      "It borders fourteen countries.",
      "The Yangtze and the Yellow River cross it on their way east to the sea.",
      "The Great Wall and the Forbidden City are here."
    ],
    "georgia": [
      "It has made wine for about 8,000 years, aged in clay jars buried in the ground.",
      "In the Caucasus, between the Black Sea, Russia and Turkey.",
      "Its capital is Tbilisi."
    ],
    "india": [
      "It has had the world's largest population since 2023.",
      "The Himalayas run along its north, and the Ganges flows across its plains.",
      "The Taj Mahal stands in Agra."
    ],
    "indonesia": [
      "More Muslims live here than in any other country.",
      "An archipelago of more than 17,000 islands, straddling the equator.",
      "Java, Sumatra and Bali are among its islands."
    ],
    "iran": [
      "Persian carpets and Persian poetry come from here, and Persian is its official language.",
      "It lies between the Caspian Sea and the Gulf of Oman, with Iraq to its west.",
      "Its capital is Tehran."
    ],
    "iraq": [
      "Some of the world's first cities, and some of its first writing, came from here.",
      "The Tigris and the Euphrates flow through it to the Gulf.",
      "Its capital is Baghdad."
    ],
    "japan": [
      "Known for sushi, anime, and the world's first high-speed railway line.",
      "An island chain off the east coast of Asia, with four main islands.",
      "Mount Fuji is its highest peak, and Tokyo is its capital."
    ],
    "jordan": [
      "Its only coastline is a short stretch at the head of the Gulf of Aqaba.",
      "The Dead Sea, the lowest place on land, lies on its western edge.",
      "Petra, a city carved into rose-red rock, is here."
    ],
    "kazakhstan": [
      "It is the world's largest landlocked country.",
      "It lies between Russia and China, stretching east from the Caspian Sea.",
      "The Baikonur Cosmodrome, where Yuri Gagarin's flight began, is here."
    ],
    "lebanon": [
      "A cedar tree appears on its flag.",
      "A small country on the eastern Mediterranean, between Syria and Israel.",
      "Its capital is Beirut."
    ],
    "malaysia": [
      "It is one of the world's biggest producers of palm oil.",
      "It is in two parts: one on a peninsula south of Thailand, one on the island of Borneo.",
      "The Petronas Towers stand in Kuala Lumpur."
    ],
    "mongolia": [
      "Many of its people still live as herders, in round felt tents called gers.",
      "Landlocked between Russia and China, it takes in much of the Gobi Desert.",
      "Its capital is Ulaanbaatar, and Genghis Khan founded his empire here."
    ],
    "myanmar": [
      "Many of its people wear a wrapped skirt called a longyi.",
      "It lies between India, China and Thailand, on the Bay of Bengal.",
      "The temples of Bagan and the city of Yangon are here."
    ],
    "nepal": [
      "Its flag is the only national flag that isn't a rectangle.",
      "A landlocked Himalayan country between India and China.",
      "Mount Everest stands on its northern border."
    ],
    "north-korea": [
      "It is one of the most closed-off countries in the world.",
      "It takes up the northern half of a peninsula, bordering China and Russia.",
      "Its capital is Pyongyang."
    ],
    "oman": [
      "Frankincense trees grow in its southern hills.",
      "On the southeastern corner of the Arabian Peninsula, beside the Strait of Hormuz.",
      "Its capital is Muscat."
    ],
    "pakistan": [
      "Cricket is its most popular sport, and Urdu is its national language.",
      "The Indus River runs its length to the Arabian Sea, with Afghanistan and Iran to its west.",
      "Karachi is its largest city, and Islamabad is its capital."
    ],
    "philippines": [
      "Brightly painted shared minibuses called jeepneys crowd its city streets.",
      "An archipelago of more than 7,000 islands in the western Pacific.",
      "Its capital is Manila."
    ],
    "qatar": [
      "It hosted the 2022 men's football World Cup.",
      "A small peninsula jutting north into the Gulf.",
      "Its capital is Doha."
    ],
    "saudi-arabia": [
      "It is home to the two holiest cities of Islam.",
      "It covers most of a large peninsula, between the Red Sea and the Gulf.",
      "Its capital is Riyadh, and Mecca is in its west."
    ],
    "singapore": [
      "Selling chewing gum is banned here, except for some kinds sold for health.",
      "A city-state on an island off the southern tip of the Malay Peninsula.",
      "The Marina Bay Sands hotel overlooks its harbor."
    ],
    "south-korea": [
      "K-pop and kimchi come from here.",
      "It takes up the southern half of a peninsula, with a heavily guarded border to the north.",
      "Its capital is Seoul."
    ],
    "sri-lanka": [
      "It is one of the world's biggest exporters of tea, and a leading grower of cinnamon.",
      "A teardrop-shaped island off the southern tip of India.",
      "It was called Ceylon until 1972, and Colombo is its largest city."
    ],
    "thailand": [
      "It is the only country in Southeast Asia never colonized by a European power.",
      "It lies between Myanmar, Laos, Cambodia and Malaysia, with a long southern peninsula.",
      "Its capital is Bangkok."
    ],
    "turkey": [
      "Its empire once ruled much of southeastern Europe, the Middle East and North Africa.",
      "It spans two continents: a small part is in Europe, and most is in Asia.",
      "Istanbul is its largest city, and Ankara is its capital."
    ],
    "united-arab-emirates": [
      "The world's tallest building stands here.",
      "A federation of seven monarchies on the Gulf.",
      "Dubai and Abu Dhabi are its best-known cities."
    ],
    "uzbekistan": [
      "Its cities were stops on the Silk Road, with blue-tiled domes and old religious schools.",
      "One of only two doubly landlocked countries in the world, in Central Asia.",
      "Samarkand and Bukhara are here."
    ],
    "vietnam": [
      "Pho, a noodle soup, is its best-known dish.",
      "Long and S-shaped, it runs down the eastern side of the Indochinese Peninsula.",
      "Ha Long Bay and Ho Chi Minh City are here."
    ],
    // Europe
    "austria": [
      "Mozart was born in one of its cities, and the waltz grew up in its ballrooms.",
      "A landlocked Alpine country bordering Germany, Italy, Switzerland and five others.",
      "The Danube flows through its capital, Vienna."
    ],
    "belgium": [
      "Known for chocolate, waffles and fries, and home to many European Union offices.",
      "It has three official languages: Dutch, French and German.",
      "Its capital, Brussels, is home to NATO's headquarters."
    ],
    "bulgaria": [
      "Roses are grown in one of its valleys for perfume oil.",
      "On the Black Sea, south of Romania across the Danube.",
      "Its capital is Sofia."
    ],
    "croatia": [
      "The necktie is said to come from the scarves its soldiers wore.",
      "Its long Adriatic coast has more than a thousand islands.",
      "Dubrovnik and Split are on its coast, and Zagreb is its capital."
    ],
    "czechia": [
      "Its people drink more beer per person than any other country's.",
      "A landlocked country in central Europe, made up of Bohemia, Moravia and part of Silesia.",
      "Its capital is Prague."
    ],
    "denmark": [
      "LEGO bricks were invented here.",
      "Made up of the Jutland peninsula and hundreds of islands, it borders only Germany by land.",
      "Its capital, Copenhagen, faces Sweden across a strait spanned by a bridge."
    ],
    "finland": [
      "A land of saunas, and of tens of thousands of lakes.",
      "It borders Sweden, Norway and Russia, and its far north lies inside the Arctic Circle.",
      "Its capital is Helsinki."
    ],
    "france": [
      "More international tourists visit it than any other country.",
      "In Europe it borders Spain, Italy, Germany and five other countries.",
      "The Eiffel Tower stands in its capital, Paris."
    ],
    "germany": [
      "More people live here than in any other country of the European Union.",
      "It borders nine countries, from Denmark in the north to Switzerland and Austria in the south.",
      "Its capital is Berlin, and Cologne stands on the Rhine."
    ],
    "greece": [
      "The ancient Olympic Games were held here.",
      "It has thousands of islands, spread across the Aegean and Ionian seas.",
      "The Parthenon stands above its capital, Athens."
    ],
    "hungary": [
      "Paprika is its signature spice, and goulash its best-known dish.",
      "A landlocked country in central Europe, with the Danube flowing through it.",
      "Its capital, Budapest, grew from towns on both banks of the Danube."
    ],
    "iceland": [
      "Heat from underground warms most of its homes.",
      "A volcanic island in the North Atlantic, just south of the Arctic Circle.",
      "Its capital is Reykjavík."
    ],
    "ireland": [
      "Its national symbols include the harp and the shamrock.",
      "It takes up most of an island, west of Great Britain.",
      "Its capital is Dublin."
    ],
    "italy": [
      "Pizza, opera and the Renaissance all began here.",
      "A boot-shaped peninsula reaching into the Mediterranean, with Sicily off its toe.",
      "The Colosseum stands in its capital, Rome."
    ],
    "malta": [
      "Its language is the only Semitic language that is an official language of the European Union.",
      "A small island country in the Mediterranean, south of Sicily.",
      "Its capital is Valletta."
    ],
    "netherlands": [
      "Famous for tulips, windmills and bicycles.",
      "About a quarter of it lies below sea level, behind dikes.",
      "Its capital is Amsterdam, and Rotterdam has Europe's busiest port."
    ],
    "norway": [
      "Oil and gas made it one of the richest countries, with a huge national savings fund.",
      "Its long western coast is cut by deep fjords, and it borders Sweden.",
      "Its capital is Oslo."
    ],
    "poland": [
      "Marie Curie and Copernicus were both born here.",
      "It lies on the Baltic Sea, between Germany to the west and Belarus and Ukraine to the east.",
      "Its capital is Warsaw, and Kraków was once its royal capital."
    ],
    "portugal": [
      "Its sailors led Europe's age of discovery, reaching India by sea in 1498.",
      "On the west coast of the Iberian Peninsula, it borders only Spain.",
      "Its capital is Lisbon."
    ],
    "romania": [
      "Its language comes from Latin, while most of its neighbors speak Slavic languages or Hungarian.",
      "The Carpathian Mountains curve through it, and the Danube reaches the Black Sea here.",
      "Transylvania and the capital, Bucharest, are here."
    ],
    "russia": [
      "A railway across it runs more than 9,000 km from one end to the other.",
      "The largest country in the world, spanning eleven time zones.",
      "Its capital is Moscow."
    ],
    "spain": [
      "Flamenco and paella come from here.",
      "It shares the Iberian Peninsula with Portugal and borders France across the Pyrenees.",
      "Its capital is Madrid, and Barcelona is its second city."
    ],
    "sweden": [
      "IKEA and the Nobel Prizes come from here.",
      "It shares the Scandinavian Peninsula with Norway, and is larger than it, with Finland to its east.",
      "Its capital is Stockholm."
    ],
    "switzerland": [
      "Famous for banking, watchmaking, and staying neutral in wartime.",
      "A landlocked Alpine country with four national languages, including Romansh.",
      "The Matterhorn is on its border with Italy, and Zurich and Geneva are among its cities."
    ],
    "ukraine": [
      "Its rich black soil made it one of the world's great grain exporters.",
      "Europe's second-largest country by area, on the Black Sea.",
      "Its capital is Kyiv."
    ],
    "united-kingdom": [
      "Its monarch is also head of state of several other countries, such as Canada and Australia.",
      "Made up of four nations, it shares a land border with Ireland.",
      "Big Ben and the Tower of London are in its capital."
    ],
    // Oceania
    "australia": [
      "Koalas and wombats live in the wild here and nowhere else.",
      "Most of its people live near the coast, far from a dry interior of desert and scrub.",
      "The Great Barrier Reef lies off its northeast coast."
    ],
    "fiji": [
      "Its rugby sevens team has won Olympic gold.",
      "An island nation of more than 300 islands in the South Pacific.",
      "Its capital is Suva."
    ],
    "new-zealand": [
      "In 1893 it became the first self-governing country where women could vote in national elections.",
      "Two main islands in the southwest Pacific, about 2,000 km east of Australia.",
      "Auckland is its largest city, and Wellington is its capital."
    ]
  };
  if (typeof module === "object" && module.exports) module.exports = CLUES;
  else root.CB_BEARINGS_CLUES = CLUES;
})(typeof self !== "undefined" ? self : this);
