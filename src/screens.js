// The screens around the match: title, skill setup, player select, bracket and ending.
// Ported from the original frame scripts; the numbers are its sprite and frame IDs.
import { after, matchScripts, stop } from './match.js';

const SPACE = 32;
// Each player is six skill digits (forehand, backhand, serve, footwork, net play, technique) and a name.
const ROSTER = [
  '787765SELES', '989520VENUS', '567420DOKICI', '687789CHRIS', '346430ANNA', '768524CLIJSTER', '979746GRAF', '887657SABATINI',
  '465999SANCHEZ', '364735DATEKIMI', '878620DAVENPO', '677999NAVRATIL', '786879HINGIS', '467338PIERCE', '567350SHARAPO', '466698NOVOTNA',
];
const skills = (data) => [...data.slice(0, 6)].map(Number);
const name = (data) => data.slice(6);
const music = (t, cue) => t._parent.mcBGM.gotoAndStop(cue);
const next_after = (count) => (t) => after(t, count, () => t.nextFrame());

// Main timeline. Every return to the title resets the skills, names and roster.
const main = {
  2: (t, { random }) => {
    t.stop();
    t.pname = ['YOU', 'COM'];
    t.player_data = [[5, 3, 6, 4, 0, 0], [4, 5, 4, 5, 5, 0]];
    t.tdat = [...ROSTER];
    // Puts the chosen player first, then shuffles the rest.
    t.tdat_shuffle = (pn) => {
      const { tdat } = t;
      [tdat[0], tdat[pn]] = [tdat[pn], tdat[0]];
      for (let i = 1; i < 16; i++) {
        const r = 1 + Math.floor(random() * 15);
        [tdat[i], tdat[r]] = [tdat[r], tdat[i]];
      }
    };
  },
  7: (t) => {
    t.stop();
    t.match_mode = 0;
  },
  12: stop,
  20: (t) => {
    t.stop();
    t.kaisen = 0; // tournament round
    t.match_mode = 1;
    t.result_txt = [];
  },
  24: (t) => {
    t.after_match = () => {
      t.kaisen++;
      t.gotoAndStop(t.kaisen > 3 ? 'ending' : 'tournament');
    };
    t.stop();
  },
  34: stop,
};

const title = {
  1: (t) => {
    t.stop();
    music(t, 'title');
  },
  2: (t) => {
    t.stop();
    music(t, 'title_end');
    t._parent.gotoAndStop(t.select === 0 ? 'edit' : 'tournament_init');
  },
};

// A skill bar. It can only be changed on the Exhibition setup screen.
const skill_bar = {
  1: (t) => {
    t.update = () => {
      t.mcBar._xscale = (t.num + 1) * 10;
      t.num_txt = t.num + 1;
    };
    t.stop();
    t.update();
    if (t._parent.edit_ok) {
      t.onPress = () => {
        t.num = Math.min(9, Math.max(0, Math.floor(t._xmouse / 20)));
        t.update();
      };
    }
  },
};

// The "Space bar" prompt: press it, let it animate, then tell the screen.
const space_prompt = {
  1: (t) => {
    t.stop();
    t.onKeyDown = (code) => {
      if (code !== SPACE) return;
      t.onKeyDown = null;
      t.gotoAndPlay(2);
    };
  },
  13: (t) => {
    t.stop();
    t._parent.after_space();
  },
};

const exhibition_setup = {
  1: (t, { random }) => {
    const main = t._parent;
    const bars = [0, 1].map((i) => [0, 1, 2, 3].map((j) => t[`mcNum${i}${j}`]));
    t.edit_ok = true;
    for (const row of bars) {
      for (const bar of row) bar.num = Math.floor((random() * 10 + random() * 10 + random() * 10) / 3);
    }
    t.after_space = () => {
      main.pname = ['YOU', 'COM'];
      bars.forEach((row, i) => row.forEach((bar, j) => { main.player_data[i][j] = bar.num; }));
      music(t, 'start_end');
      main.gotoAndStop('play');
    };
    music(t, 'start');
  },
};

const player_select = {
  1: (t) => {
    const main = t._parent;
    const bars = [t.mcBar0, t.mcBar1, t.mcBar2, t.mcBar3];
    t.on_over = (pn) => bars.forEach((bar, i) => {
      bar.num = skills(main.tdat[pn])[i];
      bar.update();
      bar._visible = true;
    });
    t.on_click = (pn) => {
      music(t, 'select_end');
      main.tdat_shuffle(pn);
      main.gotoAndStop('tournament');
    };
    t.stop();
    for (const bar of bars) {
      bar.num = 0;
      bar._visible = false;
    }
    main.tdat.forEach((data, i) => { t[`pname${i}`] = name(data); });
    music(t, 'select');
  },
};

