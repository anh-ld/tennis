// A small 3D painter for the figures: round shapes with light, shade and depth, drawn with WebGL on a canvas of its own.
// x is to the right, y up and z towards the viewer.
const VERTEX = `
attribute vec3 p, n; attribute float t;
uniform vec3 ax, ay, az, at, size; uniform vec4 view; uniform vec2 turn, shift; uniform vec3 dx, dy, dat;
varying vec3 world, normal, own; varying vec2 decal;
vec3 spin(vec3 v) { return vec3(v.x * turn.x + v.z * turn.y, v.y, v.z * turn.x - v.x * turn.y); }
void main() {
  vec3 q = p * mix(size.x, size.y, t) + vec3(0., t * size.z, 0.);
  own = q;
  vec3 m = at + ax * q.x + ay * q.y + az * q.z;
  // The side of a limb that gets thinner faces its end a little.
  float tip = size.z > 0. ? (size.x - size.y) / size.z * (1. - abs(n.y)) : 0.;
  normal = spin(ax * n.x / dot(ax, ax) + ay * (n.y + tip) / dot(ay, ay) + az * n.z / dot(az, az));
  decal = vec2(dot(m - dat, dx), dot(m - dat, dy));
  world = spin(m);
  float up = world.y * view.w - world.z * view.z, near = world.z * view.w + world.y * view.z;
  gl_Position = vec4(world.x * view.x, up * view.y, -near / 300., 1.);
  gl_Position.xy += shift;
}`;
const FRAGMENT = `
#extension GL_OES_standard_derivatives : enable
precision highp float;
varying vec3 world, normal, own; varying vec2 decal;
uniform vec4 color, stripe, clip, ball[7]; uniform vec3 stripe_color, eye, ground; uniform float gloss, facing, strings, head;
uniform sampler2D face;
const vec3 SUN = vec3(-.52, .70, .49);
vec3 linear(vec3 c) { return c * c; }
void main() {
  if (dot(own, clip.xyz) > clip.w) discard;
  vec3 N = normalize(normal);
  if (dot(N, eye) < 0.) N = -N;
  if (strings > 0.) {
    vec2 g = own.xy * strings, w = fwidth(g) + .13;
    vec2 near = abs(fract(g) - .5);
    float line = max(1. - smoothstep(0., 1., near.x / w.x), 1. - smoothstep(0., 1., near.y / w.y));
    float a = .16 + .75 * line;
    gl_FragColor = vec4(color.rgb * a, a);
    return;
  }
  vec3 base = color.rgb;
  if (stripe.z > 0.) base = mix(base, stripe_color, 1. - smoothstep(stripe.z - .02, stripe.z + .02, abs(own.y - stripe.y)));
  if (facing > 0. && dot(N, N) > 0.) {
    vec4 ink = texture2D(face, decal * .5 + .5);
    if (abs(decal.x) < 1. && abs(decal.y) < 1.) base = mix(base, ink.rgb / max(ink.a, .001), ink.a * facing);
  }
  base = linear(base);
  // Other parts of the body keep the sun and the sky off.
  float sun = 1., sky = 1.;
  for (int i = 0; i < 7; i++) {
    if (i == 0 && head > 0.) continue; // the head does not shade itself
    vec3 to = ball[i].xyz - world;
    float r = ball[i].w, far = length(to), ahead = dot(to, SUN);
    sky *= 1. - .85 * clamp(dot(N, to / far), 0., 1.) * min(1., r * r / (far * far));
    if (ahead > r * .35) sun *= mix(.28, 1., smoothstep(r * .72, r * 1.18, sqrt(max(0., far * far - ahead * ahead))));
  }
  float lit = smoothstep(-.18, 1., dot(N, SUN)) * sun;
  vec3 light = vec3(1.42, 1.3, 1.1) * lit + mix(ground * .5 + .06, vec3(.52, .58, .74), N.y * .5 + .5) * sky;
  float edge = pow(1. - max(0., dot(N, eye)), 3.);
  vec3 half_way = normalize(SUN + eye);
  float shine = pow(max(0., dot(N, half_way)), 8. + 60. * gloss) * gloss * sun;
  vec3 c = base * light + vec3(1., .97, .9) * shine * .55 + vec3(.55, .7, 1.) * edge * .16 * sky * (.3 + .7 * max(0., N.y + .3));
  c = c / (1. + max(vec3(0.), c - .82) * .7);
  gl_FragColor = vec4(sqrt(c), 1.);
}`;

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const mix = (a, b, k) => add(a, sub(b, a), k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a) => Math.hypot(...a);
export const unit = (a) => a.map((v) => v / (length(a) || 1));
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const times = (a, k) => a.map((v) => v * k);
// Three directions square to each other: y along one, and z as near as it can be to front.
export function frame(along, front = [0, 0, 1]) {
  const y = unit(along);
  let z = add(front, y, -dot(front, y));
  if (length(z) < 0.05) z = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  z = unit(add(z, y, -dot(z, y)));
  return { x: cross(y, z), y, z };
}

