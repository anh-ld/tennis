// GPU-accelerated backdrop renderer for the TV replay camera (sky, stepped stands, crowd, court ground, weather grade).
// Reuses one persistent WebGL 2 (or WebGL 1 fallback) context and one fan atlas texture so replays do not leak GPU memory.

const NEAR = 12, FAR = 4000;
const SOLID_FLOATS = 7; // x, y, z, r*a, g*a, b*a, a
const FAN_FLOATS = 8; // px, py, pz, u0, v0, u1, v1, beat

const FULL_TRI = new Float32Array([-1, -1, 3, -1, -1, 3]);
const UNIT_QUAD = new Float32Array([-1, 0, 1, 0, -1, 1, 1, 1]);

function parse_rgba(color) {
  const h = color.slice(1);
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const a = h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1;
  return [r, g, b, a];
}

function parse_rgb(color) {
  const [r, g, b] = parse_rgba(color);
  return [r, g, b];
}

export function build_replay_scene({
  court, climate = {}, stands, patches, sheet, inside, outside, light, dark, dim,
  CELL_W, CELL_H, ROWS, STEP, RISE, WALL, SIDE, END, COURT_W, COURT_H, SERVE_H, LINE,
}) {
  const sky_pair = court.night ? ['#070b2a', '#27307a'] : climate.sky ?? ['#3d9df2', '#d4efff'];
  const sky_top = new Float32Array(parse_rgb(sky_pair[0]));
  const sky_bot = new Float32Array(parse_rgb(sky_pair[1]));
  const grade = new Float32Array(climate.grade ? parse_rgb(climate.grade) : [1, 1, 1]);

  const verts = [];
  let vert_count = 0;
  const push_vert = (p, rgba) => {
    verts.push(p[0], p[1], p[2], rgba[0], rgba[1], rgba[2], rgba[3]);
    vert_count++;
  };
  const premul = (color) => {
    const [r, g, b, a] = parse_rgba(color);
    return [r * a, g * a, b * a, a];
  };
  const push_quad = (rgba, p0, p1, p2, p3) => {
    push_vert(p0, rgba); push_vert(p1, rgba); push_vert(p2, rgba);
    push_vert(p0, rgba); push_vert(p2, rgba); push_vert(p3, rgba);
  };
  const push_oval = (rgba, x, y, rx, ry, corners) => {
    const center = [x, 0, y];
    for (let i = 0; i < corners; i++) {
      const a0 = (i / corners) * 6.283;
      const a1 = ((i + 1) / corners) * 6.283;
      push_vert(center, rgba);
      push_vert([x + rx * Math.cos(a0), 0, y + ry * Math.sin(a0)], rgba);
      push_vert([x + rx * Math.cos(a1), 0, y + ry * Math.sin(a1)], rgba);
    }
  };
  const push_flat = (rgba, x1, y1, x2, y2) => {
    push_quad(rgba, [x1, 0, y1], [x2, 0, y1], [x2, 0, y2], [x1, 0, y2]);
  };

  const stand_scenes = stands.map(({ long, place, seats }) => {
    const quad = (color, a1, a2, out1, h1, out2, h2) => {
      push_quad(premul(color), place(a1, out1, h1), place(a2, out1, h1), place(a2, out2, h2), place(a1, out2, h2));
    };
    const steps_off = vert_count;
    for (let row = ROWS - 1; row >= 0; row--) {
      const wide = long + (row + 1) * STEP, out = row * STEP, h = WALL + row * RISE;
      quad(dim(row % 2 ? dark : light, 0.5), -wide, wide, out, h, out + STEP, h);
      quad(dim(dark, 0.62), -wide, wide, out + STEP, h, out + STEP, h + RISE);
    }
    const steps_count = vert_count - steps_off;

    const wall_opaque_off = vert_count;
    quad(light, -long, long, 0, 0, 0, WALL);
    quad(dim(light, 1.35), -long, long, 0, WALL, 0, WALL + 3);
    const wall_opaque_count = vert_count - wall_opaque_off;
    const wall_shade_off = vert_count;
    quad('#00000040', -long, long, 0, 0, 0, 7);
    const wall_shade_count = vert_count - wall_shade_off;

    const fan_count = seats.length;
    const fans_data = new Float32Array(fan_count * FAN_FLOATS);
    const sw = sheet.width || 1, sh = sheet.height || 1;
    let at = 0;
    for (let i = seats.length - 1; i >= 0; i--) {
      const { p, look: [fx, fy], beat } = seats[i];
      fans_data[at++] = p[0];
      fans_data[at++] = p[1];
      fans_data[at++] = p[2];
      fans_data[at++] = (fx + 0.5) / sw;
      fans_data[at++] = (fy + 0.5) / sh;
      fans_data[at++] = (fx + CELL_W - 0.5) / sw;
      fans_data[at++] = (fy + CELL_H - 0.5) / sh;
      fans_data[at++] = beat;
    }

    const half = long + ROWS * STEP, max_out = ROWS * STEP, max_h = WALL + ROWS * RISE + 40;
    const bounds = [
      place(-half, 0, 0), place(half, 0, 0),
      place(-half, max_out, 0), place(half, max_out, 0),
      place(-half, 0, max_h), place(half, 0, max_h),
      place(-half, max_out, max_h), place(half, max_out, max_h),
    ];
    return { steps_off, steps_count, wall_opaque_off, wall_opaque_count, wall_shade_off, wall_shade_count, fan_count, fans_data, center: place(0, 0, 0), bounds };
  });

  const ground_base_off = vert_count;
  push_flat(premul(climate.cover === 'snow' ? '#e8f0fa' : outside), -SIDE, -END, SIDE, END);
  if (climate.cover === 'snow') push_flat(premul(outside), -COURT_W - 36, -COURT_H - 70, COURT_W + 36, COURT_H + 70);
  push_flat(premul(inside), -COURT_W, -COURT_H, COURT_W, COURT_H);
  const ground_base_count = vert_count - ground_base_off;

  const ground_blend_off = vert_count;
  for (const [is_light, color] of [[true, '#ffffff16'], [false, '#00000014']]) {
    const rgba = premul(color);
    for (const { x, y, long, wide, light: patch_light } of patches) {
      if (patch_light === is_light) push_oval(rgba, x, y, wide, long, 9);
    }
  }
  if (climate.cover === 'wet') {
    const rgba = premul('#d2e2f040');
    for (const { x, y, wide } of patches.slice(0, 40)) push_oval(rgba, x, y, wide * 8, wide * 6, 20);
  }
  if (!court.night && !climate.dull) {
    push_flat(premul('#0a103030'), -SIDE, -END, -SIDE + 60, END);
  }
  const ground_blend_count = vert_count - ground_blend_off;

  const ground_lines_off = vert_count;
  const white = premul('#ffffff'), w = LINE / 2;
  for (const side of [-1, 1]) {
    push_flat(white, side * COURT_W - w, -COURT_H, side * COURT_W + w, COURT_H);
    push_flat(white, -COURT_W, side * COURT_H - w, COURT_W, side * COURT_H + w);
    push_flat(white, -COURT_W, side * SERVE_H - w, COURT_W, side * SERVE_H + w);
    push_flat(white, -w, side * COURT_H - 12, w, side * COURT_H);
  }
  push_flat(white, -w, -SERVE_H, w, SERVE_H);
  const ground_lines_count = vert_count - ground_lines_off;

  return {
    sky_top, sky_bot, grade,
    solid_data: new Float32Array(verts),
    stands: stand_scenes,
    ground_base_off, ground_base_count,
    ground_blend_off, ground_blend_count,
    ground_lines_off, ground_lines_count,
    sheet,
  };
}

