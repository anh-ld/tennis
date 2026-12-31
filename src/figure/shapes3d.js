// A small 3D painter for the figures: round shapes with light, shade and depth, drawn with WebGL on a canvas of its own.
// x is to the right, y up and z towards the viewer.
import { recent } from '../util.js';
import { add, dot, length, unit, cross } from '../vectors.js';

const make_vertex = (gl2) => `${gl2 ? '#version 300 es\n' : ''}${
  gl2
    ? `layout(location = 0) in vec3 p;
layout(location = 1) in vec3 n;
layout(location = 2) in float t;
layout(location = 3) in vec3 ax;
layout(location = 4) in vec3 ay;
layout(location = 5) in vec3 az;
layout(location = 6) in vec3 at;
layout(location = 7) in vec3 size;
layout(location = 8) in vec3 paint;
layout(location = 9) in vec3 stripe;
layout(location = 10) in vec3 stripe_paint;
layout(location = 11) in vec4 cut;
layout(location = 12) in vec4 kind;
out vec4 world_gloss, normal_facing, own_strings, clip;
out vec3 decal_head, color, band, band_color;`
    : `attribute vec3 p, n; attribute float t;
attribute vec3 ax, ay, az, at, size, paint, stripe, stripe_paint; attribute vec4 cut, kind;
varying vec4 world_gloss, normal_facing, own_strings, clip; varying vec3 decal_head, color, band, band_color;`
}
uniform vec4 view; uniform vec2 turn, shift; uniform vec3 dx, dy, dat;
vec3 spin(vec3 v) { return vec3(v.x * turn.x + v.z * turn.y, v.y, v.z * turn.x - v.x * turn.y); }
void main() {
  vec3 q = p * mix(size.x, size.y, t) + vec3(0., t * size.z, 0.);
  own_strings = vec4(q, kind.z);
  clip = cut;
  color = paint;
  band = stripe;
  band_color = stripe_paint;
  vec3 m = at + ax * q.x + ay * q.y + az * q.z;
  // The side of a limb that gets thinner faces its end a little.
  float tip = size.z > 0. ? (size.x - size.y) / size.z * (1. - abs(n.y)) : 0.;
  vec3 n_local = ax * n.x / max(dot(ax, ax), 1e-6) + ay * (n.y + tip) / max(dot(ay, ay), 1e-6) + az * n.z / max(dot(az, az), 1e-6);
  normal_facing = vec4(spin(n_local), kind.y);
  decal_head = vec3(dot(m - dat, dx), dot(m - dat, dy), kind.w);
  vec3 world = spin(m);
  world_gloss = vec4(world, kind.x);
  float up = world.y * view.w - world.z * view.z, near = world.z * view.w + world.y * view.z;
  gl_Position = vec4(world.x * view.x, up * view.y, -near / 300., 1.);
  gl_Position.xy += shift;
}`;

const make_fragment = (gl2) => `${gl2 ? '#version 300 es\n' : '#extension GL_OES_standard_derivatives : enable\n'}precision highp float;
${
  gl2
    ? `in vec4 world_gloss, normal_facing, own_strings, clip;
in vec3 decal_head, color, band, band_color;
out vec4 frag_color;`
    : `varying vec4 world_gloss, normal_facing, own_strings, clip;
