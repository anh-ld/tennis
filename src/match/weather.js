// The weather of a match and what it does. The keys always answer the same: weather moves the ball and changes how fast
// players run or tire, for both of them alike, but nobody ever slides.
import { RAIN, WIND } from "../sound/ids.js";

// height and speed are factors on the bounce, run on the running speed, and stamina is added to both players'.
// often is its weight when one is drawn: 2 comes twice as often as 1. wind is how hard it can blow, in km/h, as [least, most].
// sound is heard all through the match.
// look is what changes on the picture: dull hides the sun, high puts it overhead, grade colors all of the stadium, light is the sun's and the
// sky's on the players, sky is what the TV camera sees of it, from the top down, and cover is what lies on the court.
export const WEATHER = {
  sunny: { name: "Sunny", often: 5, wind: [0, 12] },
  hot: {
    name: "Hot",
    often: 2,
    wind: [0, 8],
    height: 1.06,
    stamina: -3,
    look: {
      high: true,
      grade: "#fffaf0",
      light: { sun: [1.72, 1.5, 1.08], sky: [0.5, 0.5, 0.56] },
      sky: ["#4fa3e6", "#ffedc4"],
    },
  },
  cloudy: {
    name: "Cloudy",
    often: 4,
    wind: [4, 18],
    look: {
      dull: true,
      grade: "#dde5ed",
      light: { sun: [0.52, 0.52, 0.54], sky: [0.86, 0.9, 1] },
      sky: ["#8ea6bd", "#dfe8f0"],
    },
  },
  windy: { name: "Windy", often: 2, sound: WIND, wind: [24, 40] },
  rain: {
    name: "Rain",
    often: 1,
    sound: RAIN,
    wind: [0, 22],
    height: 0.95,
    speed: 0.97,
    run: 0.94,
    look: {
      dull: true,
      cover: "wet",
      grade: "#cdd8e3",
      light: { sun: [0.36, 0.38, 0.43], sky: [0.76, 0.83, 0.96] },
      sky: ["#6f8499", "#bccad6"],
    },
  },
  icy: {
    name: "Icy",
    often: 1,
    wind: [0, 14],
    height: 0.94,
    speed: 1.02,
    run: 0.96,
    look: {
      dull: true,
      cover: "snow",
      grade: "#e6effa",
      light: { sun: [0.5, 0.53, 0.6], sky: [0.92, 0.98, 1.12] },
      sky: ["#a9bfd4", "#eef4fa"],
    },
  },
};
const PUSH = 0.0023; // what a km/h of wind adds to the ball's speed at every step

export function draw_weather(random, wanted) {
  const kinds = Object.entries(WEATHER).flatMap(([name, { often }]) =>
    Array(often).fill(name),
  );
  const kind = wanted ?? kinds[Math.floor(random() * kinds.length)];
  const [least, most] = WEATHER[kind].wind;

  return {
    kind,
    kmh: Math.round(least + random() * (most - least)),
    angle: random() * 2 * Math.PI,
  };
}

export const weather_text = ({ kind, kmh }) =>
  `${WEATHER[kind].name}, ${kmh ? `wind ${kmh} km/h` : "no wind"}`;

export function in_weather(court, weather) {
  if (!weather) return court;
  const { height = 1, speed = 1, run = 1, stamina = 0 } = WEATHER[weather.kind];
  const by = ([n, d], factor) => [n * factor, d];
  const push = weather.kmh * PUSH;

  return {
    ...court,
    height: by(court.height, height),
    speed: by(court.speed, speed),
    run,
    stamina,
    wind: push
      ? { x: Math.cos(weather.angle) * push, y: Math.sin(weather.angle) * push }
      : null,
  };
}
