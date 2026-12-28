// How each player likes to play, for when the computer plays them. src/match/brain.js weighs every shot by it.
//
// first to grass are measured in real matches: made from the Match Charting Project by Jeff Sackmann and contributors
// (https://github.com/JeffSackmann/tennis_MatchChartingProject), and so under CC BY-NC-SA 4.0 like it.
//   first, second: the share of serves that go wide, at the body and down the middle, from the right and from the left
//   fore, back: the share of forehands and backhands hit across the court, to the middle and down the line
//   drop, lob: percent of shots from the back. slice: percent of backhands. net: percent of points at the net
//   faults: double faults, and pressure: points won on break points, when serving and when returning. Both are compared to the tour.
//   clay, grass: what changes there. The other numbers are for all courts.
// The rest is our own reading of them:
//   backhand: going after yours, and risk: going for the lines, from 0 to 1. heavy: percent of forehands that kick up high.
//   deep: how far behind the baseline they wait, below 0 inside it. wall: keeping everything close to the baseline.
//   plans: two shots in a row, [after, then]. They change to the other one when it loses. A third number is a new deep.
export const STYLES = {
  FEDERER: {
    first: [[49, 9, 42], [53, 7, 40]], second: [[28, 31, 41], [52, 24, 24]],
    fore: [62, 20, 18], back: [48, 34, 18],
    drop: 1.1, slice: 36.5, lob: 0.9, net: 17, faults: -1.3, pressure: [-0.3, -1.8],
    clay: { drop: 1.8, slice: 28 }, grass: { drop: 1.1, slice: 42.1 },
    backhand: 0.5, risk: 0.6, deep: -0.5,
    plans: [['slice', 'net'], ['wide', 'net']],
  },
  NADAL: {
    first: [[28, 21, 51], [57, 20, 24]], second: [[13, 40, 47], [46, 43, 11]],
    fore: [68, 15, 17], back: [50, 30, 21],
    drop: 0.9, slice: 17.6, lob: 0.9, net: 9.1, faults: -1.2, pressure: [0.7, 0.2],
    clay: { drop: 1.1, slice: 10.1 }, grass: { drop: 1.2, slice: 28.3 },
    backhand: 1, risk: 0.5, deep: 0.4, heavy: 55,
    plans: [['heavy', 'open'], ['heavy', 'line']],
  },
  DJOKOVIC: {
    first: [[48, 11, 41], [48, 10, 43]], second: [[42, 34, 24], [33, 31, 36]],
    fore: [63, 20, 17], back: [55, 29, 16],
    drop: 1.7, slice: 12.1, lob: 1.1, net: 12, faults: -0.7, pressure: [0.2, -0.8],
    clay: { drop: 2.6, slice: 7.2 }, grass: { drop: 1.6, slice: 17.1 },
    backhand: 0.6, risk: 0.3, deep: 0, wall: 0.6,
    plans: [['deep', 'open'], ['deep', 'drop']],
  },
  MURRAY: {
    first: [[53, 9, 39], [39, 9, 51]], second: [[17, 44, 39], [47, 37, 16]],
    fore: [65, 20, 16], back: [60, 28, 12],
    drop: 1.6, slice: 23.6, lob: 1.9, net: 10.8, faults: -0.4, pressure: [-0.7, -0.4],
    clay: { drop: 2.9, slice: 15.3 }, grass: { drop: 2, slice: 28.5 },
    backhand: 0.4, risk: 0.1, deep: 0.5,
    plans: [['slice', 'line'], ['deep', 'drop']],
  },
  WAWRINKA: {
    first: [[48, 10, 42], [50, 5, 45]], second: [[26, 30, 44], [62, 21, 17]],
    fore: [63, 22, 15], back: [59, 27, 14],
    drop: 0.7, slice: 31.1, lob: 1.1, net: 9.9, faults: -0.8, pressure: [0.1, -1.2],
    clay: { drop: 0.9, slice: 21.6 }, grass: { drop: 1.3, slice: 46.6 },
    backhand: 0.5, risk: 0.9, deep: 0.6,
    plans: [['slice', 'open'], ['deep', 'line']],
  },
  MEDVEDEV: {
    first: [[53, 5, 42], [44, 5, 51]], second: [[45, 31, 25], [49, 28, 23]],
    fore: [59, 25, 17], back: [65, 26, 9],
    drop: 1.6, slice: 5.9, lob: 1, net: 10, faults: 1.5, pressure: [0.5, 1.2],
    clay: { drop: 2.9, slice: 6 }, grass: { drop: 2.2, slice: 8.1 },
    backhand: 0.4, risk: 0.3, deep: 1, wall: 1,
    plans: [['deep', 'middle'], ['deep', 'open', 0]],
  },
  ALCARAZ: {
    first: [[48, 19, 33], [48, 17, 35]], second: [[22, 31, 47], [61, 25, 14]],
    fore: [65, 18, 17], back: [60, 26, 14],
    drop: 3.1, slice: 14.7, lob: 1.5, net: 12.6, faults: -0.6, pressure: [-0.7, -2.4],
    clay: { drop: 3.9, slice: 9.2 }, grass: { drop: 3.5, slice: 23.1 },
    backhand: 0.5, risk: 0.8, deep: 0.1, heavy: 10,
    plans: [['deep', 'drop'], ['wide', 'net']],
  },
  SINNER: {
    first: [[47, 12, 41], [54, 8, 38]], second: [[19, 51, 30], [38, 49, 12]],
    fore: [62, 26, 12], back: [54, 35, 11],
    drop: 1.4, slice: 6.1, lob: 0.6, net: 10.2, faults: -0.9, pressure: [1.9, -0.6],
    clay: { drop: 1.9, slice: 4.5 }, grass: { drop: 1.7, slice: 10.2 },
    backhand: 0.6, risk: 0.6, deep: -0.1,
    plans: [['deep', 'open'], ['wide', 'behind']],
  },
  SERENA: {
    first: [[53, 9, 38], [40, 7, 53]], second: [[13, 53, 34], [45, 32, 23]],
    fore: [65, 21, 14], back: [56, 29, 16],
    drop: 0.6, slice: 4.3, lob: 0.7, net: 9.9, faults: -0.4, pressure: [0.9, -1.3],
    clay: { drop: 1, slice: 4.3 }, grass: { drop: 0.7, slice: 4.6 },
    backhand: 0.6, risk: 0.8, deep: -0.3,
    plans: [['wide', 'open'], ['deep', 'line']],
  },
  VENUS: {
    first: [[38, 32, 30], [23, 35, 42]], second: [[33, 53, 14], [17, 54, 29]],
    fore: [61, 25, 15], back: [56, 30, 15],
    drop: 0.4, slice: 5.7, lob: 0.5, net: 12.1, faults: 0.6, pressure: [-0.9, -2.3],
    grass: { drop: 0.4, slice: 6.3 },
    backhand: 0.3, risk: 0.7, deep: -0.2,
    plans: [['wide', 'net'], ['deep', 'open']],
  },
  HENIN: {
    first: [[46, 14, 39], [14, 14, 72]], second: [[17, 46, 36], [51, 28, 21]],
    fore: [60, 27, 14], back: [49, 39, 12],
    drop: 0.7, slice: 28.6, lob: 1.3, net: 12.9, faults: 1.8, pressure: [1.5, 2.7],
    clay: { drop: 1.2, slice: 25.5 },
    backhand: 0.5, risk: 0.5, deep: 0,
    plans: [['wide', 'open'], ['slice', 'net']],
  },
  SHARAPOVA: {
    first: [[50, 19, 32], [31, 12, 57]], second: [[20, 35, 45], [42, 24, 34]],
    fore: [64, 21, 15], back: [56, 30, 14],
    drop: 0.7, slice: 3.1, lob: 0.8, net: 6.9, faults: 2.8, pressure: [2, -2.5],
    clay: { drop: 1.2, slice: 3.1 }, grass: { drop: 0.3, slice: 3.1 },
    backhand: 0.6, risk: 0.9, deep: -0.4,
    plans: [['deep', 'open'], ['wide', 'behind']],
  },
  OSAKA: {
    first: [[46, 15, 39], [35, 13, 52]], second: [[21, 54, 25], [28, 48, 24]],
    fore: [66, 23, 12], back: [60, 27, 13],
    drop: 0.4, slice: 2.7, lob: 0.9, net: 5.8, faults: -1.2, pressure: [-3.5, 4.4],
    clay: { drop: 0.6, slice: 2.2 },
    backhand: 0.5, risk: 0.8, deep: -0.3,
    plans: [['wide', 'open'], ['deep', 'line']],
  },
  SWIATEK: {
    first: [[43, 31, 27], [34, 30, 36]], second: [[11, 46, 43], [51, 44, 5]],
    fore: [67, 20, 13], back: [60, 27, 14],
    drop: 0.5, slice: 3.6, lob: 1.4, net: 7, faults: -1.3, pressure: [0, 0],
    clay: { drop: 0.7, slice: 3.1 }, grass: { drop: 0.4, slice: 5.1 },
    backhand: 0.9, risk: 0.6, deep: 0.3, heavy: 35,
    plans: [['heavy', 'open'], ['wide', 'behind']],
  },
  SABALENKA: {
    first: [[54, 20, 26], [53, 15, 31]], second: [[36, 42, 22], [53, 35, 12]],
    fore: [71, 17, 13], back: [62, 24, 14],
    drop: 2.5, slice: 11.7, lob: 0.7, net: 9.9, faults: 0.1, pressure: [-2.1, -2],
    clay: { drop: 4.1, slice: 11.1 },
    backhand: 0.5, risk: 1, deep: -0.2,
    plans: [['wide', 'open'], ['deep', 'drop']],
  },
  GAUFF: {
    first: [[50, 28, 23], [36, 27, 37]], second: [[28, 49, 23], [20, 56, 25]],
    fore: [53, 32, 15], back: [53, 36, 11],
    drop: 1.1, slice: 6.8, lob: 1, net: 10.1, faults: 2.8, pressure: [-2.3, 1.7],
    clay: { drop: 1.6, slice: 5.6 },
    backhand: 0.7, risk: 0.2, deep: 0.7, wall: 0.5,
    plans: [['deep', 'middle'], ['wide', 'open']],
  },
};

// The tour's forehands and backhands.
export const TOUR = { fore: [62, 22, 16], back: [55, 32, 14] };
