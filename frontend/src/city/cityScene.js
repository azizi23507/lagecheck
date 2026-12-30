// The city picture on the home page: every 200 m square of a city as a box, as high as its score.
// Drawn with our own WebGL code, not with the map: that saves about 1 MB, so it also runs on phones.
import { CITIES } from "../cities.js";
import { Boxes, NUMBERS, animate, multiply, project, rgb } from "../gl/boxes.js";

const M_LAT = 111320;                  // meters per degree
const HALF = 92;                       // half a square in meters, with a small gap
const METERS_PER_POINT = 24;
const GROW_MS = 1100;
const SINK_MS = 420;
const SHADE = [0.3, 0.62, 0.8];        // the dark sides turn blue, like snow in the shade

// the color steps, also shown in the legend
export const STEPS = [[0, "#4aa9d8"], [20, "#69bfe6"], [40, "#93d2ee"], [60, "#c4e7f6"], [75, "#ffffff"]];
const COLORS = STEPS.map(([from, hex]) => [from, rgb(hex)]);
const colorOf = (score) => COLORS.findLast(([from]) => score >= from)[1];

// Camera: looks at the center from "distance" meters (times "far"), turned by "turn", "tilt" above the ground.
function camera(turn, narrow, far) {
  const tilt = narrow ? 0.85 : 0.56;
  const distance = far * (narrow ? 36500 : 25500);
  const eye = [Math.sin(turn) * Math.cos(tilt) * distance, -Math.cos(turn) * Math.cos(tilt) * distance, Math.sin(tilt) * distance];
  const back = eye.map((v) => v / distance);
  const right = [Math.cos(turn), Math.sin(turn), 0];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const view = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, 0, 0, -distance, 1];
  const [front, end] = [distance / 4, distance * 3];
  const lens = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(end + front) / (end - front), -1, 0, 0, (-2 * end * front) / (end - front), 0];
  return multiply(lens, view);
}

// Zooms and moves the picture so that the whole city fits into it, standing on the lower edge. Every square counts
// as 100 points high: another type of business does not change the size.
function fit(matrix, xy, width, height) {
  let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const [x, y] of xy) {
    const base = project(matrix, x, y, 0, 2, 2);
    const roof = project(matrix, x, y, 100 * METERS_PER_POINT, 2, 2);
    left = Math.min(left, base[0], roof[0]);
    right = Math.max(right, base[0], roof[0]);
    top = Math.min(top, roof[1]);
    bottom = Math.max(bottom, base[1]);
  }
  const edge = 6;            // half a box and a little air, in pixels
  const zoom = Math.min((width - 2 * edge) / (right - left), (height - 2 * edge) / (bottom - top));
  const [sx, sy] = [(2 * zoom) / width, (2 * zoom) / height];
  const dx = -sx * ((left + right) / 2 - 1);
  const dy = -1 + (2 * edge) / height + sy * (bottom - 1);
  return multiply([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, 1, 0, dx, dy, 0, 1], matrix);
}

// Returns null without WebGL2. onDraw(id, place): called after each drawing of a city; place(lat, lon) -> [x, y]
// just above the box there. onCity(id): this city starts to grow, or null: the old one starts to sink.
export function createCity(canvas, { onDraw, onCity }) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const hills = new Boxes(gl);
  let id = null;             // the city that is shown
  let xy = [];               // its squares in meters from the center
  let scores = [];
  let nearest = new Map();   // "lat,lon" -> number of the square there
  let sinking = false;
  let next = null;           // the answer of /city that waits until the old city is gone
  let t = 1;
  let turn = -0.3;
  let matrix = null;
  let fitted = "";           // what the matrix was made for
  let frame = 0;
  let stop = () => {};
  let gone = false;

  function toMeters(lat, lon) {
    const { view } = CITIES[id];
    return [(lon - view.lon) * M_LAT * Math.cos((view.lat * Math.PI) / 180), (lat - view.lat) * M_LAT];
  }

  function squareAt(lat, lon) {
    const key = `${lat},${lon}`;
    if (!nearest.has(key)) {
      const [x, y] = toMeters(lat, lon);
      let [best, near] = [0, Infinity];
      xy.forEach((q, i) => {
        const d = (q[0] - x) ** 2 + (q[1] - y) ** 2;
        if (d < near) [best, near] = [i, d];
      });
      nearest.set(key, best);
    }
    return nearest.get(key);
  }

  function draw() {
    frame = 0;
    if (gone || !id) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const now = `${id}|${turn}|${width}|${height}`;
    if (now !== fitted) matrix = fit(camera(turn, width < 760, CITIES[id].view.far), xy, width, height);
    fitted = now;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    hills.draw(matrix, t, SHADE);
    onDraw(id, (lat, lon) =>
      project(matrix, ...toMeters(lat, lon), (scores[squareAt(lat, lon)] + 12) * METERS_PER_POINT, width, height));
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  // moves every box from its last score to the new one
  function move(to, ms, ease, done) {
    const data = new Float32Array(xy.length * NUMBERS);
    xy.forEach(([x, y], i) => {
      data.set([x, y, HALF, HALF, 0, scores[i] * METERS_PER_POINT, 0, to[i] * METERS_PER_POINT,
        ...colorOf(scores[i]), 1, ...colorOf(to[i]), 1], i * NUMBERS);
    });
    hills.set(data);
    scores = to;
    stop();
    stop = animate(ms, (p) => {
      t = p;
      redraw();
      if (p === 1) done?.();
    }, ease);
  }

  function build(city) {
    id = city.city;
    xy = city.lat.map((lat, i) => toMeters(lat, city.lon[i]));
    scores = xy.map(() => 0);
    nearest = new Map();
    onCity(id);
    move(city.scores, GROW_MS);
  }

  function leave() {
    if (!id || sinking) return;
    sinking = true;
    onCity(null);
    move(xy.map(() => 0), SINK_MS, (p) => p * p, () => {
      sinking = false;
      if (next) build(next);
      next = null;
    });
  }

  return {
    redraw,
    leave,
    show(city) {
      if (!id) build(city);
      else if (sinking || city.city !== id) {
        next = city;
        leave();
      } else move(city.scores, GROW_MS);
    },
    turn(by) {
      turn += by;
      redraw();
    },
    // the square under the mouse: { score, x, y } or null
    at(px, py) {
      if (!matrix || sinking) return null;
      let best = null;
      for (let i = 0; i < xy.length; i++) {
        const q = project(matrix, xy[i][0], xy[i][1], scores[i] * METERS_PER_POINT, canvas.clientWidth, canvas.clientHeight);
        if (q && Math.abs(q[0] - px) < 7 && Math.abs(q[1] - py) < 7 && (!best || q[2] < best.depth)) {
          best = { score: scores[i], x: q[0], y: q[1], depth: q[2] };
        }
      }
      return best;
    },
    destroy() {
      gone = true;
      stop();
      cancelAnimationFrame(frame);
      // no loseContext(): React's development mode mounts twice and would get the lost context back
    },
  };
}
