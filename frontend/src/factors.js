// The five factors of the score, from the ground up: the stories of the score tower.
// color: the same as --shops, --transit, ... in tokens.css (the map needs it as a value).
// The order and the colors were checked for color blindness.
// radius: the circle on the map in meters; groups: the marker groups on the map (map/markers.js).
export const FACTORS = [
  { id: "shops", color: "#f29100", radius: 200, groups: ["food", "shops"] },
  { id: "transit", color: "#1f6fc4", radius: 600, groups: ["ubahn", "sbahn", "busStops"] },
  { id: "residents", color: "#7ab51d", radius: 500, groups: [] },
  { id: "magnets", color: "#8b3fa0", radius: 500, groups: ["magnets"] },
  { id: "competition", color: "#e0503c", radius: 300, groups: ["competitors"] },
];

// The points each factor can give for a business type, from /business-types: { shops: 50, ... }.
// Undefined until the list has loaded.
export const maxPoints = (types, type) => types.find((t) => t.type === type)?.weights;

// from the top down, as in the lists next to a tower
export const TOP_DOWN = [...FACTORS].reverse();
