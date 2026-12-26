// Single capability-check seam for additive gateable features (monetization-agnostic).
// All gateables are silver/gold tier extras and MUST degrade cleanly when locked.
// Returns false by default so free gameplay stays identical until wired to a provider.

export const GATEABLES = Object.freeze({
  premium_outfits: Object.freeze({
    key: 'premium_outfits',
    name: 'Pro Kit Pack',
    tier: 'silver',
    description: 'Three extra outfits: CYBER, NEON, and PLATINUM',
  }),
  custom_ball_trails: Object.freeze({
    key: 'custom_ball_trails',
    name: 'Cosmic Ball Trails',
    tier: 'gold',
    description: 'Dynamic gold and cosmic ball trails on long rallies',
  }),
  rematch_second_chance: Object.freeze({
    key: 'rematch_second_chance',
    name: 'Tournament Rematch',
    tier: 'silver',
    description: 'One instant rematch per tournament after a defeat',
  }),
});

let resolver = () => false;

// Allows monetization SDKs or tests to override entitlement checks from one seam.
export function setEntitlementResolver(fn) {
  resolver = typeof fn === 'function' ? fn : () => false;
}

export function resetEntitlementResolver() {
  resolver = () => false;
}

export function isEntitled(key) {
  if (!(key in GATEABLES)) return false;
  try {
    return Boolean(resolver(key));
  } catch {
    return false;
  }
}

export function entitlementSnapshot() {
  return {
    premium_outfits: isEntitled('premium_outfits'),
    custom_ball_trails: isEntitled('custom_ball_trails'),
    rematch_second_chance: isEntitled('rematch_second_chance'),
  };
}
