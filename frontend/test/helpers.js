// Test helpers: load a real page from public/ into jsdom, plus fakes for
// storage, timers, location and the API. node --test runs every test file
// in its own process, so setting globals here does not leak between files.

import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const PUBLIC_DIR = new URL('../public/', import.meta.url);

/** Loads public/<file> (scripts are not run) and makes it the global document. */
export function loadPage(file, { url = `http://localhost:8080/${file}` } = {}) {
  const html = readFileSync(new URL(file, PUBLIC_DIR), 'utf8');
  const dom = new JSDOM(html, { url, pretendToBeVisual: true });
  const { window } = dom;

  // jsdom has <dialog> but not showModal()/close().
  const dialog = window.HTMLDialogElement.prototype;
  if (typeof dialog.showModal !== 'function') {
    dialog.showModal = function showModal() {
      this.open = true;
    };
    dialog.close = function close() {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new window.Event('close'));
    };
  }

  globalThis.window = window;
  globalThis.document = window.document;
  return dom;
}

export function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    clear: () => data.clear(),
    dump: () => Object.fromEntries(data),
  };
}

/** setTimeout/clearTimeout that only run when the test calls tick(ms). */
export function fakeTimers() {
  let now = 0;
  let nextId = 1;
  const tasks = new Map();
  return {
    setTimeout(fn, ms = 0) {
      const id = nextId++;
      tasks.set(id, { fn, at: now + ms });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
    tick(ms) {
      now += ms;
      for (const [id, task] of [...tasks].sort((a, b) => a[1].at - b[1].at)) {
        if (task.at <= now && tasks.has(id)) {
          tasks.delete(id);
          task.fn();
        }
      }
    },
    get pending() {
      return tasks.size;
    },
  };
}

export function fakeLocation(href = 'http://localhost:8080/') {
  const url = new URL(href);
  return {
    href: url.href,
    search: url.search,
    replaced: [],
    replace(to) {
      this.replaced.push(to);
    },
  };
}

export class FakeApiError extends Error {
  constructor(status, message = 'error', retryAfterSeconds = null) {
    super(message);
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export function fakeApi({ username = 'bima01', meError = null, logoutError = null, login } = {}) {
  const calls = [];
  return {
    calls,
    async me() {
      calls.push(['me']);
      if (meError) throw meError;
      return { username };
    },
    async logout() {
      calls.push(['logout']);
      if (logoutError) throw logoutError;
      return null;
    },
    async login(user, password) {
      calls.push(['login', user, password]);
      if (login) return login(user, password);
      return { username: user };
    },
  };
}

/** Lets pending promise callbacks run. */
export const flush = () => new Promise((resolve) => setImmediate(resolve));
