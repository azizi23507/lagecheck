// All text of the app in English. The same keys as strings.de.js.

const S = {
  appName: "Lagecheck",
  description: "Lagecheck scores Munich addresses for small businesses, using open data.",
  skip: "Skip to content",
  skipMap: "Skip the map",
  result: "Result",
  language: "Language",

  modes: {
    label: "Modes",
    check: "Check address",
    compare: "Compare",
    match: "Match empty shop",
  },

  form: {
    address: "Address in Munich",
    addressPlaceholder: "Street and number, e.g. Leopoldstraße 50",
    type: "Business type",
    lessReliable: "less reliable",
    previousUse: "Previous use",
    noPreviousUse: "No known previous use",
    checkButton: "Check address",
    compareButton: "Compare addresses",
    matchButton: "Rank business types",
    addAddress: "Add a third address",
    removeAddress: "Remove this address",
    clear: "Clear address",
    suggestions: "Address suggestions",
    suggestionCount: (n) => (n === 1 ? "1 suggestion. Use the arrow keys to choose." : `${n} suggestions. Use the arrow keys to choose.`),
    compareLabel: (letter) => `Address ${letter}`,
  },

  // Example addresses the backend knows (also usable without internet look-up).
  examples: [
    "Leopoldstraße 50, München", "Herzogstraße 61, München", "Siegfriedstraße 11, München",
    "Maria-Nindl-Platz 2, München", "Geißblattstraße 4, München",
  ],
  exampleShort: (a) => a.replace(", München", ""),

  start: {
    checkTitle: "Check an address",
    checkText: "Enter a Munich address and a business type. Lagecheck shows how the area scores for it and what the score is based on.",
    compareTitle: "Compare addresses",
    compareText: "Enter two or three Munich addresses and one business type to see their scores side by side.",
    matchTitle: "Match an empty shop",
    matchText: "Enter the address of an empty shop. Lagecheck ranks the business types that opened most often in places like it.",
    tryExample: "Try an example:",
  },

  factors: {
    shops: "Shops",
    residents: "Residents",
    magnets: "Schools and offices",
    transit: "Transit",
    competition: "Low competition",   // few points = many competitors
  },
  factorHelp: {
    shops: "Shops and restaurants within 200 m",
    residents: "Residents within 500 m",
    magnets: "Schools, universities, supermarkets and offices within 500 m",
    transit: "Rail stations within 600 m and bus stops within 300 m",
    competition: "Same type within 300 m (fewer gives more points)",
  },

  score: {
    outOf: (label) => `Area score for ${article(label)} ${label.toLowerCase()}, out of 100`,
    barLabel: "Points per factor",
    // shown under every score: what the number means and what it does not
    context: "Compared with all areas of Munich. Not a chance of success.",
    rest: "Not reached",
    // share of Munich reference squares with a lower score; never "100%"
    higherThan: (p) => `Higher than ${Math.min(99, Math.floor(p))}% of Munich`,
    reliabilityNote: (note) => capitalise(note) + ".",
  },

  reasons: {
    good: "What helps",
    risk: "What to watch",
    tip: "Tip",
  },

  counts: {
    title: "Counted around the address",
    shops: "Shops and restaurants within 200 m",
    residents: "Residents within 500 m",
    magnets: "Schools, universities, supermarkets and offices within 500 m",
    busStops: "Bus stops within 300 m",
    stations: "Rail stations within 600 m",
    competitors: (plural) => `${capitalise(plural)} within 300 m`,
  },

  better: {
    title: "Better spots nearby",
    intro: (here) => `Squares of 200 m within 600 m that score higher than this address (${here}).`,
    none: "No square within 600 m scores higher than this address.",
    row: (score, distance, direction) => `${score} points, ${distance} m ${direction}`,
    show: "Show on map",
  },

  legend: {
    title: "On the map",
    address: "Address",
    food: "Food and drink, within 200 m",
    shops: "Other shops and services, within 200 m",
    competitors: (plural) => `${capitalise(plural)}, within 300 m`,
    ubahn: "U-Bahn stations, within 600 m",
    sbahn: "S-Bahn stations, within 600 m",
    busStops: "Bus stops, within 300 m",
    magnets: "Schools, universities, supermarkets, offices, within 500 m",
    ring200: "200 m: shops",
    ring500: "500 m: residents, schools, offices",
    better: "Squares that score higher",
  },

  report: {
    open: "Open report",
    print: "Print or save as PDF",
    title: "Location report",
    back: "Back to the map",
    printed: (date) => `Created ${date}`,
    mapAlt: (address) => `Map of the area around ${address}`,
  },

  compare: {
    title: (label) => `${label}: scores side by side`,
    factorColumn: "Factor",
    score: "Area score",
    highest: (letter, score) => `${letter} has the highest score (${score}).`,
    tie: (letters, score) => `${list(letters)} share the highest score (${score}).`,
    // scores this close say the same about the areas
    equal: (items) => `${list(items.map((i) => `${i.letter} (${i.score})`))} are practically equal.`,
    // why an address scores less: the factor with the largest gap to the best address
    difference: (d) =>
      `${d.letter} scores ${d.gap} points less than ${d.best}. Biggest difference: ${S.compare.factor[d.factor]}, ${d.points} instead of ${d.bestPoints} points.`,
    factor: { shops: "shops", residents: "residents", magnets: "schools and offices", transit: "transit", competition: "competition" },
    onMap: "On the map",
    showOnMap: (letter, address) => `Show ${letter}, ${address}, on the map`,
  },

  match: {
    building: "Building",
    buildingText: (b) => {
      if (b.kind === "none") return "No building outline found at this address.";
      const parts = [`${capitalise(b.kind)} building`];
      if (b.area_m2) parts.push(`${b.area_m2.toLocaleString("en")} m² outline`);
      if (b.levels) parts.push(`${b.levels} ${b.levels === 1 ? "level" : "levels"}`);
      return parts.join(", ");
    },
    previousUse: (label) => `Previous use: ${label}`,
    rankingTitle: "Business types ranked by chance of opening here",
    rankingNote: "Based on what opened in similar places in Munich since 2020. Chances add up to 100%.",
    col: { type: "Type", chance: "Chance", vsAverage: "vs. average", fit: "Fit", areaScore: "Area score", reasons: "Reasons" },
    rareTitle: "Too few openings to learn",
    rareNote: "These types opened too rarely in Munich since 2020 to rank them. Their area score still applies.",
    rareCol: { type: "Type", areaScore: "Area score" },
    fit: { strong: "Strong", good: "Good", medium: "Medium", weak: "Weak" },
    noReasons: "No single factor stands out",
    showAll: (n) => `Show all ${n} types`,
    showTop: (n) => `Show only the top ${n}`,
  },

  states: {
    loading: "Loading",
    mapLoading: "Map is loading",
    mapLater: "The map appears with your result",
    mapFailed: "The map could not be loaded. Please reload the page.",
    notFound: "We could not find this address. Check the spelling and the house number.",
    outside: "This address is outside Munich. Lagecheck covers Munich for now.",
    compareFailed: "One of the addresses could not be checked. Check that each one is a Munich address with a house number.",
    compareNotFound: (letter, address) => `We could not find address ${letter} (${address}). Check the spelling and the house number.`,
    compareOutside: (letter, address) => `Address ${letter} (${address}) is outside Munich. Lagecheck covers Munich for now.`,
    unavailable: "The empty-shop ranking isn't available right now. Please try again later.",
    mockOnly: "This is the demo without a server. It only has the saved examples: Leopoldstraße 50 as a café in Check and Match, and Leopoldstraße 50 with Herzogstraße 61 in Compare.",
    network: "Lagecheck can't reach its server. Check your connection and try again.",
    server: "Something went wrong on our side. Please try again.",
    retry: "Try again",
    needTwo: "Enter at least two addresses.",
  },

  sources: {
    osm: "© OpenStreetMap contributors",
    zensus: "Zensus 2022: Destatis",
    mapDate: "Map data as of 17 Dec 2026",
    disclaimer: "Estimate based on public data, no guarantee of business success.",
  },

  // place types on the map (popup)
  placeTypes: {
    cafe: "Café", bakery: "Bakery", fast_food: "Fast food", hair_salon: "Hair salon", restaurant: "Restaurant",
    bar: "Bar", pub: "Pub", ice_cream: "Ice cream", pharmacy: "Pharmacy", supermarket: "Supermarket",
    kiosk: "Kiosk", convenience: "Convenience store", clothes: "Clothes shop", beauty: "Beauty salon",
    florist: "Florist", optician: "Optician", bicycle: "Bicycle shop", car_repair: "Car repair", butcher: "Butcher",
    chemist: "Drugstore", mobile_phone: "Mobile phone shop", books: "Bookshop",
    ubahn: "U-Bahn station", sbahn: "S-Bahn station", bus_stop: "Bus stop", school: "School", university: "University", office: "Office",
  },

  otherPlaceTypes: {},
  // any other OpenStreetMap shop value, e.g. "shoes" -> "Shoes"
  unknownPlaceType: (type) => capitalise((type || "shop").replace(/_/g, " ")),

  placePopup: {
    walk: (m, min) => `${m} m away, ${min} min walk`,
  },

  directions: {
    north: "north", "north-east": "north-east", east: "east", "south-east": "south-east",
    south: "south", "south-west": "south-west", west: "west", "north-west": "north-west",
  },

  // texts of the map controls (MapLibre)
  mapControls: {
    "Map.Title": "Map",
    "NavigationControl.ZoomIn": "Zoom in",
    "NavigationControl.ZoomOut": "Zoom out",
  },
};

// Plural names for the competitor lines (the API sends the singular label only).
export const PLURALS = {
  cafe: "cafés", bakery: "bakeries", fast_food: "fast food places", hair_salon: "hair salons",
  restaurant: "restaurants", bar: "bars", pub: "pubs", ice_cream: "ice cream shops",
  pharmacy: "pharmacies", supermarket: "supermarkets", kiosk: "kiosks", convenience: "convenience stores",
  clothes: "clothes shops", beauty: "beauty salons", florist: "florists", optician: "opticians",
  bicycle: "bicycle shops", car_repair: "car repair shops", butcher: "butchers", chemist: "drugstores",
  mobile_phone: "mobile phone shops", books: "bookshops",
};

function capitalise(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// "A", "A and B", "A, B and C"
function list(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

function article(label) {
  return /^[aeiou]/i.test(label) ? "an" : "a";
}

export default S;
