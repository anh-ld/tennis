// Lets parts of the game tell each other what happened. A handler that fails is logged, and the others still run.
export const Events = Object.freeze({
  MATCH_POINT: "match:point",
  MATCH_ACE: "match:ace",
  MATCH_GAME: "match:game",
  MATCH_OVER: "match:over",
});

export function create_bus() {
  const listeners = new Map();

  function on(event, handler) {
    let bucket = listeners.get(event);

    if (!bucket) {
      bucket = new Set();
      listeners.set(event, bucket);
    }

    bucket.add(handler);

    return () => bucket.delete(handler);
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

  return { on, emit };
}
