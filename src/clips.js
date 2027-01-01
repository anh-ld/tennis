// Scripts for clips that both the match and the screens use.
import { SPACE } from "./keys.js";

export const stop = (t) => t.stop();

export function after(t, count, then) {
  let cnt = 0;

  t.stop();

  t.onEnterFrame = () => {
    if (++cnt <= count) return;
    t.onEnterFrame = null;
    then();
  };
}

export const SPACE_KEY = 50; // the picture of the Space key, which goes on from a screen or a message

// Waits for Space, plays its little animation, and tells the clip it is in. That clip may use a press for something else (takes_space).
export const wait_for_space = {
  1: (t) => {
    t.stop();

    t.onKeyDown = (code) => {
      if (code !== SPACE || t._parent.takes_space?.()) return;
      t.onKeyDown = null;
      t.gotoAndPlay(2);
    };
  },
  13: (t) => {
    t.stop();
    t._parent.after_space();
  },
};
