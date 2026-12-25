import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURTS } from '../src/courts.js';
import { animation } from '../src/match/figures.js';
import { create_motion } from '../src/match/motion.js';
import { CHEERS, follow, meet, pose_at, prepare, stance_of } from '../src/figure/poses.js';
import { ROSTER } from '../src/players.js';
import game from '../assets/game.json';

const { labels } = game.sprites[253];

test('every animation of the match has a pose, at any moment between its frames', () => {
  for (const sprite of [153, 253]) for (const label of Object.keys(game.sprites[sprite].labels)) {
    for (let frame = 0; frame < 22; frame += 0.25) {
      const pose = pose_at(label, frame, 7);
      for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l']) assert.ok(pose[joint].length >= 2 && pose[joint].every(Number.isFinite), `${label} ${frame} ${joint}`);
      assert.ok([pose.turn, pose.head, pose.tip, pose.twist].every(Number.isFinite));
    }
  }
});

test('a figure moves without jumps within a stroke, and over the end of a stride', () => {
  const far = (a, b) => Math.max(...['hip', 'chest', 'fr', 'fl', 'r', 'l'].map((joint) => Math.hypot(...[0, 1, 2].map((i) => (a[joint][i] ?? 0) - (b[joint][i] ?? 0)))));
  for (const label of ['fore', 'back', 'back2', 'smash', 'toss']) for (let f = 1; f < 21; f += 0.1) assert.ok(far(pose_at(label, f), pose_at(label, f + 0.1)) < 3, `${label} ${f}`);
  for (const label of ['left', 'right']) assert.ok(far(pose_at(label, 0), pose_at(label, 13)) < 1e-9, label);
});

test('the ball is met with the racket out to its side, or up high', () => {
  assert.ok(pose_at('fore', 3).r[0] > 20);
  assert.ok(pose_at('back', 3).r[0] < -15);
  assert.ok(pose_at('smash', 3).r[1] < -95);
});

test('the animation is read off the clip as the match left it', () => {
  for (const [label, frame] of Object.entries(labels)) {
    assert.equal(animation({ _currentframe: frame, _sprite: { labels } }), label);
    assert.equal(animation({ _currentframe: frame + 1, _sprite: { labels } }), label);
  }
});

const strings = ({ r, turn, tip }) => {
  const long = Math.hypot(1, tip);
  return [r[0] + (39.6 * Math.sin(turn)) / long, -r[1] + (39.6 * Math.cos(turn)) / long];
};

test('a stroke reaches the ball, near or wide, low or high, with both feet on legs of their own length', () => {
  for (const [label, way] of [['fore', 1], ['back', -1], ['back2', -1]]) for (let far = 45; far <= 105; far += 10) for (let h = 25; h <= 120; h += 15) {
    const ball = { x: way * far, h, z: 15 };
    const pose = meet(pose_at(label, 3), label, 3, ball);
    const [x, y] = strings(pose);
    assert.ok(Math.hypot(x - ball.x, y - h) < 8, `${label} ${far} ${h}: ${x} ${y}`);
    for (let frame = 1; frame <= 21; frame += 0.5) {
      const { hip, fr, fl, chest } = meet(pose_at(label, frame), label, frame, ball);
      for (const [foot, side] of [[fr, 5], [fl, -5]]) assert.ok(Math.hypot(foot[0] - hip[0] - side, foot[1] - hip[1], (foot[2] ?? 0) - (hip[2] ?? 0)) < 42, `${label} ${far} ${h} ${frame}`);
      assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
    }
  }
  assert.ok(meet(pose_at('fore', 3), 'fore', 3, { x: 100, h: 50, z: 15 }).fr[0] > 35); // a long step
});

