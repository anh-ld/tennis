// Is an extra unlocked? Any payment provider. Silver or gold tier; the game MUST work when locked. false until a
// provider connects.

export const GATEABLES = Object.freeze({
  premium_outfits: Object.freeze({
    name: "Pro Kit Pack",
    tier: "silver",
    description: "Three extra outfits: CYBER, NEON, and PLATINUM",
  }),
  custom_ball_trails: Object.freeze({
    name: "Cosmic Ball Trails",
    tier: "gold",
    description: "Dynamic gold and cosmic ball trails on long rallies",
  }),
});

let resolver = () => false;

// For a payment SDK or tests.
export function setEntitlementResolver(fn) {
  resolver = typeof fn === "function" ? fn : () => false;
}

export function isEntitled(key) {
  if (!(key in GATEABLES)) return false;

  try {
    return Boolean(resolver(key));
  } catch {
    return false;
  }
}

export const entitlementSnapshot = () =>
  Object.fromEntries(
    Object.keys(GATEABLES).map((key) => [key, isEntitled(key)]),
  );
