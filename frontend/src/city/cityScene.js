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

// Camera: looks at the middle of the city, turned by "turn", "tilt" above the ground.
function camera(turn, tilt, distance) {
  const eye = [Math.sin(turn) * Math.cos(tilt) * distance, -Math.cos(turn) * Math.cos(tilt) * distance, Math.sin(tilt) * distance];
  const back = eye.map((v) => v / distance);
  const right = [Math.cos(turn), Math.sin(turn), 0];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const view = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, 0, 0, -distance, 1];
  const [front, end] = [distance / 4, distance * 3];
  const lens = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(end + front) / (end - front), -1, 0, 0, (-2 * end * front) / (end - front), 0];
  return multiply(lens, view);
}

// Zoom and place of the picture, for one window size. The city is fitted as a round plate, which looks the same from
// every side: nothing is cut off while it turns, and it never grows, shrinks or slides. room: free space in pixels.
function fit(tilt, distance, radius, width, height, room) {
  const plate = camera(0, tilt, distance);
  let [side, top, bottom] = [0, Infinity, -Infinity];
  for (let a = 0; a < 2 * Math.PI; a += 0.1) {
    const [x, y] = [Math.cos(a) * radius, Math.sin(a) * radius];
    const base = project(plate, x, y, 0, 2, 2);
    const roof = project(plate, x, y, 60 * METERS_PER_POINT, 2, 2);
    side = Math.max(side, base[0] - 1, roof[0] - 1);
    top = Math.min(top, roof[1]);
    bottom = Math.max(bottom, base[1]);
  }
  const zoom = Math.min((room.right - room.left) / (2 * side), (room.bottom - room.top) / (bottom - top));
  const middle = (room.top + room.bottom) / 2 - zoom * ((top + bottom) / 2 - 1);
  return [(2 * zoom) / width, 0, 0, 0, 0, (2 * zoom) / height, 0, 0, 0, 0, 1, 0,
    (room.left + room.right) / width - 1, 1 - (2 * middle) / height, 0, 1];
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
  let turn = -0.5;
  let matrix = null;
  let tilt = 0;
  let distance = 0;
  let frameOfCity = null;    // zoom and place, like tilt and distance the same for every turn
  let fitted = "";           // the city and window size they were made for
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
    const now = `${id}|${width}|${height}`;
    if (now !== fitted) {
      // the padding in the CSS keeps the text and the legend free
      const pad = getComputedStyle(canvas.parentElement);
      const room = { left: parseFloat(pad.paddingLeft), top: parseFloat(pad.paddingTop), right: width - parseFloat(pad.paddingRight), bottom: height - parseFloat(pad.paddingBottom) };
      const { radius } = CITIES[id].view;
      const narrow = width < 760;
      // the taller the free space, the steeper the view, so the city fills it
      const steep = (1.18 * (room.bottom - room.top)) / (room.right - room.left) - 0.17;
      tilt = narrow ? 0.8 : Math.min(0.8, Math.max(0.38, steep));
      distance = (narrow ? 3.2 : 2.4) * radius;
      frameOfCity = fit(tilt, distance, radius, width, height, room);
      fitted = now;
    }
    matrix = multiply(frameOfCity, camera(turn, tilt, distance));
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
