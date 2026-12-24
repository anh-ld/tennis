# Tennis Game (HTML5)

A private HTML5 port of the Flash tennis game at [freetennis.org](https://freetennis.org/). It reuses the original art, sounds and rules, which belong to GAMEDESIGN, so it is for learning only and must not be published.

## Play

```sh
bun start   # then open http://localhost:8080
```

Needs [Bun](https://bun.sh). Any other static file server works too. Opening `index.html` directly does not, because browsers block module loading from files.

- **Arrow keys**: move, and aim at the moment you hit the ball
- **Space**: toss, serve and swing

## Change things

| What | Where |
|---|---|
| Ball physics, hit zones | the numbers at the top of `src/match.js` |
| Computer player | `move_enemy`, `set_ball_dest_com` and `start_wait` in `src/match.js` |
| Shot and running speeds | the `players.forEach` block near the end of `src/match.js` |
| Scoring | `start_score` and `after_game_winner` in `src/match.js` |
| Tournament players and their skills | `ROSTER` in `src/screens.js` |
| Screens, bracket and ending | `src/screens.js` |
| Sounds | replace the file in `assets/`, and set its `skip` and `length` in seconds under `sounds` in `assets/game.json` |

`src/player.js` draws the converted Flash timelines, so it should rarely need a change.

## Test

```sh
bun test
```

`test/match.test.mjs` plays full matches next to the original script (`reference/scripts/`) and fails at the first difference. Changing the gameplay on purpose will therefore make it fail: remove that comparison when you start tweaking. A new roster also changes values checked in `test/screens.test.mjs`.
