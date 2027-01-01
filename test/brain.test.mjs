import assert from "node:assert/strict";
import { test } from "node:test";
import { COURTS } from "../src/courts.js";
import { create_brain, habit_text, STRENGTHS } from "../src/match/brain.js";
import { STYLES } from "../src/styles.js";
import { seeded } from "../src/util.js";

const SLOW = { timeout: 30_000 }; // thousands of shots, which take over 5 seconds on a busy computer
const brain = (opponent = "normal", style) =>
  create_brain({ opponent, style, court: COURTS.hard, random: seeded(5) });

// A hit from the middle of its baseline, a little simpler than the match's own.
const try_shot = (x, y, pace) => {
  const [vx, vy, vh] = [0, -360, 40];
  const steps = Math.hypot(x - vx, y - vy) / (23 * pace);

  return {
    vx,
    vy,
    vh,
    down: 0,
    spin: 6,
    kick: 1,
    ax: (x - vx) / steps,
    ay: (y - vy) / steps,
    up: ((steps * (steps - 1) * 0.8) / 2 - vh) / steps,
  };
};

const you = (change) => ({
  vx: 0,
  vy: 380,
  moving: 0,
  foot: 7.5,
  weak: 0,
  ...change,
});
const me = (change) => ({ vx: 0, vy: -360, foot: 7.5, ...change });
const shots = (mind, setup, n = 200) =>
  Array.from({ length: n }, () =>
    mind.aim({ me: me(), spread: 0.8, try_shot, ...setup }),
  );
const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;

test("it hits into the open court", () => {
  const open = shots(brain("normal"), { you: you({ vx: -140 }) }).filter(
    ({ x }) => x > 20,
  ).length;

  assert.ok(open > 120, `${open}`);
});

test("it goes for your weaker side, most of all with a style for it", () => {
  const x = (style, weak) =>
    mean(
      shots(brain("normal", style), { you: you({ weak }) }).map(
        (shot) => shot.x,
      ),
    );

  assert.ok(x({}, -1) < x({}, 1));
  assert.ok(x({ backhand: 1 }, -1) < x({}, -1));
});

test(
  "normal and hard look one shot ahead, by their own speed, and easy does not",
  SLOW,
  () => {
    const picks = (opponent, foot) =>
      shots(brain(opponent), { you: you(), me: me({ vx: 150, foot }) }).map(
        ({ x, y }) => [x, y],
      );

    assert.deepEqual(picks("easy", 3), picks("easy", 9));
    for (const opponent of ["normal", "hard"])
      assert.notDeepEqual(picks(opponent, 3), picks(opponent, 9), opponent);
  },
);

test(
  "it aims inside the lines in trouble, and only normal goes for them when it is far ahead",
  SLOW,
  () => {
    const near_lines = (opponent, bold) =>
      shots(brain(opponent), { you: you(), bold }, 400).filter(
        ({ x }) => Math.abs(x) > 130,
      ).length;
    const [easy, normal, hard] = ["easy", "normal", "hard"].map((opponent) =>
      [-1, 0, 1].map((bold) => near_lines(opponent, bold)),
    );

    assert.ok(easy[0] === easy[1] && easy[1] === easy[2], `${easy}`);
    assert.ok(normal[0] < normal[1] && normal[1] < normal[2], `${normal}`);
    assert.ok(hard[0] < hard[1] && hard[1] === hard[2], `${hard}`);
  },
);

test(
  "it passes you at the net, and on your way there once you have come in often",
  SLOW,
  () => {
    const past = (opponent, vy, seen) => {
      const mind = brain(opponent);

      for (let i = 0; i < 8; i++) mind.watch(you({ vy: seen }), 0);

      return share(
        shots(mind, { you: you({ vy }) }, 300),
        ({ kind, take }) => !kind && Math.abs(take.vx) > 100,
      );
    };

    for (const opponent of ["normal", "hard"]) {
      assert.ok(
        past(opponent, 150, 380) > past("easy", 150, 380) + 0.3,
        `${opponent} at the net`,
      );
    }

    // Hard nearly always hits past you from there anyway.
    assert.ok(past("normal", 380, 150) > past("normal", 380, 380) + 0.08);
    assert.ok(past("hard", 380, 150) >= past("hard", 380, 380));
    assert.equal(past("easy", 380, 150), past("easy", 380, 380));
  },
);

test("it plays drop shots when you stand far back, and lobs when you are at the net", () => {
  const kinds = (setup, style) =>
    shots(brain("normal", style), { you: you(setup) }).map(({ kind }) => kind);

  assert.ok(kinds({ vy: 420 }, { drop: 3 }).includes("drop"));
  assert.ok(kinds({ vy: 100 }).includes("lob"));
  assert.ok(!kinds({ vy: 380 }).includes("lob"));
});

