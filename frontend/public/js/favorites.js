// Favorites store. Favorites are kept in the browser (localStorage) per
// signed-in user, which is the "local mock state" of this prototype. The
// backend only does login.

import { isKnownPage } from './catalog.js';

/** New users start with the favorites shown in the Figma design. */
export const DEFAULT_FAVORITES = Object.freeze(['credit-point', 'online-catalog', 'my-final-project']);

export const STORAGE_PREFIX = 'cedx.favorites.v1:';
const MAX_FAVORITES = 100;

export function storageKey(username) {
  return STORAGE_PREFIX + username;
}

/**
 * @param {object} options
 * @param {string} options.username  Signed-in user; each user has their own list.
 * @param {Storage} [options.storage] localStorage. If it is missing or throws,
 *   the store still works, in memory only.
 */
export function createFavoritesStore({ username, storage, isKnown = isKnownPage, defaults = DEFAULT_FAVORITES }) {
  const key = storageKey(username);
  const listeners = new Set();
  let ids = load();

  // Anything unreadable (missing, corrupt, wrong shape, storage blocked) is
  // treated like a new user. Unknown ids and duplicates are dropped.
  function load() {
    let raw = null;
    try {
      raw = storage ? storage.getItem(key) : null;
    } catch {
      raw = null;
    }
    let parsed = null;
    if (raw !== null) {
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = null;
      }
    }
    const source = Array.isArray(parsed) ? parsed : defaults;
    return [...new Set(source.filter((id) => isKnown(id)))].slice(0, MAX_FAVORITES);
  }

  function persist() {
    try {
      if (storage) storage.setItem(key, JSON.stringify(ids));
    } catch {
      // Storage full or blocked: keep working in memory for this visit.
    }
  }

  function changed() {
    persist();
    notify();
  }

  function notify() {
    for (const listener of listeners) listener(list());
  }

  function list() {
    return [...ids];
  }

  function has(id) {
    return ids.includes(id);
  }

  /** Adds a page. `index` puts it back where it was (used by Undo). */
  function add(id, index = ids.length) {
    if (!isKnown(id) || has(id) || ids.length >= MAX_FAVORITES) return false;
    const at = Math.min(Math.max(0, index), ids.length);
    ids = [...ids.slice(0, at), id, ...ids.slice(at)];
    changed();
    return true;
  }

  /** Removes a page and returns the position it had, or -1. */
  function remove(id) {
    const index = ids.indexOf(id);
    if (index === -1) return -1;
    ids = ids.filter((other) => other !== id);
    changed();
    return index;
  }

  /**
   * AFL3-22: puts a saved page at `toIndex` (clamped to the list). Returns
   * the position it had, or -1 if the page is unknown or already there.
   */
  function move(id, toIndex) {
    const from = ids.indexOf(id);
    if (from === -1) return -1;
    const to = Math.min(Math.max(0, toIndex), ids.length - 1);
    if (to === from) return -1;
    const rest = ids.filter((other) => other !== id);
    ids = [...rest.slice(0, to), id, ...rest.slice(to)];
    changed();
    return from;
  }

  function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  /** Picks up a change made in another tab (the window "storage" event). */
  function handleStorageEvent(event) {
    if (event.key !== key && event.key !== null) return;
    ids = load();
    notify();
  }

  return { key, list, has, add, remove, move, subscribe, handleStorageEvent };
}
