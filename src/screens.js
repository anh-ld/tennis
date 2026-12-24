// The screens around the match: title, skill setup, player select, bracket and ending.
// Ported from the original frame scripts; the numbers are its sprite and frame IDs (400 and up are new).
import { after, matchScripts, stop } from './match.js';
import { recolour } from './player.js';
import { COURTS, draw_form, EVENTS, FORMS, ROSTER } from './players.js';

const SPACE = 32;
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const ROUNDS = ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'];
const PICKABLE = [COURTS.hard, COURTS.clay, COURTS.grass];
const TAB_STEP = 72; // from one season tab to the next, as placed in game.json
const SKILL_NAMES = ['Forehand', 'Backhand', 'Serve', 'Speed', 'Net', 'Control', 'Spin', 'Stamina'];
// The bracket's form lines: white when nothing changed, else coloured for up or down.
const FORM_COLOURS = { [FORMS.fire.name]: '#8cff3c', [FORMS.good.name]: '#8cff3c', [FORMS.off.name]: '#ff7a6b' };
const SETTLE = 10; // steps before a menu takes a click, so a double-click does not pick on the next screen too
const REST = 4; // steps the mouse rests on a player before their skills show
const court_name = (court) => `Court: ${court.name}`;
const music = (t, cue) => t._parent.mcBGM.gotoAndStop(cue);
const next_after = (count) => (t) => after(t, count, () => t.nextFrame());

// Main timeline. Every return to the title resets the names, court and roster.
const main = {
  2: (t, { random }) => {
    t.stop();
    t.pname = ['YOU', 'COM'];
    t.court = COURTS.hard;
    t.modern = true;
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
    t.start_event = (pn) => {
      t.tdat_shuffle(pn);
      t.court = COURTS[EVENTS[t.season.event].court];
      t.kaisen = 0;
      t.gotoAndStop('tournament');
    };
    // The event is over, won or lost.
    t.next_event = () => {
      if (++t.season.event < EVENTS.length) t.start_event(0);
      else t.gotoAndStop(t.season.titles.length ? 'ending' : 'title');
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
      if (++t.kaisen < 4) t.gotoAndStop('tournament');
      else if (t.season) {
        t.season.titles.push(t.season.event);
        t.next_event();
      } else t.gotoAndStop('ending');
    };
    t.stop();
  },
  34: stop,
  41: stop,
};

