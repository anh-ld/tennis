// Scoring, from points or games won by each.
export const winner_games = (low) => Math.max(3, low + 2);
export const match_over = ([you, them]) =>
  Math.max(you, them) >= 3 && Math.abs(you - them) > 1;

const one_from_winning = (won, needed, pn) =>
  won[pn] >= needed && won[pn] > won[1 - pn];

export const game_point = (points, pn) => one_from_winning(points, 3, pn);
export const match_point = (games, points) =>
  [0, 1].some((pn) => one_from_winning(games, 2, pn) && game_point(points, pn));

// Game points in words, server first.
export function points_text(server, receiver) {
  if (Math.min(server, receiver) >= 3 && Math.max(server, receiver) > 3)
    return server === receiver
      ? "DEUCE"
      : server > receiver
        ? "AD - 40"
        : "40 - AD";

  return [server, receiver]
    .map((won) => [0, 15, 30, 40][Math.min(3, won)])
    .join(" - ");
}
