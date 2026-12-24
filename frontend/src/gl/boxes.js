// Draws many upright boxes with WebGL2: the city on the home page and the score tower on the map.
// Every box has two states (heights and colors); t goes from 0 to 1 between them.

const FACES = [   // six corners per face, then its direction; no bottom face
  [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, -1, 1], [1, 1, 1], [-1, 1, 1], [0, 0, 1]],
  [[1, -1, 0], [1, 1, 0], [1, 1, 1], [1, -1, 0], [1, 1, 1], [1, -1, 1], [1, 0, 0]],
  [[-1, -1, 0], [-1, 1, 0], [-1, 1, 1], [-1, -1, 0], [-1, 1, 1], [-1, -1, 1], [-1, 0, 0]],
  [[-1, -1, 0], [1, -1, 0], [1, -1, 1], [-1, -1, 0], [1, -1, 1], [-1, -1, 1], [0, -1, 0]],
  [[-1, 1, 0], [1, 1, 0], [1, 1, 1], [-1, 1, 0], [1, 1, 1], [-1, 1, 1], [0, 1, 0]],
];
const CORNERS = 30;
const CUBE = new Float32Array(FACES.flatMap((f) => f.slice(0, 6).flatMap((v) => [...v, ...f[6]])));

const VERTEX = `#version 300 es
in vec3 corner; in vec3 side; in vec4 place; in vec4 heights; in vec4 color0; in vec4 color1;
uniform mat4 matrix; uniform float t; uniform vec3 shade;
out vec4 color; out float up;
void main() {
  float low = mix(heights.x, heights.z, t), high = mix(heights.y, heights.w, t);
  float light = side.z > .5 ? 1. : side.x > .5 ? .70 : side.x < -.5 ? .90 : side.y < -.5 ? .80 : .74;
  vec4 c = mix(color0, color1, t);
  color = vec4(c.rgb * mix(shade, vec3(1.), (light - .7) / .3), c.a);
  up = corner.z;
  gl_Position = matrix * vec4(place.xy + corner.xy * place.zw, mix(low, high, corner.z), 1.);
}`;
const FRAGMENT = `#version 300 es
precision mediump float;
in vec4 color; in float up; out vec4 result;
void main() { result = vec4(color.rgb * mix(.9, 1., up) * color.a, color.a); }`;

export const NUMBERS = 16;    // numbers per box: x, y, half width, half depth, low0, high0, low1, high1, rgba0, rgba1

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

// 4 x 4 matrices, column by column as in WebGL
export function multiply(a, b) {
  const out = new Float64Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k];
  return out;
}

// A point (x, y, z) -> [x, y, depth] in a picture of w x h pixels, or null behind the camera.
export function project(m, x, y, z, w, h) {
  const q = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (q <= 0) return null;
  return [
    ((m[0] * x + m[4] * y + m[8] * z + m[12]) / q + 1) / 2 * w,
    (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / q) / 2 * h,
    q,
  ];
}

export class Boxes {
  constructor(gl) {
    this.gl = gl;
    this.count = 0;
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      return s;
    };
    this.program = gl.createProgram();
    gl.attachShader(this.program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(this.program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(this.program) || "WebGL");

    this.array = gl.createVertexArray();
    gl.bindVertexArray(this.array);
    const attribute = (name, size, stride, offset, perBox) => {
      const at = gl.getAttribLocation(this.program, name);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, stride, offset);
      gl.vertexAttribDivisor(at, perBox);
    };
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, CUBE, gl.STATIC_DRAW);
    attribute("corner", 3, 24, 0, 0);
    attribute("side", 3, 24, 12, 0);
    this.buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    ["place", "heights", "color0", "color1"].forEach((name, i) => attribute(name, 4, NUMBERS * 4, i * 16, 1));
    gl.bindVertexArray(null);
  }

  // data: Float32Array with NUMBERS numbers per box
  set(data) {
    const { gl } = this;
    this.count = data.length / NUMBERS;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
  }

  // shade: color that the dark sides are multiplied with
  draw(matrix, t, shade) {
    if (!this.count) return;
    const { gl, program } = this;
    const uniform = (name) => gl.getUniformLocation(program, name);
    gl.useProgram(program);
    gl.bindVertexArray(this.array);
    gl.uniformMatrix4fv(uniform("matrix"), false, new Float32Array(matrix));
    gl.uniform1f(uniform("t"), t);
    gl.uniform3fv(uniform("shade"), shade);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.STENCIL_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, CORNERS, this.count);
    gl.bindVertexArray(null);
  }
}

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const slowDown = (p) => 1 - (1 - p) ** 3;

// Calls step(0..1) until ms have passed, slowing down at the end (ease). Returns a function that stops it.
// When the computer is busy (the map starts), it waits a little instead of jumping ahead, but never long:
// a number that stands still halfway would look like the result.
const LONGEST = 50;       // ms that one picture may move on
const LATEST = 1.6;       // it ends after this many times ms, however busy the computer is
export function animate(ms, step, ease = slowDown) {
  if (!ms || calm()) {
    step(1);
    return () => {};
  }
  let frame;
  let first;
  let last;
  let passed = 0;
  const next = (now) => {
    first ??= now;
    passed = Math.max(passed + Math.min(LONGEST, now - (last ?? now)), now - first - (LATEST - 1) * ms);
    last = now;
    const p = Math.min(1, passed / ms);
    step(ease(p));
    if (p < 1) frame = requestAnimationFrame(next);
  };
  frame = requestAnimationFrame(next);
  return () => cancelAnimationFrame(frame);
}