test('a player at full stretch dives or slides to the ball, and is back on their feet at the end', () => {
  for (const save of ['slide', 'dive']) for (const [label, way] of [['fore', 1], ['fore_jump', 1], ['back', -1], ['back2', -1]]) {
    const at = (frame, far = 98) => meet(pose_at(label, frame), label, frame, { x: way * far, h: 30, z: 15, save });
    assert.deepEqual(at(3, 60), meet(pose_at(label, 3), label, 3, { x: way * 60, h: 30, z: 15 }));
    const [x, y] = strings(at(3));
    assert.ok(Math.hypot(x - way * 98, y - 30) < 8, `${save} ${label}: ${x} ${y}`);
    assert.ok(at(8).hip[1] > -25 && at(20).hip[1] < -36);
    for (let frame = 1; frame <= 21; frame += 0.5) {
      const { hip, fr, fl, chest } = at(frame);
      for (const [foot, side] of [[fr, 5], [fl, -5]]) assert.ok(Math.hypot(foot[0] - hip[0] - side, foot[1] - hip[1], (foot[2] ?? 0) - (hip[2] ?? 0)) < 46, `${save} ${label} ${frame}`);
      assert.ok(Math.hypot(chest[0] - hip[0], chest[1] - hip[1]) < 32);
    }
  }
});

test('a player runs the way they go, turns to the side the ball comes on, and knows where it will be met', () => {
  const mc = { vx: 0, vy: 340, hand: 1, stat: 1, cnt: 0 };
  const ball = { vx: 50, vy: 40, vh: 40, ax: 0, ay: 20, up: 0, down: 0, side: 1, moving: 1 };
  const motion = create_motion(mc, ball, true, COURTS.hard);
  motion.step();
  assert.equal(mc.motion.ready, 0); // still far away
  for (let i = 0; i < 8; i++) {
    mc.vy -= 5;
    motion.step();
  }
  assert.ok(mc.motion.uz > 0.99 && Math.abs(mc.motion.ux) < 0.01);
  ball.vy = 220;
  for (let i = 0; i < 8; i++) motion.step();
  assert.ok(mc.motion.ready > 0.8);
  assert.equal(mc.motion.uz, 0);
  assert.ok(prepare(pose_at('wait', 1), mc.motion.ready, 'back2').twist > 0.6);
  ball.vx = -50;
  for (let i = 0; i < 8; i++) motion.step();
  assert.ok(mc.motion.ready < -0.8);
  Object.assign(mc, { stat: 3, cnt: 0 });
  Object.assign(ball, { spin: 6, kick: 1, bound: 1 });
  motion.step();
  assert.ok(mc.motion.met && mc.motion.x < -90);
  assert.ok(Math.abs(mc.motion.z - 30) < 1); // no further ahead than an arm
});

test('in a stroke the hips turn before the shoulders', () => {
  for (const [label, way] of [['fore', -1], ['back2', 1]]) {
    const [back, hit] = [1, 3].map((frame) => pose_at(label, frame));
    assert.ok(Math.abs(back.twist) > Math.abs(stance_of(back)), `${label}: coiled`);
    assert.ok((stance_of(hit) - hit.twist) * way > 0.3, `${label}: hips ahead`);
  }
});

test('the hips, the chest and the arms finish towards where the ball went, and the hit stays where it was', () => {
  for (const label of ['fore', 'fore_jump', 'back', 'back2', 'smash']) {
    const at = (frame, aim) => follow(pose_at(label, frame), frame, aim);
    const [left, right] = [at(7, -0.6), at(7, 0.6)];
    assert.ok(right.twist - left.twist > 0.8 && stance_of(right) - stance_of(left) > 0.8 && right.chest[0] > left.chest[0], label);
    assert.deepEqual(at(3, 0.6).r.map((v) => Math.round(v * 1e6)), pose_at(label, 3).r.map((v) => Math.round(v * 1e6)));
    for (let f = 1; f < 21; f += 0.1) for (const part of ['twist', 'turn', 'tip']) {
      assert.ok(Math.abs(at(f, 0.75)[part] - at(f + 0.1, 0.75)[part]) < 0.35, `${label} ${part} jumps at ${f}`);
    }
  }
});

