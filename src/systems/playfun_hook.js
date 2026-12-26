// Non-blocking Play.fun (OpenGameProtocol) browser SDK adapter.
// Inactive no-op unless both <meta name="x-ogp-key"> and window.__PLAYFUN_GAME_ID__ are set.
import { Events } from '../events.js';

export const PLAYFUN_POINTS = Object.freeze({
  POINT_WON: 10,
  ACE: 25,
  GAME_WON: 50,
  MATCH_WON: 150,
});

export async function initPlayFun(bus, env = globalThis) {
  const doc = env.document;
  const metaKey = doc?.querySelector?.('meta[name="x-ogp-key"]')?.getAttribute?.('content')?.trim();
  const gameId = env.__PLAYFUN_GAME_ID__;
  if (!metaKey || !gameId || metaKey.startsWith('<')) return null;

  const SDKClass = typeof env.PlayFunSDK === 'function'
    ? env.PlayFunSDK
    : typeof env.OpenGameSDK === 'function'
      ? env.OpenGameSDK
      : null;
  if (!SDKClass) return null;

  const sdk = new SDKClass({ gameId, ui: { usePointsWidget: true } });
  await sdk.init();

  const add = (points) => {
    if (points > 0) sdk.addPoints?.(points);
  };
  const save = () => {
    sdk.savePoints?.();
  };

  // Buffer points locally during active play — never call savePoints() mid-rally.
  const offs = [
    bus?.on?.(Events.MATCH_POINT, ({ winner }) => { if (winner === 0) add(PLAYFUN_POINTS.POINT_WON); }),
    bus?.on?.(Events.SPECTACLE_ACE, ({ side }) => { if (side === 0) add(PLAYFUN_POINTS.ACE); }),
    bus?.on?.(Events.MATCH_GAME, ({ winner }) => { if (winner === 0) add(PLAYFUN_POINTS.GAME_WON); }),
    bus?.on?.(Events.MATCH_OVER, ({ won }) => {
      if (won) add(PLAYFUN_POINTS.MATCH_WON);
      // savePoints() may open a blocking modal; invoke only at natural end-of-match break.
      save();
    }),
  ].filter(Boolean);

  env.addEventListener?.('beforeunload', save);

  return {
    sdk,
    dispose() {
      for (const off of offs) off();
      env.removeEventListener?.('beforeunload', save);
    },
  };
}