const RINGS = 14, ROUND = 28;
function grid(rows, columns, point) {
  const vertices = [], order = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) vertices.push(...point(i, j));
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = i * (columns + 1) + j, b = a + columns + 1;
    order.push(a, b, a + 1, a + 1, b, b + 1);
  }
  return { vertices: new Float32Array(vertices), order: new Uint16Array(order) };
}
// A ball that can be drawn out into a limb, by moving its upper half away from the lower one.
const ball = grid(RINGS + 1, ROUND, (i, j) => {
  const upper = i > RINGS / 2, a = ((upper ? i - 1 : i) / RINGS - 0.5) * Math.PI, b = (j / ROUND) * 2 * Math.PI;
  const n = [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
  return [...n, ...n, upper ? 1 : 0];
});
// An outline of [radius, height] turned around the y axis. folds are pleats that grow towards the first point.
function turned(outline, folds = 0) {
  const round = folds ? folds * 6 : ROUND;
  const radius = (i, b) => outline[i][0] * (1 + (folds ? 0.06 * Math.cos(b * folds) * (1 - i / (outline.length - 1)) : 0));
  return grid(outline.length - 1, round, (i, j) => {
    const b = (j / round) * 2 * Math.PI, r = radius(i, b);
    const [p, q] = [outline[Math.max(0, i - 1)], outline[Math.min(outline.length - 1, i + 1)]];
    const [nr, ny] = [q[1] - p[1], p[0] - q[0]], size = Math.hypot(nr, ny) || 1;
    const slope = folds ? (radius(i, b + 0.01) - radius(i, b - 0.01)) / 0.02 / (r || 1) : 0;
    const [s, c] = [Math.sin(b), Math.cos(b)];
    return [r * s, outline[i][1], r * c, (nr * (s - slope * c)) / size, ny / size, (nr * (c + slope * s)) / size, 0];
  });
}
// A head: round above, and below with a square jaw or a small chin.
function skull(square) {
  const at = (a, b) => {
    const y = Math.sin(a), low = Math.max(0, -y);
    const r = square ? (1 - low ** 2.7) ** (1 / 2.7) * (1 - 0.07 * low) : Math.cos(a) * (1 - 0.1 * low);
    const wide = y < 0 ? Math.max(0, r) : Math.cos(a);
    return [wide * Math.sin(b), y * (1 + 0.1 * low), wide * Math.cos(b) * (1 - 0.06 * low)];
  };
  return grid(30, 36, (i, j) => {
    const a = (i / 30 - 0.5) * Math.PI * 0.998, b = (j / 36) * 2 * Math.PI, e = 0.002;
    return [...at(a, b), ...unit(cross(sub(at(a, b + e), at(a, b - e)), sub(at(a + e, b), at(a - e, b)))), 0];
  });
}
const ring = (thick) => grid(40, 10, (i, j) => {
  const a = (i / 40) * 2 * Math.PI, b = (j / 10) * 2 * Math.PI, n = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
  return [Math.cos(a) + n[0] * thick, Math.sin(a) + n[1] * thick, n[2] * thick, ...n, 0];
});
const MESHES = {
  ball,
  man: skull(true),
  woman: skull(false),
  tube: turned([[0, 0], [0.9, 0], [1, 0.03], [1, 0.5], [1, 0.97], [0.9, 1], [0, 1]]),
  sleeve: turned([[0, 0.02], [0.9, 0], [1.02, 0.02], [1, 0.08], [0.98, 0.4], [0.92, 0.7], [0.7, 0.93], [0, 1.02]]),
  shirt: turned([[0, 0], [0.9, 0], [0.95, 0.02], [0.92, 0.12], [0.85, 0.32], [0.88, 0.5], [0.98, 0.68], [1, 0.8], [0.92, 0.9], [0.7, 0.97], [0.4, 1.02], [0, 1.03]]),
  bodice: turned([[0, 0], [0.7, 0], [0.7, 0.08], [0.72, 0.2], [0.84, 0.42], [0.96, 0.6], [0.95, 0.74], [0.82, 0.88], [0.6, 0.97], [0.36, 1.0], [0, 1.01]]),
  skirt: turned([[0.9, 0.03], [1, 0], [1.0, 0.04], [0.93, 0.25], [0.83, 0.5], [0.68, 0.75], [0.52, 0.95], [0.48, 1.02], [0, 1.03]], 14),
  hoop: ring(0.105),
  band: ring(0.16),
  disc: grid(8, 32, (i, j) => { const a = (j / 32) * 2 * Math.PI, r = i / 8; return [Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1, 0]; }),
};
const UNIFORMS = ['ax', 'ay', 'az', 'at', 'size', 'view', 'turn', 'shift', 'dx', 'dy', 'dat', 'color', 'stripe', 'clip', 'ball', 'stripe_color', 'eye', 'ground', 'gloss', 'facing', 'strings', 'head', 'face'];

const rgb = new Map();
const channels = (color) => {
  if (!rgb.has(color)) rgb.set(color, [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255));
  return rgb.get(color);
};

let gl = null, u, buffers, textures;
function start() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  gl = canvas.getContext('webgl', { antialias: true, premultipliedAlpha: true });
  if (!gl) throw new Error('The players are drawn with WebGL, which this browser has turned off.');
  canvas.addEventListener('webglcontextlost', () => { gl = null; }); // the next figure starts anew
  gl.getExtension('OES_standard_derivatives');
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  }
  ['p', 'n', 't'].forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  gl.useProgram(program);
  u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
  buffers = Object.fromEntries(Object.entries(MESHES).map(([name, { vertices, order }]) => {
    const [points, faces] = [gl.createBuffer(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, points);
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
    return [name, { points, faces, count: order.length }];
  }));
  textures = new Map();
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  for (const i of [0, 1, 2]) gl.enableVertexAttribArray(i);
}