varying vec3 decal_head, color, band, band_color;`
}
uniform vec4 ball[7]; uniform vec3 eye, ground, sun_light, sky_light, sun_dir, fill_light;
uniform sampler2D face;
vec3 to_linear(vec3 c) { return c * c; }
vec3 to_srgb(vec3 c) { return sqrt(max(c, vec3(0.0))); }
vec3 aces(vec3 c) {
  vec3 x = max(c, vec3(0.0)) * 0.74;
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
}
float ggx_spec(float ndh, float vdh, float rough, float f0) {
  float a = rough * rough;
  float a2 = a * a;
  float denom = ndh * ndh * (a2 - 1.0) + 1.0;
  float D = a2 / max(3.14159265 * denom * denom, 1e-5);
  float f1 = 1.0 - vdh;
  float f2 = f1 * f1;
  float fres = f0 + (1.0 - f0) * (f2 * f2 * f1);
  return min(2.2, D * fres);
}
void main() {
  vec3 world = world_gloss.xyz, normal = normal_facing.xyz, own = own_strings.xyz;
  vec2 decal = decal_head.xy;
  float gloss = world_gloss.w, facing = normal_facing.w, strings = own_strings.w, head = decal_head.z;
  if (dot(own, clip.xyz) > clip.w) discard;
  float nlen = length(normal);
  vec3 N = nlen > 1e-6 ? normal / nlen : vec3(0.0, 1.0, 0.0);
  vec3 V = normalize(eye);
  if (dot(N, V) < 0.) N = -N;
  vec3 L = normalize(sun_dir);
  vec3 H = normalize(L + V);
  if (strings > 0.) {
    vec2 g = own.xy * strings, w = fwidth(g) + .13;
    vec2 near = abs(fract(g) - .5);
    float line = max(1. - smoothstep(0., 1., near.x / w.x), 1. - smoothstep(0., 1., near.y / w.y));
    float a = .16 + .75 * line;
    float nh = abs(dot(N, H));
    float h2 = nh * nh, h4 = h2 * h2, h8 = h4 * h4, h16 = h8 * h8;
    float glint = 0.76 + 0.24 * abs(dot(N, L)) + 0.22 * (h16 * nh);
    vec3 sc = clamp(color * glint, 0.0, 1.0);
    ${gl2 ? 'frag_color' : 'gl_FragColor'} = vec4(sc * a, a);
    return;
  }
  vec3 base = color;
  if (band.z > 0.) {
    float fw = max(fwidth(own.y) * 1.15, 0.006);
    base = mix(base, band_color, 1. - smoothstep(max(0.0, band.z - fw), band.z + fw, abs(own.y - band.y)));
  }
  if (facing > 0. && nlen > 1e-6) {
    vec4 ink = ${gl2 ? 'texture' : 'texture2D'}(face, decal * .5 + .5);
    if (abs(decal.x) < 1. && abs(decal.y) < 1.) base = mix(base, ink.rgb / max(ink.a, .001), ink.a * facing);
  }
  base = to_linear(base);
  // Other parts of the body keep the sun and the sky off.
  float sun = 1., sky = 1.;
  for (int i = 0; i < 7; i++) {
    float r = ball[i].w;
    if (r <= 0.0) break;
    if (i == 0 && head > 0.) continue; // the head does not shade itself
    vec3 to = ball[i].xyz - world;
    float d2 = max(dot(to, to), 1e-6);
    float inv_far = inversesqrt(d2);
    sky *= 1. - .82 * max(0., dot(N, to) * inv_far) * min(1., r * r / d2);
    float ahead = dot(to, L);
    if (ahead > r * .35) {
      float perp2 = max(0., d2 - ahead * ahead);
      float outer = r * 1.24;
      if (perp2 < outer * outer) sun *= mix(.28, 1., smoothstep(r * .68, outer, sqrt(perp2)));
    }
  }
  float ndl = dot(N, L);
  float ndv = max(0., dot(N, V));
  float e1 = 1. - ndv, e2 = e1 * e1, e3 = e2 * e1, e4 = e2 * e2;
  float sky_up = N.y * .5 + .5;
  float sun_strength = min(1., sun_light.r);
  vec3 hemi = mix(ground * .5 + .06, sky_light, sky_up) * sky;
  vec3 fill_dir = normalize(vec3(-L.x, 0.35, -L.z * 0.6 + 0.2));
  vec3 fill = fill_light * (smoothstep(-0.35, 1.0, dot(N, fill_dir)) * 0.7 + 0.3) * sky;
  float mat = band.x;
  vec3 direct, spec_col, sheen;
  if (mat >= 2.5) {
    // Glossy: racket frames and shoes
    float lit = smoothstep(-.16, 1., ndl) * sun;
    direct = sun_light * lit;
    float g = clamp(gloss, 0.0, 1.0);
    float rough = mix(0.52, 0.24, g);
    float f0 = mix(0.04, 0.14, g);
    spec_col = ndl > 0.0 ? vec3(1., .98, .93) * ggx_spec(max(dot(N, H), 0.0), max(dot(V, H), 0.0), rough, f0) * 0.12 * sun * sun_strength : vec3(0.0);
    vec3 R = reflect(-V, N);
    vec3 env = mix(ground * 0.5 + 0.05, sky_light * 1.15 + 0.08, clamp(R.y * 0.5 + 0.5, 0.0, 1.0));
    float f_edge = f0 + (1.0 - f0) * e4;
    sheen = env * f_edge * g * 0.36 * sky;
  } else if (mat >= 1.5) {
    // Hair: Kajiya-Kay dual-lobe anisotropic sheen along vertical strand tangent (fast squaring, darkened on dark hair)
    float lit = smoothstep(-.22, 1., ndl) * sun;
    if (head > 0.) lit = mix(lit, smoothstep(-0.9, .85, ndl), .35);
    direct = sun_light * lit;
    vec3 up_ref = abs(N.y) < 0.98 ? vec3(0., 1., 0.) : vec3(1., 0., 0.);
    vec3 B = normalize(cross(N, up_ref));
    vec3 T = normalize(cross(B, N));
    vec3 T1 = normalize(T + N * 0.18);
    vec3 T2 = normalize(T - N * 0.22);
    float th1 = dot(T1, H), th2 = dot(T2, H);
    float s1_2 = max(0.0, 1.0 - th1 * th1), s1_4 = s1_2 * s1_2, s1_8 = s1_4 * s1_4, s1_16 = s1_8 * s1_8;
    float s2_2 = max(0.0, 1.0 - th2 * th2), s2_4 = s2_2 * s2_2, s2_8 = s2_4 * s2_4;
    float hair_lum = max(base.r, max(base.g, base.b));
    float k1 = (s1_16 * s1_4 * s1_2) * 0.16 * (0.45 + 0.55 * hair_lum);
    float k2 = s2_8 * 0.14;
    spec_col = (vec3(1., .97, .92) * k1 + mix(base, vec3(1., .95, .85), 0.5) * k2) * (0.25 + 0.75 * sun) * sun_strength;
    sheen = vec3(.55, .7, 1.) * e3 * .11 * sky * (.3 + .7 * max(0., N.y + .3));
  } else if (mat >= 0.5) {
    // Skin: wrapped diffuse, polynomial warm subsurface scatter glow, soft athletic sheen
    float lit = smoothstep(-.28, 1., ndl) * sun;
    if (head > 0.) lit = mix(lit, smoothstep(-1.1, .85, ndl), .75); // faces are lit softly, so that they stay clean
    direct = sun_light * lit;
    float st = clamp(1.0 - abs(ndl - 0.04) * 1.85, 0.0, 1.0);
    float sss = st * st * (3.0 - 2.0 * st) * (0.16 + 0.14 * sun) * (1.0 - 0.45 * head);
    sheen = vec3(0.95, 0.34, 0.18) * sss * base * sun_light;
    spec_col = ndl > 0.0 ? vec3(1., .96, .92) * ggx_spec(max(dot(N, H), 0.0), max(dot(V, H), 0.0), 0.62, 0.035) * 0.24 * sun * sun_strength : vec3(0.0);
  } else {
    // Cloth: soft Lambert-wrap diffuse + subtle velvet grazing sheen
    float lit = smoothstep(-.2, 1., ndl) * sun;
    direct = sun_light * lit;
    float rough = clamp(0.84 - gloss * 0.8, 0.45, 0.85);
    spec_col = ndl > 0.0 ? vec3(1., .97, .92) * ggx_spec(max(dot(N, H), 0.0), max(dot(V, H), 0.0), rough, 0.03) * 0.14 * sun * sun_strength : vec3(0.0);
    sheen = mix(base, vec3(1.0), 0.35) * e4 * 0.10 * sky * sky_up;
  }
  vec3 c = base * (direct + hemi + fill) + spec_col + sheen;
  ${gl2 ? 'frag_color' : 'gl_FragColor'} = vec4(to_srgb(aces(c)), 1.);
}`;

