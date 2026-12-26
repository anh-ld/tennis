import { check_season } from './cup.js';
import { FORMS } from './players.js';
import { read, write } from './storage.js';
import { isEntitled } from './systems/entitlements.js';

// What stays between visits: records, rivals, titles, outfits and the challenge of the day.
const KEY = 'tennis-career';

export const new_career = () => ({
  played: 0, won: 0, streak: 0, best_streak: 0, longest: 0, fastest: 0, aces: 0,
  cups: 0, titles: [0, 0, 0, 0], slams: 0, challenges: 0, last_challenge: '', rivals: {}, outfit: 'own', season: null,
});

export const OUTFITS = [
  { id: 'own', name: 'OWN', need: 'Your player\'s own colours', open: () => true },
  { id: 'night', name: 'NIGHT', need: 'Win 3 matches', open: (c) => c.won >= 3, outfit: '#23243a', racket: '#7fe7ff', shorts: '#3b3d63' },
  { id: 'retro', name: 'RETRO', need: 'Play a rally of 15 shots', open: (c) => c.longest >= 15, outfit: '#f4e3c1', racket: '#8a5a2c', shorts: '#8a5a2c' },
  { id: 'flame', name: 'FLAME', need: 'Win 5 matches in a row', open: (c) => c.best_streak >= 5, outfit: '#ff5a1f', racket: '#ffd23c', shorts: '#7a1500' },
  { id: 'candy', name: 'CANDY', need: 'Do 3 daily challenges', open: (c) => c.challenges >= 3, outfit: '#ff8fd0', racket: '#8fe3ff', shorts: '#ffffff' },
  { id: 'royal', name: 'ROYAL', need: 'Win a tournament', open: (c) => c.cups >= 1, outfit: '#5b2bb5', racket: '#ffd23c', shorts: '#2c1263' },
  { id: 'gold', name: 'GOLD', need: 'Win all four Grand Slam events in one season', open: (c) => c.slams >= 1, outfit: '#ffcf33', racket: '#ffffff', shorts: '#b8860b' },
];

export const BONUS_OUTFITS = [
  { id: 'cyber', name: 'CYBER', need: 'Pro Kit Pack', open: () => isEntitled('premium_outfits'), outfit: '#0ff0fc', racket: '#ff2bd6', shorts: '#101633' },
  { id: 'neon', name: 'NEON', need: 'Pro Kit Pack', open: () => isEntitled('premium_outfits'), outfit: '#b6ff00', racket: '#0c1240', shorts: '#192a56' },
  { id: 'platinum', name: 'PLATINUM', need: 'Pro Kit Pack', open: () => isEntitled('premium_outfits'), outfit: '#e5e9f0', racket: '#38bdf8', shorts: '#4c566a' },
];

export const available_outfits = () => (isEntitled('premium_outfits') ? [...OUTFITS, ...BONUS_OUTFITS] : OUTFITS);

// Everyone gets the same challenge all day. Most of them count only if you win the match.
const CHALLENGES = [
  { text: 'Win a match with 2 aces or more', done: (m) => m.won && m.you.aces >= 2 },
  { text: 'Win a match without a double fault', done: (m) => m.won && !m.you.faults },
  { text: 'Win a match without losing a game', done: (m) => m.won && m.score[1] === 0 },
  { text: 'Play a rally of 12 shots and win the match', done: (m) => m.won && m.longest >= 12 },
  { text: 'Win a match on clay', done: (m) => m.won && m.surface === 'clay' },
  { text: 'Win a match on grass', done: (m) => m.won && m.surface === 'grass' },
  { text: 'Hit 10 winners in one match', done: (m) => m.you.winners >= 10 },
  { text: 'Win a match from a game behind', done: (m) => m.won && m.was_behind },
  { text: `Beat a player who is ${FORMS.fire.name}`, done: (m) => m.won && m.their_form === FORMS.fire.name },
];
export function challenge_of(day) {
  const number = [...day].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 100003, 7);
  return CHALLENGES[number % CHALLENGES.length];
}

const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);

const is_memory = (list) => Array.isArray(list) && list.length === 5
  && list.every((counts) => Array.isArray(counts) && counts.length === 3 && counts.every((n) => Number.isFinite(n) && n >= 1 && n < 20));

// Anything missing or odd in the browser's storage starts from nothing.
export function load_career(storage) {
  const saved = read(storage, KEY);
  const career = new_career();
  if (!saved || typeof saved !== 'object') return career;
  for (const [key, usual] of Object.entries(career)) if (typeof usual === 'number') career[key] = count(saved[key]);
  career.titles = career.titles.map((_, i) => count(saved.titles?.[i]));
  if (typeof saved.last_challenge === 'string') career.last_challenge = saved.last_challenge;
  for (const [name, rival] of Object.entries(saved.rivals ?? {})) {
    career.rivals[name] = { won: count(rival?.won), lost: count(rival?.lost) };
    if (is_memory(rival?.memory)) career.rivals[name].memory = rival.memory;
  }
  if (available_outfits().some(({ id, open }) => id === saved.outfit && open(career))) career.outfit = saved.outfit;
  career.season = check_season(saved.season);
  return career;
}
export const save_career = (storage, career) => write(storage, KEY, career);