const NO_CLIP = [0, 0, 0, 1];
let bound = null;
// Draws shapes on a picture of w x h pixels, where (foot_x, foot_y) is the ground under the figure and scale is pixels a unit.
// shapes are { mesh, at, axes: [x, y, z], size, color, ... }, balls the round parts that give shade, face a picture for shapes with facing.
const GROW = 512;
export function render(shapes, { w, h, foot_x, foot_y, scale, stretch = 1, yaw, pitch, balls, face, dat, dx, dy, ground }) {
  if (!gl) start();
  const { canvas } = gl;
  if (canvas.width < w || canvas.height < h) {
    // Grown in large steps, because each one stops the picture for a moment.
    canvas.width = Math.max(canvas.width, Math.ceil(w / GROW) * GROW);
    canvas.height = Math.max(canvas.height, Math.ceil(h / GROW) * GROW);
  }
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.disable(gl.BLEND);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const [c, s] = [Math.cos(yaw), Math.sin(yaw)];
  gl.uniform2f(u.turn, c, s);
  gl.uniform4f(u.view, (2 * scale * stretch) / w, (2 * scale) / h, Math.sin(pitch), Math.cos(pitch));
  gl.uniform2f(u.shift, (2 * foot_x) / w - 1, 1 - (2 * foot_y) / h);
  gl.uniform3f(u.eye, 0, Math.sin(pitch), Math.cos(pitch));
  gl.uniform3fv(u.ground, channels(ground).map((v) => v * v));
  gl.uniform4fv(u.ball, balls.flatMap(([[x, y, z], r]) => [x * c + z * s, y, z * c - x * s, r]));
  gl.uniform3fv(u.dat, dat);
  gl.uniform3fv(u.dx, dx);
  gl.uniform3fv(u.dy, dy);
  if (!textures.has(face)) {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    textures.set(face, texture);
  }
  gl.bindTexture(gl.TEXTURE_2D, textures.get(face));
  bound = null;
  for (const { mesh = 'ball', at, axes: [x, y, z], size = [1, 1, 0], color, gloss = 0.12, stripe, stripe_color = '#ffffff', clip = NO_CLIP, facing = 0, strings = 0, head = 0 } of shapes) {
    const { points, faces, count } = buffers[mesh];
    if (bound !== mesh) {
      gl.bindBuffer(gl.ARRAY_BUFFER, points);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 28, 12);
      gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 28, 24);
      bound = mesh;
    }
    gl.uniform3fv(u.at, at);
    gl.uniform3fv(u.ax, x);
    gl.uniform3fv(u.ay, y);
    gl.uniform3fv(u.az, z);
    gl.uniform3fv(u.size, size);
    gl.uniform4f(u.color, ...channels(color), 1);
    gl.uniform4fv(u.stripe, stripe ? [...stripe, 0] : [0, 0, 0, 0]);
    gl.uniform3fv(u.stripe_color, channels(stripe_color));
    gl.uniform4fv(u.clip, clip);
    gl.uniform1f(u.gloss, gloss);
    gl.uniform1f(u.facing, facing);
    gl.uniform1f(u.strings, strings);
    gl.uniform1f(u.head, head);
    if (strings) gl.enable(gl.BLEND);
    gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    if (strings) gl.disable(gl.BLEND);
  }
  return { canvas, x: 0, y: canvas.height - h };
}
