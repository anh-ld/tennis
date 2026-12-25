// The court behind every screen. The title plays a match on it, and the other screens show it empty.
import { COURTS } from '../courts.js';
import { bot_match } from '../match/bot.js';
import { ROSTER } from '../players.js';
import { pick } from '../util.js';

// By daylight, like most matches.
const DAY = Object.values(COURTS).filter(({ night }) => !night);

let scene = null; // the court and who plays on it, as a fixture of src/match/match.js
export function next_scene() {
  const court = pick(DAY, Math.random), near = pick(ROSTER, Math.random);
  const far = pick(ROSTER.filter((player) => player !== near), Math.random);
  scene = { court, players: [near, far].map((player) => ({ ...player, skills: player.sets[court.surface] })) };
  return scene;
}
export const this_scene = () => scene ?? next_scene();

// Nothing moves on it, so it is painted once for each scene and size.
let picture = null, seen = null, seen_at = '';
export function paint_backdrop(ctx, world, game) {
  const { width, height } = ctx.canvas, at = `${width} ${height} ${world}`, now = this_scene();
  if (seen !== now || seen_at !== at) {
    [seen, seen_at] = [now, at];
    picture ??= document.createElement('canvas');
    [picture.width, picture.height] = [width, height];
    const { movie } = bot_match(game, now, { random: Math.random, slowness: 0, app: {} }), { root } = movie;
    for (const clip of root._children.values()) clip._visible = clip === root.mcStadium || clip === root.mcNet;
    movie.draw(picture.getContext('2d'), world[0], world[4], world[5]);
    root._remove(); // gives its pictures back
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(picture, 0, 0);
}
