// Shared setup for signed-in pages: who is signed in, the header greeting,
// Log out, the favorites store, the toast region and the two drawers.

import { createApi } from './api.js';
import { createFavoritesStore } from './favorites.js';
import { createMenus } from './menus.js';
import { createToaster } from './toast.js';

export const LOGIN_PAGE = '/login.html';

export function greetingFor(date) {
  const hour = date.getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** "bima01" → "BI" (the users table has no display name). */
export function initialsFor(username) {
  const letters = username.replace(/[^A-Za-z]/g, '');
  return (letters || username).slice(0, 2).toUpperCase();
}

function browserStorage() {
  try {
    return window.localStorage;
  } catch {
    return null; // storage disabled: favorites stay in memory
  }
}

/**
 * @returns {Promise<null | {username: string, store: object, toaster: object, menus: object}>}
 *   null when nobody is signed in (the page is then sent to the login page).
 */
export async function initShell({
  api = createApi(),
  storage = browserStorage(),
  location = window.location,
  timers = window,
  now = () => new Date(),
  currentPageId = null,
} = {}) {
  let me;
  try {
    me = await api.me();
  } catch (error) {
    if (error.status === 401) {
      location.replace(LOGIN_PAGE);
      return null;
    }
    throw error;
  }
  const { username } = me;

  for (const el of document.querySelectorAll('[data-username]')) el.textContent = `Hi, ${username}`;
  for (const el of document.querySelectorAll('[data-initials]')) el.textContent = initialsFor(username);
  for (const el of document.querySelectorAll('[data-greeting]')) el.textContent = greetingFor(now());

  const store = createFavoritesStore({ username, storage });
  window.addEventListener('storage', (event) => store.handleStorageEvent(event));

  const toaster = createToaster(document.querySelector('[data-toast-region]'), { timers });
  const menus = createMenus({ store, currentPageId, timers });

  for (const button of document.querySelectorAll('[data-open]')) {
    button.addEventListener('click', () => {
      if (button.dataset.open === 'main-menu') menus.openMain(button);
      if (button.dataset.open === 'favorite-menu') menus.openFavorites(button);
    });
  }

  for (const button of document.querySelectorAll('[data-logout]')) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await api.logout();
        location.replace(LOGIN_PAGE);
      } catch {
        button.disabled = false;
        toaster.show({ message: 'Could not log out. Please try again.' });
      }
    });
  }

  return { username, store, toaster, menus };
}
