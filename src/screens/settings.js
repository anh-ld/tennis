import { BOUNCE, HIT } from "../sound/ids.js";
import { new_lesson } from "../match/lesson.js";
import { clamp } from "../util.js";
import { strength_picker, UNLIT } from "./pieces.js";

export const settings_screen = {
  id: 570,
  script: {
    1: (t, { app }) => {
      const { settings } = app;

      t.stop();

      const change = (key, value, sound) => {
        settings[key] = value;
        if (key === "tips") Object.assign(app.lesson, new_lesson());
        show();
        app.on_settings();
        if (sound) app.on_sound(sound, {});
      };

      const bars = { music: t.mcMusic, sound: t.mcSound };
      const switches = {
        umpire: t.mcUmpire,
        effects: t.mcEffects,
        serve_board: t.mcServe,
        smooth: t.mcSmooth,
        tips: t.mcTips,
      };

      const show = () => {
        for (const [key, bar] of Object.entries(bars)) {
          bar.num_txt = settings[key];
          bar.mcBar._xscale = settings[key] * 10;
        }

        for (const [key, { mcOn, mcOff }] of Object.entries(switches)) {
          mcOn.tint = settings[key] ? null : UNLIT;
          mcOff.tint = settings[key] ? UNLIT : null;
        }
      };

      for (const [key, bar] of Object.entries(bars)) {
        Object.assign(bar, {
          slides: true,
          at: () => settings[key],
          cells: Array.from({ length: 11 }, (_, i) => [i * 20 - 6, -6, 12, 32]),
        });
        bar.onPress = () =>
          change(
            key,
            clamp(Math.round(bar._xmouse / 20), 0, 10),
            key === "sound" && HIT,
          );
      }

      for (const [key, clip] of Object.entries(switches))
        clip.onPress = () => change(key, !settings[key], BOUNCE);
      strength_picker(t.mcOpponent, app);
      t.after_space = () => t._parent.gotoAndStop("title");
      show();
    },
  },
};
