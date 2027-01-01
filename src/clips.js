// Clip scripts shared by match and screens.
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

export const SPACE_KEY = 50; // Space key picture on screens and messages

// Waits for Space, animates, tells the parent clip, which may take the press (takes_space).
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