const title = {
  1: (t) => {
    t.stop();
    music(t, 'title');
  },
  2: (t) => {
    t.stop();
    // titles lists the events won.
    t._parent.season = t.select === 2 ? { event: 0, titles: [] } : null;
    if (t.select === 2) {
      music(t, 'title_end');
      t._parent.gotoAndStop('tournament_init');
    } else {
      // The court step comes first, and the title music plays on until a court is chosen.
      t._parent.after_court = t.select === 0 ? 'edit' : 'tournament_init';
      t._parent.gotoAndStop('court');
    }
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

const court_select = {
  1: (t) => {
    const main = t._parent;
    t.stop();
    PICKABLE.forEach((court, i) => {
      t[`court${i}`] = court.name;
      t[`note${i}`] = court.note;
      const { mcGround, mcNet } = t[`mcPic${i}`];
      const { ground } = court;
      if (ground) mcGround.colour = mcNet.colour = recolour((color) => ground[color] ?? color);
    });
    let age = 0;
    t.onEnterFrame = () => { age++; };
    t.on_court = (court) => {
      if (age < SETTLE) return;
      main.court = court;
      music(t, 'title_end');
      main.gotoAndStop(main.after_court);
    };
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
    const bars = [0, 1].map((i) => EIGHT.map((j) => t[`mcNum${i}${j}`]));
    t.edit_ok = true;
    t.court_txt = court_name(main.court);
    for (const row of bars) {
      for (const bar of row) bar.num = Math.floor((random() * 10 + random() * 10 + random() * 10) / 3);
    }
    t.after_space = () => {
      main.pname = ['YOU', 'COM'];
      main.players = bars.map((row, i) => ({ name: main.pname[i], skills: row.map((bar) => bar.num + 1) }));
      music(t, 'start_end');
      main.gotoAndStop('play');
    };
    music(t, 'start');
  },
};

const player_select = {
  1: (t, movie) => {
    const main = t._parent;
    const bars = [...SKILL_NAMES, 'Stability'].map((_, i) => t[`mcBar${i}`]);
    const { mcTabs } = t;
    // A season has tabs to look at each surface; they change nothing but what is shown.
    let surface = main.court.surface;
    let shown = null;
    const show = () => {
      mcTabs.mcMark._x = surface * TAB_STEP;
      if (shown === null) return;
      const { sets, stability, ratings, trait } = main.tdat[shown];
      [...sets[surface], stability].forEach((value, i) => {
        bars[i].num = value - 1;
        bars[i].update();
        bars[i]._visible = true;
      });
      t.rating_txt = PICKABLE.map((court) => `${court.name} ${ratings[court.surface]}`).join('  ');
      t.trait_txt = trait.text;
    };
    let age = 0;
    let rested = 0;
    let over = null;
    t.on_over = (pn) => {
      over = pn;
      rested = 0;
    };
    // Only a player the mouse rests on shows, so that those crossed on the way to the tabs do not.
    t.onEnterFrame = () => {
      age++;
      if (++rested !== REST || movie.hovered?._id !== 283 + over) return;
      shown = over;
      show();
    };
    t.on_tab = (tab) => {
      surface = tab;
      show();
    };
    t.on_click = (pn) => {
      if (age < SETTLE) return;
      music(t, 'select_end');
      if (main.season) main.start_event(pn);
      else {
        main.tdat_shuffle(pn);
        main.gotoAndStop('tournament');
      }
    };
    t.stop();
    for (const bar of bars) {
      bar.num = 0;
      bar._visible = false;
    }
    main.tdat.forEach((player, i) => { t[`pname${i}`] = player.name; });
    mcTabs._visible = !!main.season;
    t.court_txt = main.season ? '' : court_name(main.court);
    show();
    music(t, 'select');
  },
};

const bracket = {
  1: (t, { random }) => {
    const main = t._parent;
    const { kaisen, tdat, court, season } = main;
    t.stop();
    tdat.forEach((player, i) => { t[`tname${i}`] = player.name; });
    t.match_txt = ROUNDS[kaisen];

    t.event_txt = season
      ? `${EVENTS[season.event].name} - ${court.name.toUpperCase()}  ${season.event + 1}/${EVENTS.length}     TITLES ${season.titles.length}`
      : '';

    // The opponent is the strongest, with some luck, of those who could have reached this round.
    const first = 2 ** kaisen;
    let oppo = 1;
    let max = -1;
    for (let n = first; n < first * 2; n++) {
      const v = tdat[n].sets[court.surface].reduce((sum, skill) => sum + skill) + random() * 20;
      if (v > max) {
        max = v;
        oppo = n;
      }
    }
    make_line(t.mcLine, 0, kaisen);
    make_line(t.mcLine, oppo, kaisen);
    t.vs_txt = `${tdat[0].name} vs ${tdat[oppo].name}`;
    // Both draw their form now, for this match only. The match gets copies.
    const players = [tdat[0], tdat[oppo]].map((player, i) => {
      const { form, skills } = draw_form(player, court, random);
      const line = t[`mcForm${i}`];
      // Skills that moved by the same amount share it, so the line stays short: "Serve, Spin +3  Net +2".
      const changes = [3, 2, 1, -1, -2, -3].flatMap((by) => {
        const names = SKILL_NAMES.filter((_, j) => skills[j] - player.sets[court.surface][j] === by);
        return names.length ? [`${names.join(', ')} ${by > 0 ? '+' : ''}${by}`] : [];
      });
      line.line_txt = `${player.name}  ${form}${changes.length ? `: ${changes.join('  ')}` : ''}`;
      const colour = FORM_COLOURS[form];
      if (colour) line.colour = recolour(() => colour);
      return { ...player, skills };
    });
    t.after_space = () => {
      music(t, 'start_end');
      main.players = players;
      main.pname = main.players.map((player) => player.name);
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
  1: (t) => {
    const { season } = t._parent;
    if (season) {
      const won = season.titles.length;
      t.end_txt = won === EVENTS.length ? 'GRAND SLAM! All four titles' : `You won ${won} of ${EVENTS.length} titles`;
    }
    next_after(30)(t);
  },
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
  // The credits: five pairs of lines scroll up the middle. A season lists its events instead of the rounds.
  8: (t) => {
    const { result_txt, season } = t._parent;
    const { mcMes } = t;
    const results = season
      ? EVENTS.map(({ name }, i) => [name, season.titles.includes(i) ? 'WON' : 'LOST'])
      : ROUNDS.map((round, i) => [round, result_txt[i]]);
    const credits = [...results, ['Thank you', 'for playing!']];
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
  420: court_select,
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
  400: choose(2),
  281: { release: (t) => t.end_match_quit() },
  // Buttons 425 to 427 are the court cards, and 433 to 435 the season's tabs.
  ...Object.fromEntries(PICKABLE.flatMap((court, i) => [
    [425 + i, { release: (t) => t.on_court(court) }],
    [433 + i, { release: (t) => t._parent.on_tab(i) }],
  ])),
  // Buttons 283 to 298 are the 16 players.
  ...Object.fromEntries(ROSTER.map((_, pn) => [283 + pn, { rollOver: (t) => t.on_over(pn), release: (t) => t.on_click(pn) }])),
};
