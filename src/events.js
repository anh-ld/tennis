// Lightweight pub/sub EventBus with domain:action event names and error isolation.
export const Events = Object.freeze({
  MATCH_STARTED: 'match:started',
  MATCH_STRUCK: 'match:struck',
  MATCH_BOUNCED: 'match:bounced',
  MATCH_POINT: 'match:point',
  MATCH_GAME: 'match:game',
  MATCH_OVER: 'match:over',
  SPECTACLE_HIT: 'spectacle:hit',
  SPECTACLE_ACE: 'spectacle:ace',
  SPECTACLE_SMASH: 'spectacle:smash',
  SPECTACLE_LINE: 'spectacle:line',
  SPECTACLE_SAVE: 'spectacle:save',
  AUDIO_TOGGLE_MUTE: 'audio:toggle_mute',
  ENTITLEMENT_CHECKED: 'entitlement:checked',
});

export function create_bus() {
  const listeners = new Map();

  function on(event, handler) {
    if (typeof handler !== 'function') return () => {};
    let bucket = listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      listeners.set(event, bucket);
    }
    bucket.add(handler);
    return () => off(event, handler);
  }

  function off(event, handler) {
    listeners.get(event)?.delete(handler);
  }

  function emit(event, payload) {
    const bucket = listeners.get(event);
    if (!bucket) return;
    for (const handler of [...bucket]) {
      try {
        handler(payload);
      } catch (error) {
        console.warn(`Event handler failed for "${event}"`, error);
      }
    }
  }

  function clear() {
    listeners.clear();
  }

  return { on, off, emit, clear };
}
