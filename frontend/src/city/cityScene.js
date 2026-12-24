// The city picture on the home page: every 200 m square of Munich as a box, as high as its score.
// Drawn with our own WebGL code, not with the map: that saves about 1 MB, so it also runs on phones.
import { Boxes, NUMBERS, animate, multiply, project, rgb } from "../gl/boxes.js";

const CENTRE = { lat: 48.139, lon: 11.55 };
const M_LAT = 111320;
const M_LON = M_LAT * Math.cos((CENTRE.lat * Math.PI) / 180);
const HALF = 92;                       // half a square in metres, with a small gap
const METRES_PER_POINT = 24;
const SHADE = [0.3, 0.62, 0.8];        // the dark sides turn blue, like snow in the shade

// the colour steps, also shown in the legend
export const STEPS = [[0, "#4aa9d8"], [20, "#69bfe6"], [40, "#93d2ee"], [60, "#c4e7f6"], [75, "#ffffff"]];
const COLOURS = STEPS.map(([from, hex]) => [from, rgb(hex)]);
const colourOf = (score) => COLOURS.findLast(([from]) => score >= from)[1];
const PIN = rgb("#f29100");

const toMetres = (lat, lon) => [(lon - CENTRE.lon) * M_LON, (lat - CENTRE.lat) * M_LAT];

// Camera: looks at a point near the centre from "distance" metres, turned by "turn", "tilt" above the ground.
function camera(width, height, turn, narrow) {
  const tilt = narrow ? 0.72 : 0.56;
  const distance = narrow ? 36500 : 25500 * Math.max(1, 1.72 / (width / height));
  const eye = [Math.sin(turn) * Math.cos(tilt) * distance, -Math.cos(turn) * Math.cos(tilt) * distance, Math.sin(tilt) * distance];
  const back = eye.map((v) => v / distance);
  const right = [Math.cos(turn), Math.sin(turn), 0];
  const up = [back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]];
  const view = [right[0], up[0], back[0], 0, right[1], up[1], back[1], 0, right[2], up[2], back[2], 0, 0, 0, -distance, 1];
  const f = 1 / Math.tan(narrow ? 0.3 : 0.28);
  const [near, far] = [distance / 4, distance * 3];
  const wide = width / height;
  const [sx, sy] = narrow ? [f * 1.0, f * wide] : [f / wide, f];
  // moves the picture down and to the right, away from the headline (the numbers are negative depths)
  const [right0, down] = narrow ? [0, 0.4] : [-0.13, 0.42];
  const lens = [sx, 0, 0, 0, 0, sy, 0, 0, right0, down, -(far + near) / (far - near), -1, 0, 0, (-2 * far * near) / (far - near), 0];
  return multiply(lens, view);
}

// Returns null without WebGL2. onDraw(place): called after each drawing, place(lat, lon, score) -> [x, y].
export function createCity(canvas, city, onDraw) {
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  const n = city.lat.length;
  const xy = city.lat.map((lat, i) => toMetres(lat, city.lon[i]));
  const hills = new Boxes(gl);
  const pin = new Boxes(gl);
  let scores = new Array(n).fill(0);
  let t = 1;
  let turn = -0.3;
  let matrix = null;
  let frame = 0;
  let stop = () => {};
  let gone = false;

  function draw() {
    frame = 0;
    if (gone) return;
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(2, window.devicePixelRatio || 1);
    const [w, h] = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    matrix = camera(width, height, turn, width < 760);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    hills.draw(matrix, t, SHADE);
    pin.draw(matrix, 1, [0.72, 0.72, 0.72]);
    onDraw?.((lat, lon, score) => project(matrix, ...toMetres(lat, lon), score * METRES_PER_POINT, width, height));
  }
  const redraw = () => { frame ||= requestAnimationFrame(draw); };

  return {
    redraw,
    // moves every box from its last score to the new one
    show(next, ms) {
      const data = new Float32Array(n * NUMBERS);
      for (let i = 0; i < n; i++) {
        data.set([xy[i][0], xy[i][1], HALF, HALF, 0, scores[i] * METRES_PER_POINT, 0, next[i] * METRES_PER_POINT,
          ...colourOf(scores[i]), 1, ...colourOf(next[i]), 1], i * NUMBERS);
      }
      hills.set(data);
      scores = next;
      stop();
      stop = animate(ms, (p) => { t = p; redraw(); });
    },
    // an orange column at the chosen address
    pin(point) {
      const [x, y] = point ? toMetres(point.lat, point.lon) : [0, 0];
      pin.set(new Float32Array(point ? [x, y, 130, 130, 0, 4200, 0, 4200, ...PIN, 1, ...PIN, 1] : []));
      redraw();
    },
    turn(by) {
      turn += by;
      redraw();
    },
    // the square under the mouse: { score, x, y } or null
    at(px, py) {
      if (!matrix) return null;
      let best = null;
      for (let i = 0; i < n; i++) {
        const q = project(matrix, xy[i][0], xy[i][1], scores[i] * METRES_PER_POINT, canvas.clientWidth, canvas.clientHeight);
        if (q && Math.abs(q[0] - px) < 7 && Math.abs(q[1] - py) < 7 && (!best || q[2] < best.depth)) {
          best = { score: scores[i], x: q[0], y: q[1], depth: q[2] };
        }
      }
      return best;
    },
    scoreNear(lat, lon) {
      const [x, y] = toMetres(lat, lon);
      let best = 0;
      let near = Infinity;
      for (let i = 0; i < n; i++) {
        const d = (xy[i][0] - x) ** 2 + (xy[i][1] - y) ** 2;
        if (d < near) { near = d; best = scores[i]; }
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
