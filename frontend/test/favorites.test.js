import assert from 'node:assert/strict';
import { test } from 'node:test';

import { DEFAULT_FAVORITES, createFavoritesStore, storageKey } from '../public/js/favorites.js';
import { memoryStorage } from './helpers.js';

const KEY = storageKey('bima01');

test('a new user starts with the Figma favorites', () => {
  const store = createFavoritesStore({ username: 'bima01', storage: memoryStorage() });
  assert.deepEqual(store.list(), [...DEFAULT_FAVORITES]);
});

test('changes are saved per user and survive a reload', () => {
  const storage = memoryStorage();
  const bima = createFavoritesStore({ username: 'bima01', storage });
  assert.equal(bima.add('ukm-club-registration'), true);
  assert.equal(bima.remove('credit-point'), 0);

  const again = createFavoritesStore({ username: 'bima01', storage });
  assert.deepEqual(again.list(), ['online-catalog', 'my-final-project', 'ukm-club-registration']);
  assert.deepEqual(JSON.parse(storage.getItem(KEY)), again.list());

  const other = createFavoritesStore({ username: 'student02', storage });
  assert.deepEqual(other.list(), [...DEFAULT_FAVORITES], 'another user is not affected');
});

test('add ignores unknown pages and duplicates; remove reports the old position', () => {
  const store = createFavoritesStore({ username: 'bima01', storage: memoryStorage() });
  assert.equal(store.add('not-a-page'), false);
  assert.equal(store.add('__proto__'), false);
  assert.equal(store.add('online-catalog'), false);
  assert.equal(store.remove('online-catalog'), 1);
  assert.equal(store.remove('online-catalog'), -1);
  assert.equal(store.add('online-catalog', 1), true, 'Undo puts it back where it was');
  assert.deepEqual(store.list(), [...DEFAULT_FAVORITES]);
});

test('corrupted or tampered storage is cleaned up', () => {
  const cases = [
    ['{not json', [...DEFAULT_FAVORITES]],
    ['{"a":1}', [...DEFAULT_FAVORITES]],
    ['null', [...DEFAULT_FAVORITES]],
    ['["online-catalog","online-catalog","nope",42,{"x":1},"survey"]', ['online-catalog', 'survey']],
    ['[]', []],
  ];
  for (const [raw, expected] of cases) {
    const store = createFavoritesStore({ username: 'bima01', storage: memoryStorage({ [KEY]: raw }) });
    assert.deepEqual(store.list(), expected, raw);
  }
});

test('works in memory when storage is blocked or full', () => {
  const blocked = {
    getItem() {
      throw new Error('SecurityError');
    },
    setItem() {
      throw new Error('QuotaExceededError');
    },
  };
  const store = createFavoritesStore({ username: 'bima01', storage: blocked });
  assert.deepEqual(store.list(), [...DEFAULT_FAVORITES]);
  assert.equal(store.add('survey'), true);
  assert.equal(store.has('survey'), true);

  const noStorage = createFavoritesStore({ username: 'bima01', storage: null });
  assert.equal(noStorage.add('survey'), true);
});

test('subscribers hear every change, including ones from another tab', () => {
  const storage = memoryStorage();
  const store = createFavoritesStore({ username: 'bima01', storage });
  const seen = [];
  const stop = store.subscribe((ids) => seen.push(ids));

  store.add('survey');
  store.remove('survey');
  assert.equal(seen.length, 2);

  // Another tab saved a different list for this user.
  storage.setItem(KEY, JSON.stringify(['grades']));
  store.handleStorageEvent({ key: storageKey('someone-else') });
  assert.equal(seen.length, 2, 'other keys are ignored');
  store.handleStorageEvent({ key: KEY });
  assert.deepEqual(store.list(), ['grades']);
  assert.deepEqual(seen.at(-1), ['grades']);

  stop();
  store.add('survey');
  assert.equal(seen.length, 3);
});
