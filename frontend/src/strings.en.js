// All text of the app in English. The same keys as strings.de.js. c: a city (cities.js).

const S = {
  appName: "Lagecheck",
  description: "Lagecheck scores addresses in Munich and Berlin for small businesses, using open data.",
  slogan: "find out what a location is worth to your business",
  skip: "Skip to content",
  result: "Result",
  language: "Language",

  modes: {
    label: "Main menu",
    home: "Home",
    check: "Find a location",
    match: "Fill an empty store",
    compare: "Compare",
    brokers: "For brokers",
    how: "How it works",
    pricing: "Pricing",
    about: "About",
    legal: "Legal notice and privacy",
    report: "Report",
  },
  // the same tabs on a phone
  modesShort: { check: "Location", match: "Empty store", compare: "Compare", brokers: "Brokers" },

  // a type inside a sentence: "I want to open a café", "for a café"
  aType: {
    cafe: "a café", bakery: "a bakery", fast_food: "a fast food place", hair_salon: "a hair salon",
    restaurant: "a restaurant", bar: "a bar", pub: "a pub", ice_cream: "an ice cream shop", pharmacy: "a pharmacy",
    supermarket: "a supermarket", kiosk: "a kiosk", convenience: "a convenience store", clothes: "a clothing store",
    beauty: "a beauty salon", florist: "a florist", optician: "an optician", bicycle: "a bike shop",
    car_repair: "an auto repair shop", butcher: "a butcher", chemist: "a drugstore", mobile_phone: "a cell phone store",
    books: "a bookstore",
  },

  home: {
    before: "I want to open",
    middle: "in",
    button: "Check an address",
    instead: "I have an empty store instead",
    bars: (type) => `Each bar is an area of 200\u00a0×\u00a0200\u00a0m. The higher and whiter it is, the better for ${type}.`,
    good: (c) => `of ${num(c.squares)} areas in ${c.name} score 75 or more.`,
    cityAlt: (n, type, c) => `3D picture of ${c.name}: ${num(c.squares)} areas, each as high as its score for ${type}. ${n} areas score 75 or more.`,
    hover: (score, type) => `${score} points for ${type}`,
    turn: "Drag to turn the city",
    promise: "For any address you see a score from 0 to 100, with the map and the main reasons. Free, from open data.",
    buildTitle: (type) => `What 100 points for ${type} are made of`,
    buildText: "We draw the score as a building. Each floor is one thing we count around an address, and the taller it is, the more it matters. Your address fills every floor from the bottom.",
    shopTitle: "I have an empty store",
    shopText: "The top 3 types of business for your store are free, for 3 stores a month. The €49 report adds the full ranking, the reasons and a text for your listing.",
    shopExample: (address) => `Example: ${address}`,
    shopButton: "See who fits",
    hundredTitle: "Of 100 new restaurants, cafés and bars, 36 are still open after five years",
    hundredText: "Many things decide that. The location is the one you can't change once the lease is signed.",
    hundredSource: "Destatis, November 2025: new food service companies in Germany",
    hundredAlt: "100 small stores, 36 of them open",
    testTitle: "We tested it on what really opened",
    testText: (c) => `We took stores in ${c.name} where one business was replaced by a different one since 2020, and asked our model which types fit best. How often was the right one in the top 3?`,
    testLink: "How it works, and where it fails",
    priceTitle: "5 addresses a day are free, reports start at €19",
    priceText: "Landlords pay €49 per store, brokers €79 or €149 a month, without VAT. Payment isn't switched on yet.",
    priceLink: "See all prices",
  },
  test: { us: "Lagecheck", guess: "Always naming the three most common types", chance: "Pure chance" },

  form: {
    city: "City",
    address: "Address",
    addressPlaceholder: (example) => `e.g. ${example}`,
    type: "Business type",
    lessReliable: "less reliable",
    previousUse: "Previous use",
    noPreviousUse: "Not known",
    checkButton: "Check",
    compareButton: "Compare addresses",
    matchButton: "See who fits",
    addAddress: "Add a third address",
    removeAddress: "Remove this address",
    clear: "Clear address",
    suggestions: "Address suggestions",
    suggestionCount: (n) => (n === 1 ? "1 suggestion. Use the arrow keys to choose." : `${n} suggestions. Use the arrow keys to choose.`),
    compareLabel: (letter) => `Address ${letter}`,
  },

  start: {
    checkTitle: (type) => `Where do you want to open ${type}?`,
    checkText: (c) => `Enter an address in ${c.name}. You get its score from 0 to 100, with the map and the main reasons.`,
    examples: (c) => `Three examples in ${c.name}`,
    matchTitle: "My store is empty. Who fits?",
    matchText: "Enter the address. Lagecheck ranks the types of business that opened most often in places like it.",
    compareTitle: "Which address is better?",
    compareText: "Choose a city and a type of business, then enter two or three addresses.",
    tryExample: "Or try",
    compareExample: "Try it with three example addresses",
  },

  factors: {
    shops: "Stores nearby",
    transit: "Public transit",
    residents: "Residents",
    magnets: "Schools and offices",
    competition: "Low competition",   // few points = many competitors
  },

  score: {
    points: "of 100 points",
    higherThan: (p, type, c) => `Higher than ${Math.min(99, Math.floor(p))}% of ${c.name} for ${type}.`,
    // shown with every score: what the number means and what it does not
    context: (c) => `Compared with ${num(c.squares)} areas of ${c.name}. Not a chance of success.`,
    reliabilityNote: (note) => capitalize(note) + ".",
    builtFrom: "What the score is built from",
    of: "of",
    upTo: (n) => `max. ${n}`,
    missing: (missing, gap, factor) => `${missing} points are missing from 100. The biggest gap: “${factor}” (${gap}).`,
    tapHint: "The longer the bar, the more the factor counts. Tap one to see its places on the map.",
    towerAlt: (score) => `The score as a tower: ${score} of 100 points`,
    distributionAlt: (score, c) => `All ${num(c.squares)} areas of ${c.name} by score. This address has ${score} points.`,
    distribution: (c) => `All areas of ${c.name}, by score`,
  },

  reasons: {
    good: "What helps",
    risk: "What to watch",
    tip: "Tip",
  },

  counts: {
    shops: (n) => `${n === 1 ? "1 store or restaurant" : `${num(n)} stores and restaurants`} within 200 m`,
    residents: (n) => `${num(n)} people live within 500 m`,
    magnets: (n) => `${num(n)} schools, universities, supermarkets and offices within 500 m`,
    transit: (stations, stops) =>
      `${stations === 1 ? "1 station" : `${stations || "No"} stations`} within 600 m, ${stops === 1 ? "1 bus stop" : `${stops || "no"} bus stops`} within 300 m`,
    competitors: (n, plural) => `${n ? `${n} of the same type` : `No ${plural}`} within 300 m`,
  },

  better: {
    title: "Better spots nearby",
    none: (close) => `No area within 600 m scores clearly higher. Up to ${close} points apart is practically the same.`,
    row: (more, distance, direction) => `${more} ${more === 1 ? "point" : "points"} more, ${distance} m ${direction}`,
    show: "Show on map",
  },

  legend: {
    title: "On the map",
    within: "within",
    address: "Address",
    food: "Food and drink",
    shops: "Other stores",
    competitors: (plural) => capitalize(plural),
    ubahn: "U-Bahn stations",
    sbahn: "S-Bahn stations",
    busStops: "Bus stops",
    magnets: "Schools, universities, supermarkets, offices",
    ring: (m) => `${m} m around the address`,
    better: "Areas that score higher",
    picked: "The area you chose",
    dots: "Dots: zoom in for icons",
  },
  // under the score and, on phones, on the map
  toMap: "See the map",
  backUp: "Back to the result",
  link: { copy: "Copy link", copied: "Link copied" },

  report: {
    offerTitle: "Take it to your next viewing",
    offerText: "The report has the score, every competitor by name, better spots and the evidence, on two pages.",
    open: "Open the report",
    shopOfferTitle: "Show it to the owner",
    shopOfferText: "The report has the full ranking with the reasons, the building and the text for the listing, on two pages.",
    print: "Print or save as PDF",
    emptyTitle: "A report starts with an address",
    emptyText: "Check an address or an empty store first. Then open the report from the result.",
    title: "Location report",
    shopTitle: "Empty store report",
    back: "Back to the result",
    printed: (date) => `Created ${date}`,
    mapAlt: (address) => `3D map of the area around ${address}`,
    headline: (type, address) => `${capitalize(type)} at ${address}`,
    shopHeadline: (address) => `Who fits into ${address}?`,
    factors: "The five factors",
    competitors: "Competitors within 300 m",
    noCompetitors: "None on the map.",
    noName: "Without a name on the map",
    moreCompetitors: (n) => `and ${n} more`,
    others: "What else fits here",
    othersNote: "Share of openings in places like this, if the previous use is not known.",
    evidence: "How far to trust it",
    evidenceText: (c) => `The score compares this address with ${num(c.squares)} areas of ${c.name}. In our tests, new stores really did open more often where the score is high. It knows nothing about your rent, your concept or the people who walk past.`,
    shopEvidenceText: (c) => `The ranking learned from ${num(c.openings)} openings in ${c.name} since 2020. In our test, the type that really opened was in the top 3 for ${c.test.us}% of the stores. Always naming the three most common types gives ${c.test.guess}%.`,
  },

  compare: {
    ahead: (address, gap) => `${address} is ${gap} points ahead`,
    // scores this close say the same about the areas
    level: (addresses) => `${list(addresses)} are practically tied`,
    question: (type) => `Scores for ${type}, out of 100`,
    factorColumn: "Points per factor",
    // why an address scores less: the factor with the largest gap to the best address
    difference: (d) =>
      `${d.letter} scores ${d.gap} points less than ${d.best}. Biggest difference: ${S.compare.factor[d.factor]}, ${d.points} instead of ${d.bestPoints} points.`,
    factor: { shops: "stores", residents: "residents", magnets: "schools and offices", transit: "public transit", competition: "competition" },
    onMap: "On the map",
    showOnMap: (letter, address) => `${letter}: show ${address} on the map`,
    open: "Open this result",
    change: "Change the addresses",
    higher: "Higher than",
    higherShare: (p, c) => `${Math.min(99, Math.floor(p))}% of ${c.name}`,
  },

  match: {
    forRent: "For rent",
    signAlt: (sign) => `Storefront with the sign ${sign}`,
    building: "Building",
    buildingText: (b) => {
      if (b.kind === "none") return "No building outline found at this address.";
      const parts = [`${capitalize(b.kind)} building`];
      if (b.area_m2) parts.push(`${num(b.area_m2)} m² outline`);
      if (b.levels) parts.push(`${b.levels} ${b.levels === 1 ? "level" : "levels"}`);
      return parts.join(", ");
    },
    previousUse: (label) => `Previous use: ${label}`,
    // n: openings out of 100
    ofHundred: (plural, n) => `${capitalize(plural)} account for ${n < 1 ? "less than 1" : `about ${n}`} of 100 openings in places like this.`,
    context: "How often this type opens, not how well it will do.",
    times: (n) => `${n} times the average type`,
    areaScore: (type, n) => `Score for ${type}: ${n}\u00a0of\u00a0100`,
    rankingTitle: "All types, ranked",
    rankingNote: (c) => `Learned from openings in ${c.name} since 2020. The line marks the average type. Tap a type to see the reasons.`,
    col: { type: "Type", chance: "Share of openings", vsAverage: "vs. average", fit: "Fit", areaScore: "Area score", reasons: "Reasons" },
    rareTitle: "Too rare to rank",
    rareNote: (c, n) => `${n === 1 ? "This type" : "These types"} opened too rarely in ${c.name} since 2020 to learn from. The area score still applies.`,
    fit: { strong: "Strong fit", good: "Good fit", medium: "Medium fit", weak: "Weak fit" },
    noReasons: "No single factor stands out",
    listingTitle: "Text for your listing",
    listing: (d) =>
      `Store for rent at ${d.address}. The location suits ${d.types[0]}, ${d.types[1]} or ${d.types[2]}: ${num(d.shops)} stores and restaurants within 200 m, ${num(d.residents)} residents within 500 m.${d.station ? ` ${d.station.kind} ${d.station.name} is a ${d.station.walk} min walk.` : ""}`,
    copy: "Copy the text",
    copied: "Copied",
  },

  street: { link: "See the street (Google)", title: "Photos and Street View of this address in Google Maps, opens in a new tab" },

  brokers: {
    title: "Every empty store, with its best tenants",
    example: "This is an example with our demo addresses. Add your first store to start your own list.",
    own: (n, max) => `${n} of ${max} stores. The list stays in this browser.`,
    add: "Add a store",
    addButton: "Add",
    full: (max) => `The list is full. ${max} stores fit in this test version.`,
    open: "Open",
    remove: (address) => `Remove ${address} from the list`,
    removeShort: "Remove",
    csv: "Download as a table (CSV)",
    reset: "Delete my list",
    empty: "Your list is empty.",
    plans: "What brokers pay",
    plansText: "€79 a month for 10 stores or €149 a month for 40 stores, without VAT. Payment isn't switched on yet.",
    plansLink: "See what it would cost",
  },

  footer: {
    promise: "A decision aid, not a guarantee of success.",
    use: "Use it",
    more: "Know more",
    data: "Data",
    code: "Code on GitHub",
  },

  states: {
    loading: "Loading",
    mapLoading: "Map is loading",
    mapFailed: "The map could not be loaded. Please reload the page.",
    notFound: "We could not find this address. Check the spelling and the house number.",
    outside: "This address is outside the area we cover: Munich, and Berlin without its outer edge.",
    compareFailed: "One of the addresses could not be checked. Check that each one has a street and a house number.",
    compareNotFound: (letter, address) => `We could not find address ${letter} (${address}). Check the spelling and the house number.`,
    compareOutside: (letter, address) => `Address ${letter} (${address}) is outside the area we cover: Munich, and Berlin without its outer edge.`,
    differentCities: "These addresses are in different cities. A score only compares areas within one city, so please choose addresses in the same one.",
    unavailable: "The empty-store ranking isn't available right now. Please try again later.",
    mockOnly: "This is the demo without a server. It only has the saved examples: Leopoldstraße 50 as a café in Check and Match, and Leopoldstraße 50 with Herzogstraße 61 in Compare.",
    network: "Lagecheck can't reach its server. Check your connection and try again.",
    server: "Something went wrong on our side. Please try again.",
    retry: "Try again",
    needTwo: "Enter at least two addresses.",
  },

  rate: {
    ask: "How was it for you?",
    text: "Four students built this. A few answers help us make it better, without your name.",
    link: "Rate Lagecheck (Google form)",
    url: "https://docs.google.com/forms/d/e/1FAIpQLScknBedVVcGoA6v5H3I9UL99Dkz8hT3EvxRy4_KODFa7eWwqA/viewform",
  },

  sources: {
    osm: "© OpenStreetMap contributors",
    zensus: "Zensus 2022: Destatis",
    mapDate: (c) => `Map data for ${c.name} as of ${c.mapDate}`,
    tiles: "Map picture: OpenFreeMap © OpenMapTiles",
    disclaimer: "Estimate based on public data, no guarantee of business success.",
  },

  // place types on the map (popup)
  placeTypes: {
    cafe: "Café", bakery: "Bakery", fast_food: "Fast food", hair_salon: "Hair salon", restaurant: "Restaurant",
    bar: "Bar", pub: "Pub", ice_cream: "Ice cream", pharmacy: "Pharmacy", supermarket: "Supermarket",
    kiosk: "Kiosk", convenience: "Convenience store", clothes: "Clothing store", beauty: "Beauty salon",
    florist: "Florist", optician: "Optician", bicycle: "Bike shop", car_repair: "Auto repair", butcher: "Butcher",
    chemist: "Drugstore", mobile_phone: "Cell phone store", books: "Bookstore",
    ubahn: "U-Bahn station", sbahn: "S-Bahn station", bus_stop: "Bus stop", school: "School", university: "University", office: "Office",
  },

  otherPlaceTypes: {},
  // any other OpenStreetMap store value, e.g. "shoes" -> "Shoes"
  unknownPlaceType: (type) => capitalize((type || "store").replace(/_/g, " ")),

  placePopup: {
    walk: (m, min) => `${m} m away, ${min} min walk`,
  },

  directions: {
    north: "north", "north-east": "northeast", east: "east", "south-east": "southeast",
    south: "south", "south-west": "southwest", west: "west", "north-west": "northwest",
  },

  // texts of the map controls (MapLibre)
  mapControls: {
    "Map.Title": "Map",
    "NavigationControl.ZoomIn": "Zoom in",
    "NavigationControl.ZoomOut": "Zoom out",
    "NavigationControl.ResetBearing": "Drag to turn the map, click to face north",
    "CooperativeGesturesHandler.WindowsHelpText": "Use Ctrl + scroll to zoom the map",
    "CooperativeGesturesHandler.MacHelpText": "Use ⌘ + scroll to zoom the map",
    "CooperativeGesturesHandler.MobileHelpText": "Use two fingers to move the map",
  },
  mapView: { above: "From above", tilted: "3D view" },
};

// Plural names for the competitor lines (the API sends the singular label only).
export const PLURALS = {
  cafe: "cafés", bakery: "bakeries", fast_food: "fast food places", hair_salon: "hair salons",
  restaurant: "restaurants", bar: "bars", pub: "pubs", ice_cream: "ice cream shops",
  pharmacy: "pharmacies", supermarket: "supermarkets", kiosk: "kiosks", convenience: "convenience stores",
  clothes: "clothing stores", beauty: "beauty salons", florist: "florists", optician: "opticians",
  bicycle: "bike shops", car_repair: "auto repair shops", butcher: "butchers", chemist: "drugstores",
  mobile_phone: "cell phone stores", books: "bookstores",
};

const num = (n) => n.toLocaleString("en-US");

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// "A", "A and B", "A, B and C"
function list(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

export default S;
