// All the screens, by the ids of game.json. Each has a file here that says what it shows, what its keys and clicks do, and
// where `back` leads if not to the title.
import { stop, wait_for_space } from '../clips.js';
import { match_scripts } from '../match/match.js';
import { ENTER } from '../movie.js';
import { paint_backdrop } from './backdrop.js';
import { bracket } from './bracket.js';
import { court_select } from './court_select.js';
import { ending } from './ending.js';
import { main_clip } from './flow.js';
import { news } from './news.js';
import { BACKDROP, scenery_of } from './pieces.js';
import { player_select } from './player_select.js';
import { resume } from './resume.js';
import { settings_screen } from './settings.js';
import { title } from './title.js';
import { trophies } from './trophies.js';
import { versus } from './versus.js';

export const ROOT = 352;

// The board of a screen comes up from below, in front of the scenery. Keys and clicks work from the start.
function entering(t, { app }) {
  for (const child of scenery_of(t)) child.still = true;
  if (app.settings.effects && t._id !== title.id) t.entering = ENTER;
}
const with_scenery = ({ id, script }) => [id, {
  ...script,
  1: (t, movie) => {
    entering(t, movie);
    script[1](t, movie);
  },
}];

const skill_bar = {
  1: (t) => {
    t.update = () => {
      t.mcBar._xscale = (t.num + 1) * 10;
      t.num_txt = t.num + 1;
    };
    t.stop();
    t.update();
  },
};

const blinking = {
  1: (t) => {
    let cnt = 0;
    t.stop();
    t.onEnterFrame = () => {
      if (++cnt < 8) return;
      cnt = 0;
      t._visible = !t._visible;
    };
  },
};

export const scripts = {
  ...match_scripts((t) => t._parent.fixture),
  [ROOT]: main_clip,
  ...Object.fromEntries([title, player_select, bracket, court_select, settings_screen, versus, news, trophies, resume].map(with_scenery)),
  [ending.id]: ending.script,
  15: Object.fromEntries([1, 2, 7, 14, 19, 27, 32].map((frame) => [frame, stop])), // the music, which waits at each of its labels
  37: skill_bar,
  50: wait_for_space,
  54: blinking, // your line through the bracket
  499: { 9: stop }, // the player on the player select holds the end of the swing
};

export const buttons = {
  620: { release: (t) => (t.back ? t.back() : t._parent.gotoAndStop('title')) },
  ...title.buttons, ...court_select.buttons, ...player_select.buttons,
};

export const pictures = { [BACKDROP]: paint_backdrop };
