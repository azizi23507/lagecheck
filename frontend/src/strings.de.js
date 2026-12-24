// Alle Texte der Oberfläche auf Deutsch (Anrede: Sie). Gleiche Schlüssel wie strings.en.js.

const S = {
  appName: "Lagecheck",
  description: "Lagecheck bewertet Münchner Adressen für kleine Unternehmen, auf Basis offener Daten.",
  slogan: "was eine Lage für Ihr Geschäft wert ist",
  skip: "Zum Inhalt springen",
  result: "Ergebnis",
  language: "Sprache",

  modes: {
    label: "Hauptmenü",
    home: "Lage finden",
    check: "Lage finden",
    match: "Leerstand füllen",
    compare: "Vergleichen",
    brokers: "Für Makler",
    how: "So funktioniert es",
    pricing: "Preise",
    about: "Über uns",
    legal: "Impressum und Datenschutz",
    report: "Bericht",
  },
  modesShort: { home: "Lage", match: "Leerstand", compare: "Vergleich", brokers: "Makler" },

  // Branche im Satz, Akkusativ: "Ich möchte ein Café eröffnen", "für ein Café"
  aType: {
    cafe: "ein Café", bakery: "eine Bäckerei", fast_food: "einen Imbiss", hair_salon: "einen Friseursalon",
    restaurant: "ein Restaurant", bar: "eine Bar", pub: "eine Kneipe", ice_cream: "eine Eisdiele", pharmacy: "eine Apotheke",
    supermarket: "einen Supermarkt", kiosk: "einen Kiosk", convenience: "einen Minimarkt", clothes: "ein Modegeschäft",
    beauty: "ein Kosmetikstudio", florist: "einen Blumenladen", optician: "ein Optikergeschäft", bicycle: "einen Fahrradladen",
    car_repair: "eine Kfz-Werkstatt", butcher: "eine Metzgerei", chemist: "eine Drogerie", mobile_phone: "einen Handyshop",
    books: "eine Buchhandlung",
  },

  home: {
    before: "Ich möchte",
    after: "eröffnen, und zwar hier:",
    placeholder: "Leopoldstraße 50",
    button: "Adresse prüfen",
    instead: "Ich habe einen leeren Laden",
    needAddress: "Geben Sie zuerst eine Münchner Adresse ein.",
    good: (type) => `von 6.108 Lagen in München erreichen 75 Punkte oder mehr für ${type}.`,
    cityAlt: (n, type) => `3D-Bild von München: 6.108 Lagen, jede so hoch wie ihr Score für ${type}. ${n} Lagen erreichen 75 Punkte oder mehr, die meisten nahe am Zentrum.`,
    hover: (score, type) => `${score} Punkte für ${type}`,
    turn: "Ziehen, um die Stadt zu drehen",
    promise: "Sie sehen den Score von 0 bis 100, woraus er besteht und welche Lagen in der Nähe besser abschneiden. Kostenlos, aus offenen Daten.",
    openTitle: "Dasselbe Café an drei Adressen",
    openText: "Wir zeichnen den Score als Gebäude. Jede Farbe steht für etwas, das wir rund um die Adresse zählen. Je höher, desto mehr Punkte.",
    shopTitle: "Ich habe einen leeren Laden",
    shopText: "Sie sehen, welche Branchen an solchen Orten am häufigsten eröffnen, mit Gründen und einem Text für Ihr Inserat.",
    shopExample: (address) => `Beispiel: ${address}`,
    shopButton: "Passende Branchen ansehen",
    hundredTitle: "Von 100 neuen Restaurants, Cafés und Bars gibt es nach fünf Jahren noch 36",
    hundredText: "Dafür gibt es viele Gründe. Die Lage ist der eine, den Sie nach dem Mietvertrag nicht mehr ändern können. Und die meisten wählen sie nach Bauchgefühl.",
    hundredSource: "Destatis, November 2025: neue Unternehmen der Gastronomie in Deutschland",
    hundredAlt: "100 kleine Läden, 36 davon sind geöffnet",
    testTitle: "Geprüft an dem, was wirklich eröffnet hat",
    testText: "Wir haben Läden in München genommen, in denen seit 2020 eine Branche eine andere abgelöst hat, und unser Modell nach den passenden Branchen gefragt. Wie oft war die richtige unter den ersten drei?",
    testLink: "So funktioniert es, und hier liegt es falsch",
    priceTitle: "Solange wir testen, ist alles kostenlos",
    priceText: "Lagecheck ist ein Studienprojekt. Für später haben wir Preise geplant, aber noch steht nichts zum Verkauf.",
    priceLink: "Geplante Preise ansehen",
  },
  test: { us: "Lagecheck", guess: "Immer die drei häufigsten Branchen nennen", chance: "Reiner Zufall" },

  form: {
    address: "Adresse in München",
    addressPlaceholder: "z. B. Leopoldstraße 50",
    type: "Branche",
    lessReliable: "weniger zuverlässig",
    previousUse: "Vorherige Nutzung",
    noPreviousUse: "Nicht bekannt",
    checkButton: "Prüfen",
    compareButton: "Adressen vergleichen",
    matchButton: "Wer passt?",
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
    matchTitle: "Mein Laden steht leer. Wer passt?",
    matchText: "Geben Sie die Adresse ein. Lagecheck ordnet die Branchen danach, wie oft sie an ähnlichen Standorten eröffnet haben.",
    compareTitle: "Welche Adresse ist besser?",
    compareText: "Geben Sie zwei oder drei Münchner Adressen und eine Branche ein.",
    tryExample: "Oder zum Ausprobieren",
    compareExample: "Mit drei Beispieladressen ausprobieren",
  },

  factors: {
    shops: "Geschäfte",
    transit: "ÖPNV",
    residents: "Einwohner",
    magnets: "Schulen und Büros",
    competition: "Wenig Konkurrenz",   // wenige Punkte = viele Konkurrenten
  },

  score: {
    points: "von 100 Punkten",
    higherThan: (p, type) => `Höher als in ${Math.min(99, Math.floor(p))}\u00a0% der Münchner Lagen für ${type}.`,
    context: "Verglichen mit allen Lagen in München. Keine Erfolgswahrscheinlichkeit.",
    reliabilityNote: (note) => capitalize(note) + ".",
    builtFrom: "Woraus der Score besteht",
    of: "von",
    upTo: (n) => `max. ${n}`,
    missing: (missing, gap, factor) => `Zu 100 fehlen ${missing} Punkte. Die größte Lücke: „${factor}“ (${gap}).`,
    tapHint: "Je länger der Balken, desto wichtiger der Faktor. Antippen zeigt die Orte auf der Karte.",
    towerAlt: (score) => `Der Score als Turm: ${score} von 100 Punkten`,
    distributionAlt: (score) => `Alle 6.108 Münchner Lagen nach Score. Diese Adresse hat ${score} Punkte.`,
    distribution: "Alle Münchner Lagen nach Score",
  },

  reasons: {
    good: "Pluspunkte",
    risk: "Zu beachten",
    tip: "Tipp",
  },

  counts: {
    shops: (n) => `${n === 1 ? "1 Geschäft oder Restaurant" : `${num(n)} Geschäfte und Restaurants`} im Umkreis von 200 m`,
    residents: (n) => `${num(n)} Menschen wohnen im Umkreis von 500 m`,
    magnets: (n) => `${num(n)} Schulen, Universitäten, Supermärkte und Büros im Umkreis von 500 m`,
    transit: (stations, stops) =>
      `${stations === 1 ? "1 Bahnhof" : `${stations || "Keine"} Bahnhöfe`} im Umkreis von 600 m, ${stops === 1 ? "1 Bushaltestelle" : `${stops || "keine"} Bushaltestellen`} im Umkreis von 300 m`,
    competitors: (n, plural) => `${n ? `${n} ${n === 1 ? "Betrieb" : "Betriebe"} derselben Branche` : `Keine ${plural}`} im Umkreis von 300 m`,
  },

  better: {
    title: "Bessere Lagen in der Nähe",
    none: (close) => `Im Umkreis von 600 m hat keine Lage einen deutlich höheren Score. Bis zu ${close} Punkte Unterschied sind praktisch gleich.`,
    row: (more, distance, direction) => `${more} ${more === 1 ? "Punkt" : "Punkte"} mehr, ${distance} m ${direction}`,
    show: "Auf der Karte",
  },

  legend: {
    title: "Auf der Karte",
    address: "Adresse",
    food: "Gastronomie, bis 200 m",
    shops: "Andere Geschäfte und Dienste, bis 200 m",
    competitors: (plural) => `${capitalize(plural)}, bis 300 m`,
    ubahn: "U-Bahnhöfe, bis 600 m",
    sbahn: "S-Bahnhöfe, bis 600 m",
    busStops: "Bushaltestellen, bis 300 m",
    magnets: "Schulen, Universitäten, Supermärkte, Büros, bis 500 m",
    ring: (m) => `${m} m um die Adresse`,
    better: "Lagen mit höherem Score",
  },
  backUp: "Zurück zur Liste",

  report: {
    offerTitle: "Für das Gespräch mit Bank oder Vermieter",
    offerText: "Der Bericht enthält den Score, alle Konkurrenten mit Namen, bessere Lagen und die Belege, auf zwei Seiten.",
    open: "Bericht öffnen",
    shopOfferTitle: "Für das Gespräch mit dem Eigentümer",
    shopOfferText: "Der Bericht enthält die ganze Rangliste mit den Gründen, das Gebäude und den Text für das Inserat, auf zwei Seiten.",
    print: "Drucken oder als PDF speichern",
    emptyTitle: "Ein Bericht beginnt mit einer Adresse",
    emptyText: "Prüfen Sie zuerst eine Adresse oder einen leeren Laden. Den Bericht öffnen Sie dann im Ergebnis.",
    title: "Standortbericht",
    shopTitle: "Leerstandsbericht",
    back: "Zurück zum Ergebnis",
    printed: (date) => `Erstellt am ${date}`,
    mapAlt: (address) => `3D-Karte der Umgebung von ${address}`,
    headline: (type, address) => `${capitalize(type)}, ${address}`,
    shopHeadline: (address) => `Wer passt in den Laden ${address}?`,
    factors: "Die fünf Faktoren",
    competitors: "Konkurrenten bis 300 m",
    noCompetitors: "Keine auf der Karte.",
    noName: "Ohne Namen auf der Karte",
    moreCompetitors: (n) => `und ${n} weitere`,
    others: "Was hier sonst noch passt",
    othersNote: "Anteil an den Neueröffnungen an solchen Orten, wenn die vorherige Nutzung nicht bekannt ist.",
    evidence: "Wie verlässlich ist das?",
    evidenceText: "Der Score vergleicht diese Adresse mit 6.108 Münchner Lagen. In unseren Tests haben neue Läden tatsächlich häufiger dort eröffnet, wo der Score hoch ist. Ihre Miete, Ihr Konzept und die Zahl der Passanten kennt er nicht.",
    shopEvidenceText: "Die Rangliste hat aus 4.449 Eröffnungen in München seit 2020 gelernt. In unserem Test war die Branche, die wirklich eröffnet hat, bei 50\u00a0% der Läden unter den ersten drei. Wer immer die drei häufigsten Branchen nennt, erreicht 39\u00a0%.",
  },

  compare: {
    ahead: (address, gap) => `${address} liegt ${gap} Punkte vorn`,
    level: (addresses) => `${list(addresses)} liegen praktisch gleichauf`,
    question: (type) => `Scores für ${type}, von 100`,
    factorColumn: "Punkte je Faktor",
    difference: (d) =>
      `${d.letter} liegt ${d.gap} Punkte hinter ${d.best}. Größter Unterschied: ${S.compare.factor[d.factor]}, ${d.points} statt ${d.bestPoints} Punkte.`,
    factor: { shops: "Geschäfte", residents: "Einwohner", magnets: "Schulen und Büros", transit: "ÖPNV", competition: "Konkurrenz" },
    onMap: "Auf der Karte",
    showOnMap: (letter, address) => `${letter}: ${address} auf der Karte zeigen`,
    open: "Ergebnis öffnen",
    change: "Adressen ändern",
    higher: "Höher als in",
    higherShare: (p) => `${Math.min(99, Math.floor(p))}\u00a0% der Lagen`,
  },

  match: {
    forRent: "Zu vermieten",
    signAlt: (sign) => `Ladenfront mit dem Schild ${sign}`,
    building: "Gebäude",
    buildingText: (b) => {
      if (b.kind === "none") return "Kein Gebäudeumriss an dieser Adresse gefunden.";
      const kinds = {
        residential: "Wohngebäude", commercial: "Gewerbegebäude", industrial: "Industriegebäude",
        public: "Öffentliches Gebäude", other: "Sonstiges Gebäude",
      };
      const parts = [kinds[b.kind] || kinds.other];
      if (b.area_m2) parts.push(`${num(b.area_m2)} m² Grundfläche`);
      if (b.levels) parts.push(`${b.levels} ${b.levels === 1 ? "Geschoss" : "Geschosse"}`);
      return parts.join(", ");
    },
    previousUse: (label) => `Vorherige Nutzung: ${label}`,
    // n: Eröffnungen von 100
    ofHundred: (plural, n) => `Auf ${plural} entfallen ${n < 1 ? "weniger als 1" : `etwa ${n}`} von 100 Neueröffnungen an solchen Orten.`,
    context: "Wie oft diese Branche eröffnet, nicht wie gut sie läuft.",
    times: (n) => `${n}-mal so oft wie der Durchschnitt`,
    areaScore: (type, n) => `Score für ${type}: ${n}\u00a0von\u00a0100`,
    rankingTitle: "Alle Branchen, geordnet",
    rankingNote: "Gelernt aus Eröffnungen in München seit 2020. Die Linie zeigt den Durchschnitt. Tippen Sie auf eine Branche, um die Gründe zu sehen.",
    col: { type: "Branche", chance: "Anteil", vsAverage: "ggü. Schnitt", fit: "Eignung", areaScore: "Lage-Score", reasons: "Gründe" },
    rareTitle: "Zu selten für die Rangliste",
    rareNote: "Diese Branchen haben in München seit 2020 zu selten eröffnet, um daraus zu lernen. Ihr Lage-Score gilt trotzdem.",
    fit: { strong: "Passt sehr gut", good: "Passt gut", medium: "Passt mittel", weak: "Passt wenig" },
    noReasons: "Kein einzelner Faktor sticht heraus",
    listingTitle: "Text für Ihr Inserat",
    listing: (d) =>
      `Laden zu vermieten: ${d.address}. Die Lage eignet sich für ${d.types[0]}, ${d.types[1]} oder ${d.types[2]}: ${num(d.shops)} Geschäfte und Restaurants im Umkreis von 200 m, ${num(d.residents)} Einwohner im Umkreis von 500 m.${d.station ? ` ${d.station.kind} ${d.station.name}: ${d.station.walk} Min. zu Fuß.` : ""}`,
    copy: "Text kopieren",
    copied: "Kopiert",
  },

  brokers: {
    title: "Jeder leere Laden mit seinen besten Mietern",
    example: "Das ist ein Beispiel mit unseren Demo-Adressen. Fügen Sie Ihren ersten Laden hinzu, um Ihre eigene Liste zu beginnen.",
    own: (n, max) => `${n} von ${max} Läden. Die Liste bleibt in diesem Browser.`,
    add: "Laden hinzufügen",
    addButton: "Hinzufügen",
    full: (max) => `Die Liste ist voll. In diese Testversion passen ${max} Läden.`,
    open: "Öffnen",
    remove: (address) => `${address} aus der Liste entfernen`,
    removeShort: "Entfernen",
    csv: "Als Tabelle herunterladen (CSV)",
    reset: "Meine Liste löschen",
    empty: "Ihre Liste ist leer.",
    plans: "Was Makler später zahlen würden",
    plansText: "79 € im Monat für 10 Läden oder 149 € im Monat für 40 Läden. Noch steht nichts zum Verkauf: Solange wir testen, ist es kostenlos.",
    plansLink: "Kosten ausrechnen",
  },

  footer: {
    promise: "Eine Entscheidungshilfe, keine Erfolgsgarantie.",
    use: "Nutzen",
    more: "Mehr erfahren",
    data: "Daten",
    code: "Code auf GitHub",
  },

  states: {
    loading: "Wird geladen",
    mapLoading: "Karte wird geladen",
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
    tiles: "Kartenbild: OpenFreeMap © OpenMapTiles",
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
    "NavigationControl.ResetBearing": "Ziehen dreht die Karte, Klicken richtet sie nach Norden aus",
    "CooperativeGesturesHandler.WindowsHelpText": "Strg + Scrollen vergrößert die Karte",
    "CooperativeGesturesHandler.MacHelpText": "⌘ + Scrollen vergrößert die Karte",
    "CooperativeGesturesHandler.MobileHelpText": "Karte mit zwei Fingern bewegen",
  },
  mapView: { above: "Von oben", tilted: "3D-Ansicht" },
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

const num = (n) => n.toLocaleString("de-DE");

function capitalize(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

// "A", "A und B", "A, B und C"
function list(items) {
  return items.length < 2 ? items.join("") : `${items.slice(0, -1).join(", ")} und ${items[items.length - 1]}`;
}

export default S;