test('the body follows the ball on both ends of the court, also for a left-hander', () => {
  for (const near of [true, false]) for (const hand of [1, -1]) for (const ax of [6, -6]) {
    const mc = { vx: 0, vy: near ? 340 : -340, hand, stat: 3, cnt: 2 };
    const ball = { vx: 0, vy: mc.vy, vh: 40, ax: 0, ay: near ? 20 : -20, up: 0, down: 0, side: near ? 1 : 0, moving: 1, spin: 6, kick: 1, bound: 1 };
    const motion = create_motion(mc, ball, near, COURTS.hard);
    motion.step();
    assert.equal(mc.motion.aim, 0);
    Object.assign(mc, { cnt: 3 });
    Object.assign(ball, { ax, ay: near ? -20 : 20, side: near ? 0 : 1 });
    motion.step();
    assert.equal(Math.sign(mc.motion.aim), Math.sign(ax) * hand * (near ? 1 : -1));
    Object.assign(mc, { stat: 1 });
    motion.step();
    assert.equal(mc.motion.aim, 0);
  }
});

test('a backhand has its arms out to the side, clear of the body, also for a ball that comes at it', () => {
  for (const label of ['back', 'back2', 'back2_jump']) for (const x of [-60, -40, -15, 5]) {
    const at = (frame) => meet(pose_at(label, frame), label, frame, { x, h: 50, z: 15 });
    for (const frame of [1, 2, 3, 4]) assert.ok(at(frame).chest[0] - at(frame).r[0] > 14, `${label} ${x} ${frame}`);
    assert.ok(at(8).r[0] - at(8).chest[0] > 20, `${label} ${x}: a wide finish`);
    const [tip] = strings(at(3));
    assert.ok(x < -50 || x > -10 || Math.abs(tip - x) < 8, `${label} ${x}: ${tip}`);
  }
});

test('a serve or a smash reaches high, with the arm still up just after the hit', () => {
  const at = (frame, h) => meet(pose_at('smash', frame), 'smash', frame, { x: 18, h, z: 0 });
  const top = (pose) => strings(pose)[1];
  assert.ok(Math.abs(top(at(3, 150)) - 150) < 8);
  assert.ok(top(at(3, 190)) > 165, `${top(at(3, 190))}`);
  assert.ok(-at(4, 190).r[1] > -at(4, 190).chest[1] + 15, 'the hand stays above the shoulders');
  assert.deepEqual(at(8, 190).fl, at(8, 140).fl); // back on the ground
  for (let f = 1; f < 17; f += 0.1) for (const joint of ['hip', 'chest', 'r', 'l', 'fr', 'fl']) {
    const [a, b] = [at(f, 190)[joint], at(f + 0.1, 190)[joint]];
    assert.ok(Math.hypot(...a.map((v, i) => v - b[i])) < 7, `${joint} jumps at ${f}`);
  }
});

test('a ball from above is hit overhead, also an early serve that the match calls a forehand', () => {
  const swing = (ball, stroke_type = 1) => {
    const mc = { vx: 0, vy: 340, hand: 1, stat: 3, cnt: 0, stroke_type };
    create_motion(mc, { vx: 10, vy: 340, ax: 0, ay: 0, up: 0, down: 0, side: 1, moving: 1, spin: 6, kick: 1, bound: 0, ...ball }, true, COURTS.hard).step();
    return mc.motion.over;
  };
  assert.equal(swing({ vh: 66, up: 10, down: 1.6 }), 1);
  assert.equal(swing({ vh: 66, up: 10, down: 1.6, vx: -50 }), 0); // out of reach on the other side
  assert.equal(swing({ vh: 30, vy: 310, ay: 10 }), 0);
  assert.equal(swing({ vh: 30, vy: 310, ay: 10 }, 3), 1); // the match calls it a smash
});

test('a save swings on after the hit without a jump, with the back half turned on a backhand', () => {
  for (const save of ['slide', 'dive']) for (const [label, way] of [['fore', 1], ['back2', -1]]) {
    const at = (frame) => meet(pose_at(label, frame), label, frame, { x: way * 98, h: 30, z: 15, save });
    const [hit, after] = [at(3), at(8)];
    assert.ok(Math.hypot(after.r[0] - after.chest[0] - hit.r[0] + hit.chest[0], after.r[1] - after.chest[1] - hit.r[1] + hit.chest[1]) > 5, `${save} ${label}: the arm moves on`);
    const ahead = (pose) => (pose.r[2] ?? 0) + (39.6 * pose.tip) / Math.hypot(1, pose.tip); // the strings, seen from the side
    assert.ok(ahead(at(1)) < -30 && ahead(at(2)) < ahead(hit) - 15 && ahead(at(4)) > ahead(hit) + 15, `${save} ${label}: from behind and on through the ball`);
    if (way < 0) assert.ok(at(1).twist < -1.2, `${save}: turned away`);
    for (let f = 1; f < 21; f += 0.1) for (const joint of ['hip', 'chest', 'r', 'l', 'fr', 'fl']) {
      assert.ok(Math.hypot(...at(f)[joint].map((v, i) => v - at(f + 0.1)[joint][i])) < 5, `${save} ${label} ${joint} jumps at ${f}`);
    }
  }
});

