// The screens around the match: title, skill setup, player select, bracket and ending.
// Ported from the original frame scripts; the numbers are its sprite and frame IDs (400 and up are new).
import { challenge_of, dressed, front_page, OUTFITS, record_match, record_title, rivalry } from './career.js';
import { createDemo } from './demo.js';
import { after, matchScripts, stop } from './match.js';
import { bracket_page, ending_page, names_page, news_page, OUTFIT_STEP, title_page, trophies_page, versus_page } from './pages.js';
import { recolour } from './player.js';
import { COURTS, draw_form, EVENTS, HOME, kit_colours, ROSTER, VISITOR } from './players.js';
import { OPPONENTS } from './settings.js';

const SPACE = 32;
const HIT = 3, BOUNCE = 4; // sounds
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const ROUNDS = ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'];
const PICKABLE = [COURTS.hard, COURTS.clay, COURTS.grass];
const TAB_STEP = 74; // from one court on the ratings board to the next, as placed in game.json
const MARK_X = 17; // the ball that marks the chosen court
const LEVEL_STEP = 66; // from one strength of the computer to the next on the settings
const FACING = 175; // the size of the players on the VS card and in the newspaper, in percent
const FIGURE = 135; // the size of the player drawn on the player select, in percent
// The scoreboard's letters are yellow. What went down is orange, and what is not chosen is unlit.
const DOWN = recolour(() => '#ff6600'), UNLIT = recolour(() => '#5a5a00');
const SETTLE = 10; // steps before a menu takes a click, so a double-click does not pick on the next screen too
const REST = 4; // steps the mouse rests on a player before their skills show
const court_name = (court) => `${court.name.toUpperCase()} COURT`;
const music = (t, cue) => t._parent.mcBGM.gotoAndStop(cue);
const next_after = (count) => (t) => after(t, count, () => t.nextFrame());