export const rivalry = (career, name) => career.rivals[name] ?? { won: 0, lost: 0 };

// What a rival takes home from a match: the result, and your habits.
export function remember(career, { won, opponent, memory }) {
  const rival = (career.rivals[opponent] ??= { won: 0, lost: 0 });
  rival[won ? 'won' : 'lost']++;
  if (memory) rival.memory = memory;
}

// Runs a change and returns the names of the outfits it opened.
function opening(career, change) {
  const shut = OUTFITS.filter(({ open }) => !open(career));
  change();
  return shut.filter(({ open }) => open(career)).map(({ name }) => `New outfit: ${name}`);
}

// Counts a match and returns what is worth telling about it, the best first, as the report shows only three lines. day is as from today() in src/app.js.
export function record_match(career, match, day) {
  const news = [], records = [];
  const opened = opening(career, () => {
    const { won, longest, you } = match;
    career.played++;
    career.won += won ? 1 : 0;
    career.streak = won ? career.streak + 1 : 0;
    career.best_streak = Math.max(career.best_streak, career.streak);
    remember(career, match);
    for (const [key, value, text] of [['longest', longest, `Longest rally: ${longest} shots`], ['fastest', you.fastest, `Fastest serve: ${you.fastest} km/h`], ['aces', you.aces, `Most aces: ${you.aces}`]]) {
      if (value <= career[key]) continue;
      if (career.played > 1) records.push(`Record! ${text}`);
      career[key] = value;
    }
    if (career.last_challenge !== day && challenge_of(day).done(match)) {
      career.last_challenge = day;
      career.challenges++;
      news.push('Challenge of the day done!');
    }
  });
  return [...news, ...opened, ...records];
}

// event is the number of a Grand Slam event, or null for a tournament. slam: it was the fourth of one season.
export function record_title(career, event, slam) {
  return opening(career, () => {
    if (event === null) career.cups++;
    else career.titles[event]++;
    if (slam) career.slams++;
  });
}

// The player as they walk on court, in the outfit chosen in the trophy room.
export function dressed(player, career) {
  const outfits = available_outfits();
  const { id, outfit, racket, shorts } = outfits.find((one) => one.id === career.outfit) ?? outfits[0];
  if (id === 'own') return player;
  return { ...player, outfit, racket, shorts: player.shorts && shorts, ...(player.skirt && { skirt: shorts }) };
}

const FILLER = {
  hard: ['Shoes squeaked in protest.', 'A hot dog seller called it "good for business".', 'The ball asked for a day off.'],
  clay: ['Laundry bills are expected to rise.', 'Archaeologists asked to keep the ball marks.', 'One sock is still missing.'],
  grass: ['The grass has asked for a holiday.', 'Strawberries sold out by the second game.', 'A pigeon watched from the baseline, unmoved.'],
  night: ['Moths enjoyed the floodlights.', 'Neighbours heard every grunt.', 'Nobody in the city slept anyway.'],
};

// The words of the report. The same match always gets the same ones.
export function match_words({ names, won, score, longest, you, them, points, surface, night }) {
  const [winner, loser] = won ? names : [...names].reverse();
  const [best, worst] = won ? [you, them] : [them, you];
  const low = Math.min(...score);
  const all = [
    [longest >= 14, `${winner} SURVIVES ${longest}-SHOT RALLY`],
    [longest >= 14, `${longest} SHOTS, ONE POINT, TWO TIRED PLAYERS`],
    [best.aces >= 4, `${winner} SERVES ${best.aces} ACES`],
    [worst.faults >= 3, `${loser} BEATEN BY OWN SERVE`],
    [low === 0, `${winner} SWEEPS PAST ${loser}`],
    [low === 0, `${loser} STILL LOOKING FOR A GAME`],
    [low >= 2, `${winner} WINS A THRILLER`],
    [low >= 2, `${loser} SO CLOSE, SO SAD`],
    [best.winners >= 12, `${winner} CANNOT MISS`],
  ].filter(([fits]) => fits).map(([, text]) => text);
  const plain = [`${winner} BEATS ${loser}`, `${winner} TOO GOOD FOR ${loser}`, `BACK TO PRACTICE FOR ${loser}`];
  const choose = (list) => list[points % list.length];
  return { headline: choose(all.length ? all : plain), quip: choose(FILLER[night ? 'night' : surface]) };
}