// Three directions square to each other: y along one, and z as near as it can be to front.
export function frame(along, front = [0, 0, 1]) {
  const y = unit(along);
  let z = add(front, y, -dot(front, y));
  if (length(z) < 0.05) z = Math.abs(y[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  z = unit(add(z, y, -dot(z, y)));
  return { x: cross(y, z), y, z };
}

function grid(rows, columns, point) {
  const vertices = [], order = [];
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= columns; j++) vertices.push(...point(i, j));
  for (let i = 0; i < rows; i++) for (let j = 0; j < columns; j++) {
    const a = i * (columns + 1) + j, b = a + columns + 1;
    order.push(a, a + 1, b, a + 1, b + 1, b);
  }
  return { vertices: new Float32Array(vertices), order: new Uint16Array(order) };
}
// A ball that can be drawn out into a limb, by moving its upper half away from the lower one.
const ball = (RINGS, ROUND) => grid(RINGS + 1, ROUND, (i, j) => {
  const upper = i > RINGS / 2, a = ((upper ? i - 1 : i) / RINGS - 0.5) * Math.PI, b = (j / ROUND) * 2 * Math.PI;
  const n = [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
  return [...n, ...n, upper ? 1 : 0];
});
// An outline of [radius, height] turned around the y axis. folds are pleats that grow towards the first point.
function turned(outline, ROUND, folds = 0) {
  const round = folds ? folds * (ROUND <= 20 ? 4 : 6) : ROUND;
  const radius = (i, b) => outline[i][0] * (1 + (folds ? 0.06 * Math.cos(b * folds) * (1 - i / (outline.length - 1)) : 0));
  return grid(outline.length - 1, round, (i, j) => {
    if (outline[i][0] === 0) return [0, outline[i][1], 0, 0, i === 0 ? -1 : 1, 0, 0];
    const b = (j / round) * 2 * Math.PI, r = radius(i, b);
    const [p, q] = [outline[Math.max(0, i - 1)], outline[Math.min(outline.length - 1, i + 1)]];
    const [nr, ny] = [q[1] - p[1], p[0] - q[0]], size = Math.hypot(nr, ny) || 1;
    const slope = folds ? (radius(i, b + 0.01) - radius(i, b - 0.01)) / 0.02 / (r || 1) : 0;
    const [s, c] = [Math.sin(b), Math.cos(b)];
    return [r * s, outline[i][1], r * c, (nr * (s - slope * c)) / size, ny / size, (nr * (c + slope * s)) / size, 0];
  });
}
const ring = (thick, rings, round) => grid(rings, round, (i, j) => {
  const a = (i / rings) * 2 * Math.PI, b = -(j / round) * 2 * Math.PI, n = [Math.cos(a) * Math.cos(b), Math.sin(a) * Math.cos(b), Math.sin(b)];
  return [Math.cos(a) + n[0] * thick, Math.sin(a) + n[1] * thick, n[2] * thick, ...n, 0];
});
// detail is how many faces they have, of all that are ever needed, from 0 to 1.
function make_meshes(detail) {
  const [r10, r14, r28, r40] = [10, 14, 28, 40].map((count) => 2 * Math.round((count * detail) / 2));
  return {
    ball: ball(r14, r28),
    bead: ball(Math.max(4, 2 * Math.round(3 * detail)), Math.max(8, 2 * Math.round(6 * detail))),
    tube: turned([[0, 0], [0.9, 0], [1, 0.03], [1, 0.5], [1, 0.97], [0.9, 1], [0, 1]], r28),
    sleeve: turned([[0, 0.02], [0.9, 0], [1.02, 0.02], [1, 0.08], [0.98, 0.4], [0.92, 0.7], [0.7, 0.93], [0, 1.02]], r28),
    shirt: turned([[0, 0], [0.86, 0], [0.9, 0.02], [0.86, 0.12], [0.79, 0.3], [0.83, 0.5], [0.96, 0.68], [1, 0.8], [0.92, 0.9], [0.7, 0.97], [0.4, 1.02], [0, 1.03]], r28),
    bodice: turned([[0, 0], [0.7, 0], [0.7, 0.08], [0.72, 0.2], [0.84, 0.42], [0.96, 0.6], [0.95, 0.74], [0.82, 0.88], [0.6, 0.97], [0.36, 1.0], [0, 1.01]], r28),
    skirt: turned([[0.9, 0.03], [1, 0], [1.0, 0.04], [0.95, 0.25], [0.87, 0.5], [0.74, 0.75], [0.58, 0.95], [0.54, 1.02], [0, 1.03]], r28, 14),
    hoop: ring(0.105, r40, r10),
    band: ring(0.16, r40, r10),
    disc: grid(1, 32, (i, j) => { const a = (j / 32) * 2 * Math.PI, r = i; return [Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1, 0]; }),
  };
}
// The fewest faces that still look round, for figures of up to so many pixels a unit. Too many cost weak devices most of their time.
const DETAILS = [[1.1, 0.55], [2.2, 0.7], [Infinity, 1]].map(([most, detail]) => ({ most, detail, meshes: make_meshes(detail) }));
// Shapes of one player only, as their head. make(grid, detail) works one out when it is first drawn. Returns the name to draw it by.
const own_shapes = new Map();
export function own_mesh(name, make) {
  if (!own_shapes.has(name)) own_shapes.set(name, make);
  return name;
}
const UNIFORMS = ['view', 'turn', 'shift', 'dx', 'dy', 'dat', 'ball', 'eye', 'ground', 'sun_light', 'sky_light', 'sun_dir', 'fill_light', 'face'];
const DAYLIGHT = { sun: [1.42, 1.3, 1.1], sky: [0.52, 0.58, 0.74], dir: [-0.5198, 0.6998, 0.4898], fill: [0, 0, 0] };
// What each point of a mesh has, and what each shape has. All shapes of one mesh are drawn in one call, as a call costs more than the drawing.
const POINT = [['p', 3], ['n', 3], ['t', 1]];
const SHAPE = [['ax', 3], ['ay', 3], ['az', 3], ['at', 3], ['size', 3], ['paint', 3], ['stripe', 3], ['stripe_paint', 3], ['cut', 4], ['kind', 4]];
const FLOATS = SHAPE.reduce((sum, [, count]) => sum + count, 0);
export const FACES = 40; // face pictures to keep, also on the graphics card: a screen full of players, some of them blinking

const rgb = new Map();
const channels = (color) => {
  let out = rgb.get(color);
  if (!out) {
    out = new Float32Array([parseInt(color.slice(1, 3), 16) / 255, parseInt(color.slice(3, 5), 16) / 255, parseInt(color.slice(5, 7), 16) / 255]);
    rgb.set(color, out);
  }
  return out;
};

let edges = true; // smoothed
let gl = null, is_gl2 = false, many = null, vao_ext = null, has_vao = false;
let u, buffers, textures, last_tex = null, data = new Float32Array(0);
const cull_buckets = new Map(), twosided_buckets = new Map(), trans_buckets = new Map();
const TWO_SIDED = new Set(['skirt', 'band', 'disc']);
const ground_buf = new Float32Array(3), ball_buf = new Float32Array(28);
const DEF_SIZE = [1, 1, 0], NO_STRIPE = [0, 0, 0], NO_CLIP = [0, 0, 0, 1];

const create_vao = () => (is_gl2 ? gl.createVertexArray() : vao_ext ? vao_ext.createVertexArrayOES() : null);
const bind_vao = (v) => { if (is_gl2) gl.bindVertexArray(v); else if (vao_ext) vao_ext.bindVertexArrayOES(v); };
const set_divisor = (i, d) => { if (is_gl2) gl.vertexAttribDivisor(i, d); else many.vertexAttribDivisorANGLE(i, d); };
const draw_instanced = (count, n) => {
  if (is_gl2) gl.drawElementsInstanced(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, n);
  else many.drawElementsInstancedANGLE(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0, n);
};

function start() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const opts = { antialias: edges, premultipliedAlpha: true, powerPreference: 'high-performance' };
  gl = canvas.getContext('webgl2', opts);
  is_gl2 = Boolean(gl);
  if (!gl) gl = canvas.getContext('webgl', opts);
  if (!gl) throw new Error('The players are drawn with WebGL, which this browser has turned off.');
  const own = gl;
  canvas.addEventListener('webglcontextlost', () => { if (gl === own) gl = null; }); // the next figure starts anew
  if (is_gl2) {
    many = null;
    vao_ext = null;
    has_vao = true;
  } else {
    gl.getExtension('OES_standard_derivatives');
    many = gl.getExtension('ANGLE_instanced_arrays');
    vao_ext = gl.getExtension('OES_vertex_array_object');
    has_vao = Boolean(vao_ext);
  }
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, make_vertex(is_gl2)], [gl.FRAGMENT_SHADER, make_fragment(is_gl2)]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  }
  if (!is_gl2) [...POINT, ...SHAPE].forEach(([name], i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  gl.useProgram(program);
  u = Object.fromEntries(UNIFORMS.map((name) => [name, gl.getUniformLocation(program, name)]));
  if (!has_vao) {
    [...POINT, ...SHAPE].forEach((_, i) => {
      gl.enableVertexAttribArray(i);
      set_divisor(i, i < POINT.length ? 0 : 1);
    });
  }
  buffers = DETAILS.map(({ meshes }) => Object.fromEntries(Object.entries(meshes).map(([name, mesh]) => [name, upload(mesh)])));
  textures = new Map();
  last_tex = null;
  gl.enable(gl.DEPTH_TEST);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
}

function upload({ vertices, order }) {
  const points = gl.createBuffer(), faces = gl.createBuffer(), inst = gl.createBuffer();
  const vao = has_vao ? create_vao() : null;
  if (vao) bind_vao(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, points);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  if (vao) {
    lay_out(POINT, 0, 0);
    for (let i = 0; i < POINT.length; i++) {
      gl.enableVertexAttribArray(i);
      set_divisor(i, 0);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    lay_out(SHAPE, POINT.length, 0);
    for (let i = POINT.length; i < POINT.length + SHAPE.length; i++) {
      gl.enableVertexAttribArray(i);
      set_divisor(i, 1);
    }
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, faces);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, order, gl.STATIC_DRAW);
  if (vao) bind_vao(null);
  return { points, faces, inst, instCap: 0, vao, count: order.length };
}

// For a device that is too slow: what costs most is smooth edges, and this does without from the next picture on.
export function draw_faster() {
  if (!edges) return;
  edges = false;
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  gl = null;
}

// Says where in the bound buffer the parts of each point or shape are.
function lay_out(parts, first, from) {
  const stride = 4 * parts.reduce((sum, [, count]) => sum + count, 0);
  let at = from;
  parts.forEach(([, count], i) => {
    gl.vertexAttribPointer(first + i, count, gl.FLOAT, false, stride, at);
    at += 4 * count;
  });
}

function clear_buckets(map) {
  for (const list of map.values()) list.length = 0;
}
function push_bucket(map, key, value) {
  let list = map.get(key);
  if (!list) map.set(key, (list = []));
  list.push(value);
}

function draw_all(buckets, meshes) {
  for (const [mesh_name, group] of buckets) {
    const count = group.length;
    if (!count) continue;
    const entry = meshes[mesh_name];
    const need = count * FLOATS;
    if (data.length < need) data = new Float32Array(Math.max(need, data.length * 2));
    let at = 0;
    for (let i = 0; i < count; i++) {
      const { at: place, axes, size = DEF_SIZE, color, mat = 0, gloss = 0.12, stripe = NO_STRIPE, stripe_color = '#ffffff', clip = NO_CLIP, facing = 0, strings = 0, head = 0 } = group[i];
      for (let a = 0; a < 3; a++) {
        const ax = axes[a];
        data[at++] = ax[0]; data[at++] = ax[1]; data[at++] = ax[2];
      }
      data[at++] = place[0]; data[at++] = place[1]; data[at++] = place[2];
      data[at++] = size[0]; data[at++] = size[1]; data[at++] = size[2];
      const pc = channels(color);
      data[at++] = pc[0]; data[at++] = pc[1]; data[at++] = pc[2];
      data[at++] = mat; data[at++] = stripe[1]; data[at++] = stripe[2];
      const sc = channels(stripe_color);
      data[at++] = sc[0]; data[at++] = sc[1]; data[at++] = sc[2];
      data[at++] = clip[0]; data[at++] = clip[1]; data[at++] = clip[2]; data[at++] = clip[3];
      data[at++] = gloss; data[at++] = facing; data[at++] = strings; data[at++] = head;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, entry.inst);
    if (at > entry.instCap) {
      entry.instCap = Math.max(at, entry.instCap * 2, FLOATS * 8);
      gl.bufferData(gl.ARRAY_BUFFER, entry.instCap * 4, gl.DYNAMIC_DRAW);
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, at));
    if (entry.vao) {
      bind_vao(entry.vao);
      draw_instanced(entry.count, count);
    } else {
      lay_out(SHAPE, POINT.length, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, entry.points);
      lay_out(POINT, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, entry.faces);
      draw_instanced(entry.count, count);
    }
  }
  if (has_vao) bind_vao(null);
}

