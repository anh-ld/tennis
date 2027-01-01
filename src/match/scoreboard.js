// The boards at the top of a match, and the table after a game.
import { board, cell, choice, dots, DOTS, start, write } from "../ink.js";
import { points_text } from "../score.js";
import { YELLOW } from "../palette.js";

const FLIP = 8; // steps the score takes to flip over

export function create_scoreboard(t, settings) {
  const { mcStats } = t;
  let old = null,
    now = null,
    since = FLIP;

  function read() {
    if (t.match_winner !== undefined) return null;
    const order = [t.server, t.receiver],
      of = (list) => order.map((pn) => list[pn]);

    return {
      names: of(t.pname),
      games: of(t.gpoint),
      points: points_text(...of(t.point)),
    };
  }

  const turned = (part) => Math.min(1, (since + part - 1) / FLIP);

  return {
    new_point() {
      mcStats._visible = false;
    },
    game() {
      const { you, them, longest } = t.record;

      [you, them].forEach(({ aces, faults, winners, fastest }, i) => {
        Object.assign(mcStats, {
          [`name${i}`]: t.pname[i],
          [`aces${i}`]: aces,
          [`faults${i}`]: faults,
          [`winners${i}`]: winners,
          [`fastest${i}`]: fastest || "-",
        });
      });
      mcStats.longest = longest;
      mcStats._visible = true;
    },
    moved() {
      since++;
      const next = read();

      if (JSON.stringify(next) === JSON.stringify(now)) return;
      since = now && settings.effects ? 0 : FLIP;
      [old, now] = [now, next];
    },
    // What the boards show, as a text: they need painting only when it changes.
    seen: (part) =>
      JSON.stringify([
        settings.serve_board && [t.record.serve, t.record.rally],
        turned(part),
        old,
        now,
      ]),
    paint(ctx, world, part) {
      if (settings.serve_board) serve_strip(ctx, world, t.record);
      const turn = turned(part);
      const shown = turn < 0.5 ? old : now;

      if (shown) score_strip(ctx, world, shown, turn);
    },
  };
}

// The score at the top of the match: the server's name, games and points, then the receiver's points, games and name.
// turn goes from 0 to 1 while the board flips over.
function score_strip(ctx, world, { names, games, points }, turn) {
  start(ctx, world);
  ctx.font = `18px ${DOTS}`;
  const wide = (text, most) =>
    Math.min(most, ctx.measureText(text.toUpperCase()).width);
  const [left, right] = names.map((name) => wide(name, 92)); // so that it stays clear of the boards on both sides
  const middle = wide(points, 84),
    GAME = 18,
    GAP = 7;
  const width = left + right + middle + 2 * GAME + 6 * GAP;

  board(ctx, 316 - width / 2, 10, width + 8, 24);
  cell(ctx, 320 - width / 2, 14, width, 16);
  ctx.translate(320 - width / 2, 22);
  ctx.scale(1, Math.max(0.05, Math.abs(1 - 2 * turn)));
  let x = GAP;

  const text = (it, w) => {
    dots(ctx, it, x, 6, { size: 18, width: w });
    x += w + GAP;
  };

  const won = (count) => {
    choice(ctx, count, x, -8, GAME, 16, YELLOW, 18);
    x += GAME + GAP;
  };

  text(names[0], left);
  won(games[0]);
  text(points, middle);
  won(games[1]);
  text(names[1], right);
}

function serve_strip(ctx, world, { serve, rally }) {
  start(ctx, world);
  board(ctx, 10, 10, 126, 24);
  cell(ctx, 14, 14, 118, 16);
  dots(ctx, serve || "-", 32, 28, { size: 18, align: "center" });
  write(ctx, "km/h", 51, 25, { size: 8 });
  write(ctx, "Rally", 107, 25, { size: 8, align: "right" });
  dots(ctx, rally || "-", 120, 28, { size: 18, align: "center", width: 20 });
}
