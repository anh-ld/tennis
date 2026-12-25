# Tennis Game (HTML5)

A private HTML5 port of the Flash tennis game at [freetennis.org](https://freetennis.org/), with 16 recent players, three courts and a Grand Slam season. The rules, the music, the ball's physics, the timing and the court's lines are ported from the original by GAMEDESIGN, and it uses the names of real players and brands, so it is for learning only and must not be published. The drawings (but for a few plain shapes) are new, and the fonts are free ones.

## Play

```sh
bun start   # then open http://localhost:8080
```

Needs [Bun](https://bun.sh). Any other static file server works too. Opening `index.html` directly does not, because browsers block module loading from files.

- **Arrow keys**: move, and aim at the moment you hit the ball
- **Space**: toss, serve and swing

The title offers a Quick match (you pick your player, the opponent, the weather and the court), a Tournament and a Grand Slam season of four events on four courts. A Tournament starts by choosing the court: hard, clay or grass. Long rallies get louder applause, and the server is less exact facing a break point.

- **Players**: a set of eight skills for each surface (night plays as hard), a stability from 1 to 10 and one trait. The board at the bottom right of the player select sums the sets up and changes nothing by itself. In a season or for a Quick match, clicking a court on it switches which set is shown.
- **Form**: before every match both players turn up On fire, Good, Normal or on an Off day, for that match only. It raises or lowers a few skills, and in a Tournament or season the board under the bracket says which. The less stable a player, the more often they stray from Normal.
- **Weather**: every match is sunny, hot, cloudy, windy, rainy or icy, and has a wind. The top row shows the weather, the wind's speed in km/h and an arrow for where it blows to. The wind carries the ball, for both players, so aim a little against it. Heat makes the ball bounce higher and tires both players sooner. Rain makes the ball a little slower and lower, and on ice it skids a little lower and faster. Both players run slower in rain and on ice, but nobody slides. Rain and ice are rare. You can hear rain and strong wind. Those sounds are real recordings by Joseph Sardin from [BigSoundBank](https://bigsoundbank.com) (free, CC0), cut into loops.
- **Why**: when a point ends, a small text at the spot says by how much the ball was long or wide, or whether your swing was too early, too late, too far or too high.
- **Again**: after a Quick match, Space on the report plays the same two again. The wind is new, and so is the weather if you chose Any.
- **Score**: the top row shows the points of the game, with the server first, and in yellow the games each player has won.
- **Stats**: the top row also shows the last serve's speed and the shots in the rally. After each game a board at the bottom gives aces, double faults, winners, fastest serve and the longest rally, counted over the whole match. An ace is a serve that wins the point untouched, and a winner is any other shot that does.
- **Opponent**: Easy, Normal or Hard, on the settings (`STRENGTHS` in `src/match/brain.js`). A stronger opponent reacts sooner, chooses better and misses less, but never runs or hits faster than their skills allow. The original computer, which aims mostly at random, now plays only behind the title. All three strengths pick each shot by its chance to win the point: the open court, your weaker stroke, a drop shot when you stand far back, a lob when you are at the net. Each player has a style: Federer comes to the net, Nadal hits high balls to your backhand, Henin slices, Medvedev waits far back. The VS card says what to try against them. They also learn where you like to hit and serve, and a rival you have met before starts with part of what they learned last time, which the VS card shows. A "!" over their head means they saw your shot coming, so change your habits. They run and hit by the same rules as you. To beat them, make them stretch, rush or tire, because then they aim worse.
- **Stadium**: simple fans in both players' colors sit still and faded during a point, so that the ball stands out. They jump for a point and make a wave after a game. Wide windows show the side stands. The fans hush for a serve, gasp at a near miss and roar after a long rally. Each Grand Slam city has its own crowd and sponsors on the walls (`boards` under `EVENTS` in `src/courts.js`), and New York its floodlights. The crowd gets louder at game point and match point. At match point the edges of the picture go darker and phones light up, and paper falls over the winner.
- **Court**: clay keeps the ball marks and slides of the match, grass wears out at the baselines, and the shadows grow from game to game.
- **Television**: a match between two computer players runs behind the title. A VS card introduces every match, with both forms and your past results. After each game the last point plays again in slow motion, and then come a shot map and the momentum. Space goes on at any moment.
- **Tournament**: the other matches are played out as well, with their scores on the bracket and in the report. A season is saved before every match and again when it ends, so GRAND SLAM on the title offers to go on with it. Whoever you met last in a season does better in the next draw, to meet you again.
- **Sound**: the umpire calls the score with a voice of your computer, if it has an English one. Tournament screens, match points and wins have music made in code. The hits, bounces and fans are real recordings, cut, made fuller and louder and, for the murmur, looped: the [hits, serves and bounces](https://freesound.org/people/jamesdrake89/packs/37011/) by jamesdrake89, from one court, the [applause after a point](https://freesound.org/s/114052) by huubjeroen, from an ATP match, and [more applause](https://freesound.org/s/819358) and murmur by treytatum3, from the Cincinnati Open, the [murmur](https://freesound.org/s/171462) by klankbeeld, more [gasps](https://freesound.org/s/324895), a [cheer](https://freesound.org/s/397434) by FoolBoyMedia, and the [applause after a match](https://bigsoundbank.com/applause-600-people-s0021.html) by Joseph Sardin (all CC0). [Two](https://freesound.org/s/237682) [gasps](https://freesound.org/s/237683) and a [roar](https://freesound.org/s/237678) are by Quistard ([CC BY 3.0](https://creativecommons.org/licenses/by/3.0/)), and more [applause](https://freesound.org/s/746442) and [murmur](https://freesound.org/s/746444) by imagefilm.berlin ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
- **Match report**: a headline, the winner and the numbers after every match, with any record, challenge or outfit you just earned.
- **Trophies**: on the title. Grand Slam titles, records, rivals, the challenge of the day, and outfits to earn and wear. An outfit only changes colors. Quick matches count only for your rivals: the result against them and what they remember. The browser remembers it all under `tennis-career`.
- **About**: the (i) button at the bottom right tells who made the game and where the idea comes from. The game waits while it is open.
- **Settings**: on the title. The opponent, music and sound volume, the umpire's voice, effects (moving screens, ball trail, bounce dust, chalk from the lines, clay at the feet, hit spark, moving fans, marks on the court), the serve board, and smooth motion. Effects change only the drawing. Smooth motion draws at the screen's full speed but shows everything up to 1/30 of a second late, so it is off at first. The browser remembers them.

## Change things

| What | Where |
|---|---|
| Players: skill sets, stability, ratings, traits, style of play, colors and looks | `ROSTER` in `src/players.js` |
| Forms: names, strength and how often | `FORMS` and the numbers below it in `src/players.js` |
| Courts, season events, and each court's stadium, dust and wall names | `src/courts.js` |
| What the keys do, how a match goes on, tiredness and nerves | `src/match/rules.js` |
| Shot and running speeds | the numbers at the top of `src/match/rules.js`, and `prepare_player` below them |
| Court size, gravity, bounces and hit zones, shared by the match, the computer, the bot and the drawing | `src/match/physics.js` |
| When a game and a match are won | `src/score.js` |
| Computer player's strengths and choices | `src/match/brain.js`. `move_enemy` and `set_ball_dest_brain` in `src/match/rules.js` carry them out |
| Weather and wind: how often, what they change and how they look | `src/match/weather.js` |
| Tournament and season: results of the other matches, a rival's strength and the check of a saved season | `src/cup.js` |
| Records, outfits, daily challenges and headlines | `src/career.js` |
| Which screen follows which | `src/screens/flow.js` |
| One screen: its look, keys and clicks | its file in `src/screens/` |
| What several screens show | `src/screens/pieces.js`, and `src/screens/backdrop.js` for the stadium behind them |
| Shared look: navy boards, the logo's letters, cells to pick from | `src/ink.js`. A field in `assets/game.json` with `logo` is drawn in those letters, or flat for a board if it says `plain`. Letters are in Lilita One and the yellow dots in Doto (both free, licences beside them in `assets/`) |
| Look of the added screens | shapes, sprites and fields numbered 400 and up in `assets/game.json`. They share one look: navy boards with a white edge, yellow dot letters, rows of lights |
| Settings and their defaults | `src/settings.js` |
| What is drawn in a match, and in which order | `src/match/picture.js` puts together the parts below |
| Score boards and match numbers | `src/match/scoreboard.js`, counted in `src/match/record.js` |
| Court surface, ball and its shadow | `src/match/court.js` |
| Ball marks, slides and worn grass | `src/match/marks.js` |
| Trail, dust, sparks and the shaking net | `src/match/effects.js` |
| Stands, fans, umpire and ball kids | `src/match/stadium.js` |
| Celebrations | `CHEERS` in `src/match/celebrate.js` |
| Replay, shot map and momentum: what is filmed, the cuts and where the cameras stand | `src/match/tv.js` |
| The stadium as the TV cameras see it | `src/match/camera.js` |
| How the players look, and the 3D shapes, light and shade they are built from | `src/figure/hero.js` and `src/figure/shapes3d.js` |
| How they stand, run, swing and reach for the ball | `src/figure/poses.js` |
| What a figure reads from the match: where it runs and where the ball will be met | `src/match/motion.js`, for `src/match/figures.js` |
| The match behind the title, and the bot that plays it | `src/screens/demo.js` and `src/match/bot.js` |
| What is heard in a match: applause, gasps, roars and the murmur | `src/match/sounds.js` |
| Umpire's words and voice | `src/sound/umpire.js` |
| Music made in code | `src/sound/band.js` |
| Sounds | replace the file in `assets/`, and set its `skip` and `length` in seconds under `sounds` in `assets/game.json` (`music` puts it on the music volume, and `takes` is how many takes of that length the file holds in a row). `src/sound/ids.js` names those that the code plays |

The rules of a match know nothing of the picture or the sound: they tell what happened (`struck`, `bounced`, `result`, `game`...), and every part of the show listens for what it needs.

`src/movie.js` draws the converted Flash timelines, so it should rarely need a change.

## Test

```sh
bun test
bun run balance
```

`test/match.test.mjs` plays full matches next to the original script (`reference/scripts/`) and fails at the first difference. That comparison runs on the hard court with neutral net play, control, spin and stamina, and without tiredness, nerves and the new computer player, so it guards the original's physics and scoring while the new features stay free to change.

`test/browser.test.mjs` draws the title and a match point replay in a real Chrome, without a window, because the other tests draw on a fake graphics card. It is skipped where Chrome is not installed.

`bun run balance` takes about two minutes. It first compares the computer's named strengths with neutral players. Then a bot plays thousands of matches between all the players on every surface, each with the set for that court and a freshly drawn form. It prints how often each player wins, and how often players win when On fire or on an Off day. It fails if the strengths are out of order, if Nadal is not the best on clay or loses less than 10% there, or if anyone wins more than 85% or less than 15% overall. Run it after changing players or the numbers in `src/match/rules.js`; `bun run balance 10` plays twice as many, and `bun run balance 0` only compares the strengths, in under a minute. The bot only taps, never volleys, and stands in for a person only roughly. The computer side wins more often than the bot with the real players, so compare players and not sides. A new roster also changes values checked in `test/screens.test.mjs`.
