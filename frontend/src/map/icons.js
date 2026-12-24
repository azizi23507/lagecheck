// Map icons: Maki (mapbox/maki, CC0) and two from Temaki (rapideditor/temaki, CC0, made to go with Maki).
// All are 15 x 15 SVGs. They are drawn white inside a coloured circle (see MapView and Legend).
import bakery from "@mapbox/maki/icons/bakery.svg?raw";
import bar from "@mapbox/maki/icons/bar.svg?raw";
import beer from "@mapbox/maki/icons/beer.svg?raw";
import bicycle from "@mapbox/maki/icons/bicycle.svg?raw";
import building from "@mapbox/maki/icons/building.svg?raw";
import bus from "@mapbox/maki/icons/bus.svg?raw";
import cafe from "@mapbox/maki/icons/cafe.svg?raw";
import carRepair from "@mapbox/maki/icons/car-repair.svg?raw";
import clothingStore from "@mapbox/maki/icons/clothing-store.svg?raw";
import college from "@mapbox/maki/icons/college.svg?raw";
import convenience from "@mapbox/maki/icons/convenience.svg?raw";
import fastFood from "@mapbox/maki/icons/fast-food.svg?raw";
import florist from "@mapbox/maki/icons/florist.svg?raw";
import grocery from "@mapbox/maki/icons/grocery.svg?raw";
import hairdresser from "@mapbox/maki/icons/hairdresser.svg?raw";
import iceCream from "@mapbox/maki/icons/ice-cream.svg?raw";
import library from "@mapbox/maki/icons/library.svg?raw";
import mobilePhone from "@mapbox/maki/icons/mobile-phone.svg?raw";
import optician from "@mapbox/maki/icons/optician.svg?raw";
import pharmacy from "@mapbox/maki/icons/pharmacy.svg?raw";
import rail from "@mapbox/maki/icons/rail.svg?raw";
import restaurant from "@mapbox/maki/icons/restaurant.svg?raw";
import school from "@mapbox/maki/icons/school.svg?raw";
import shop from "@mapbox/maki/icons/shop.svg?raw";
import detergentBottle from "@rapideditor/temaki/icons/detergent_bottle.svg?raw";
import meat from "@rapideditor/temaki/icons/meat.svg?raw";

const SVG = {
  bakery, bar, beer, bicycle, building, bus, cafe, "car-repair": carRepair, "clothing-store": clothingStore,
  college, convenience, "fast-food": fastFood, florist, grocery, hairdresser, "ice-cream": iceCream, library,
  "mobile-phone": mobilePhone, optician, pharmacy, rail, restaurant, school, shop,
  detergent_bottle: detergentBottle, meat,
};

// place type (from the API) -> icon; any other shop gets the generic shop icon
const ICON_OF = {
  cafe: "cafe", bakery: "bakery", fast_food: "fast-food", hair_salon: "hairdresser", restaurant: "restaurant",
  bar: "bar", pub: "beer", ice_cream: "ice-cream", pharmacy: "pharmacy", supermarket: "grocery",
  kiosk: "convenience", convenience: "convenience", clothes: "clothing-store", beauty: "hairdresser",
  florist: "florist", optician: "optician", bicycle: "bicycle", car_repair: "car-repair",
  butcher: "meat", chemist: "detergent_bottle", mobile_phone: "mobile-phone", books: "library",
  ubahn: "letter-U", sbahn: "letter-S", bus_stop: "bus", school: "school", university: "college", office: "building",
};

// U-Bahn and S-Bahn: our own white letter in the circle (not the official signs)
const LETTERS = ["U", "S"];

export function iconOf(type) {
  return ICON_OF[type] || "shop";
}

// Name of an icon on the map. The base map's sprite has its own icons with the same names
// (restaurant, shop, ...), so ours get a prefix.
export const mapIcon = (name) => `lc-${name}`;

// The icon as inline SVG markup (white for the legend).
export function iconMarkup(name, colour = "#fff") {
  if (name.startsWith("letter-")) return `<span class="marker-letter" aria-hidden="true">${name.slice(7)}</span>`;
  return SVG[name].replace(/<\?xml[^>]*>/, "").replace("<svg", `<svg fill="${colour}" aria-hidden="true" focusable="false"`);
}

// The path data of an icon, to draw it inside another SVG.
export function iconPaths(name) {
  return [...SVG[name].matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/&#x[0-9a-f]+;/gi, " "));   // line breaks in the file
}

const PX = 13;     // icon size on the map in CSS pixels
const RATIO = 4;   // drawn at 4x, so it stays sharp when scaled and on high-density screens

function loadImage(svgText) {
  // Maki sets width and height, Temaki does not: replace them, so the image has its size either way
  const size = PX * RATIO;
  const sized = svgText.replace(/<svg([^>]*)>/, (tag, attrs) =>
    `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, "")} width="${size}" height="${size}">`);
  return new Promise((resolve, reject) => {
    const img = new Image(PX * RATIO, PX * RATIO);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
  });
}

function addImage(map, name, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PX * RATIO;
  const ctx = canvas.getContext("2d");
  draw(ctx, PX * RATIO);
  const data = ctx.getImageData(0, 0, PX * RATIO, PX * RATIO);
  if (!map.hasImage(mapIcon(name))) map.addImage(mapIcon(name), data, { sdf: true, pixelRatio: RATIO });
}

// Adds every icon to the map as an SDF image (one colour, set by icon-color in the layer).
export async function addIcons(map) {
  // the letters in Archivo (self-hosted), like the rest of the app
  await document.fonts.load(`700 ${PX * RATIO}px 'Archivo Variable'`).catch(() => {});
  for (const letter of LETTERS) {
    addImage(map, `letter-${letter}`, (ctx, size) => {
      ctx.font = `700 ${Math.round(size)}px 'Archivo Variable', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = "#000";
      ctx.fillText(letter, size / 2, size * 0.54);
    });
  }
  await Promise.all(Object.entries(SVG).map(async ([name, text]) => {
    if (map.hasImage(mapIcon(name))) return;
    const img = await loadImage(text);
    addImage(map, name, (ctx, size) => ctx.drawImage(img, 0, 0, size, size));
  }));
}
