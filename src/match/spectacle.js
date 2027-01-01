// Effects drawn over the match: a flash at the start, words for special shots, particles and shockwaves,
// a pulse when a point is won, and a gold edge on match point.
// They only draw: the ball, the players, the score and the number of steps stay the same.
import { is_save } from "../figure/reach.js";
import { lettering, start, write } from "../ink.js";
import { game_point } from "../score.js";
import { clamp, seeded } from "../util.js";
import { on_line, SMASH } from "./physics.js";
import { EVERYWHERE, SCREEN } from "./stage.js";
import { is_ace, on_match_point } from "./states.js";

const SPECTACLE = Object.freeze({
  SAFE_TOP: 64,
  CALLOUT_X: 155, // from the middle, to a corner behind the far baseline
  CALLOUT_Y: 84,
  MAX_PARTICLES: 60,
  MAX_RINGS: 6,
  BURST_NORMAL: 14,
  BURST_SMASH: 22,
  OPENING_FLASH_STEPS: 16,
  POINT_PULSE_STEPS: 14,
});

const vig_grads = new WeakMap();

const PALETTE = Object.freeze({
  GOLD: "#ffd23c",
  ORANGE: "#ff7a00",
  CYAN: "#46d3ff",
  WHITE: "#ffffff",
});

function create_particle_pool(max, random) {
  const items = Array.from({ length: max }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 1,
    size: 3,
    color: PALETTE.GOLD,
  }));
  let cursor = 0;

  function spawn(
    x,
    y,
    count,
    color,
    speedMin,
    speedMax,
    sizeMin,
    sizeMax,
    lifeBase,
  ) {
    const n = Math.min(count, max);

    for (let i = 0; i < n; i++) {
      const p = items[cursor];

      cursor = (cursor + 1) % max;
      const angle = (Math.PI * 2 * i) / n + (random() - 0.5) * 0.5;
      const speed = speedMin + random() * (speedMax - speedMin);

      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed - 0.8;
      p.life = p.maxLife = lifeBase + Math.floor(random() * 10);
      p.size = sizeMin + random() * (sizeMax - sizeMin);
      p.color = color;
    }
  }

  function step() {
    for (const p of items) {
      if (!p.active) continue;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.14;
      p.vx *= 0.96;
      if (--p.life <= 0) p.active = false;
    }
  }

  function paint(ctx, world) {
    let any = false;

    for (const p of items)
      if (p.active) {
        any = true;
        break;
      }

    if (!any) return;
    start(ctx, world);
    const prev = ctx.globalCompositeOperation;

    ctx.globalCompositeOperation = "lighter";

    for (const p of items) {
      if (!p.active) continue;
      const alpha = clamp(p.life / p.maxLife, 0, 1);

      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(
        p.x,
        p.y,
        Math.max(1, p.size * (0.4 + 0.6 * alpha)),
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    ctx.globalCompositeOperation = prev;
    ctx.globalAlpha = 1;
  }

  const activeCount = () =>
    items.reduce((sum, p) => sum + (p.active ? 1 : 0), 0);

  const clear = () => {
    for (const p of items) p.active = false;
  };

  return { spawn, step, paint, activeCount, clear };
}

function create_ring_pool(max) {
  const items = Array.from({ length: max }, () => ({
    active: false,
    x: 0,
    y: 0,
    r: 8,
    maxR: 80,
    life: 0,
    maxLife: 1,
    color: PALETTE.GOLD,
  }));
  let cursor = 0;

  function spawn(x, y, maxR, color, life) {
    const ring = items[cursor];

    cursor = (cursor + 1) % max;
    Object.assign(ring, {
      active: true,
      x,
      y,
      r: 10,
      maxR,
      life,
      maxLife: life,
      color,
    });
  }

  function step() {
    for (const ring of items) {
      if (!ring.active) continue;
      ring.life--;
      const progress = 1 - ring.life / ring.maxLife;

      ring.r = 10 + (ring.maxR - 10) * (1 - (1 - progress) ** 3);
      if (ring.life <= 0) ring.active = false;
    }
  }

  function paint(ctx, world) {
    let any = false;

    for (const ring of items)
      if (ring.active) {
        any = true;
        break;
      }

    if (!any) return;
    start(ctx, world);

    for (const ring of items) {
      if (!ring.active) continue;
      const alpha = clamp(ring.life / ring.maxLife, 0, 1);

      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1, 5 * alpha);
      ctx.beginPath();
      ctx.ellipse(ring.x, ring.y, ring.r, ring.r * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.globalAlpha = 1;
  }

  const clear = () => {
    for (const ring of items) ring.active = false;
  };

  return { spawn, step, paint, clear };
}

export function create_spectacle(t) {
  // The particles have random numbers of their own, so that the match plays the same with effects on or off.
  const random = seeded(1337);
  const players = [t.mcPlayer0, t.mcPlayer1];
  const particles = create_particle_pool(SPECTACLE.MAX_PARTICLES, random);
  const rings = create_ring_pool(SPECTACLE.MAX_RINGS);

  let openingFlash = SPECTACLE.OPENING_FLASH_STEPS;
  let pulseSteps = 0;
  let pulseColor = PALETTE.GOLD;
  let banner = null; // { text, sub, x, y, size, life, maxLife, kind, opening }
  let clock = 0;
  let lastCallout = "";
  let pointBannerShown = false;

  // The corner away from the opponent, so that play goes on clear of the words.
  const corner_x = () =>
    SCREEN.x + (t.mcPlayer1._x > SCREEN.x ? -1 : 1) * SPECTACLE.CALLOUT_X;

  function show_banner(
    text,
    {
      sub = "",
      x = corner_x(),
      y = SPECTACLE.CALLOUT_Y,
      size,
      steps,
      kind = true,
      opening = false,
    },
  ) {
    lastCallout = text;
    banner = {
      text,
      sub,
      x,
      y,
      size,
      life: steps,
      maxLife: steps,
      kind,
      opening,
    };
  }

  function ball_pos() {
    return [
      clamp(t.mcBall._x, 30, 570),
      clamp(t.mcBall._y, SPECTACLE.SAFE_TOP, 540),
    ];
  }

  let started = false;

  // An effect as the match starts, so that promo clips do not begin on a still picture.
  show_banner("PLAY!", {
    x: SCREEN.x,
    y: 215,
    size: 54,
    steps: 26,
    opening: true,
  });

  t.spectacle_state = () => ({
    lastCallout,
    particles: particles.activeCount(),
  });

  function pulse(winner) {
    pulseSteps = SPECTACLE.POINT_PULSE_STEPS;
    pulseColor = winner === 0 ? PALETTE.GOLD : PALETTE.CYAN;
  }

  function check_point_tension() {
    if (pointBannerShown || t.rally_cnt > 0 || t.play_result) return;

    if (on_match_point(t)) {
      pointBannerShown = true;
      show_banner("MATCH POINT!", { size: 38, steps: 42 });

      return;
    }

    if (game_point(t.point, t.receiver)) {
      pointBannerShown = true;
      show_banner("BREAK POINT!", { size: 34, steps: 36, kind: "flash" });
    }
  }

  return {
    new_point() {
      if (started) {
        // A replay holds the match still, so what it interrupted would go on in the next game.
        banner = null;
        pulseSteps = 0;
        particles.clear();
        rings.clear();
      }

      started = true;
      pointBannerShown = false;
      check_point_tension();
    },

    dived() {
      show_banner("DIVE!", { size: 42, steps: 34 });
    },

    struck({ side, perfect }) {
      const rally = t.rally_cnt || 0;
      const mc = players[side];
      const [bx, by] = ball_pos();
      const smash = mc.stroke_type === SMASH && rally > 1;

      if (perfect && side === 0)
        show_banner("PERFECT!", { size: 26, steps: 26 });

      if (smash) {
        show_banner("SMASH!", { size: 36, steps: 26 });
        particles.spawn(
          bx,
          by,
          SPECTACLE.BURST_SMASH,
          PALETTE.ORANGE,
          2.2,
          6.2,
          3,
          6,
          18,
        );
        particles.spawn(
          bx,
          by,
          Math.floor(SPECTACLE.BURST_NORMAL / 2),
          PALETTE.GOLD,
          1.5,
          4.2,
          2,
          4,
          14,
        );
        rings.spawn(bx, by, 72, PALETTE.ORANGE, 16);
      } else if (is_save(mc.motion)) {
        if (!mc.dive)
          show_banner("CLUTCH SAVE!", { size: 22, steps: 24, kind: "flash" });
        particles.spawn(
          bx,
          by,
          SPECTACLE.BURST_NORMAL,
          PALETTE.CYAN,
          1.6,
          4.8,
          2,
          4.5,
          16,
        );
        rings.spawn(bx, by, 52, PALETTE.CYAN, 15);
      }
    },

    bounced() {
      const [bx, by] = ball_pos();

      if (
        t.mcBall.bound === 1 &&
        !t.play_result &&
        on_line(t.mcBall, t.rally_cnt <= 1)
      ) {
        show_banner("ON THE LINE!", { size: 22, steps: 24, kind: "flash" });
        particles.spawn(
          bx,
          by,
          SPECTACLE.BURST_NORMAL,
          PALETTE.WHITE,
          1.2,
          3.8,
          2,
          4,
          14,
        );
        rings.spawn(bx, by, 44, PALETTE.WHITE, 14);
      }
    },

    result(res) {
      if (is_ace(t, res)) {
        const { serve } = t.record;

        show_banner("ACE!", {
          sub: `${serve} KM/H`,
          x: SCREEN.x,
          y: 175,
          size: 50,
          steps: 42,
        });
        const [bx, by] = ball_pos();

        particles.spawn(
          bx,
          by,
          SPECTACLE.BURST_SMASH,
          PALETTE.GOLD,
          2.4,
          6.8,
          2.5,
          5.5,
          22,
        );
        rings.spawn(bx, by, 92, PALETTE.GOLD, 20);
      }
    },

    point() {
      pulse(t.play_winner);
    },

    game() {
      pulse(t.game_winner);
    },

    moved() {
      clock++;
      if (openingFlash > 0) openingFlash--;
      if (pulseSteps > 0) pulseSteps--;
      if (banner && --banner.life <= 0) banner = null;
      particles.step();
      rings.step();
      check_point_tension();
    },

    // Behind the players and the ball, so that no word ever hides the ball.
    paint_words(ctx, world, part) {
      const showBanner =
        banner &&
        (!banner.opening ||
          (t.rally_cnt === 0 && !t.play_result && !t.mcBall.moving));

      if (showBanner) {
        start(ctx, world);
        const elapsed = banner.maxLife - banner.life + part;
        const enterT = Math.min(1, elapsed / 6);
        const exitT = banner.life < 9 ? banner.life / 9 : 1;
        const scale =
          enterT < 1
            ? 1.85 - 0.85 * (1 - (1 - enterT) ** 3)
            : 1 + 0.04 * Math.sin(elapsed * 0.45);
        const lift = Math.min(18, elapsed * 0.55);

        ctx.save();
        ctx.globalAlpha = clamp(exitT, 0, 1);
        ctx.translate(banner.x, banner.y - lift);
        ctx.scale(scale, scale);
        lettering(ctx, [{ c: banner.text, x: 0, y: 0 }], banner.size, {
          kind: banner.kind,
        });

        if (banner.sub) {
          write(ctx, banner.sub, 0, 22, {
            size: 15,
            align: "center",
            color: PALETTE.WHITE,
          });
        }

        ctx.restore();
        ctx.globalAlpha = 1;
      }
    },

    paint(ctx, world, part) {
      start(ctx, world);

      if (on_match_point(t) && !t.play_result) {
        const beat = 0.5 + 0.5 * Math.sin((clock + part) * 0.28);
        let vig = vig_grads.get(ctx);

        if (!vig) {
          vig = ctx.createRadialGradient(300, 300, 175, 300, 300, 420);
          vig.addColorStop(0, "rgba(255, 210, 60, 0)");
          vig.addColorStop(1, "rgba(255, 190, 30, 1)");
          vig_grads.set(ctx, vig);
        }

        ctx.globalAlpha = 0.08 + 0.14 * beat;
        ctx.fillStyle = vig;
        ctx.fillRect(...EVERYWHERE);
        ctx.globalAlpha = 1;
      }

      if (openingFlash > 0) {
        const alpha =
          (openingFlash / SPECTACLE.OPENING_FLASH_STEPS) ** 2 * 0.36;

        ctx.fillStyle = `rgba(255, 250, 215, ${alpha.toFixed(3)})`;
        ctx.fillRect(...EVERYWHERE);
      }

      if (pulseSteps > 0) {
        const alpha = (pulseSteps / SPECTACLE.POINT_PULSE_STEPS) * 0.18;

        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = alpha;
        ctx.fillStyle = pulseColor;
        ctx.fillRect(...EVERYWHERE);
        ctx.restore();
      }

      rings.paint(ctx, world);
      particles.paint(ctx, world);
    },
  };
}