// How far a mesh goes from its own middle at most: round ones 1, a head in its own units, and all others.
const REACH = { ball: 1.01, bead: 1.01, disc: 1.01 }, HEAD_REACH = 26, USUAL_REACH = 1.5;
// The part of the picture that shapes fill, in pixels from the feet: [left, top, right, bottom]. The rest are as for draw_figure.
export function bounds_of(shapes, { yaw, pitch, scale, stretch }) {
  const [c, s, sin, cos] = [Math.cos(yaw), Math.sin(yaw), Math.sin(pitch), Math.cos(pitch)];
  const across = (v) => (v[0] * c + v[2] * s) * scale * stretch, down = (v) => ((v[2] * c - v[0] * s) * sin - v[1] * cos) * scale;
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const { mesh, at, axes: [x, y, z], size: [r1, r2, long] = [1, 1, 0] } of shapes) {
    const reach = (REACH[mesh] ?? (own_shapes.has(mesh) ? HEAD_REACH : USUAL_REACH)) * Math.max(r1, r2);
    const wide = reach * Math.hypot(across(x), across(y), across(z)), high = reach * Math.hypot(down(x), down(y), down(z));
    const px = across(at), py = down(at), ex = across(y) * long, ey = down(y) * long; // a limb goes on to its other end
    left = Math.min(left, px + Math.min(0, ex) - wide);
    right = Math.max(right, px + Math.max(0, ex) + wide);
    top = Math.min(top, py + Math.min(0, ey) - high);
    bottom = Math.max(bottom, py + Math.max(0, ey) + high);
  }
  return [left, top, right, bottom];
}

