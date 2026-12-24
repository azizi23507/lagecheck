import S from "./strings.js";

// The text for a listing, from a /match result: the three best types, what is around, the nearest station.
export function listingText(m) {
  const stations = m.places.filter((p) => p.type === "ubahn" || p.type === "sbahn").sort((a, b) => a.distance_m - b.distance_m);
  const nearest = stations[0];
  return S.match.listing({
    address: m.address,
    types: m.ranking.slice(0, 3).map((row) => S.aType[row.type]),
    shops: m.counts.shops,
    residents: m.counts.residents,
    station: nearest?.name ? { kind: S.placeTypes[nearest.type], name: nearest.name, walk: nearest.walk_min } : null,
  });
}
