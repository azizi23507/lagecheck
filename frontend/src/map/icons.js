// Map icons: Maki (mapbox/maki, CC0) and two from Temaki (rapideditor/temaki, CC0, made to go with Maki).
// All are 15 x 15 SVGs. They are drawn inside a colored circle (on the map and in the legend).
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
  ubahn: "letter-U", sbahn: "letter-S",      // our own letters, not the official signs
  bus_stop: "bus", school: "school", university: "college", office: "building",
};

export function iconOf(type) {
  return ICON_OF[type] || "shop";
}

// The icon as inline SVG markup (white for the legend).
export function iconMarkup(name, color = "#fff") {
  if (name.startsWith("letter-")) return `<span class="marker-letter" aria-hidden="true">${name.slice(7)}</span>`;
  return SVG[name].replace(/<\?xml[^>]*>/, "").replace("<svg", `<svg fill="${color}" aria-hidden="true" focusable="false"`);
}

// The path data of an icon, to draw it inside another SVG.
export function iconPaths(name) {
  return [...SVG[name].matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1].replace(/&#x[0-9a-f]+;/gi, " "));   // line breaks in the file
}

const RATIO = Math.max(2, Math.ceil(window.devicePixelRatio));      // images on the map stay sharp
const FONT = "'Archivo Variable'";
const images = {};         // icon name -> image, once loaded

function loadImage(svgText) {
  // Maki sets width and height, Temaki does not: replace them, so the image has its size either way
  const sized = svgText.replace(/<svg([^>]*)>/, (tag, attrs) => `<svg${attrs.replace(/\s(width|height)="[^"]*"/g, "")} width="60" height="60">`);
  return new Promise((resolve, reject) => {
    const img = new Image(60, 60);
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(sized);
  });
}

// Loads what addBadge draws: the icons, and Archivo (self-hosted) for the letters U and S.
export async function loadIcons() {
  await Promise.all([
    document.fonts.load(`700 52px ${FONT}`).catch(() => {}),
    ...Object.entries(SVG).map(async ([name, text]) => { images[name] ??= await loadImage(text); }),
  ]);
}

// Adds a circle with an icon to the images of the map. large: for competitors.
export function addBadge(map, id, icon, { color, iconColor, large }) {
  if (map.hasImage(id)) return;
  const [radius, border, glyph] = (large ? [11, 2.5, 14] : [9, 1.5, 12]).map((px) => px * RATIO);
  const size = 2 * (radius + border), middle = size / 2;
  const context = () => Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d", { willReadFrequently: true });

  const front = context();           // the icon in its color
  front.fillStyle = iconColor;
  if (icon.startsWith("letter-")) {
    front.font = `700 ${glyph}px ${FONT}, sans-serif`;
    front.textAlign = "center";
    front.textBaseline = "middle";
    front.fillText(icon.slice(7), middle, middle + glyph * 0.04);
  } else {
    front.drawImage(images[icon], middle - glyph / 2, middle - glyph / 2, glyph, glyph);
    front.globalCompositeOperation = "source-in";
    front.fillRect(0, 0, size, size);
  }

  const circle = context();
  for (const [r, fill] of [[radius + border, "#ffffff"], [radius, color]]) {
    circle.fillStyle = fill;
    circle.beginPath();
    circle.arc(middle, middle, r, 0, 2 * Math.PI);
    circle.fill();
  }
  circle.drawImage(front.canvas, 0, 0);
  map.addImage(id, circle.getImageData(0, 0, size, size), { pixelRatio: RATIO });
}