test('a volley is a short punch, and a slice goes on low instead of round the body', () => {
  const at = (label, frame) => meet(pose_at(label, frame), label, frame, { x: label.startsWith('fore') ? 54 : -54, h: 55, z: 15 });
  const path = (label) => {
    let long = 0;
    for (let f = 1; f < 10; f += 0.1) long += Math.hypot(...strings(at(label, f)).map((v, i) => v - strings(at(label, f + 0.1))[i]));
    return long;
  };
  for (const label of ['fore', 'back']) assert.ok(path(`${label}_volley`) < 0.6 * path(label), `${label}: ${path(`${label}_volley`)} ${path(label)}`);
  for (const label of ['fore', 'back', 'back2']) {
    assert.deepEqual(at(`${label}_cut`, 2.9), at(label, 2.9)); // it is known only once the ball is hit
    assert.ok(-at(`${label}_cut`, 6).r[1] < -at(label, 6).r[1] - 15, label);
  }
  for (const label of ['fore_volley', 'back_volley', 'fore_cut', 'back_cut', 'back2_cut']) for (let f = 1; f < 21; f += 0.1) {
    for (const joint of ['hip', 'chest', 'r', 'l', 'fr', 'fl']) assert.ok(Math.hypot(...at(label, f)[joint].map((v, i) => v - at(label, f + 0.1)[joint][i])) < 5, `${label} ${joint} jumps at ${f}`);
  }
});

test('the match tells a volley at the net from a ball that has bounced, and a slice or a drop shot from a drive', () => {
  const swing = (vy, vh, shot) => {
    const mc = { vx: 0, vy, hand: 1, stat: 3, cnt: 0, stroke_type: 1 };
    const ball = { vx: 30, vy: vy - 40, vh, ax: 0, ay: 15, up: 0, down: 0, side: 1, moving: 1, spin: 6, kick: 1, bound: 0 };
    const motion = create_motion(mc, ball, true, COURTS.hard);
    motion.step();
    const { volley } = mc.motion;
    Object.assign(mc, { cnt: 3 });
    Object.assign(ball, { side: 0, ay: -22, up: 4, ...shot });
    motion.step();
    return [volley, mc.motion.cut];
  };
  assert.deepEqual(swing(120, 40), [1, 0]);
  assert.deepEqual(swing(340, 40), [0, 0]);
  assert.deepEqual(swing(120, 0.5), [0, 0]);
  assert.deepEqual(swing(340, 40, { kick: 0.62 }), [0, 1]);
  assert.deepEqual(swing(340, 40, { ay: -12, up: 14 }), [0, 1]);
});

test('a runner swings the arm against the leg of the same side', () => {
  for (const to of [0, Math.PI / 2, -Math.PI / 2, Math.PI]) {
    const [a, b] = [1, 7.5].map((frame) => pose_at('right', frame, 0, to)), along = ([x, , z = 0]) => x * Math.sin(to) + z * Math.cos(to);
    assert.ok((along(a.fr) - along(b.fr)) * (along(a.r) - along(b.r)) < 0, `racket arm ${to}`);
    assert.ok((along(a.fl) - along(b.fl)) * (along(a.l) - along(b.l)) < 0, `free arm ${to}`);
  }
});

test('the knees bend for a low ball', () => {
  const hip = (h) => meet(pose_at('fore', 3), 'fore', 3, { x: 54, h, z: 15 }).hip[1];
  assert.ok(hip(14) - hip(52) > 10, `${hip(14) - hip(52)}`);
});

