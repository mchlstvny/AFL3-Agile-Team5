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

// ------------------------------------- AFL3-9: save pages from the Main Menu

const rowOf = (main, id) => main.querySelector(`a.menu__item[data-page-id="${id}"]`).closest('li');
const starOf = (main, id) => rowOf(main, id).querySelector('.star--menu');
const noteOf = (main, id) => rowOf(main, id).querySelector('a .visually-hidden');
const statusOf = (main) => main.querySelector('[role="status"]');

test('AFL3-9: every page row has one star button; other rows have none', () => {
  const { main, store } = setup();
  assert.equal(main.querySelectorAll('.star').length, PAGES.size);
  for (const [id, page] of PAGES) {
    const link = rowOf(main, id).querySelector('a.menu__item');
    const star = starOf(main, id);
    assert.ok(star, `${id} has a star`);
    assert.equal(star.tagName, 'BUTTON', 'native button: Tab, Enter and Space work');
    assert.equal(star.getAttribute('type'), 'button');
    assert.equal(star.disabled, false);
    assert.equal(star.hasAttribute('tabindex'), false);
    assert.equal(link.contains(star), false, 'the star is beside the link, not inside it');
    assert.equal(star.getAttribute('aria-label'), `Add ${page.title} to Favorites`);
    assert.equal(star.getAttribute('aria-pressed'), String(store.has(id)));
  }
  // The Dashboard row and category rows are not pages to save.
  for (const row of main.querySelectorAll('.menu__row, .menu__item--category')) {
    const siblings = [...row.parentElement.children];
    assert.equal(siblings.some((el) => el.classList.contains('star')), false, `${row.textContent} has no star`);
  }
});

test('AFL3-9: the star saves a page without opening it, and the menu stays open', () => {
  const { main, fav, menus, store } = setup();
  menus.openMain();
  let opened = 0;
  rowOf(main, 'survey').querySelector('a').addEventListener('click', () => {
    opened += 1;
  });
  const star = starOf(main, 'survey');
  assert.equal(star.getAttribute('aria-pressed'), 'false');
  assert.equal(star.querySelector('.star__tip').textContent, 'Add to Favorites');

  star.click();

  assert.equal(opened, 0, 'the click never reaches the row link');
  assert.equal(store.has('survey'), true);
  assert.equal(star.getAttribute('aria-pressed'), 'true', 'CSS shows the filled star');
  assert.equal(star.querySelector('.star__icon--on').getAttribute('src'), '/img/menu-star-filled.svg');
  assert.equal(star.querySelector('.star__tip').textContent, 'Remove from Favorites');
  assert.equal(noteOf(main, 'survey').hidden, false);
  assert.equal(main.open, true, 'the Main Menu stays open');
  assert.equal(statusOf(main).textContent, 'Survey added to My Favorites');

  menus.openFavorites();
  assert.equal(visibleNames(fav).at(-1), 'Survey', 'added at the end of My Favorites');
  menus.openMain();
  assert.equal(statusOf(main).textContent, '', 'the message clears when the menu opens again');
});

test('AFL3-9: the star on a saved page removes it from Favorites', () => {
  const { main, menus, store } = setup();
  menus.openMain();
  const star = starOf(main, 'online-catalog'); // a default favorite, inside Library
  assert.equal(star.getAttribute('aria-pressed'), 'true', 'saved pages always show the filled star');

  star.click();

  assert.equal(store.has('online-catalog'), false);
  assert.deepEqual(store.list(), ['credit-point', 'my-final-project']);
  assert.equal(star.getAttribute('aria-pressed'), 'false');
  assert.equal(star.querySelector('.star__tip').textContent, 'Add to Favorites');
  assert.equal(noteOf(main, 'online-catalog').hidden, true);
  assert.equal(statusOf(main).textContent, 'Online Catalog removed from My Favorites');
  assert.equal(main.open, true);
});

test('AFL3-9: rows inside an expanded category work the same way', () => {
  const { main, store } = setup();
  const ukm = [...main.querySelectorAll('.menu__item--category')].find((b) => b.textContent === 'UKM & CLUB');
  ukm.click();
  assert.equal(ukm.getAttribute('aria-expanded'), 'true');

  starOf(main, 'ukm-club-attendance').click();
  assert.equal(store.has('ukm-club-attendance'), true);
  assert.equal(statusOf(main).textContent, 'UKM/CLUB Attendance for Committee added to My Favorites');
  starOf(main, 'ukm-club-attendance').click();
  assert.equal(store.has('ukm-club-attendance'), false);
});

