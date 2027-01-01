// The browser's storage, which can be blocked. `storage` is a function, as only reading `localStorage` can already fail.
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