const bracket = {
  1: (t, { random }) => {
    const main = t._parent;
    const { kaisen, tdat } = main;
    t.stop();
    tdat.forEach((data, i) => { t[`tname${i}`] = name(data); });
    t.match_txt = ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'][kaisen];

    // The opponent is the strongest, with some luck, of those who could have reached this round.
    const first = 2 ** kaisen;
    let oppo = 1;
    let max = -1;
    for (let n = first; n < first * 2; n++) {
      const v = skills(tdat[n]).reduce((sum, skill, j) => (j === 4 ? sum : sum + skill), 0) + random() * 20;
      if (v > max) {
        max = v;
        oppo = n;
      }
    }
    make_line(t.mcLine, 0, kaisen);
    make_line(t.mcLine, oppo, kaisen);
    t.vs_txt = `${name(tdat[0])} vs ${name(tdat[oppo])}`;
    t.after_space = () => {
      music(t, 'start_end');
      main.pname = [name(tdat[0]), name(tdat[oppo])];
      main.player_data = [skills(tdat[0]), skills(tdat[oppo])];
      main.gotoAndStop('play');
    };
    music(t, 'start');
  },
};

// Draws a player's path through the bracket, up to the current round.
function make_line(mcLine, pn, kaisen) {
  const side = pn >= 8 ? -1 : 1;
  let x = pn >= 8 ? 440 : 160;
  let y = 150 + (pn % 8) * 40;
  mcLine.lineStyle(6, 0xff9900);
  mcLine.moveTo(x, y);
  x += 40 * side;
  mcLine.lineTo(x, y);
  for (let round = 1; round <= kaisen; round++) {
    const upper = Math.floor(pn / 2 ** (round - 1)) % 2 === 0;
    y += (upper ? 20 : -20) * 2 ** (round - 1);
    mcLine.lineTo(x, y);
    x += (round === 3 ? 10 : 40) * side;
    mcLine.lineTo(x, y);
  }
}

// The orange bracket lines blink.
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

const ending = {
  1: next_after(30),
  2: (t) => {
    t.stop();
    t.mcCongra._alpha = 100;
    t.onEnterFrame = () => {
      t.mcCongra._alpha -= 1;
      if (t.mcCongra._alpha > 0) return;
      t.onEnterFrame = null;
      t.nextFrame();
    };
  },
  3: next_after(200),
  4: (t) => {
    t.stop();
    t.mcCongra._alpha = 0;
    t.onEnterFrame = () => {
      t.mcCongra._alpha += 2;
      if (t.mcCongra._alpha < 100) return;
      t.onEnterFrame = null;
      t.gotoAndPlay(5);
    };
  },
  6: next_after(30),
  7: next_after(30),
  // The credits: five pairs of lines scroll up the middle.
  8: (t) => {
    const { result_txt } = t._parent;
    const { mcMes } = t;
    const credits = [
      ['1st MATCH', result_txt[0]],
      ['2nd MATCH', result_txt[1]],
      ['SEMI FINAL', result_txt[2]],
      ['FINAL MATCH', result_txt[3]],
      ['Thank you', 'for playing!'],
    ];
    let lap = 0;
    let moving = false;
    t.stop();
    [mcMes.mes0, mcMes.mes1] = credits[0];
    t.onEnterFrame = () => {
      if (!moving) {
        [mcMes.mes0, mcMes.mes1] = credits[lap];
        mcMes._y = 380;
        moving = true;
        return;
      }
      mcMes._y--;
      if (lap === credits.length - 1 && mcMes._y < 260) {
        t.onEnterFrame = null;
        t.nextFrame();
      } else if (mcMes._y < 140) {
        moving = false;
        lap++;
      }
    };
  },
  9: (t, movie) => {
    t.after_space = () => {
      movie.onSound(345, { loops: 1, stop: true }); // the ending music
      t._parent.gotoAndStop('title');
    };
    t.stop();
  },
};

const music_box = Object.fromEntries([1, 2, 7, 14, 19, 27, 32].map((frame) => [frame, stop]));

export const ROOT = 352;

export const scripts = {
  ...matchScripts,
  352: main,
  15: music_box,
  31: title,
  37: skill_bar,
  50: space_prompt,
  51: exhibition_setup,
  54: blinking,
  316: player_select,
  337: bracket,
  351: ending,
};

const choose = (select) => ({
  release: (t) => {
    t.select = select;
    t.nextFrame();
  },
});

export const buttons = {
  23: choose(0),
  24: choose(1),
  281: { release: (t) => t.end_match_quit() },
  // Buttons 283 to 298 are the 16 players.
  ...Object.fromEntries(ROSTER.map((_, pn) => [283 + pn, { rollOver: (t) => t.on_over(pn), release: (t) => t.on_click(pn) }])),
};