// The canvas grows in steps, because each one stops the picture for a moment. What it has too much costs time as well, in every
// picture, so it shrinks after a while of small ones.
const GROW = 64, PATIENCE = 60;
let small = 0; // pictures in a row that needed less than half of it
function fit(canvas, w, h) {
  const [wide, high] = [w, h].map((v) => Math.ceil(v / GROW) * GROW);
  small = 2 * wide * high < canvas.width * canvas.height ? small + 1 : 0;
  const grow = canvas.width < w || canvas.height < h;
  if (!grow && small <= PATIENCE) return;
  canvas.width = grow ? Math.max(canvas.width, wide) : wide;
  canvas.height = grow ? Math.max(canvas.height, high) : high;
  small = 0;
}

// Draws figures next to each other in one go, as handing the picture over to another canvas takes longer than drawing it.
// Returns the canvas, and in it where the picture is: { canvas, y, w, h }. Each figure gets its own x.
export function render(figures) {
  if (!gl) start();
  const { canvas } = gl;
  let w = 0, h = 0;
  for (let i = 0; i < figures.length; i++) {
    w += figures[i].w;
    if (figures[i].h > h) h = figures[i].h;
  }
  if (!w || !h) return { canvas, y: canvas.height, w: 0, h: 0 };
  fit(canvas, w, h);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, w, h);
  gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.disable(gl.BLEND);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.SCISSOR_TEST);
  let x = 0;
  for (const figure of figures) {
    figure.x = x;
    gl.viewport(x, h - figure.h, figure.w, figure.h);
    draw_figure(figure);
    x += figure.w;
  }
  return { canvas, y: canvas.height - h, w, h };
}

