// The score tower on the map: a MapLibre layer that puts the points of the factors on the roof of the house.
import { FACTORS } from "../factors.js";
import { Boxes, animate, multiply, project, rgb } from "../gl/boxes.js";
import { gentle } from "../grow.js";

const METERS_PER_POINT = 1.9;
const HALF = 19;                              // half the width of the tower in meters
const INK = rgb("#0d2236");

export function createTower(maplibregl, map, point) {
  const mercator = maplibregl.MercatorCoordinate.fromLngLat(point);
  const scale = mercator.meterInMercatorCoordinateUnits();
  // meters east, north and up from the address -> the world of the map
  const world = [scale, 0, 0, 0, 0, -scale, 0, 0, 0, 0, scale, 0, mercator.x, mercator.y, 0, 1];
  let boxes = null;
  let matrix = null;
  let roof = 0;
  let stories = [];       // [{ id, points, pale, paint, from }] from: the points below it
  let grown = 0;          // how many points are built
  let changed = false;
  let hidden = false;
  let stop = () => {};

  // the stories as far as they are built, then the points that are missing to 100, as glass
  function build() {
    const list = [];
    const box = (low, high, color, alpha) => list.push(0, 0, HALF, HALF, low, high, low, high, ...color, alpha, ...color, alpha);
    for (const s of stories) {
      const height = Math.min(s.points, grown - s.from) * METERS_PER_POINT;
      const low = roof + s.from * METERS_PER_POINT;
      if (height > 0) box(low, low + Math.max(0.1, height - 0.7), s.paint, 1);
    }
    box(roof + grown * METERS_PER_POINT, roof + 100 * METERS_PER_POINT, INK, 0.13);
    boxes.set(new Float32Array(list));
  }

  return {
    id: "tower", type: "custom", renderingMode: "3d",
    onAdd(_, gl) { boxes = new Boxes(gl); },
    render(gl, { defaultProjectionData }) {
      matrix = multiply(defaultProjectionData.mainMatrix, world);
      if (changed) build();
      changed = false;
      if (!hidden) boxes.draw(matrix, 1, [0.74, 0.74, 0.8]);
    },
    // Builds the tower story by story in ms (0: at once). factor: the chosen one, the others turn pale
    show(points, onRoof, factor, ms) {
      roof = onRoof;
      stories = [];
      let sum = 0;
      for (const f of FACTORS) {
        if (points[f.id] < 0.05) continue;
        const pale = Boolean(factor) && factor !== f.id;
        stories.push({ id: f.id, points: points[f.id], pale, paint: rgb(f.color).map((v) => (pale ? v * 0.45 + 0.52 : v)), from: sum });
        sum += points[f.id];
      }
      stop();
      stop = animate(ms, (p) => { grown = sum * p; changed = true; map.triggerRepaint(); }, gentle);
    },
    // where the names of the stories go, each one once its story is there: [{ id, points, pale, x, y }]
    labels(width, height) {
      if (!matrix) return [];
      return stories.filter((s) => s.points >= 0.5 && grown > s.from + s.points / 2).flatMap((s) => {
        const q = project(matrix, 0, 0, roof + (s.from + s.points / 2) * METERS_PER_POINT, width, height);
        return q ? [{ ...s, x: q[0], y: q[1] }] : [];
      });
    },
    hide(yes) {
      hidden = yes;
      map.triggerRepaint();
    },
    stop() { stop(); },
  };
}

// The house at a point from the map tiles, or the nearest one within 40 m: { height, polygon } or null.
export function houseAt(map, lat, lon) {
  const mLat = 111320;
  const mLon = mLat * Math.cos((lat * Math.PI) / 180);
  const inside = (ring) => {
    let hit = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [[x1, y1], [x2, y2]] = [ring[i], ring[j]];
      if (y1 > lat !== y2 > lat && lon < ((x2 - x1) * (lat - y1)) / (y2 - y1) + x1) hit = !hit;
    }
    return hit;
  };
  let best = null;
  let near = 40;
  for (const f of map.querySourceFeatures("tiles", { sourceLayer: "building" })) {
    const polygons = f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates];
    for (const polygon of polygons) {
      const house = { height: f.properties.render_height || 12, polygon };
      if (inside(polygon[0])) return house;
      for (const [x, y] of polygon[0]) {
        const d = Math.hypot((x - lon) * mLon, (y - lat) * mLat);
        if (d < near) { near = d; best = house; }
      }
    }
  }
  return best;
}

