// Alle Texte der Oberfläche auf Deutsch (Anrede: Sie). Gleiche Schlüssel wie strings.en.js.

const S = {
  appName: "Lagecheck",
  description: "Lagecheck bewertet Münchner Adressen für kleine Unternehmen, auf Basis offener Daten.",
  skip: "Zum Inhalt springen",
  skipMap: "Karte überspringen",
  result: "Ergebnis",
  language: "Sprache",

  modes: {
    label: "Bereiche",
    check: "Adresse prüfen",
    compare: "Vergleichen",
    match: "Leerstand",
  },

  form: {
    address: "Adresse in München",
    addressPlaceholder: "z. B. Leopoldstraße 50",
    type: "Branche",
    lessReliable: "weniger zuverlässig",
    previousUse: "Vorherige Nutzung",
    noPreviousUse: "Nicht bekannt",
    checkButton: "Adresse prüfen",
    compareButton: "Adressen vergleichen",
    matchButton: "Branchen anzeigen",
    addAddress: "Dritte Adresse hinzufügen",
    removeAddress: "Diese Adresse entfernen",
    clear: "Eingabe löschen",
    suggestions: "Adressvorschläge",
    suggestionCount: (n) => (n === 1 ? "1 Vorschlag. Auswahl mit den Pfeiltasten." : `${n} Vorschläge. Auswahl mit den Pfeiltasten.`),
    compareLabel: (letter) => `Adresse ${letter}`,
  },

  examples: [
    "Leopoldstraße 50, München", "Herzogstraße 61, München", "Siegfriedstraße 11, München",
    "Maria-Nindl-Platz 2, München", "Geißblattstraße 4, München",
  ],
  exampleShort: (a) => a.replace(", München", ""),

  start: {
    checkTitle: "Adresse prüfen",
    checkText: "Geben Sie eine Münchner Adresse und eine Branche ein. Lagecheck zeigt, wie die Lage dafür abschneidet und worauf der Score beruht.",
    compareTitle: "Adressen vergleichen",
    compareText: "Geben Sie zwei oder drei Münchner Adressen und eine Branche ein, um die Scores nebeneinander zu sehen.",
    matchTitle: "Branchen für einen Leerstand",
    matchText: "Geben Sie die Adresse eines leer stehenden Ladens ein. Lagecheck ordnet die Branchen danach, wie oft sie an ähnlichen Standorten eröffnet haben.",
    tryExample: "Beispiel ausprobieren:",
  },

  factors: {
    shops: "Geschäfte",
    residents: "Einwohner",
    magnets: "Schulen und Büros",
    transit: "ÖPNV",
    competition: "Wenig Konkurrenz",   // wenige Punkte = viele Konkurrenten
  },
  factorHelp: {
    shops: "Geschäfte und Restaurants im Umkreis von 200 m",
    residents: "Einwohner im Umkreis von 500 m",
    magnets: "Schulen, Universitäten, Supermärkte und Büros im Umkreis von 500 m",
    transit: "Bahnstationen im Umkreis von 600 m und Bushaltestellen im Umkreis von 300 m",
    competition: "Gleiche Branche im Umkreis von 300 m (weniger gibt mehr Punkte)",
  },

  score: {
    outOf: (label, plural) => `Lage-Score für ${plural}, von 100`,
    barLabel: "Punkte je Faktor",
    context: "Verglichen mit allen Lagen in München. Keine Erfolgswahrscheinlichkeit.",
    rest: "Nicht erreicht",
    higherThan: (p) => `Höher als in ${Math.min(99, Math.floor(p))}\u00a0% der Münchner Lagen`,
    reliabilityNote: (note) => capitalise(note) + ".",
  },

  reasons: {
    good: "Pluspunkte",
    risk: "Zu beachten",
    tip: "Tipp",
  },

  counts: {
    title: "Rund um die Adresse gezählt",
    shops: "Geschäfte und Restaurants im Umkreis von 200 m",
    residents: "Einwohner im Umkreis von 500 m",
    magnets: "Schulen, Universitäten, Supermärkte und Büros im Umkreis von 500 m",
    busStops: "Bushaltestellen im Umkreis von 300 m",
    stations: "Bahnstationen im Umkreis von 600 m",
    competitors: (plural) => `${capitalise(plural)} im Umkreis von 300 m`,
  },

  better: {
    title: "Bessere Lagen in der Nähe",
    intro: (here) => `Quadrate von 200 m im Umkreis von 600 m mit höherem Score als diese Adresse (${here}).`,
    none: "Kein Quadrat im Umkreis von 600 m hat einen höheren Score als diese Adresse.",
    row: (score, distance, direction) => `${score} Punkte, ${distance} m ${direction}`,
    show: "Auf der Karte",
  },

  legend: {
    title: "Auf der Karte",
    address: "Adresse",
    food: "Gastronomie, bis 200 m",
    shops: "Andere Geschäfte und Dienste, bis 200 m",
    competitors: (plural) => `${capitalise(plural)}, bis 300 m`,
    ubahn: "U-Bahnhöfe, bis 600 m",
    sbahn: "S-Bahnhöfe, bis 600 m",
    busStops: "Bushaltestellen, bis 300 m",
    magnets: "Schulen, Universitäten, Supermärkte, Büros, bis 500 m",
    ring200: "200 m: Geschäfte",
    ring500: "500 m: Einwohner, Schulen, Büros",
    better: "Quadrate mit höherem Score",
  },

  report: {
    open: "Bericht öffnen",
    print: "Drucken oder als PDF speichern",
    title: "Standortbericht",
    back: "Zurück zur Karte",
    printed: (date) => `Erstellt am ${date}`,
    mapAlt: (address) => `Karte der Umgebung von ${address}`,
  },

  compare: {
    title: (label) => `${label}: Scores im Vergleich`,
    factorColumn: "Faktor",
    score: "Lage-Score",
    highest: (letter, score) => `${letter} hat den höchsten Score (${score}).`,
    tie: (letters, score) => `${list(letters)} teilen sich den höchsten Score (${score}).`,
    equal: (items) => `${list(items.map((i) => `${i.letter} (${i.score})`))} sind praktisch gleichauf.`,
    difference: (d) =>
      `${d.letter} liegt ${d.gap} Punkte hinter ${d.best}. Größter Unterschied: ${S.compare.factor[d.factor]}, ${d.points} statt ${d.bestPoints} Punkte.`,
    factor: { shops: "Geschäfte", residents: "Einwohner", magnets: "Schulen und Büros", transit: "ÖPNV", competition: "Konkurrenz" },
    onMap: "Auf der Karte",
    showOnMap: (letter, address) => `${letter}, ${address}, auf der Karte zeigen`,
  },

  match: {
    building: "Gebäude",
    buildingText: (b) => {
      if (b.kind === "none") return "Kein Gebäudeumriss an dieser Adresse gefunden.";
      const kinds = {
        residential: "Wohngebäude", commercial: "Gewerbegebäude", industrial: "Industriegebäude",
        public: "Öffentliches Gebäude", other: "Sonstiges Gebäude",
      };
      const parts = [kinds[b.kind] || kinds.other];
      if (b.area_m2) parts.push(`${b.area_m2.toLocaleString("de-DE")} m² Grundfläche`);
      if (b.levels) parts.push(`${b.levels} ${b.levels === 1 ? "Geschoss" : "Geschosse"}`);
      return parts.join(", ");
    },
    previousUse: (label) => `Vorherige Nutzung: ${label}`,
    rankingTitle: "Branchen nach Eröffnungschance an diesem Standort",
    rankingNote: "Grundlage sind Eröffnungen an ähnlichen Standorten in München seit 2020. Zusammen ergeben die Chancen 100\u00a0%.",
    col: { type: "Branche", chance: "Chance", vsAverage: "ggü. Schnitt", fit: "Eignung", areaScore: "Lage-Score", reasons: "Gründe" },
    rareTitle: "Zu wenige Eröffnungen",
    rareNote: "Diese Branchen haben in München seit 2020 zu selten eröffnet, um sie einzuordnen. Ihr Lage-Score gilt trotzdem.",
    rareCol: { type: "Branche", areaScore: "Lage-Score" },
    fit: { strong: "Sehr gut", good: "Gut", medium: "Mittel", weak: "Gering" },
    noReasons: "Kein einzelner Faktor sticht heraus",
    showAll: (n) => `Alle ${n} Branchen anzeigen`,
    showTop: (n) => `Nur die ersten ${n} anzeigen`,
  },

  states: {
    loading: "Wird geladen",
    mapLoading: "Karte wird geladen",
    mapLater: "Die Karte erscheint mit Ihrem Ergebnis",
    mapFailed: "Die Karte konnte nicht geladen werden. Bitte laden Sie die Seite neu.",
    notFound: "Wir konnten diese Adresse nicht finden. Prüfen Sie die Schreibweise und die Hausnummer.",
    outside: "Diese Adresse liegt außerhalb von München. Lagecheck deckt vorerst nur München ab.",
    compareFailed: "Eine der Adressen konnte nicht geprüft werden. Achten Sie darauf, dass jede eine Münchner Adresse mit Hausnummer ist.",
    compareNotFound: (letter, address) => `Wir konnten Adresse ${letter} (${address}) nicht finden. Prüfen Sie die Schreibweise und die Hausnummer.`,
    compareOutside: (letter, address) => `Adresse ${letter} (${address}) liegt außerhalb von München. Lagecheck deckt vorerst nur München ab.`,
    unavailable: "Die Branchenliste für Leerstände ist gerade nicht verfügbar. Bitte versuchen Sie es später erneut.",
    mockOnly: "Dies ist die Demo ohne Server. Sie enthält nur die gespeicherten Beispiele: Leopoldstraße 50 als Café unter „Adresse prüfen“ und „Leerstand“ sowie Leopoldstraße 50 mit Herzogstraße 61 unter „Vergleichen“.",
    network: "Lagecheck erreicht den Server nicht. Prüfen Sie Ihre Verbindung und versuchen Sie es erneut.",
    server: "Bei uns ist etwas schiefgelaufen. Bitte versuchen Sie es erneut.",
    retry: "Erneut versuchen",
    needTwo: "Geben Sie mindestens zwei Adressen ein.",
  },

  sources: {
    osm: "© OpenStreetMap contributors",
    zensus: "Zensus 2022: Destatis",
    mapDate: "Kartendaten vom 17. Dez. 2026",
    disclaimer: "Schätzung auf Basis öffentlicher Daten, keine Garantie für geschäftlichen Erfolg.",
  },

  // Ortstypen auf der Karte (Popup)
  placeTypes: {
    cafe: "Café", bakery: "Bäckerei", fast_food: "Imbiss", hair_salon: "Friseursalon", restaurant: "Restaurant",
    bar: "Bar", pub: "Kneipe", ice_cream: "Eisdiele", pharmacy: "Apotheke", supermarket: "Supermarkt",
    kiosk: "Kiosk", convenience: "Minimarkt", clothes: "Modegeschäft", beauty: "Kosmetikstudio",
    florist: "Blumenladen", optician: "Optiker", bicycle: "Fahrradladen", car_repair: "Kfz-Werkstatt", butcher: "Metzgerei",
    chemist: "Drogerie", mobile_phone: "Handyshop", books: "Buchhandlung",
    ubahn: "U-Bahnhof", sbahn: "S-Bahnhof", bus_stop: "Bushaltestelle", school: "Schule", university: "Universität", office: "Büro",
  },
  // die häufigsten weiteren OpenStreetMap-Werte; alle anderen heißen "Geschäft"
  otherPlaceTypes: {
    jewelry: "Schmuckgeschäft", car: "Autohaus", shoes: "Schuhgeschäft", beverages: "Getränkemarkt",
    interior_decoration: "Einrichtungsgeschäft", tailor: "Schneiderei", furniture: "Möbelgeschäft",
    vacant: "Leer stehender Laden", greengrocer: "Obst- und Gemüseladen", massage: "Massagestudio",
    travel_agency: "Reisebüro", deli: "Feinkostladen", cosmetics: "Kosmetikgeschäft", stationery: "Schreibwarenladen",
    laundry: "Waschsalon", art: "Kunsthandlung", wine: "Weinhandlung", tattoo: "Tattoostudio", dry_cleaning: "Reinigung",
    bookmaker: "Wettbüro", gift: "Geschenkeladen", medical_supply: "Sanitätshaus", hearing_aids: "Hörgeräteakustiker",
    sports: "Sportgeschäft", electronics: "Elektronikgeschäft", antiques: "Antiquitätengeschäft", newsagent: "Zeitschriftenladen",
    funeral_directors: "Bestattungsinstitut", pet: "Zoohandlung", copyshop: "Copyshop", telecommunication: "Telekommunikationsladen",
    ticket: "Ticketverkauf", bed: "Bettengeschäft", kitchen: "Küchenstudio", musical_instrument: "Musikgeschäft",
    variety_store: "Haushalts- und Sonderpostenladen", computer: "Computergeschäft", coffee: "Kaffeegeschäft",
    motorcycle: "Motorradhändler", tobacco: "Tabakladen", hardware: "Eisenwarengeschäft", mall: "Einkaufszentrum",
    garden_centre: "Gartencenter", toys: "Spielwarengeschäft", alcohol: "Spirituosengeschäft", second_hand: "Secondhandladen",
    doityourself: "Baumarkt", department_store: "Kaufhaus", perfumery: "Parfümerie", watches: "Uhrengeschäft",
    locksmith: "Schlüsseldienst", confectionery: "Süßwarenladen", pet_grooming: "Hundesalon", farm: "Hofladen",
    houseware: "Haushaltswarengeschäft", hifi: "Hi-Fi-Geschäft", pastry: "Konditorei", bathroom_furnishing: "Badstudio",
    tea: "Teeladen", fabric: "Stoffgeschäft", photo: "Fotogeschäft",
  },
  unknownPlaceType: () => "Geschäft",

  placePopup: {
    walk: (m, min) => `${m} m entfernt, ${min} Min. zu Fuß`,
  },

  directions: {
    north: "nördlich", "north-east": "nordöstlich", east: "östlich", "south-east": "südöstlich",
    south: "südlich", "south-west": "südwestlich", west: "westlich", "north-west": "nordwestlich",
  },

  // Texte der Kartensteuerung (MapLibre)
  mapControls: {
    "Map.Title": "Karte",
    "NavigationControl.ZoomIn": "Vergrößern",
    "NavigationControl.ZoomOut": "Verkleinern",
  },
};

// Mehrzahl der Branchen für die Zeilen zur Konkurrenz (die API sendet nur die Einzahl).
export const PLURALS = {
  cafe: "Cafés", bakery: "Bäckereien", fast_food: "Imbisse", hair_salon: "Friseursalons",
  restaurant: "Restaurants", bar: "Bars", pub: "Kneipen", ice_cream: "Eisdielen",
  pharmacy: "Apotheken", supermarket: "Supermärkte", kiosk: "Kioske", convenience: "Minimärkte",
  clothes: "Modegeschäfte", beauty: "Kosmetikstudios", florist: "Blumenläden", optician: "Optiker",
  bicycle: "Fahrradläden", car_repair: "Kfz-Werkstätten", butcher: "Metzgereien", chemist: "Drogerien",
  mobile_phone: "Handyshops", books: "Buchhandlungen",
};

function capitalise(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// "A", "A und B", "A, B und C"
function list(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}

export default S;