test("it learns where you like to hit and to serve, and leans that way", () => {
  const moves = (times) => {
    const mind = brain();

    for (let i = 0; i < times; i++) {
      mind.watch(you(), -150);
      mind.watch(you(), -20, 1); // the right part of the left service box
    }

    return {
      x: mind.stand({ you: you(), foot: 3, speed: 30, at_net: 0 }).x,
      lean: mind.lean(1),
      saw: mind.watch(you(), -150),
    };
  };

  const [learned, fresh] = [moves(8), moves(0)];

  assert.ok(learned.x < fresh.x, `${learned.x} ${fresh.x}`);
  assert.ok(learned.lean > 15 && learned.saw);
  assert.deepEqual([fresh.lean, fresh.saw], [0, false]);
});

test("being stretched, rushed or tired makes its aim worse", () => {
  const calm = { stretch: 0, late: 0, tired: 0 };

  for (const opponent of Object.keys(STRENGTHS)) {
    const { strain } = brain(opponent);

    assert.equal(strain(calm), 1);
    for (const key of Object.keys(calm))
      assert.ok(strain({ ...calm, [key]: 1 }) > 1.15, `${opponent} ${key}`);
  }
});

test("its serves stay mixed: no third of the box gets nearly all or nearly none", () => {
  for (const opponent of Object.keys(STRENGTHS)) {
    const counts = [0, 0, 0];

    for (const { x } of shots(
      brain(opponent),
      { you: you({ vx: 120 }), serve_pos: 1 },
      600,
    ))
      counts[Math.min(2, Math.max(0, Math.floor(x / 60)))]++;
    assert.ok(
      counts.every((n) => n > 60 && n < 420),
      `${opponent}: ${counts}`,
    );
  }
});

test("it runs to where the ball can be hit, and sees a ball that lands out", () => {
  const mind = brain();

  const from_you = (x, y) => {
    const steps = Math.hypot(x, y - 360) / 23;

    return {
      vx: 0,
      vy: 360,
      vh: 40,
      down: 0,
      spin: 6,
      kick: 1,
      ax: x / steps,
      ay: (y - 360) / steps,
      up: ((steps * (steps - 1) * 0.8) / 2 - 40) / steps,
    };
  };

  const wide = mind.chase({
    ball: from_you(120, -300),
    me: me({ vy: -370 }),
    foot: 7,
    more_reach: 0,
    fore: -1,
  });

  assert.ok(wide.x > 60 && wide.y < -300, JSON.stringify(wide));
  const out = mind.chase({
    ball: from_you(0, -400),
    me: me({ vy: -370 }),
    foot: 7,
    more_reach: 0,
    fore: -1,
  });

  assert.ok(out.landing.vy < -380);
});

const share = (list, test) => list.filter(test).length / list.length;
const is = (kind) => (shot) => shot.kind === kind;

test("some players have shots of their own, each with its stroke", () => {
  const kinds = (style, stroke) =>
    shots(brain("normal", style), { you: you({ weak: -1 }), stroke });
  const heavy = kinds(STYLES.NADAL, "fore"),
    slice = kinds(STYLES.FEDERER, "back");

  assert.ok(
    share(heavy, is("heavy")) > 0.4 &&
      heavy.every(({ kind, kick }) => kind !== "heavy" || kick > 1),
  );
  assert.ok(share(slice, is("slice")) > 0.2);
  assert.equal(
    share(kinds(STYLES.NADAL, "back"), is("heavy")) +
      share(kinds(STYLES.FEDERER, "fore"), is("slice")),
    0,
  );
  assert.ok(
    share(kinds(STYLES.ALCARAZ), is("drop")) >
      3 * share(kinds(STYLES.OSAKA), is("drop")),
  );
});

test("each player serves where they do in real life", () => {
  const zones = (name, serve_pos) => {
    const list = shots(
      brain("normal", STYLES[name]),
      { you: you(), serve_pos },
      600,
    );

    return [100, 50, -20].map((low, i) =>
      share(
        list,
        ({ x }) => Math.abs(x) > low && Math.abs(x) <= [999, 100, 50][i],
      ),
    );
  };

  assert.ok(zones("HENIN", -1)[2] > 0.5, "down the middle from the left");
  assert.ok(zones("NADAL", -1)[0] > 0.5, "wide from the left");
  assert.ok(zones("VENUS", 1)[1] > 2 * zones("MEDVEDEV", 1)[1], "at the body");
});

