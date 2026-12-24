// The screens around the match: title, skill setup, player select, bracket and ending.
// Ported from the original frame scripts; the numbers are its sprite and frame IDs (400 and up are new).
import { challenge_of, dressed, front_page, OUTFITS, record_match, record_title, rivalry } from './career.js';
import { createDemo } from './demo.js';
import { path_of, play_round, REVENGE, still_in } from './draw.js';
import { after, matchScripts, stop } from './match.js';
import { bracket_page, ending_page, names_page, news_page, OUTFIT_STEP, resume_page, title_page, trophies_page, versus_page } from './pages.js';
import { paint_backdrop } from './backdrop.js';
import { paint_hero } from './hero.js';
import { ENTER, recolour } from './player.js';
import { COURTS, draw_form, EVENTS, HOME, ROSTER, tip_against, VISITOR } from './players.js';
import { level_of, next_level } from './brain.js';
import { OPPONENTS } from './settings.js';
import { draw_weather, forecast, weather_text } from './weather.js';

const SPACE = 32;
const HIT = 3, BOUNCE = 4; // sounds
const EIGHT = [0, 1, 2, 3, 4, 5, 6, 7];
const ROUNDS = ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'];
const PICKABLE = [COURTS.hard, COURTS.clay, COURTS.grass];
const TAB_STEP = 74; // from one court on the ratings board to the next, as placed in game.json
const MARK_X = 17; // the ball that marks the chosen court
const LEVEL_STEP = 64; // from one strength of the computer to the next on the settings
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
    t.weather = null;
    t.quick = false;
    t.tdat = [...ROSTER];
    t.rounds = []; // the results of this event, as in src/draw.js
    // Plays the next round of the others. In a season your rival does better, to meet you again.
    t.next_round = (yours) => play_round(t.rounds, (place) => {
      const { name, sets } = t.tdat[place];
      return sets[t.court.surface].reduce((sum, skill) => sum + skill) + (name === t.season?.rival ? REVENGE : 0);
    }, random, yours);
    t.continue_season = () => {
      const { event, titles, rival, kaisen, draw, rounds } = structuredClone(career.season);
      Object.assign(t, { season: { event, titles, rival }, kaisen, rounds, match_mode: 1, result_txt: [], court: COURTS[EVENTS[event].court] });
      t.tdat = draw.map((name) => ROSTER.find((player) => player.name === name));
      t.gotoAndStop('tournament');
    };
    // Two players of the roster on any court, in seconds.
    t.quick_match = () => {
      const pick = (list) => list[Math.floor(random() * list.length)];
      const you = pick(ROSTER), them = pick(ROSTER.filter((player) => player !== you));
      Object.assign(t, { quick: true, season: null, match_mode: 0, court: pick(PICKABLE), weather: draw_weather(random) });
      const drawn = [you, them].map((player) => draw_form(player, t.court, random));
      t.forms = drawn.map(({ form }) => form);
      t.players = [dressed(you, career), them].map((player, i) => ({ ...player, skills: drawn[i].skills }));
      t.pname = t.players.map(({ name }) => name);
      t.gotoAndStop('versus');
    };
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
      let news = [], others = [], quote = null;
      if (t.match_mode === 1) {
        const [, them] = match.names, name = (place) => t.tdat[place].name;
        const results = t.next_round({ won: match.won, low: Math.min(...match.score) });
        others = results.slice(1).map(({ win, lose, low }) => `${name(win)} beat ${name(lose)} 3 - ${low}`);
        if (!match.won) {
          while (t.rounds.length < ROUNDS.length) t.next_round();
          const champion = name(t.rounds.at(-1)[0].win);
          quote = `${champion} went on to win the title.`;
        }
        if (season) {
          if (match.won) quote = season.rival === them ? `${them} has now seen enough of ${match.names[0]}.` : `${them}: "We will meet again."`;
          season.rival = them;
        }
        news = record_match(career, { ...match, opponent: match.names[1], their_form: t.forms[1] }, movie.date());
        if (match.won && t.kaisen === ROUNDS.length - 1) {
          const event = season ? season.event : null;
          news.push(...record_title(career, event, season?.titles.length === EVENTS.length - 1));
        }
        movie.onCareer();
      } else {
        // The same two again, in new weather.
        then = () => {
          t.weather = draw_weather(random);
          movie.onMood('');
          t.gotoAndStop('play');
        };
      }
      const place = season ? EVENTS[season.event].name : court_name(t.court);
      const { settings } = movie;
      const auto = settings.opponent === 'auto';
      if (auto) {
        settings.level = next_level(settings.level, match.score);
        movie.onSettings();
      }
      t.paper = { ...front_page(match), news, others, quote, again: t.match_mode !== 1, level: auto && settings.level, weather: forecast(t.weather), place, date: movie.date(), court: t.court, winner: t.players[match.won ? 0 : 1], side: match.won ? 0 : 1 };
      t.go_on = then;
      t.gotoAndStop('news');
    };
    // The event is over, won or lost.
    t.next_event = () => {
      if (++t.season.event < EVENTS.length) {
        t.start_event(0);
        return;
      }
      career.season = null;
      movie.onCareer();
      t.gotoAndStop(t.season.titles.length ? 'ending' : 'title');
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
  46: stop,
};

