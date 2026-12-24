// The five factors of the score, from the ground up: the storeys of the score tower.
// colour: the same as --shops, --transit, ... in tokens.css (the map needs it as a value).
// The order and the colours were checked for colour blindness.
// radius: the circle on the map in metres; groups: the marker groups on the map (map/markers.js).
export const FACTORS = [
  { id: "shops", colour: "#f29100", radius: 200, groups: ["food", "shops"] },
  { id: "transit", colour: "#1f6fc4", radius: 600, groups: ["ubahn", "sbahn", "busStops"] },
  { id: "residents", colour: "#7ab51d", radius: 500, groups: [] },
  { id: "magnets", colour: "#8b3fa0", radius: 500, groups: ["magnets"] },
  { id: "competition", colour: "#e0503c", radius: 300, groups: ["competitors"] },
];

// from the top down, as in the lists next to a tower
export const TOP_DOWN = [...FACTORS].reverse();
