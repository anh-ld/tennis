import { memo } from "./util.js";

// surface: skill set.
// height, speed: kept at 1st bounce, [numerator, denominator].
// bounce.rate: sound pitch. walls: stadium light and dark. note: text on the court step.
// ground: replaces grass colors. #6cac00 = mown stripes, grass only.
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

// crowd: neutral fans' clothes. hats: how many wear one. wall: plants on the walls.
// boards: names between the city's own.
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

// Names on the walls. Every court has a city, even outside a season.
export function signs_of(court) {
  const { name, boards } = EVENTS.find((event) => event.court === court);

  return [name, ...boards];
}

// For ground and net clips, drawn in grass greens.
export const ground_tint = memo((court) =>
  memo((color) => (color in court.ground ? court.ground[color] : color)),
);
export const turf_of = (court) =>
  ["#78bf00", "#5f9700"].map(ground_tint(court));