// titles lists the events won, and rival is who you met last.
function new_season(main, t) {
  main.season = { event: 0, titles: [], rival: null };
  music(t, 'title_end');
  main.gotoAndStop('tournament_init');
}

// A season was left before its end.
const resume = {
  1: (t, movie) => {
    const main = t._parent;
    const { season } = movie.career;
    t.stop();
    let time = 0;
    t.mcPage.onEnterFrame = () => { time++; };
    const player = dressed(ROSTER.find(({ name }) => name === season.draw[0]), movie.career);
    t.mcPage.paint = resume_page({
      season, player, round: ROUNDS[season.kaisen], court: COURTS[EVENTS[season.event].court], time: () => time,
      over: () => [t.mcGo, t.mcNew].indexOf(movie.hovered),
    });
    t.after_space = () => {
      music(t, 'title_end');
      main.continue_season();
    };
    t.mcGo.onPress = t.after_space;
    t.mcNew.onPress = () => new_season(main, t);
  },
};

const title = {
  1: (t, movie) => {
    t.stop();
    movie.onMood('');
    movie.onSay('');
    music(t, 'title');
    const buttons = [...t._children.values()].filter((child) => child._id in movie.game.buttons);
    const page = title_page(() => buttons.indexOf(movie.hovered));
    t.mcDemo.paint = page.paint;
    if (!movie.settings.effects) return;
    // A live match takes the place of the still scenery.
    const demo = createDemo(movie, scripts);
    demo.step(); // so that the first picture has it, and not the menu on white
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
  2: (t, { career }) => {
    t.stop();
    if (t.select === 2 && career.season) {
      t._parent.gotoAndStop('resume');
      return;
    }
    if (t.select === 3) {
      t._parent.gotoAndStop('settings'); // the title music plays on, to set its volume by
      return;
    }
    if (t.select === 4) {
      t._parent.gotoAndStop('trophies');
      return;
    }
    t._parent.season = null;
    if (t.select === 5) {
      music(t, 'title_end');
      t._parent.quick_match();
    } else if (t.select === 2) new_season(t._parent, t);
    else {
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
    const switches = { umpire: t.mcUmpire, effects: t.mcEffects, serve_board: t.mcServe, smooth: t.mcSmooth };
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
      if (ground) mcGround.colour = mcNet.colour = recolour((color) => (color in ground ? ground[color] : color));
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
    let time = 0;
    t.onEnterFrame = () => { time++; };
    t.paint = (ctx, world, part = 0) => {
      ctx.setTransform(...world);
      paint_hero(ctx, 292, 140, 92, HOME, { time: time + part });
      paint_hero(ctx, 500, 140, 92, VISITOR, { time: time + part + 40 });
    };
    for (const row of bars) {
      for (const bar of row) bar.num = Math.floor((random() * 10 + random() * 10 + random() * 10) / 3);
    }
    main.weather = draw_weather(random);
    t.court_txt += ` - ${weather_text(main.weather)}`;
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
    const { mcBoard, mcTabs } = t;
    // In a season the ratings board also switches the surface; that changes nothing but what is shown.
    let surface = main.court.surface;
    let shown = null;
    t.figure = { player: null, time: 0 };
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
      t.figure.time++;
      if (++rested !== REST || movie.hovered?._id !== 283 + over) return;
      shown = over;
      show();
      Object.assign(t.figure, { player: main.tdat[shown], time: 0 });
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
    t.mcPage.paint = names_page(main.tdat.map(({ name }) => name), main.court, () => {
      const under = movie.hovered?._id - 283;
      return under >= 0 && under < 16 ? under : shown;
    }, () => t.figure, () => (movie.settings.effects ? age : Infinity));
    mcTabs._visible = !!main.season;
    show();
    music(t, 'select');
  },
};

const bracket = {
  1: (t, { random, career, settings, onCareer, onMood }) => {
    const main = t._parent;
    onMood('groove');
    const { kaisen, tdat, court, season } = main;
    t.stop();
    if (!kaisen) main.rounds = [];
    while (main.rounds.length < kaisen) main.next_round({ won: true, low: 0 });
    if (season) {
      const { event, titles, rival } = season;
      career.season = structuredClone({ event, titles, rival, kaisen, draw: tdat.map(({ name }) => name), rounds: main.rounds });
      onCareer();
    }
    t.match_txt = ROUNDS[kaisen];

    t.event_txt = season
      ? `${EVENTS[season.event].name} - ${court.name.toUpperCase()}  ${season.event + 1}/${EVENTS.length}     TITLES ${season.titles.length}`
      : court_name(court);

    const oppo = still_in(main.rounds)[1];
    make_line(t.mcLine, 0, kaisen);
    make_line(t.mcLine, oppo, kaisen);
    t.vs_txt = `${tdat[0].name} vs ${tdat[oppo].name}`;
    t.mcPage.paint = bracket_page(tdat.map(({ name }) => name), oppo, () => (settings.effects ? time : Infinity), main.rounds);
    let time = 0;
    t.mcPage.onEnterFrame = () => { time++; };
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
    main.weather = draw_weather(random);
    t.after_space = () => {
      main.players = players;
      main.pname = main.players.map((player) => player.name);
      main.gotoAndStop('versus');
    };
  },
};

// Dresses a figure as the player. They face you, as the far player does in a match.
const versus = {
  1: (t, movie) => {
    const main = t._parent;
    const { court, season, players, kaisen, forms, quick, weather } = main;
    const { career, settings } = movie;
    const where = quick ? `You are ${players[0].name} - ${court_name(court)}` : season ? EVENTS[season.event].name : court_name(court);
    const day = movie.date();
    t.stop();
    let time = 0;
    t.mcPage.onEnterFrame = () => { time++; };
    t.mcPage.paint = versus_page({
      round: quick ? 'QUICK MATCH' : ROUNDS[kaisen], place: `${where}${season?.rival === players[1].name ? ' - REMATCH' : ''} - ${weather_text(weather)}`, court, players, forms,
      past: rivalry(career, players[1].name), challenge: !quick && challenge_of(day).text, done: career.last_challenge === day, level: settings.opponent === 'auto' ? `Level ${settings.level}` : settings.opponent, tip: level_of(settings) && tip_against(players[1]), time: () => time, effects: settings.effects,
    });
    t.after_space = () => {
      movie.onMood('');
      main.gotoAndStop('play');
    };
  },
};

const news = {
  1: (t, { onMood }) => {
    onMood('groove');
    const main = t._parent;
    const { winner, side } = main.paper;
    t.stop();
    t.mcPage.paint = news_page({ ...main.paper, winner: winner.outfit ? winner : [HOME, VISITOR][side] });
    t.after_space = () => main.go_on();
  },
};

const trophies = {
  1: (t, movie) => {
    const { career, onCareer } = movie;
    const day = movie.date();
    t.stop();
    let time = 0;
    t.mcPage.onEnterFrame = () => { time++; };
    const under = () => (movie.hovered === t.mcOutfits ? Math.min(OUTFITS.length - 1, Math.max(0, Math.floor(t.mcOutfits._xmouse / OUTFIT_STEP))) : -1);
    t.mcPage.paint = (...canvas) => trophies_page({ career, challenge: challenge_of(day).text, done: career.last_challenge === day, over: under(), time: movie.settings.effects ? time : undefined })(...canvas);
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
  const [start, ...points] = path_of(pn, kaisen);
  mcLine.lineStyle(6, 0xff9900);
  mcLine.moveTo(...start);
  for (const point of points) mcLine.lineTo(...point);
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
    t.mcPage.onEnterFrame = () => { time++; };
    t.mcPage.paint = (...canvas) => ending_page({ champion: champion.outfit ? champion : HOME, name: champion.name, title: t.end_txt, rows: t.rows, time, effects: settings.effects, court: t._parent.court })(...canvas);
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

// The board of a screen comes up from below. Keys and clicks work from the start.
const rising = (script) => ({
  ...script,
  1: (t, movie) => {
    script[1](t, movie);
    if (movie.settings.effects) t.entering = ENTER;
  },
});

export const ROOT = 352;

export const scripts = {
  ...matchScripts,
  352: main,
  15: music_box,
  31: title,
  37: skill_bar,
  50: space_prompt,
  51: rising(exhibition_setup),
  54: blinking,
  316: rising(player_select),
  337: rising(bracket),
  351: ending,
  420: rising(court_select),
  570: rising(settings_screen),
  601: rising(versus),
  627: rising(resume),
  602: rising(news),
  603: rising(trophies),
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
  629: choose(5),
  620: { release: go_back },
  // Buttons 425 to 427 are the court cards, and 433 to 435 the season's tabs.
  ...Object.fromEntries(PICKABLE.flatMap((court, i) => [
    [425 + i, { release: (t) => t.on_court(court) }],
    [433 + i, { release: (t) => t._parent.on_tab(i) }],
  ])),
  // Buttons 283 to 298 are the 16 players.
  ...Object.fromEntries(ROSTER.map((_, pn) => [283 + pn, { rollOver: (t) => t.on_over(pn), release: (t) => t.on_click(pn) }])),
};

// Shapes drawn in code: the one behind every screen.
export const pictures = { 16: paint_backdrop };
