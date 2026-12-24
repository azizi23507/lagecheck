// The score tower on the map: a MapLibre layer that puts the points of the factors on the roof of the house.
import { FACTORS } from "../factors.js";
import { Boxes, animate, multiply, project, rgb } from "../gl/boxes.js";

const METERS_PER_POINT = 1.9;
const HALF = 19;                              // half the width of the tower in meters
const INK = rgb("#0d2236");

export function createTower(maplibregl, map, point) {
  const mercator = maplibregl.MercatorCoordinate.fromLngLat(point);
  const scale = mercator.meterInMercatorCoordinateUnits();
  // meters east, north and up from the address -> the world of the map
  const world = [scale, 0, 0, 0, 0, -scale, 0, 0, 0, 0, scale, 0, mercator.x, mercator.y, 0, 1];
  let boxes = null;
  let data = null;
  let matrix = null;
  let t = 0;
  let hidden = false;
  let stop = () => {};
  let stories = [];

  return {
    id: "tower", type: "custom", renderingMode: "3d",
    onAdd(_, gl) { boxes = new Boxes(gl); },
    render(gl, { defaultProjectionData }) {
      matrix = multiply(defaultProjectionData.mainMatrix, world);
      if (data) {
        boxes.set(data);
        data = null;
      }
      if (!hidden) boxes.draw(matrix, t, [0.74, 0.74, 0.8]);
    },
    // factor: the chosen one, the others turn pale
    show(points, roof, factor, ms) {
      const list = [];
      stories = [];
      let z = roof;
      for (const f of FACTORS) {
        const height = (points[f.id] || 0) * METERS_PER_POINT;
        if (height < 0.1) continue;
        const pale = Boolean(factor) && factor !== f.id;
        const color = rgb(f.color).map((v) => (pale ? v * 0.45 + 0.52 : v));
        list.push(0, 0, HALF, HALF, z, z, z, z + Math.max(0.1, height - 0.7), ...color, 1, ...color, 1);
        stories.push({ id: f.id, color: f.color, points: points[f.id], pale, middle: z + height / 2 });
        z += height;
      }
      // the points that are missing to 100, as glass
      list.push(0, 0, HALF, HALF, z, z, z, roof + 100 * METERS_PER_POINT, ...INK, 0, ...INK, 0.13);
      data = new Float32Array(list);
      stop();
      stop = animate(ms, (p) => { t = p; map.triggerRepaint(); });
    },
    // where the names of the stories go: [{ id, color, points, pale, x, y }]
    labels(width, height) {
      if (!matrix || t < 0.6) return [];
      return stories.filter((s) => s.points >= 0.5).flatMap((s) => {
        const q = project(matrix, 0, 0, s.middle, width, height);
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

