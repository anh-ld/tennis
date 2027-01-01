// Screens by game.json id. Each file: content, keys, clicks, and `back` if not to the title.
import { stop } from "../clips.js";
import { match_scripts } from "../match/match.js";
import { ENTER } from "../movie.js";
import { paint_backdrop } from "./backdrop.js";
import { bracket } from "./bracket.js";
import { court_select } from "./court_select.js";
import { ending } from "./ending.js";
import { main_clip } from "./flow.js";
import { news } from "./news.js";
import { BACKDROP, hide_net, scenery_of } from "./pieces.js";
import { player_select } from "./player_select.js";
import { resume } from "./resume.js";
import { settings_screen } from "./settings.js";
import { title } from "./title.js";
import { trophies } from "./trophies.js";
import { versus } from "./versus.js";

export const ROOT = 352;

// Board rises in front of the scenery. Input works at once.
function entering(t, { app }) {
  scenery_of(t).still = true;
  hide_net(t);
  if (app.settings.effects && t._id !== title.id) t.entering = ENTER;
}

const with_scenery = ({ id, script }) => [
  id,
  {
    ...script,
    1: (t, movie) => {
      entering(t, movie);
      script[1](t, movie);
    },
  },
];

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
  ...Object.fromEntries(
    [
      title,
      player_select,
      bracket,
      court_select,
      settings_screen,
      versus,
      news,
      trophies,
      resume,
    ].map(with_scenery),
  ),
  [ending.id]: ending.script,
  15: { 1: stop }, // music, waits for a label
  54: blinking, // your bracket line
};

export const buttons = {
  620: { release: (t) => (t.back ? t.back() : t._parent.gotoAndStop("title")) },
  ...title.buttons,
  ...court_select.buttons,
  ...player_select.buttons,
};

// Nothing to choose: a tap = Space.
export const TAP_GOES_ON = [bracket, versus, news, ending].map(({ id }) => id);

export const pictures = { [BACKDROP]: paint_backdrop };
