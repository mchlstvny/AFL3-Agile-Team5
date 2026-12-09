import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PAGES, pageHref } from '../public/js/catalog.js';
import { createFavoritesStore, storageKey } from '../public/js/favorites.js';
import { createMenus } from '../public/js/menus.js';
import { loadPage, memoryStorage } from './helpers.js';

function setup({ currentPageId = null, saved } = {}) {
  const dom = loadPage(currentPageId ? 'service.html' : 'index.html');
  const storage = memoryStorage(saved ? { [storageKey('bima01')]: JSON.stringify(saved) } : {});
  const store = createFavoritesStore({ username: 'bima01', storage });
  const menus = createMenus({ store, currentPageId });
  return {
    dom,
    store,
    menus,
    main: document.getElementById('main-menu'),
    fav: document.getElementById('favorite-menu'),
  };
}

const visibleNames = (fav) => [...fav.querySelectorAll('.fav__name')].map((el) => el.textContent);

test('the Main Menu links to the Dashboard and every service page', () => {
  const { main } = setup();
  assert.equal(main.tagName, 'DIALOG');
  assert.equal(main.querySelector('.menu__row').getAttribute('href'), '/');
  const links = [...main.querySelectorAll('a.menu__item')];
  assert.equal(links.length, PAGES.size);
  for (const link of links) assert.equal(link.getAttribute('href'), pageHref(link.dataset.pageId));
});

test('groups and categories expand and collapse', () => {
  const { main } = setup();
  const [info, learning, activity] = main.querySelectorAll('.menu__group > .menu__row');
  assert.equal(activity.getAttribute('aria-expanded'), 'true', 'My Activity is open, as in Figma');
  assert.equal(info.getAttribute('aria-expanded'), 'false');
  assert.equal(document.getElementById(info.getAttribute('aria-controls')).hidden, true);

  info.click();
  assert.equal(info.getAttribute('aria-expanded'), 'true');
  assert.equal(document.getElementById(info.getAttribute('aria-controls')).hidden, false);
  assert.ok(learning);

  const library = [...main.querySelectorAll('.menu__item--category')].find((b) => b.textContent === 'Library');
  assert.equal(library.getAttribute('aria-expanded'), 'false');
  library.click();
  assert.equal(library.getAttribute('aria-expanded'), 'true');
  assert.equal(document.getElementById(library.getAttribute('aria-controls')).hidden, false);
});

test('on a service page the menu opens at that page and marks it current', () => {
  const { main } = setup({ currentPageId: 'online-catalog' });
  const current = main.querySelector('[aria-current="page"]');
  assert.equal(current.dataset.pageId, 'online-catalog');
  const library = current.closest('.menu__subitems');
  assert.equal(library.hidden, false);
});

test('saved pages carry a star in the Main Menu, kept in sync with the store', () => {
  const { main, store } = setup();
  const mark = (id) => main.querySelector(`[data-page-id="${id}"] .menu__saved`);
  assert.equal(mark('online-catalog').hidden, false);
  assert.equal(mark('survey').hidden, true);

  store.add('survey');
  store.remove('online-catalog');
  assert.equal(mark('survey').hidden, false);
  assert.equal(mark('online-catalog').hidden, true);
  assert.match(main.querySelector('[data-page-id="survey"]').textContent, /in My Favorites/);
});

test('the Favorite Menu lists favorites in order with their menu paths', () => {
  const { fav, menus } = setup();
  menus.openFavorites();
  assert.equal(fav.open, true);
  assert.deepEqual(visibleNames(fav), ['Credit Point', 'Online Catalog', 'My Final Project']);
  const first = fav.querySelector('.fav__item');
  assert.equal(first.getAttribute('href'), '/service.html?page=credit-point');
  assert.equal(first.querySelector('.fav__path').textContent, ' | My Information > Credit Point');
});

test('the search box filters favorites by name or path', () => {
  const { dom, fav, menus } = setup();
  menus.openFavorites();
  const search = fav.querySelector('#favorite-search');
  assert.equal(fav.querySelector(`label[for="favorite-search"]`).textContent, 'Search favorite menu');

  search.value = 'library';
  search.dispatchEvent(new dom.window.Event('input'));
  assert.deepEqual(visibleNames(fav), ['Online Catalog']);

  search.value = 'zzz';
  search.dispatchEvent(new dom.window.Event('input'));
  assert.deepEqual(visibleNames(fav), []);
  assert.equal(fav.querySelector('.fav__empty').hidden, false);
  assert.equal(fav.querySelector('.fav__empty').textContent, 'No favorites match "zzz".');

  menus.favorites.close();
  menus.openFavorites();
  assert.equal(search.value, '', 'the filter resets when the menu opens again');
  assert.equal(visibleNames(fav).length, 3);
});

test('an empty Favorite Menu explains how to add pages', () => {
  const { fav, menus } = setup({ saved: [] });
  menus.openFavorites();
  assert.equal(fav.querySelector('.fav__empty').textContent, 'No favorites yet. Select the star on any page to add it here.');
  assert.equal(fav.querySelector('.fav__list').hidden, true);
});

test('the ★ tool adds the current page once; it is off on the Dashboard', () => {
  const dashboard = setup();
  assert.equal(dashboard.fav.querySelector('.fav__tool--add').disabled, true);

  const { fav, store } = setup({ currentPageId: 'survey' });
  const add = fav.querySelector('.fav__tool--add');
  assert.equal(add.disabled, false);
  add.click();
  assert.equal(store.has('survey'), true);
  assert.equal(add.disabled, true);
  assert.equal(fav.querySelector('[role="status"]').textContent, 'Survey added to My Favorites');
  assert.deepEqual(visibleNames(fav).at(-1), 'Survey');
});

test('opening one drawer closes the other and focus returns to the opener', () => {
  const { main, fav, menus } = setup();
  const opener = document.querySelector('[data-open="main-menu"]');
  opener.focus();
  menus.openMain(opener);
  assert.equal(main.open, true);
  menus.openFavorites();
  assert.equal(main.open, false);
  assert.equal(fav.open, true);

  menus.favorites.close();
  menus.openMain(opener);
  main.querySelector('.drawer__close').click();
  assert.equal(main.open, false);
  assert.equal(document.activeElement, opener);
});
