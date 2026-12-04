/*
 * Compares each flag in games/bearings/flags.js with a reference set, and
 * writes a contact sheet to look over by eye. A developer check only; the
 * reference set is never shipped.
 *
 *   npm install --prefix /tmp/flagref country-flag-icons   (MIT license)
 *   node scripts/check-bearings-flags.js /tmp/flagref/node_modules/country-flag-icons/3x2
 *
 * Prints, per flag, the share of pixels whose broad color differs, worst
 * first, and writes flag-sheet.html next to the reference
 * folder. The reference set uses its own shades and fits every flag to 3:2,
 * so expect some difference; a wrong stripe order or color shows as a large
 * one. Uses Playwright.
 */
const fs = require("fs"), path = require("path");
const { chromium } = require("playwright");
const ROOT = path.join(__dirname, "..");
const C = require(ROOT + "/games/bearings/bearings-core.js");
const F = require(ROOT + "/games/bearings/flags.js");
const REF = process.argv[2];
if (!REF || !fs.existsSync(REF)) { console.error("Give the reference folder (see the top of this file)."); process.exit(2); }
const ISO2 = { FRA:"FR",ITA:"IT",IRL:"IE",BEL:"BE",DEU:"DE",NLD:"NL",AUT:"AT",HUN:"HU",BGR:"BG",EST:"EE",LTU:"LT",LVA:"LV",RUS:"RU",POL:"PL",UKR:"UA",ARM:"AM",SWE:"SE",NOR:"NO",DNK:"DK",FIN:"FI",ISL:"IS",FRO:"FO",CHE:"CH",GRC:"GR",CZE:"CZ",GEO:"GE",GBR:"GB",GRL:"GL",TUR:"TR",CIV:"CI",MLI:"ML",GIN:"GN",NGA:"NG",SLE:"SL",GAB:"GA",BWA:"BW",MUS:"MU",GMB:"GM",NER:"NE",CMR:"CM",SEN:"SN",GHA:"GH",BFA:"BF",GNB:"GW",BEN:"BJ",MDG:"MG",SDN:"SD",DJI:"DJ",SOM:"SO",CAF:"CF",TGO:"TG",COG:"CG",YEM:"YE",PLW:"PW",JPN:"JP",BGD:"BD",LAO:"LA",THA:"TH",VNM:"VN",MMR:"MM",KWT:"KW",ARE:"AE",PRK:"KP",CHN:"CN",COL:"CO",SUR:"SR",BHS:"BS",JAM:"JM",CUB:"CU",PAN:"PA",CHL:"CL",TTO:"TT",GUY:"GY",TON:"TO",FSM:"FM" };
const W = 120, H = 80;
function colorClass(px, i) {
  const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  if (max < 0.22) return "black";
  if (d / max < 0.22) return max > 0.75 ? "white" : "gray";
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return h < 18 || h >= 330 ? "red" : h < 40 ? "orange" : h < 70 ? "yellow" : h < 170 ? "green" : h < 260 ? "blue" : "red";
}
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.setContent("<canvas id=c width=" + W + " height=" + H + "></canvas>");
  async function pixels(svg) {
    const url = "data:image/svg+xml;base64," + Buffer.from(svg).toString("base64");
    return p.evaluate(async ([url, W, H]) => {
      const img = new Image(); img.src = url; await img.decode();
      const c = document.getElementById("c"), x = c.getContext("2d");
      x.clearRect(0, 0, W, H); x.drawImage(img, 0, 0, W, H);
      return Array.from(x.getImageData(0, 0, W, H).data);
    }, [url, W, H]);
  }
  let sheet = "<!doctype html><title>Flags</title><body style='background:#999'>";
  const rows = [], only = process.env.ONLY ? process.env.ONLY.split(",") : null;
  for (const k of Object.keys(F)) {
    if (only && !only.includes(k)) continue;
    let ref = fs.readFileSync(path.join(REF, ISO2[k] + ".svg"), "utf8");
    ref = ref.replace(/<svg([^>]*)>/, (m, a) => "<svg" + a.replace(/\s(width|height)="[^"]*"/g, "") + ' width="' + W + '" height="' + H + '" preserveAspectRatio="none">');
    const mine = C.flagMarkup(F[k], W).replace(/height="\d+"/, 'height="' + H + '"');
    const a = await pixels(mine), r = await pixels(ref);
    // Each pixel is sorted into a broad color (white, black, red, orange,
    // yellow, green, blue), so shade differences don't count.
    let off = 0;
    for (let i = 0; i < a.length; i += 4) if (colorClass(a, i) !== colorClass(r, i)) off++;
    rows.push([k, (100 * off / (W * H)).toFixed(1)]);
    sheet += "<figure style='display:inline-block;margin:6px;font:12px sans-serif'>" + mine + " " + ref + "<figcaption>" + k + "</figcaption></figure>";
  }
  fs.writeFileSync(path.join(REF, "..", "flag-sheet.html"), sheet);
  rows.sort((x, y) => y[1] - x[1]);
  rows.forEach(r => console.log(r.join("\t")));
  await b.close();
})();
