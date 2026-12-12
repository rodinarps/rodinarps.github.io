/** The small part of `localStorage` we use, so tests can pass in a fake. */

/** `localStorage` can throw just by being touched (blocked cookies, some private modes). */
export function getBrowserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
