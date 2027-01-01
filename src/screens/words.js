// What the newspaper says after a match.

const FILLER = {
  hard: [
    "Shoes squeaked in protest.",
    'A hot dog seller called it "good for business".',
    "The ball asked for a day off.",
  ],
  clay: [
    "Laundry bills are expected to rise.",
    "Archaeologists asked to keep the ball marks.",
    "One sock is still missing.",
  ],
  grass: [
    "The grass has asked for a holiday.",
    "Strawberries sold out by the second game.",
    "A pigeon watched from the baseline, unmoved.",
  ],
  night: [
    "Moths enjoyed the floodlights.",
    "Neighbours heard every grunt.",
    "Nobody in the city slept anyway.",
  ],
};

// The words of the report. The same match always gets the same ones.
export function match_words({
  names,
  won,
  score,
  longest,
  you,
  them,
  points,
  surface,
  night,
}) {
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
  ]
    .filter(([fits]) => fits)
    .map(([, text]) => text);
  const plain = [
    `${winner} BEATS ${loser}`,
    `${winner} TOO GOOD FOR ${loser}`,
    `BACK TO PRACTICE FOR ${loser}`,
  ];
  const choose = (list) => list[points % list.length];

  return {
    headline: choose(all.length ? all : plain),
    quip: choose(FILLER[night ? "night" : surface]),
  };
}