test(
  "a plan is two shots in a row, and it changes when it keeps losing",
  SLOW,
  () => {
    const after = (losses) => {
      let lines = 0,
        slices = 0;
      const mind = brain("normal", STYLES.MURRAY);

      for (let i = 0; i < losses; i++) mind.learn(false);

      for (let i = 0; i < 600; i++) {
        const setup = {
          you: you(),
          me: me(),
          stroke: "back",
          from: 100,
          spread: 0.1,
          try_shot,
        };

        if (mind.aim(setup).kind !== "slice") continue;
        slices++;
        const next = mind.aim(setup);

        if (!next.kind && next.x > 60) lines++;
      }

      return lines / slices;
    };

    const [fresh, losing] = [after(0), after(3)];

    assert.ok(fresh > 2 * losing, `${fresh} ${losing}`);
  },
);

test("it waits for the serve where that player does, and comes closer for a second one", () => {
  const depth = (name, second) =>
    brain("normal", STYLES[name]).return_depth(second);

  assert.ok(
    depth("MEDVEDEV") > depth("MURRAY") && depth("MURRAY") > depth("OSAKA"),
  );
  assert.ok(depth("MEDVEDEV", true) < depth("MEDVEDEV"));
});

test("break points shake some players and lift others", () => {
  const { nerve } = brain("normal", STYLES.OSAKA);

  assert.ok(nerve(true) > 1.1 && nerve(false) < 0.9);
  assert.equal(brain().nerve(true), 1);
});

test("on every level they keep their own special shots", () => {
  for (const level of Object.keys(STRENGTHS)) {
    const often = (name, stroke, kind) =>
      share(
        shots(brain(level, STYLES[name]), { you: you({ vy: 420 }), stroke }),
        is(kind),
      );

    assert.ok(often("ALCARAZ", "fore", "drop") > 0.3, level);
    assert.ok(often("FEDERER", "back", "slice") > 0.6, level);
    assert.ok(often("NADAL", "fore", "heavy") > 0.65, level);
  }
});

test("the more risk a player likes, the nearer the lines it aims", () => {
  for (const level of Object.keys(STRENGTHS)) {
    const widest = (risk) =>
      Math.max(
        ...shots(
          brain(level, { risk }),
          { you: you(), spread: 0.001 },
          100,
        ).map(({ x }) => Math.abs(x)),
      );

    assert.ok(
      widest(0) + 3 < widest(0.5) && widest(0.5) + 3 < widest(1),
      level,
    );
  }
});

test(
  "everyone who starts a plan with a wide shot can hit one, on every level",
  SLOW,
  () => {
    for (const level of Object.keys(STRENGTHS)) {
      for (const [name, style] of Object.entries(STYLES).filter(
        ([, { plans }]) => plans.some(([start]) => start === "wide"),
      )) {
        assert.ok(
          shots(brain(level, style), { you: you({ vx: -140 }) }, 100).some(
            ({ x, wide }) => wide && Math.abs(x) > 60,
          ),
          `${name} ${level}`,
        );
      }
    }
  },
);

test("some wait far behind the baseline and others close to it", () => {
  const waits = (name) =>
    brain("normal", STYLES[name]).stand({ you: you(), foot: 7, speed: 20 }).y;

  assert.ok(waits("MEDVEDEV") < waits("SHARAPOVA") - 130);
});

test("a net player comes in more often than one who stays back", () => {
  const comes = (net) => {
    const mind = brain("normal", { net });

    return share(
      Array.from({ length: 200 }, () => {
        shots(mind, { you: you({ vx: -100, foot: 6 }) }, 1);

        return mind.attack(7);
      }),
      Boolean,
    );
  };

  assert.ok(comes(17) > comes(6) + 0.1, `${comes(17)} ${comes(6)}`);
});

test("the court changes the shots: more drop shots on clay", SLOW, () => {
  const drops = (court) =>
    share(
      shots(
        create_brain({
          opponent: "normal",
          style: STYLES.MEDVEDEV,
          court,
          random: seeded(5),
        }),
        { you: you() },
        2000,
      ),
      is("drop"),
    );

  assert.ok(drops(COURTS.clay) > drops(COURTS.hard));
});

test("a rival comes back with what it learned about you, and can say it", () => {
  const first = brain();

  assert.equal(habit_text(first.memory()), null);
  for (let i = 0; i < 4; i++) first.watch(you(), -150, 1);
  const memory = first.memory();

  assert.match(
    habit_text(memory),
    /^you serve wide from the right \d+ times out of 10$/,
  );
  const next = create_brain({
    opponent: "normal",
    court: COURTS.hard,
    random: seeded(5),
    memory,
  });

  assert.ok(
    next.lean(1) < -10 && next.lean(1) >= first.lean(1),
    `${next.lean(1)} ${first.lean(1)}`,
  );
});