test('every stroke shows where its shot goes, from the swing to the finish, and still meets the ball', () => {
  const ways = [['fore', 98], ['back2', -98], ['back', -98]].flatMap(([label, x]) => ['slide', 'dive'].map((save) => [label, x, 30, save]));
  for (const label of ['fore', 'fore_jump', 'back', 'back2', 'fore_volley', 'back_volley', 'fore_cut', 'back2_cut', 'smash']) ways.push([label, label.startsWith('back') ? -54 : 54, label === 'smash' ? 160 : 50]);
  for (const [label, x, h, save] of ways) {
    const at = (frame, aim) => follow(meet(pose_at(label, frame), label, frame, { x, h, z: 15, save }), frame, aim);
    const name = `${label} ${save ?? ''}`, hand = ({ r, chest }) => Math.atan2(r[0] - chest[0], r[2] - chest[2]);
    const apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    assert.ok(at(1.5, 0.6).twist - at(1.5, -0.6).twist > 0.35 && apart(hand(at(1.2, 0.6)), hand(at(1.2, -0.6))) > 0.4, `${name}: the swing`);
    assert.ok(at(6, 0.6).twist - at(6, -0.6).twist > 0.6 && apart(hand(at(6, 0.6)), hand(at(6, -0.6))) > 0.3, `${name}: the finish`);
    assert.ok(Math.hypot(...at(3, 0.6).r.map((v, i) => v - at(3, 0).r[i])) < 7, `${name}: the hit`);
    for (let f = 1; f < 21; f += 0.1) for (const joint of ['chest', 'r', 'l']) {
      const [a, b] = [at(f, -0.6)[joint], at(f + 0.1, -0.6)[joint]];
      assert.ok(Math.hypot(...a.map((v, i) => v - b[i])) < 8, `${name} ${joint} jumps at ${f}`);
    }
  }
});

test('the body faces the way the ball comes from until the hit, on both ends of the court, also for a left-hander', () => {
  for (const label of ['fore', 'back2', 'fore_volley', 'smash']) {
    const at = (frame, from) => follow(pose_at(label, frame), frame, 0.4, from);
    assert.ok(at(1, 0.6).twist - at(1, -0.6).twist > 0.6, label);
    assert.deepEqual([at(3, 0.6).r, at(5, 0.6)], [at(3, 0).r, at(5, 0)], label);
  }
  for (const near of [true, false]) for (const hand of [1, -1]) for (const ax of [5, -5]) {
    const mc = { vx: 0, vy: near ? 340 : -340, hand, stat: 1, cnt: 0 };
    const ball = { vx: -ax * 6, vy: near ? 230 : -230, vh: 30, ax, ay: near ? 18 : -18, up: 3, down: 0, side: near ? 1 : 0, moving: 1, spin: 6, kick: 1, bound: 1 };
    const motion = create_motion(mc, ball, near, COURTS.hard);
    for (let i = 0; i < 4; i++) motion.step();
    assert.equal(Math.sign(mc.motion.from), Math.sign(-ax) * hand * (near ? 1 : -1));
  }
});

test('every player has a celebration, which ends with both feet on the ground', () => {
  for (const { name, look } of ROSTER) {
    assert.ok(CHEERS[look.cheer], `${name}: ${look.cheer}`);
    for (let frame = 1; frame < 100; frame += 0.5) {
      const pose = pose_at(look.cheer, frame, frame);
      for (const joint of ['hip', 'chest', 'fr', 'fl', 'r', 'l']) assert.ok(pose[joint].every(Number.isFinite), `${look.cheer} ${joint} at ${frame}`);
      assert.ok(pose.fr[1] < -5 && pose.fl[1] < -5, `${look.cheer} at ${frame}`);
      if (frame > 60) assert.deepEqual([pose.fr[1], pose.fl[1]], [-6.2, -6.2], look.cheer);
    }
  }
});

test('no two players have the same face or the same kit', () => {
  const faces = ROSTER.map(({ look }) => JSON.stringify(look.face)), kits = ROSTER.map(({ outfit, shorts, skirt, look }) => [outfit, shorts, skirt, look.top, look.print].join());
  assert.ok(ROSTER.every(({ look }) => look.face));
  for (const list of [faces, kits]) assert.equal(new Set(list).size, ROSTER.length);
});
