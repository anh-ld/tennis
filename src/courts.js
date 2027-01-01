import { memo } from "./util.js";

// surface picks the set of skills. height and speed are what the ball keeps at its first bounce, as [numerator, denominator].
// bounce is how the ball sounds on it: rate changes the pitch.
// walls are the light and the dark of the stadium, and note describes the bounce on the court step.
// ground replaces the colors that the grass court is drawn in. #6cac00 is its mown stripes, which no other court has.
const hard = {
  name: "Hard",
  note: "Medium, even bounce",
  surface: "hard",
  height: [2, 3],
  speed: [3, 5],
  bounce: { rate: 1.05, volume: 1 },
  ground: {
    "#78bf00": "#3f8fd2",
    "#5f9700": "#2a6aa8",
    "#6cac00": null,
    "#3f5300": "#17395c",
  },
  walls: ["#1f6db5", "#0c2f57"],
  dust: "#d4e9fb",
};

export const COURTS = {
  hard,
  clay: {
    name: "Clay",
    note: "Slow, high bounce",
    surface: "clay",
    height: [37, 50],
    speed: [1, 2],
    bounce: { rate: 0.95, volume: 0.8 },
    ground: {
      "#78bf00": "#d9702f",
      "#5f9700": "#a94f1e",
      "#6cac00": null,
      "#3f5300": "#5c2a0e",
    },
    walls: ["#a5451d", "#54200b"],
    dust: "#f3b98f",
  },
  grass: {
    name: "Grass",
    note: "Fast, low bounce",
    surface: "grass",
    height: [29, 50],
    speed: [7, 10],
    bounce: { rate: 1, volume: 0.65 },
    ground: {},
    walls: ["#018b5a", "#00482f"],
    dust: "#e2f5a8",
  },
  night: {
    ...hard,
    name: "Hard night",
    night: true,
    ground: {
      "#78bf00": "#4a5fd6",
      "#5f9700": "#0c0722",
      "#6cac00": null,
      "#3f5300": "#0b0820",
    },
    walls: ["#4b3fae", "#191445"],
  },
};
export const BY_DAY = Object.values(COURTS).filter(({ night }) => !night);
export const SURFACES = BY_DAY.map(({ surface }) => surface);
export const court_name = (court) => `${court.name.toUpperCase()} COURT`;

// crowd is what the fans of neither player wear, hats how many of them have one, and wall what grows along the walls.
// boards are the names painted on the walls between the city's own.
export const EVENTS = [
  {
    name: "MELBOURNE",
    court: COURTS.hard,
    boards: ["ROLEX", "KIA", "EMIRATES"],
    city: {
      crowd: ["#ffd34d", "#ffffff", "#46b27a", "#ff9a4d", "#8fd3ff"],
      hats: 0.4,
      hat: "#f2d98c",
    },
  },
  {
    name: "PARIS",
    court: COURTS.clay,
    boards: ["LACOSTE", "PERRIER", "BNP PARIBAS"],
    city: {
      crowd: ["#f7f1e3", "#e9d9b8", "#ffffff", "#c9d6e8", "#d98c6a"],
      hats: 0.55,
      hat: "#fbf6e6",
      wall: ["#2f6b34", "#e2562f"],
    },
  },
  {
    name: "LONDON",
    court: COURTS.grass,
    boards: ["SLAZENGER", "ROLEX", "EVIAN"],
    city: {
      crowd: ["#ffffff", "#f4f4f4", "#e6dcf5", "#cfe3f7", "#f7d9e3"],
      hats: 0.12,
      hat: "#ffffff",
      wall: ["#1f5a2a", "#b48cf0"],
    },
  },
  {
    name: "NEW YORK",
    court: COURTS.night,
    boards: ["WILSON", "IBM", "EMIRATES"],
    city: {
      crowd: ["#ffd23c", "#ff5fa2", "#46d3ff", "#ffffff", "#8c7bff"],
      hats: 0.2,
      hat: "#ffd23c",
    },
  },
];

// The names on the walls. Every court belongs to a city, also outside a season.
export function signs_of(court) {
  const { name, boards } = EVENTS.find((event) => event.court === court);

  return [name, ...boards];
}

// For the clips of the ground and the net, which are drawn in the greens of grass.
export const ground_tint = memo((court) =>
  memo((color) => (color in court.ground ? court.ground[color] : color)),
);
export const turf_of = (court) =>
  ["#78bf00", "#5f9700"].map(ground_tint(court));
