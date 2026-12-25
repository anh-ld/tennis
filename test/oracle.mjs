// Runs the original ActionScript of a match, so tests can compare the port with it step by step.
// It has its own tiny playhead instead of src/movie.js, so a timing mistake there cannot hide on both sides.
import { readFileSync } from 'node:fs';

const source = (name) => readFileSync(new URL(`../reference/scripts/${name}.as`, import.meta.url), 'utf8');

// ActionScript 1 is close to sloppy-mode JavaScript: a `with` over a catch-all scope supplies its variable lookup.
function compile(name) {
  const code = source(name).replace(/^function (\w+)\(/gm, '$1 = function(');
  return new Function('scope', `with (scope) { (function () { ${code}\n }).call(scope); }`);
}
function scope_of(clip) {
  const builtins = { Math: clip.Math, Array, undefined, eval: (path) => clip[path] };
  return new Proxy(clip, {
    has: () => true,
    get: (_, key) => (key === Symbol.unscopables ? undefined : key in clip ? clip[key] : builtins[key]),
  });
}

const CALLBACKS = { fore: 21, back: 21, smash: 17 }; // last frame of each stroke animation
const PLAYER_SCRIPTS = [
  { fore: '204-frame_21', back: '222-frame_21', smash: '239-frame_17' },
  { fore: '104-frame_21', back: '122-frame_21', smash: '139-frame_17' },
].map((set) => Object.fromEntries(Object.entries(set).map(([k, v]) => [k, compile(v)])));
const MES_LABELS = { inplay: 2, mes: 8, score: 13, game: 19, win: 25, lose: 30 };
const MES_SCRIPTS = Object.fromEntries([2, 8, 13, 19, 25, 30, 60].map((f) => [f, compile(`275-frame_${f}`)]));
const MATCH_SCRIPT = compile('282-frame_1');

export function original_match({ pname, player_data, match_mode, random }) {
  const math = Object.create(Math, { random: { value: random } });
  const log = [];
  const queue = [];
  let serial = 0;
  let live = [];
  const add = (clip) => { clip.serial = ++serial; live.push(clip); return clip; };
  const drop = (clip) => { if (clip) { clip.removed = true; live = live.filter((c) => c !== clip); } };

  const parent = {
    pname, player_data, match_mode, kaisen: 0, result_txt: [],
    gotoAndStop: (label) => log.push(`goto ${label}`),
    after_match: () => log.push(`won ${parent.result_txt[0]}`),
  };
  const root = add({ Math: math, _parent: parent, stop() {}, mcNet: {}, mcBall: { _x: 99, _y: 83 }, mcBallShadow: { _x: 99, _y: 85, _visible: true }, mcShadow0: {}, mcShadow1: {}, mcBound: { _x: 133.35, _y: 90, gotoAndStop() {} } });
  root.Sound = function () { this.attachSound = (name) => { this.start = () => log.push(name); }; };
  root.Key = { getCode: () => root.code, addListener() {} };

  const player = (i) => {
    const mc = { label: 'wait' };
    mc.gotoAndStop = (label) => {
      if (label === mc.label) return;
      mc.label = label;
      drop(mc.stroke);
      mc.stroke = null;
      if (!CALLBACKS[label]) return;
      const scope = { _parent: { _parent: root } };
      mc.stroke = add({ frame: 1, advance() {
        this.frame = this.frame === CALLBACKS[label] ? 1 : this.frame + 1;
        if (this.frame === CALLBACKS[label]) queue.push([this, () => PLAYER_SCRIPTS[i][label](scope)]);
      } });
    };
    return mc;
  };
  root.mcPlayer1 = player(1);
  root.mcPlayer0 = player(0);

  const mes = add({ frame: 1, playing: false, _parent: root });
  const mes_scope = scope_of(mes);
  const space = () => add({
    frame: 1, listening: true,
    advance() {
      if (this.frame > 1 && this.frame < 13 && ++this.frame === 13) queue.push([this, () => mes.after_space()]);
    },
    gotoAndStop(frame) { this.frame = frame; this.listening = true; },
  });
  const enter = (frame) => {
    mes.frame = frame;
    const has_space = (frame >= 19 && frame < 30) || frame === 60;
    if (!has_space) { drop(mes.mcSpace); mes.mcSpace = null; } else mes.mcSpace ??= space();
    if (MES_SCRIPTS[frame]) queue.push([mes, () => MES_SCRIPTS[frame](mes_scope)]);
  };
  mes.stop = () => { mes.playing = false; };
  mes.gotoAndStop = (label) => { mes.playing = false; if (MES_LABELS[label] !== mes.frame) enter(MES_LABELS[label]); };
  mes.gotoAndPlay = (label) => { mes.playing = true; if (MES_LABELS[label] !== mes.frame) enter(MES_LABELS[label]); };
  mes.advance = () => { if (mes.playing) enter(mes.frame + 1); };
  root.mcMes = mes;

  const flush = () => { while (queue.length) { const [clip, run] = queue.shift(); if (!clip.removed) run(); } };
  MATCH_SCRIPT(scope_of(root));
  flush();

  return {
    root, log,
    step() {
      for (const clip of [...live].sort((a, b) => b.serial - a.serial)) {
        queue.push([clip, () => clip.onEnterFrame?.()]);
        clip.advance?.();
      }
      flush();
    },
    key(code, down) {
      root.code = code;
      root[down ? 'onKeyDown' : 'onKeyUp']();
      if (down && code === 32 && mes.mcSpace?.listening) Object.assign(mes.mcSpace, { listening: false, frame: 2 });
    },
  };
}
