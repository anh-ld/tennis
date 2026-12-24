// The numbers and rules shared by the match and by the code that plays it or draws it.
export const COURT_W = 180, COURT_H = 360, SERVE_H = 200, NET_H = 40;
export const GRAVITY = 0.8;
export const NEUTRAL = 6; // the skill that changes nothing
export const HEIGHT_PER_SPIN = 0.03, SPEED_PER_SPIN = 0.02;
export const PS_WAIT = 1, PS_STROKE = 3, PS_SERVE = 4, PS_TOSS = 5, PS_FREEZE = 6, PS_AFTER = 7; // player state
export const SWING = 3; // steps from starting a swing to the hit
export const HIT_X1_FORE = -10, HIT_X2_FORE = 60;
export const HIT_X1_BACK = -60, HIT_X2_BACK = 10;
export const HIT_X1_SMASH = -30, HIT_X2_SMASH = 50;
export const HIT_Y1 = -120, HIT_Y2 = 80, HIT_Z = 120;
export const SMASH_H = 70;
export const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;
export const GAME_WON = 19; // from this frame on the message clip shows a game or match won

export const winner_games = (low) => Math.max(3, low + 2);
// The points of a game in words, the server's first.
export function points_text(server, receiver) {
  if (Math.min(server, receiver) >= 3 && Math.max(server, receiver) > 3) return server === receiver ? 'DEUCE' : server > receiver ? 'AD - 40' : '40 - AD';
  return [server, receiver].map((won) => [0, 15, 30, 40][Math.min(3, won)]).join(' - ');
}
export const match_over = ([you, them]) => Math.max(you, them) >= 3 && Math.abs(you - them) > 1;
