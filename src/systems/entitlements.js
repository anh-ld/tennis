// The one place that says whether an extra feature is unlocked, whatever payment provider is used.
// All of them are silver or gold tier extras, and the game MUST still work when they are locked.
// The answer is false until a provider is connected, so the free game stays the same.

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

// Lets a payment SDK or a test replace the check.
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