test('AFL3-9: menu stars follow changes made elsewhere', () => {
  const { main, store } = setup();
  store.add('graduate-profile');
  store.remove('credit-point');
  assert.equal(starOf(main, 'graduate-profile').getAttribute('aria-pressed'), 'true');
  assert.equal(starOf(main, 'credit-point').getAttribute('aria-pressed'), 'false');
  assert.equal(noteOf(main, 'graduate-profile').hidden, false);
  assert.equal(noteOf(main, 'credit-point').hidden, true);
  assert.equal(noteOf(main, 'graduate-profile').textContent, ', in My Favorites');
});

// ------------------------- AFL3-10: My Favorites at the top of the Main Menu

const favCardOf = (main) => main.querySelector('.menu-favs');
const favNames = (main) => [...main.querySelectorAll('.menu-favs__item')].map((a) => a.textContent);
const favEmptyOf = (main) => main.querySelector('.menu-favs__empty');
const seeAllOf = (main) => main.querySelector('.menu-favs__all');

test('AFL3-10: My Favorites sits at the top of the Main Menu with the first 3 favorites', () => {
  const { main } = setup();
  const card = favCardOf(main);
  assert.equal(main.querySelector('.drawer__body').firstElementChild, card, 'above Dashboard and the groups');
  const title = document.getElementById(card.getAttribute('aria-labelledby'));
  assert.equal(title.tagName, 'H3');
  assert.equal(title.textContent, 'My Favorites');

  assert.deepEqual(favNames(main), ['Credit Point', 'Online Catalog', 'My Final Project']);
  const hrefs = [...card.querySelectorAll('.menu-favs__item')].map((a) => a.getAttribute('href'));
  assert.deepEqual(hrefs, ['credit-point', 'online-catalog', 'my-final-project'].map(pageHref), 'each row opens its page');

  assert.equal(card.querySelector('.star'), null, 'saving and removing stay on the page rows below');
  assert.equal(favEmptyOf(main).hidden, true);
  assert.equal(seeAllOf(main).hidden, true, 'exactly 3 saved: nothing more to see');
});

test('AFL3-10: a newly saved page appears in My Favorites straight away', () => {
  const { main, menus, store } = setup({ saved: ['credit-point'] });
  menus.openMain();
  assert.deepEqual(favNames(main), ['Credit Point']);

  starOf(main, 'survey').click(); // the AFL3-9 star on its row below
  assert.deepEqual(favNames(main), ['Credit Point', 'Survey']);

  store.add('online-catalog'); // e.g. saved with the star on the page itself
  assert.deepEqual(favNames(main), ['Credit Point', 'Survey', 'Online Catalog']);
  assert.equal(seeAllOf(main).hidden, true);
});

test('AFL3-10: only the top 3 show; "See all N favorites" opens the Favorite Menu', () => {
  const { main, fav, menus } = setup();
  const opener = document.querySelector('[data-open="main-menu"]');
  opener.focus();
  menus.openMain(opener);

  starOf(main, 'survey').click();
  assert.deepEqual(favNames(main), ['Credit Point', 'Online Catalog', 'My Final Project'], 'the top 3 stay the same');
  const seeAll = seeAllOf(main);
  assert.equal(seeAll.hidden, false);
  assert.equal(seeAll.textContent, 'See all 4 favorites');
  assert.equal(seeAll.getAttribute('type'), 'button');
  assert.equal(seeAll.getAttribute('aria-haspopup'), 'dialog');

  starOf(main, 'online-catalog').click(); // removing one lets the next move up
  assert.deepEqual(favNames(main), ['Credit Point', 'My Final Project', 'Survey']);
  assert.equal(seeAll.hidden, true);

  starOf(main, 'graduate-profile').click();
  starOf(main, 'counseling-appointment').click();
  assert.equal(seeAll.textContent, 'See all 5 favorites');

  seeAll.click();
  assert.equal(main.open, false);
  assert.equal(fav.open, true);
  assert.deepEqual(visibleNames(fav), [
    'Credit Point',
    'My Final Project',
    'Survey',
    'Graduate Profile',
    'Counseling Appointment',
  ]);
  assert.deepEqual(favNames(main), visibleNames(fav).slice(0, 3), 'the card shows the start of the Favorite Menu');

  menus.favorites.close();
  assert.equal(document.activeElement, opener, 'focus goes back to ☰, not into the closed Main Menu');
});

test('AFL3-10: with no favorites, My Favorites says how to add one', () => {
  const { main, store } = setup({ saved: [] });
  assert.equal(favEmptyOf(main).hidden, false);
  assert.equal(favEmptyOf(main).textContent, 'No favorites yet. Select the star next to any page to add it here.');
  assert.equal(main.querySelector('.menu-favs__list').hidden, true);
  assert.equal(seeAllOf(main).hidden, true);

  starOf(main, 'survey').click();
  assert.equal(favEmptyOf(main).hidden, true);
  assert.deepEqual(favNames(main), ['Survey']);

  store.remove('survey');
  assert.equal(favEmptyOf(main).hidden, false);
  assert.deepEqual(favNames(main), []);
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
