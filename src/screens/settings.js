import { BOUNCE, HIT } from '../sound/ids.js';
import { new_lesson } from '../match/lesson.js';
import { OPPONENTS } from '../settings.js';
import { clamp } from '../util.js';
import { UNLIT } from './pieces.js';

const LEVEL_STEP = 106.7; // from one strength of the computer to the next

export const settings_screen = {
  id: 570,
  script: {
    1: (t, { app }) => {
      const { settings } = app;
      t.stop();
      const change = (key, value, sound) => {
        settings[key] = value;
        if (key === 'tips') Object.assign(app.lesson, new_lesson());
        show();
        app.on_settings();
        if (sound) app.on_sound(sound, {});
      };
      const bars = { music: t.mcMusic, sound: t.mcSound };
      const switches = { umpire: t.mcUmpire, effects: t.mcEffects, serve_board: t.mcServe, smooth: t.mcSmooth, tips: t.mcTips };
      const show = () => {
        for (const [key, bar] of Object.entries(bars)) {
          bar.num_txt = settings[key];
          bar.mcBar._xscale = settings[key] * 10;
        }
        for (const [key, { mcOn, mcOff }] of Object.entries(switches)) {
          mcOn.tint = settings[key] ? null : UNLIT;
          mcOff.tint = settings[key] ? UNLIT : null;
        }
        OPPONENTS.forEach((level, i) => { t.mcOpponent[`mcLevel${i}`].tint = level === settings.opponent ? null : UNLIT; });
      };
      for (const [key, bar] of Object.entries(bars)) {
        bar.onPress = () => change(key, clamp(Math.round(bar._xmouse / 20), 0, 10), key === 'sound' && HIT);
      }
      for (const [key, clip] of Object.entries(switches)) clip.onPress = () => change(key, !settings[key], BOUNCE);
      t.mcOpponent.onPress = () => change('opponent', OPPONENTS[clamp(Math.floor((t.mcOpponent._xmouse - 6) / LEVEL_STEP), 0, OPPONENTS.length - 1)], BOUNCE);
      t.after_space = () => t._parent.gotoAndStop('title');
      show();
    },
  },
};