// Main timeline. Every return to the title resets the names, court and roster.
const main = {
  2: (t, movie) => {
    const { random, career } = movie;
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
    // The front page comes after every match, and then the game goes on as `then` says.
    t.show_news = (match, then) => {
      const { season } = t;
      let news = [];
      if (t.match_mode === 1) {
        news = record_match(career, { ...match, opponent: match.names[1], their_form: t.forms[1] }, movie.date());
        if (match.won && t.kaisen === ROUNDS.length - 1) {
          const event = season ? season.event : null;
          news.push(...record_title(career, event, season?.titles.length === EVENTS.length - 1));
        }
        movie.onCareer();
      }
      const place = season ? EVENTS[season.event].name : court_name(t.court);
      t.paper = { ...front_page(match), news, place, date: movie.date(), court: t.court, winner: t.players[match.won ? 0 : 1], side: match.won ? 0 : 1 };
      t.go_on = then;
      t.gotoAndStop('news');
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
  42: stop,
  43: stop,
  44: stop,
  45: stop,
};

const title = {
  1: (t, movie) => {
    t.stop();
    music(t, 'title');
    const buttons = [...t._children.values()].filter((child) => child._id in movie.game.buttons);
    const page = title_page(() => buttons.indexOf(movie.hovered));
    t.mcDemo.paint = page.paint;
    if (!movie.settings.effects) return;
    // A live match takes the place of the still scenery.
    const demo = createDemo(movie, scripts);
    for (const depth of [16, 17]) t._children.get(depth)._visible = false;
    t.mcDemo.paint = (...canvas) => {
      demo.paint(...canvas);
      page.paint(...canvas);
    };
    t.onEnterFrame = () => {
      demo.step();
      page.step();
    };
  },
  2: (t) => {
    t.stop();
    if (t.select === 3) {
      t._parent.gotoAndStop('settings'); // the title music plays on, to set its volume by
      return;
    }
    if (t.select === 4) {
      t._parent.gotoAndStop('trophies');
      return;
    }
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

const settings_screen = {
  1: (t, movie) => {
    const { settings } = movie;
    t.stop();
    // Changes a setting, then plays what lets you hear it.
    const change = (key, value, sound) => {
      settings[key] = value;
      show();
      movie.onSettings();
      if (sound) movie.onSound(sound, { loops: 1, stop: false });
    };
    const bars = { music: t.mcMusic, sound: t.mcSound };
    const switches = { effects: t.mcEffects, serve_board: t.mcServe, smooth: t.mcSmooth };
    const show = () => {
      for (const [key, bar] of Object.entries(bars)) {
        bar.num_txt = settings[key];
        bar.mcBar._xscale = settings[key] * 10;
      }
      for (const [key, { mcOn, mcOff }] of Object.entries(switches)) {
        mcOn.colour = settings[key] ? null : UNLIT;
        mcOff.colour = settings[key] ? UNLIT : null;
      }
      OPPONENTS.forEach((level, i) => { t.mcOpponent[`mcLevel${i}`].colour = level === settings.opponent ? null : UNLIT; });
    };
    for (const [key, bar] of Object.entries(bars)) {
      bar.onPress = () => change(key, Math.min(10, Math.max(0, Math.round(bar._xmouse / 20))), key === 'sound' && HIT);
    }
    for (const [key, clip] of Object.entries(switches)) clip.onPress = () => change(key, !settings[key], BOUNCE);
    t.mcOpponent.onPress = () => change('opponent', OPPONENTS[Math.min(OPPONENTS.length - 1, Math.max(0, Math.floor((t.mcOpponent._xmouse - 6) / LEVEL_STEP)))], BOUNCE);
    t.after_space = () => t._parent.gotoAndStop('title');
    show();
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
      // The bars stretch the small real differences between the courts, so that they can be seen, to whole lights.
      const [speed, height] = [court.speed, court.height].map(([n, d]) => n / d);
      t[`mcSpeed${i}`].mcBar._xscale = Math.round((speed - 0.3) * 20) * 10;
      t[`mcBounce${i}`].mcBar._xscale = Math.round((height - 0.42) * 25) * 10;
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
    t.mcFigure0.colour = recolour(kit_colours(HOME));
    t.mcFigure1.colour = recolour(kit_colours(VISITOR));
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
    const bars = [...EIGHT, 8].map((i) => t[`mcBar${i}`]); // the last is stability
    const { mcBoard, mcFigure, mcTabs } = t;
    // In a season the ratings board also switches the surface; that changes nothing but what is shown.
    let surface = main.court.surface;
    let shown = null;
    const show = () => {
      mcBoard.mcMark._x = MARK_X + surface * TAB_STEP;
      PICKABLE.forEach((court) => { mcBoard[`mcRating${court.surface}`].colour = court.surface === surface ? null : UNLIT; });
      if (shown === null) return;
      const { sets, stability, ratings, trait } = main.tdat[shown];
      [...sets[surface], stability].forEach((value, i) => {
        bars[i].num = value - 1;
        bars[i].update();
        bars[i]._visible = true;
      });
      ratings.forEach((rating, i) => { mcBoard[`mcRating${i}`].txt = rating; });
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
      const player = main.tdat[shown];
      mcFigure.colour = recolour(kit_colours(player));
      mcFigure._xscale = player.left ? -FIGURE : FIGURE;
      mcFigure._visible = true;
      mcFigure.gotoAndPlay(1);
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
    t.mcPage.paint = names_page(main.tdat.map(({ name }) => name), () => {
      const under = movie.hovered?._id - 283;
      return under >= 0 && under < 16 ? under : shown;
    });
    mcTabs._visible = !!main.season;
    mcFigure._visible = false;
    show();
    music(t, 'select');
  },
};

const bracket = {
  1: (t, { random, career }) => {
    const main = t._parent;
    const { kaisen, tdat, court, season } = main;
    t.stop();
    t.match_txt = ROUNDS[kaisen];

    t.event_txt = season
      ? `${EVENTS[season.event].name} - ${court.name.toUpperCase()}  ${season.event + 1}/${EVENTS.length}     TITLES ${season.titles.length}`
      : court_name(court);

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
    t.mcPage.paint = bracket_page(tdat.map(({ name }) => name), oppo);
    // Both draw their form now, for this match only. The match gets copies.
    main.forms = [];
    const players = [tdat[0], tdat[oppo]].map((player, i) => {
      const { form, skills } = draw_form(player, court, random);
      main.forms[i] = form;
      const { mcBoard } = t;
      const changes = skills.map((value, j) => value - player.sets[court.surface][j]);
      mcBoard[`name${i}`] = player.name;
      mcBoard[`mcForm${i}`].txt = form.toUpperCase();
      if (changes.some((change) => change < 0)) mcBoard[`mcForm${i}`].colour = DOWN;
      changes.forEach((change, j) => {
        const cell = mcBoard[`mcCell${i}${j}`];
        cell.txt = change > 0 ? `+${change}` : change || '';
        if (change < 0) cell.colour = DOWN;
      });
      return { ...(i ? player : dressed(player, career)), skills };
    });
    t.after_space = () => {
      main.players = players;
      main.pname = main.players.map((player) => player.name);
      main.gotoAndStop('versus');
    };
    music(t, 'start');
  },
};

// Dresses a figure as the player. They face you, as the far player does in a match.
function pose(figure, player, label) {
  const [width, height] = player.look?.build ?? [1, 1];
  figure.gotoAndStop(label);
  figure._xscale = FACING * width * (player.left ? -1 : 1);
  figure._yscale = FACING * height;
}

const versus = {
  1: (t, movie) => {
    const main = t._parent;
    const { court, season, players, kaisen, forms } = main;
    const { career } = movie;
    const day = movie.date();
    t.stop();
    players.forEach((player, i) => {
      const figure = t[`mcFigure${i}`];
      figure.colour = recolour(kit_colours(player));
      pose(figure, player, 'win');
    });
    t.mcPage.paint = versus_page({
      round: ROUNDS[kaisen], place: season ? EVENTS[season.event].name : court_name(court), court, players, forms,
      past: rivalry(career, players[1].name), challenge: challenge_of(day).text, done: career.last_challenge === day,
    });
    t.after_space = () => {
      music(t, 'start_end');
      main.gotoAndStop('play');
    };
  },
};

const news = {
  1: (t) => {
    const main = t._parent;
    const { winner, side } = main.paper;
    t.stop();
    t.mcFigure.colour = recolour(kit_colours(winner.outfit ? winner : [HOME, VISITOR][side]));
    pose(t.mcFigure, winner, 'win');
    t.mcPage.paint = news_page(main.paper);
    t.after_space = () => main.go_on();
  },
};

const trophies = {
  1: (t, movie) => {
    const { career, onCareer } = movie;
    const day = movie.date();
    t.stop();
    const under = () => (movie.hovered === t.mcOutfits ? Math.min(OUTFITS.length - 1, Math.max(0, Math.floor(t.mcOutfits._xmouse / OUTFIT_STEP))) : -1);
    t.mcPage.paint = (...canvas) => trophies_page({ career, challenge: challenge_of(day).text, done: career.last_challenge === day, over: under() })(...canvas);
    t.mcOutfits.onPress = () => {
      const { id, open } = OUTFITS[under()];
      if (!open(career)) return;
      career.outfit = id;
      onCareer();
      movie.onSound(BOUNCE, { loops: 1, stop: false });
    };
    t.after_space = () => t._parent.gotoAndStop('title');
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
    t.end_txt = 'You win the championship';
    if (season) {
      const won = season.titles.length;
      t.end_txt = won === EVENTS.length ? 'GRAND SLAM! All four titles' : `You won ${won} of ${EVENTS.length} titles`;
    }
    next_after(30)(t);
  },
  2: (t, { settings }) => {
    const [champion] = t._parent.players;
    let time = 0;
    t.stop();
    t.mcCongra._alpha = 100;
    t.rows = [];
    t.mcMes._visible = false; // it only holds the pair of lines
    t.mcFigure.colour = recolour(kit_colours(champion.outfit ? champion : HOME));
    pose(t.mcFigure, champion, 'win');
    t.mcPage.onEnterFrame = () => { time++; };
    t.mcPage.paint = (...canvas) => ending_page({ name: champion.name, title: t.end_txt, rows: t.rows, time, effects: settings.effects })(...canvas);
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
  // The credits: five results appear on the podium one by one. A season lists its events instead of the rounds.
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
        t.rows = credits.slice(0, lap + 1);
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
  570: settings_screen,
  601: versus,
  602: news,
  603: trophies,
  499: { 9: stop }, // the player on the player select holds the end of the swing
};

const choose = (select) => ({
  release: (t) => {
    t.select = select;
    t.nextFrame();
  },
});

// One step back while you choose. From a tournament it leaves to the title, as the match's own back button does.
function go_back(t) {
  const main = t._parent;
  const choosing = t._id === 51 || (t._id === 316 && !main.season);
  if (choosing) music(t, 'title'); // the court step has no music of its own
  main.gotoAndStop(choosing ? 'court' : 'title');
}

export const buttons = {
  23: choose(0),
  24: choose(1),
  400: choose(2),
  576: choose(3),
  599: choose(4),
  281: { release: (t) => t.end_match_quit() },
  620: { release: go_back },
  // Buttons 425 to 427 are the court cards, and 433 to 435 the season's tabs.
  ...Object.fromEntries(PICKABLE.flatMap((court, i) => [
    [425 + i, { release: (t) => t.on_court(court) }],
    [433 + i, { release: (t) => t._parent.on_tab(i) }],
  ])),
  // Buttons 283 to 298 are the 16 players.
  ...Object.fromEntries(ROSTER.map((_, pn) => [283 + pn, { rollOver: (t) => t.on_over(pn), release: (t) => t.on_click(pn) }])),
};
