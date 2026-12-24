# Tennis Game (HTML5)

A private HTML5 port of the Flash tennis game at [freetennis.org](https://freetennis.org/), with 16 recent players, three courts and a Grand Slam season. It reuses the original art, sounds and rules, which belong to GAMEDESIGN, so it is for learning only and must not be published.

## Play

```sh
bun start   # then open http://localhost:8080
```

Needs [Bun](https://bun.sh). Any other static file server works too. Opening `index.html` directly does not, because browsers block module loading from files.

- **Arrow keys**: move, and aim at the moment you hit the ball
- **Space**: toss, serve and swing

The title offers an Exhibition match with your own skills, a Tournament and a Grand Slam season of four events on four courts. Exhibition and Tournament start by choosing the court: hard, clay or grass. Long rallies get louder applause, and the server is less exact facing a break point.

- **Players**: a set of eight skills for each surface (night plays as hard), a stability from 1 to 10 and one trait. The "Hard 8  Clay 10  Grass 8" line sums the sets up and changes nothing by itself. In a season, the HARD, CLAY and GRASS tabs on the player select switch which set is shown.
- **Form**: before every Tournament or season match both players turn up On fire, Good, Normal or on an Off day, for that match only. It raises or lowers a few skills, and the bracket says which. The less stable a player, the more often they stray from Normal. Exhibition has no form.
- **Stats**: the top left shows the last serve's speed and the shots in the rally. After each game a table gives aces, double faults, winners, fastest serve and the longest rally, counted over the whole match. An ace is a serve that wins the point untouched, and a winner is any other shot that does.

## Change things

| What | Where |
|---|---|
| Players (skill sets, stability, ratings, traits, colours) | `ROSTER` in `src/players.js` |
| Shorts, on the men only: they add the shorts and short hair, drawn as extra shapes named `shorts`, `shade` and `hair` | the last value of a player in `src/players.js` |
| Forms: names, strength and how often | `FORMS` and the numbers below it in `src/players.js` |
| Courts and season events | `COURTS` and `EVENTS` in `src/players.js` |
| Strength of skills, tiredness, nerves and applause; hit zones | the numbers at the top of `src/match.js` |
| Computer player | `move_enemy`, `set_ball_dest_com` and `start_wait` in `src/match.js` |
| Shot and running speeds | the `players.forEach` block near the end of `src/match.js` |
| Scoring | `start_score` and `after_game_winner` in `src/match.js` |
| Screens, bracket and ending | `src/screens.js` |
| Sounds | replace the file in `assets/`, and set its `skip` and `length` in seconds under `sounds` in `assets/game.json` |

`src/player.js` draws the converted Flash timelines, so it should rarely need a change.

## Test

```sh
bun test
bun run balance
```

`test/match.test.mjs` plays full matches next to the original script (`reference/scripts/`) and fails at the first difference. That comparison runs on the hard court with neutral net play, control, spin and stamina, and with the `modern` rules (tiredness, nerves) off, so it guards the original's physics and scoring while the new features stay free to change.

`bun run balance` takes a minute or two. A bot plays thousands of matches between all the players on every surface, each with the set for that court and a freshly drawn form, and prints who wins how often, also when On fire or on an Off day. It fails if Nadal is not the best on clay or loses less than 10% there, or if anyone wins more than 85% or less than 15% overall. Run it after changing players or the numbers in `src/match.js`; `bun run balance 10` plays twice as many. The bot only taps, never volleys, and stands in for a person only roughly. The computer side wins more often than the bot with the real players, so compare players and not sides. A new roster also changes values checked in `test/screens.test.mjs`.