const make_sky_vert = (gl2) => `${gl2 ? '#version 300 es\n' : ''}${
  gl2 ? 'layout(location = 0) in vec2 a_pos;\nout float v_t;' : 'attribute vec2 a_pos;\nvarying float v_t;'
}
void main() {
  v_t = (1.0 - a_pos.y) / 1.2;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const make_sky_frag = (gl2) => `${gl2 ? '#version 300 es\n' : ''}precision mediump float;
${gl2 ? 'in float v_t;\nout vec4 frag_color;' : 'varying float v_t;'}
uniform vec3 u_sky_top, u_sky_bot, u_grade;
void main() {
  vec3 c = mix(u_sky_top, u_sky_bot, clamp(v_t, 0.0, 1.0)) * u_grade;
  ${gl2 ? 'frag_color' : 'gl_FragColor'} = vec4(c, 1.0);
}`;

const make_solid_vert = (gl2) => `${gl2 ? '#version 300 es\n' : ''}${
  gl2
    ? 'layout(location = 0) in vec3 a_pos;\nlayout(location = 1) in vec4 a_col;\nout vec4 v_col;'
    : 'attribute vec3 a_pos;\nattribute vec4 a_col;\nvarying vec4 v_col;'
}
uniform vec3 u_cam_from, u_cam_right, u_cam_up, u_cam_ahead;
uniform vec2 u_proj;
void main() {
  vec3 d = a_pos - u_cam_from;
  float cx = dot(d, u_cam_right);
  float cy = dot(d, u_cam_up);
  float cz = dot(d, u_cam_ahead);
  float clip_z = ((${FAR.toFixed(1)} + ${NEAR.toFixed(1)}) * cz - ${(2 * FAR * NEAR).toFixed(1)}) / ${(FAR - NEAR).toFixed(1)};
  gl_Position = vec4(cx * u_proj.x, cy * u_proj.y, clip_z, cz);
  v_col = a_col;
}`;

const make_solid_frag = (gl2) => `${gl2 ? '#version 300 es\n' : ''}precision mediump float;
${gl2 ? 'in vec4 v_col;\nout vec4 frag_color;' : 'varying vec4 v_col;'}
uniform vec3 u_grade;
void main() {
  ${gl2 ? 'frag_color' : 'gl_FragColor'} = vec4(v_col.rgb * u_grade, v_col.a);
}`;

const make_fan_vert = (gl2) => `${gl2 ? '#version 300 es\n' : ''}${
  gl2
    ? 'layout(location = 0) in vec2 a_corner;\nlayout(location = 1) in vec3 a_pos;\nlayout(location = 2) in vec4 a_uv;\nlayout(location = 3) in float a_beat;\nout vec2 v_uv;'
    : 'attribute vec2 a_corner;\nattribute vec3 a_pos;\nattribute vec4 a_uv;\nattribute float a_beat;\nvarying vec2 v_uv;'
}
uniform vec3 u_cam_from, u_cam_right, u_cam_up, u_cam_ahead;
uniform vec2 u_proj;
uniform float u_cheer, u_time;
void main() {
  vec3 d = a_pos - u_cam_from;
  float cz = dot(d, u_cam_ahead);
  if (cz < ${NEAR.toFixed(1)}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_uv = vec2(0.0);
    return;
  }
  float bx = dot(d, u_cam_right);
  float by = dot(d, u_cam_up);
  float sx0 = bx * u_proj.x;
  float sy0 = by * u_proj.y;
  if (abs(sx0) > cz + 14.0 * u_proj.x || sy0 + 55.0 * u_proj.y < -cz || sy0 - 6.0 * u_proj.y > cz) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    v_uv = vec2(0.0);
    return;
  }
  float bounce = u_cheer * abs(sin(u_time * 0.3 + a_beat)) * 10.0;
  float cx = bx + a_corner.x * 13.5;
  float cy = by + (-4.0 + a_corner.y * 34.0 + bounce) * 1.35;
  float clip_z = ((${FAR.toFixed(1)} + ${NEAR.toFixed(1)}) * cz - ${(2 * FAR * NEAR).toFixed(1)}) / ${(FAR - NEAR).toFixed(1)};
  gl_Position = vec4(cx * u_proj.x, cy * u_proj.y, clip_z, cz);
  v_uv = vec2(mix(a_uv.x, a_uv.z, a_corner.x * 0.5 + 0.5), mix(a_uv.w, a_uv.y, a_corner.y));
}`;

const make_fan_frag = (gl2) => `${gl2 ? '#version 300 es\n' : ''}precision mediump float;
${gl2 ? 'in vec2 v_uv;\nout vec4 frag_color;' : 'varying vec2 v_uv;'}
uniform sampler2D u_sheet;
uniform vec3 u_grade;
void main() {
  vec4 tex = ${gl2 ? 'texture' : 'texture2D'}(u_sheet, v_uv);
  if (tex.a < 0.01) discard;
  ${gl2 ? 'frag_color' : 'gl_FragColor'} = vec4(tex.rgb * u_grade, tex.a);
}`;

let edges = true, gl_mode = 'auto';
let gl = null, is_gl2 = false, gl_failed = false, inst_ext = null, vao_ext = null, has_vao = false;
let sky_prog, solid_prog, fan_prog;
let sky_u, solid_u, fan_u;
let sky_vbo, solid_vbo, quad_vbo, fan_vbos = [];
let sky_vao = null, solid_vao = null, fan_vaos = [];
let fan_tex = null, active_scene = null;
const stand_order = [0, 1, 2, 3];

export function set_replay_gl(mode) {
  gl_mode = mode;
  gl_failed = false;
  if (gl && mode === 'off') release_replay();
}

const create_vao = () => (is_gl2 ? gl.createVertexArray() : vao_ext ? vao_ext.createVertexArrayOES() : null);
const bind_vao = (v) => { if (is_gl2) gl.bindVertexArray(v); else if (vao_ext) vao_ext.bindVertexArrayOES(v); };
const set_divisor = (i, d) => { if (is_gl2) gl.vertexAttribDivisor(i, d); else inst_ext.vertexAttribDivisorANGLE(i, d); };
const draw_arrays_instanced = (mode, first, count, primcount) => {
  if (is_gl2) gl.drawArraysInstanced(mode, first, count, primcount);
  else inst_ext.drawArraysInstancedANGLE(mode, first, count, primcount);
};

function compile_program(vert_src, frag_src, attribs, uniforms) {
  const program = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vert_src], [gl.FRAGMENT_SHADER, frag_src]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
  }
  if (!is_gl2) attribs.forEach((name, i) => gl.bindAttribLocation(program, i, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(program));
  return {
    program,
    u: Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(program, name)])),
  };
}

function reset_state() {
  gl = null;
  active_scene = null;
  fan_tex = null;
  sky_vao = solid_vao = null;
  fan_vbos = [];
  fan_vaos = [];
}

function init() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 16;
  const opts = { alpha: false, depth: false, stencil: false, antialias: edges, premultipliedAlpha: true, powerPreference: 'high-performance' };
  gl = canvas.getContext('webgl2', opts);
  is_gl2 = Boolean(gl);
  if (!gl) gl = canvas.getContext('webgl', opts);
  if (!gl) {
    gl_failed = true;
    return false;
  }
  if (gl_mode === 'auto') {
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : '';
    if (typeof renderer === 'string' && /swiftshader|llvmpipe|softpipe|software|basic render driver/i.test(renderer)) {
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      gl = null;
      gl_failed = true;
      return false;
    }
  }
  if (!is_gl2) {
    inst_ext = gl.getExtension('ANGLE_instanced_arrays');
    if (!inst_ext) {
      gl = null;
      gl_failed = true;
      return false;
    }
    vao_ext = gl.getExtension('OES_vertex_array_object');
    has_vao = Boolean(vao_ext);
  } else {
    inst_ext = null;
    vao_ext = null;
    has_vao = true;
  }
  const own = gl;
  canvas.addEventListener('webglcontextlost', () => { if (gl === own) reset_state(); });

  const sky = compile_program(make_sky_vert(is_gl2), make_sky_frag(is_gl2), ['a_pos'], ['u_sky_top', 'u_sky_bot', 'u_grade']);
  sky_prog = sky.program; sky_u = sky.u;
  const solid = compile_program(make_solid_vert(is_gl2), make_solid_frag(is_gl2), ['a_pos', 'a_col'], ['u_cam_from', 'u_cam_right', 'u_cam_up', 'u_cam_ahead', 'u_proj', 'u_grade']);
  solid_prog = solid.program; solid_u = solid.u;
  const fan = compile_program(make_fan_vert(is_gl2), make_fan_frag(is_gl2), ['a_corner', 'a_pos', 'a_uv', 'a_beat'], ['u_cam_from', 'u_cam_right', 'u_cam_up', 'u_cam_ahead', 'u_proj', 'u_grade', 'u_cheer', 'u_time', 'u_sheet']);
  fan_prog = fan.program; fan_u = fan.u;

  sky_vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sky_vbo);
  gl.bufferData(gl.ARRAY_BUFFER, FULL_TRI, gl.STATIC_DRAW);

  solid_vbo = gl.createBuffer();

  quad_vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad_vbo);
  gl.bufferData(gl.ARRAY_BUFFER, UNIT_QUAD, gl.STATIC_DRAW);

  fan_vbos = [0, 1, 2, 3].map(() => gl.createBuffer());

  if (has_vao) {
    sky_vao = create_vao();
    bind_vao(sky_vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, sky_vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

    solid_vao = create_vao();
    bind_vao(solid_vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, solid_vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, SOLID_FLOATS * 4, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, SOLID_FLOATS * 4, 12);

    fan_vaos = fan_vbos.map((vbo) => {
      const vao = create_vao();
      bind_vao(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad_vbo);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
      set_divisor(0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FAN_FLOATS * 4, 0);
      set_divisor(1, 1);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FAN_FLOATS * 4, 12);
      set_divisor(2, 1);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.FLOAT, false, FAN_FLOATS * 4, 28);
      set_divisor(3, 1);
      return vao;
    });
    bind_vao(null);
  }
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  return true;
}

function upload_scene(scene) {
  gl.bindBuffer(gl.ARRAY_BUFFER, solid_vbo);
  gl.bufferData(gl.ARRAY_BUFFER, scene.solid_data, gl.STATIC_DRAW);
  for (let s = 0; s < scene.stands.length; s++) {
    gl.bindBuffer(gl.ARRAY_BUFFER, fan_vbos[s]);
    gl.bufferData(gl.ARRAY_BUFFER, scene.stands[s].fans_data, gl.STATIC_DRAW);
  }
  if (!fan_tex) {
    fan_tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, fan_tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  } else {
    gl.bindTexture(gl.TEXTURE_2D, fan_tex);
  }
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.sheet);
  active_scene = scene;
}

function bind_solid_fallback() {
  gl.bindBuffer(gl.ARRAY_BUFFER, solid_vbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, SOLID_FLOATS * 4, 0);
  set_divisor(0, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, SOLID_FLOATS * 4, 12);
  set_divisor(1, 0);
  gl.disableVertexAttribArray(2);
  gl.disableVertexAttribArray(3);
}

function bind_fan_fallback(vbo) {
  gl.bindBuffer(gl.ARRAY_BUFFER, quad_vbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
  set_divisor(0, 0);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, FAN_FLOATS * 4, 0);
  set_divisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, FAN_FLOATS * 4, 12);
  set_divisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 1, gl.FLOAT, false, FAN_FLOATS * 4, 28);
  set_divisor(3, 1);
}

function stand_visible({ bounds }, from, ahead) {
  for (let i = 0; i < bounds.length; i++) {
    const p = bounds[i];
    if ((p[0] - from[0]) * ahead[0] + (p[1] - from[1]) * ahead[1] + (p[2] - from[2]) * ahead[2] >= NEAR) return true;
  }
  return false;
}

export function draw_replay_backdrop(scene, view, width, height, zoom, cheer, time) {
  if (gl_mode === 'off' || gl_failed || (!gl && !init())) return null;
  if (gl.canvas.width !== width || gl.canvas.height !== height) {
    gl.canvas.width = width;
    gl.canvas.height = height;
  }
  if (active_scene !== scene) upload_scene(scene);

  const { from, right, up, ahead } = view;
  const proj_x = (2 * zoom * height) / width, proj_y = 2 * zoom;

  gl.viewport(0, 0, width, height);
  gl.disable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

  gl.useProgram(sky_prog);
  gl.uniform3fv(sky_u.u_sky_top, scene.sky_top);
  gl.uniform3fv(sky_u.u_sky_bot, scene.sky_bot);
  gl.uniform3fv(sky_u.u_grade, scene.grade);
  if (has_vao) bind_vao(sky_vao);
  else {
    gl.bindBuffer(gl.ARRAY_BUFFER, sky_vbo);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);
    set_divisor(0, 0);
    gl.disableVertexAttribArray(1);
    gl.disableVertexAttribArray(2);
    gl.disableVertexAttribArray(3);
  }
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  gl.useProgram(solid_prog);
  gl.uniform3f(solid_u.u_cam_from, from[0], from[1], from[2]);
  gl.uniform3f(solid_u.u_cam_right, right[0], right[1], right[2]);
  gl.uniform3f(solid_u.u_cam_up, up[0], up[1], up[2]);
  gl.uniform3f(solid_u.u_cam_ahead, ahead[0], ahead[1], ahead[2]);
  gl.uniform2f(solid_u.u_proj, proj_x, proj_y);
  gl.uniform3fv(solid_u.u_grade, scene.grade);

  gl.useProgram(fan_prog);
  gl.uniform3f(fan_u.u_cam_from, from[0], from[1], from[2]);
  gl.uniform3f(fan_u.u_cam_right, right[0], right[1], right[2]);
  gl.uniform3f(fan_u.u_cam_up, up[0], up[1], up[2]);
  gl.uniform3f(fan_u.u_cam_ahead, ahead[0], ahead[1], ahead[2]);
  gl.uniform2f(fan_u.u_proj, proj_x, proj_y);
  gl.uniform3fv(fan_u.u_grade, scene.grade);
  gl.uniform1f(fan_u.u_cheer, cheer);
  gl.uniform1f(fan_u.u_time, time);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, fan_tex);
  gl.uniform1i(fan_u.u_sheet, 0);

  stand_order.sort((a, b) => {
    const ca = scene.stands[a].center, cb = scene.stands[b].center;
    return Math.hypot(cb[0] - from[0], cb[2] - from[2]) - Math.hypot(ca[0] - from[0], ca[2] - from[2]);
  });

  for (let i = 0; i < stand_order.length; i++) {
    const idx = stand_order[i];
    const stand = scene.stands[idx];
    if (!stand_visible(stand, from, ahead)) continue;

    gl.disable(gl.BLEND);
    gl.useProgram(solid_prog);
    if (has_vao) bind_vao(solid_vao);
    else bind_solid_fallback();
    gl.drawArrays(gl.TRIANGLES, stand.steps_off, stand.steps_count);

    if (stand.fan_count > 0) {
      gl.enable(gl.BLEND);
      gl.useProgram(fan_prog);
      if (has_vao) bind_vao(fan_vaos[idx]);
      else bind_fan_fallback(fan_vbos[idx]);
      draw_arrays_instanced(gl.TRIANGLE_STRIP, 0, 4, stand.fan_count);
    }

    gl.disable(gl.BLEND);
    gl.useProgram(solid_prog);
    if (has_vao) bind_vao(solid_vao);
    else bind_solid_fallback();
    gl.drawArrays(gl.TRIANGLES, stand.wall_opaque_off, stand.wall_opaque_count);
    gl.enable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, stand.wall_shade_off, stand.wall_shade_count);
  }

  gl.disable(gl.BLEND);
  gl.useProgram(solid_prog);
  if (has_vao) bind_vao(solid_vao);
  else bind_solid_fallback();
  gl.drawArrays(gl.TRIANGLES, scene.ground_base_off, scene.ground_base_count);
  if (scene.ground_blend_count > 0) {
    gl.enable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, scene.ground_blend_off, scene.ground_blend_count);
    gl.disable(gl.BLEND);
  }
  gl.drawArrays(gl.TRIANGLES, scene.ground_lines_off, scene.ground_lines_count);
  if (has_vao) bind_vao(null);

  return gl.canvas;
}

export function release_replay() {
  if (!gl) return;
  if (fan_tex) {
    gl.deleteTexture(fan_tex);
    fan_tex = null;
  }
  active_scene = null;
  gl.canvas.width = gl.canvas.height = 16;
}

export function replay_faster() {
  if (!edges) return;
  edges = false;
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  reset_state();
}
