// Can be blocked. `storage` is a function: even reading `localStorage` can fail.
export function read(storage, key) {
  try {
    return JSON.parse(storage().getItem(key));
  } catch {
    return null;
  }
}

export function write(storage, key, value) {
  try {
    storage().setItem(key, JSON.stringify(value));
  } catch {
    /* blocked: it lasts until the page closes */
  }
}