// On a part of w x h pixels, where (foot_x, foot_y) is the ground under the figure and scale is pixels a unit.
// shapes are { mesh, at, axes: [x, y, z], size, color, ... }, balls the round parts that give shade, face a picture for shapes with facing.
function draw_figure({ shapes, w, h, foot_x, foot_y, scale, stretch, yaw, pitch, balls, face, dat, dx, dy, ground, light = DAYLIGHT }) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const sin_p = Math.sin(pitch), cos_p = Math.cos(pitch);
  const sun_dir = light.dir ?? DAYLIGHT.dir;
  const fill = light.fill ?? DAYLIGHT.fill;
  gl.uniform2f(u.turn, c, s);
  gl.uniform4f(u.view, (2 * scale * stretch) / w, (2 * scale) / h, sin_p, cos_p);
  gl.uniform2f(u.shift, (2 * foot_x) / w - 1, 1 - (2 * foot_y) / h);
  gl.uniform3f(u.eye, 0, sin_p, cos_p);
  const gc = channels(ground);
  ground_buf[0] = gc[0] * gc[0];
  ground_buf[1] = gc[1] * gc[1];
  ground_buf[2] = gc[2] * gc[2];
  gl.uniform3fv(u.ground, ground_buf);
  gl.uniform3f(u.sun_light, light.sun[0], light.sun[1], light.sun[2]);
  gl.uniform3f(u.sky_light, light.sky[0], light.sky[1], light.sky[2]);
  gl.uniform3f(u.sun_dir, sun_dir[0], sun_dir[1], sun_dir[2]);
  gl.uniform3f(u.fill_light, fill[0], fill[1], fill[2]);
  const ball_count = scale <= 1.4 ? 4 : 7;
  for (let i = 0; i < 7; i++) {
    const b = i < ball_count ? balls[i] : null, off = i * 4;
    if (b) {
      const bp = b[0];
      ball_buf[off] = bp[0] * c + bp[2] * s;
      ball_buf[off + 1] = bp[1];
      ball_buf[off + 2] = bp[2] * c - bp[0] * s;
      ball_buf[off + 3] = b[1];
    } else {
      ball_buf[off] = ball_buf[off + 1] = ball_buf[off + 2] = ball_buf[off + 3] = 0;
    }
  }
  gl.uniform4fv(u.ball, ball_buf);
  gl.uniform3fv(u.dat, dat);
  gl.uniform3fv(u.dx, dx);
  gl.uniform3fv(u.dy, dy);
  const tex = recent(textures, face, FACES, () => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    last_tex = texture;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, face);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE);
    return texture;
  }, (old) => {
    if (last_tex === old) last_tex = null;
    gl.deleteTexture(old);
  });
  if (tex !== last_tex) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    last_tex = tex;
  }
  const level = DETAILS.findIndex(({ most }) => scale <= most), meshes = buffers[level];
  for (let i = 0; i < shapes.length; i++) {
    const name = shapes[i].mesh;
    meshes[name] ??= upload(own_shapes.get(name)(grid, DETAILS[level].detail));
  }
  clear_buckets(cull_buckets);
  clear_buckets(twosided_buckets);
  clear_buckets(trans_buckets);
  const can_cull = stretch > 0;
  let has_cull = false, has_twosided = false, has_trans = false;
  for (let i = 0; i < shapes.length; i++) {
    const shape = shapes[i];
    if (shape.strings) {
      push_bucket(trans_buckets, shape.mesh, shape);
      has_trans = true;
    } else if (can_cull && !TWO_SIDED.has(shape.mesh) && !shape.clip) {
      push_bucket(cull_buckets, shape.mesh, shape);
      has_cull = true;
    } else {
      push_bucket(twosided_buckets, shape.mesh, shape);
      has_twosided = true;
    }
  }
  if (has_cull) {
    gl.enable(gl.CULL_FACE);
    draw_all(cull_buckets, meshes);
    gl.disable(gl.CULL_FACE);
  }
  if (has_twosided) draw_all(twosided_buckets, meshes);
  if (has_trans) {
    gl.enable(gl.BLEND);
    draw_all(trans_buckets, meshes);
    gl.disable(gl.BLEND);
  }
}
