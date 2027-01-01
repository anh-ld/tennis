// The ground of the match as the TV camera sees it: the same picture, laid flat on the court and looked at from anywhere.
import { MARGIN, SCREEN, SIZE } from "./stage.js";

const SHARP = 2048; // pixels of the picture, which shows the stage and a margin around it

const VERTEX =
  "attribute vec2 corner; void main() { gl_Position = vec4(corner, 0.0, 1.0); }";
// Where the line of sight through a pixel meets the ground, and what the picture shows there.
const FRAGMENT = `precision highp float;
uniform sampler2D ground;
uniform vec3 from, right, up, ahead;
uniform vec3 screen; // width, height and focal length, in pixels
uniform vec2 room;
void main() {
  vec3 way = ahead * screen.z + right * (gl_FragCoord.x - screen.x / 2.0) + up * (gl_FragCoord.y - screen.y / 2.0);
  vec2 at = from.xz - way.xz * from.y / min(way.y, -0.0001);
  vec2 stage = vec2(${SCREEN.x.toFixed(1)} + at.x * (1.0 + at.y / ${SCREEN.far.toFixed(1)}), ${SCREEN.y.toFixed(1)} + at.y / 2.0);
  vec4 color = texture2D(ground, (stage + ${MARGIN.toFixed(1)}) / ${SIZE.toFixed(1)});
  gl_FragColor = way.y < 0.0 && abs(at.x) < room.x && abs(at.y) < room.y ? vec4(color.rgb, 1.0) : vec4(0.0);
}`;

function start(canvas, picture) {
  const gl = canvas.getContext("webgl", {
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
  });

  if (!gl) return null;
  const program = gl.createProgram();

  for (const [kind, text] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(kind);

    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    if (
      !gl.getShaderParameter(shader, gl.COMPILE_STATUS) &&
      !gl.isContextLost()
    )
      throw new Error(gl.getShaderInfoLog(shader));
  }

  gl.bindAttribLocation(program, 0, "corner");
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 3, -1, -1, 3]),
    gl.STATIC_DRAW,
  );
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fine = gl.getExtension("EXT_texture_filter_anisotropic"); // keeps the far end from blurring

  if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);

  return {
    gl,
    at: Object.fromEntries(
      ["from", "right", "up", "ahead", "screen", "room"].map((name) => [
        name,
        gl.getUniformLocation(program, name),
      ]),
    ),
  };
}

// paint(ctx, world) paints the ground of the stage, and room is how far it goes from the middle. Gives draw(ctx, lens), which
// says whether it could, and left(), which gives the graphics card back, as a page may have only a few.
export function create_turf(paint, room) {
  let canvas, card;

  function prepare() {
    const picture = document.createElement("canvas"),
      k = SHARP / SIZE;

    picture.width = picture.height = SHARP;
    paint(picture.getContext("2d"), [k, 0, 0, k, MARGIN * k, MARGIN * k]);
    canvas = document.createElement("canvas");
    card = start(canvas, picture);
  }

  prepare(); // now, as a replay must not start with a pause

  function draw(ctx, { from, right, up, ahead, focal }) {
    const { width, height } = ctx.canvas;

    if (card?.gl.isContextLost()) prepare();
    if (!card) return false;
    const { gl, at } = card;

    if (canvas.width !== width || canvas.height !== height)
      [canvas.width, canvas.height] = [width, height];
    gl.viewport(0, 0, width, height);
    for (const [name, value] of Object.entries({
      from,
      right,
      up,
      ahead,
      screen: [width, height, focal],
    }))
      gl.uniform3f(at[name], ...value);
    gl.uniform2f(at.room, ...room);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(canvas, 0, 0);

    return true;
  }

  function left() {
    card?.gl.getExtension("WEBGL_lose_context")?.loseContext();
    canvas.width = canvas.height = 0;
  }

  return { draw, left };
}
