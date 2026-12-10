import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PAGES, pageHref } from '../public/js/catalog.js';
import { createFavoritesStore, storageKey } from '../public/js/favorites.js';
import { createMenus } from '../public/js/menus.js';
import { fakeTimers, loadPage, memoryStorage } from './helpers.js';

/** Pass `storage` to load the page again with what an earlier visit saved. */
function setup({ currentPageId = null, saved, storage } = {}) {
  const dom = loadPage(currentPageId ? 'service.html' : 'index.html');
  storage ??= memoryStorage(saved ? { [storageKey('bima01')]: JSON.stringify(saved) } : {});
  const store = createFavoritesStore({ username: 'bima01', storage });
  const timers = fakeTimers();
  const menus = createMenus({ store, currentPageId, timers });
  return {
    dom,
    store,
    storage,
    timers,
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

// -------------------------- AFL3-22: reorder favorites in the Favorite Menu

const FOUR = ['credit-point', 'online-catalog', 'my-final-project', 'counseling-appointment'];
const rowFor = (fav, id) => fav.querySelector(`.fav__item[data-page-id="${id}"]`).closest('li');
const handleFor = (fav, id) => rowFor(fav, id).querySelector('.fav__handle');
const reorderMenuOf = (fav) => fav.querySelector('[role="menu"]');
const menuItems = (fav) => [...reorderMenuOf(fav).querySelectorAll('[role="menuitem"]')];
const menuItem = (fav, label) => menuItems(fav).find((item) => item.textContent === label);
const toastOf = (fav) => fav.querySelector('.toast');
const favStatusOf = (fav) => fav.querySelector('[role="status"]');

function keyDown(dom, key, target = document.activeElement) {
  const event = new dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

function pointer(dom, type, target, clientY, pointerType = 'mouse') {
  const init = { bubbles: true, cancelable: true, clientY, pointerId: 1, pointerType, button: 0 };
  target.dispatchEvent(new dom.window.PointerEvent(type, init));
}

// jsdom has no layout, so give the list and its rows the boxes a browser
// would: rows 32px tall, 4px apart, the list starting at y = 200.
function layOut(fav) {
  const list = fav.querySelector('.fav__list');
  const rows = [...list.querySelectorAll('.fav__row')];
  rows.forEach((row, i) => {
    const top = 200 + i * 36;
    row.getBoundingClientRect = () => ({ top, bottom: top + 32, height: 32, left: 300, right: 800, width: 500 });
  });
  const bottom = 200 + rows.length * 36 - 4;
  list.getBoundingClientRect = () => ({ top: 200, bottom, height: bottom - 200, left: 300, right: 800, width: 500 });
  return rows;
}

test('AFL3-22: every favorite has a reorder handle, except while searching or when alone', () => {
  const { dom, fav, menus } = setup();
  menus.openFavorites();
  const rows = [...fav.querySelectorAll('.fav__list > li')];
  assert.equal(rows.length, 3);
  for (const row of rows) {
    const [handle, link] = row.children;
    const title = link.querySelector('.fav__name').textContent;
    assert.equal(handle.tagName, 'BUTTON', 'native button: Tab, Enter and Space work');
    assert.equal(handle.getAttribute('type'), 'button');
    assert.equal(handle.getAttribute('aria-label'), `Reorder ${title}`);
    assert.equal(handle.getAttribute('aria-haspopup'), 'menu');
    assert.equal(handle.getAttribute('aria-expanded'), 'false');
    assert.equal(link.contains(handle), false, 'the handle is beside the link, not inside it');
    assert.equal(link.getAttribute('draggable'), 'false', 'never dragged as a browser link');
  }
  assert.equal(reorderMenuOf(fav).hidden, true);
  assert.equal(fav.contains(reorderMenuOf(fav)), true, 'inside the dialog, so it is not inert');

  const search = fav.querySelector('#favorite-search');
  search.value = 'o'; // all three match, but the list is still a search result
  search.dispatchEvent(new dom.window.Event('input'));
  assert.equal(visibleNames(fav).length, 3);
  assert.equal(fav.querySelector('.fav__handle'), null, 'no reordering while searching');
  assert.equal(fav.querySelector('.fav__list').classList.contains('fav__list--static'), true);
  search.value = '';
  search.dispatchEvent(new dom.window.Event('input'));
  assert.equal(fav.querySelectorAll('.fav__handle').length, 3);

  const single = setup({ saved: ['survey'] });
  single.menus.openFavorites();
  assert.equal(single.fav.querySelector('.fav__handle'), null, 'one favorite: nothing to reorder');
});

test('AFL3-22: the handle opens a Reorder Menu that works with the keyboard', () => {
  const { dom, fav, menus } = setup();
  menus.openFavorites();
  const handle = handleFor(fav, 'credit-point'); // the first row
  handle.focus();
  handle.click(); // what Enter or Space does on a native button

  const menu = reorderMenuOf(fav);
  assert.equal(menu.hidden, false);
  assert.equal(handle.getAttribute('aria-expanded'), 'true');
  assert.equal(menu.getAttribute('aria-label'), 'Move Credit Point');
  assert.deepEqual(
    menuItems(fav).map((item) => item.textContent),
    ['Move up', 'Move down', 'Move to top', 'Move to bottom'],
  );
  assert.deepEqual(menuItems(fav).map((item) => item.disabled), [true, false, true, false], 'the first row cannot go up');
  assert.equal(document.activeElement, menuItem(fav, 'Move down'), 'focus starts on the first item that works');

  assert.equal(keyDown(dom, 'ArrowDown').defaultPrevented, true);
  assert.equal(document.activeElement, menuItem(fav, 'Move to bottom'), 'arrows skip the items that are off');
  keyDown(dom, 'ArrowDown');
  assert.equal(document.activeElement, menuItem(fav, 'Move down'), 'and wrap around');
  keyDown(dom, 'ArrowUp');
  assert.equal(document.activeElement, menuItem(fav, 'Move to bottom'));
  keyDown(dom, 'Home');
  assert.equal(document.activeElement, menuItem(fav, 'Move down'));

  const escape = keyDown(dom, 'Escape');
  assert.equal(escape.defaultPrevented, true, 'Escape closes the menu, not the Favorite Menu');
  assert.equal(menu.hidden, true);
  assert.equal(handle.getAttribute('aria-expanded'), 'false');
  assert.equal(document.activeElement, handle);
  assert.equal(fav.open, true);

  handle.click();
  const tab = keyDown(dom, 'Tab');
  assert.equal(menu.hidden, true, 'Tab closes it too');
  assert.equal(tab.defaultPrevented, false);
  assert.equal(document.activeElement, handle, 'so Tab moves on from the handle');

  handle.click();
  pointer(dom, 'pointerdown', fav.querySelector('#favorite-search'), 10);
  assert.equal(menu.hidden, true, 'a press anywhere else closes it');

  const last = handleFor(fav, 'my-final-project');
  last.click();
  assert.deepEqual(menuItems(fav).map((item) => item.disabled), [false, true, false, true], 'the last row cannot go down');
  last.click();
  assert.equal(menu.hidden, true, 'the handle closes its own menu');
  assert.equal(document.activeElement, last);
});

test('AFL3-22: Move to top saves the new order, keeps focus and updates My Favorites', () => {
  const { fav, main, menus, store, storage, timers } = setup({ saved: FOUR });
  menus.openFavorites();
  handleFor(fav, 'counseling-appointment').click();
  menuItem(fav, 'Move to top').click();

  const order = ['counseling-appointment', 'credit-point', 'online-catalog', 'my-final-project'];
  assert.deepEqual(store.list(), order);
  assert.deepEqual(visibleNames(fav), ['Counseling Appointment', 'Credit Point', 'Online Catalog', 'My Final Project']);
  assert.equal(reorderMenuOf(fav).hidden, true);
  assert.equal(document.activeElement, handleFor(fav, 'counseling-appointment'), 'focus moves with the row');
  assert.equal(favStatusOf(fav).textContent, 'Counseling Appointment moved to position 1 of 4.');

  const moved = rowFor(fav, 'counseling-appointment');
  assert.equal(moved.classList.contains('fav__row--moved'), true, 'the moved row is highlighted');
  assert.equal(fav.querySelectorAll('.fav__row--moved').length, 1);
  timers.tick(1499);
  assert.equal(moved.classList.contains('fav__row--moved'), true);
  timers.tick(1);
  assert.equal(moved.classList.contains('fav__row--moved'), false, 'for 1.5 s');

  // AFL3-10: the card at the top of the Main Menu shows the new top three.
  assert.deepEqual(favNames(main), ['Counseling Appointment', 'Credit Point', 'Online Catalog']);

  // Saved for this student, so the order is the same after a reload.
  assert.deepEqual(JSON.parse(storage.dump()[storageKey('bima01')]), order);
  const reloaded = setup({ storage });
  reloaded.menus.openFavorites();
  assert.deepEqual(visibleNames(reloaded.fav), ['Counseling Appointment', 'Credit Point', 'Online Catalog', 'My Final Project']);
  assert.deepEqual(favNames(reloaded.main), ['Counseling Appointment', 'Credit Point', 'Online Catalog']);
});

test('AFL3-22: the toast inside the Favorite Menu can undo a move', () => {
  const { fav, main, menus, store } = setup();
  menus.openFavorites();
  handleFor(fav, 'my-final-project').click();
  menuItem(fav, 'Move up').click();
  assert.deepEqual(store.list(), ['credit-point', 'my-final-project', 'online-catalog']);

  const toast = toastOf(fav);
  assert.ok(toast, 'shown inside the dialog: outside it, it would be inert');
  assert.equal(toast.parentElement.getAttribute('aria-live'), 'polite');
  assert.equal(toast.querySelector('.toast__message').textContent, 'Favorites order updated');
  assert.equal(toast.querySelector('.toast__icon').getAttribute('src'), '/img/toast-reorder.svg');
  const undo = toast.querySelector('.toast__action');
  assert.equal(undo.textContent, 'Undo');

  undo.focus();
  undo.click();
  assert.deepEqual(store.list(), ['credit-point', 'online-catalog', 'my-final-project']);
  assert.deepEqual(visibleNames(fav), ['Credit Point', 'Online Catalog', 'My Final Project']);
  assert.deepEqual(favNames(main), ['Credit Point', 'Online Catalog', 'My Final Project']);
  assert.equal(toastOf(fav), null, 'one undo only');
  assert.equal(favStatusOf(fav).textContent, 'My Final Project moved back to position 3 of 3.');
  assert.equal(document.activeElement, handleFor(fav, 'my-final-project'), 'focus is not lost');
  assert.equal(fav.open, true);

  handleFor(fav, 'credit-point').click();
  menuItem(fav, 'Move to bottom').click();
  assert.deepEqual(store.list(), ['online-catalog', 'my-final-project', 'credit-point']);
  assert.ok(toastOf(fav));
  menus.favorites.close();
  assert.equal(toastOf(fav), null, 'closing the Favorite Menu takes its toast away');
});

test('AFL3-22: dragging a row saves where it is dropped; that click opens nothing', () => {
  const { dom, fav, main, menus, store } = setup({ saved: FOUR });
  menus.openFavorites();
  const list = fav.querySelector('.fav__list');
  const rows = layOut(fav); // middles at y = 216, 252, 288, 324
  const link = rows[3].querySelector('.fav__item');

  pointer(dom, 'pointerdown', link, 324);
  pointer(dom, 'pointermove', link, 300);
  const slot = fav.querySelector('.fav__slot');
  assert.ok(slot, 'past 4px the drag starts and a slot keeps the row\'s place');
  assert.equal(slot.getAttribute('aria-hidden'), 'true');
  assert.equal(slot.style.height, '32px', 'as tall as the row');
  assert.equal(rows[3].classList.contains('fav__row--lifted'), true);
  assert.equal(rows[3].style.top, '108px', 'lifted where it was');

  pointer(dom, 'pointermove', link, 204); // its middle is now above every other row
  assert.equal(rows[3].style.transform, 'translateY(-120px)', 'it follows the pointer');
  assert.equal(list.firstElementChild, slot, 'the slot opens at the top');
  pointer(dom, 'pointermove', link, 40);
  assert.equal(rows[3].style.transform, 'translateY(-124px)', 'but stays within the list');
  pointer(dom, 'pointermove', link, 204);
  assert.deepEqual(store.list(), FOUR, 'nothing is saved before the drop');

  pointer(dom, 'pointerup', link, 204);
  assert.deepEqual(store.list(), ['counseling-appointment', 'credit-point', 'online-catalog', 'my-final-project']);
  assert.deepEqual(visibleNames(fav), ['Counseling Appointment', 'Credit Point', 'Online Catalog', 'My Final Project']);
  assert.equal(fav.querySelector('.fav__slot, .fav__row--lifted'), null);
  assert.equal(favStatusOf(fav).textContent, 'Counseling Appointment moved to position 1 of 4.');
  assert.equal(rowFor(fav, 'counseling-appointment').classList.contains('fav__row--moved'), true);
  assert.equal(toastOf(fav).querySelector('.toast__message').textContent, 'Favorites order updated');
  assert.deepEqual(favNames(main), ['Counseling Appointment', 'Credit Point', 'Online Catalog']);

  let opened = 0;
  const top = fav.querySelector('.fav__item');
  top.addEventListener('click', (event) => {
    opened += 1;
    event.preventDefault(); // jsdom cannot navigate
  });
  top.click(); // the click the browser sends after the drop
  assert.equal(opened, 0, 'the drop does not open the page under the pointer');
  top.click();
  assert.equal(opened, 1, 'the next click does');
});

test('AFL3-22: a click, a drop in place, Escape or a touch on the link changes nothing', () => {
  const { dom, fav, menus, store, storage, timers } = setup();
  menus.openFavorites();
  const saved = storage.dump();
  const rows = layOut(fav); // middles at y = 216, 252, 288
  const link = rows[0].querySelector('.fav__item');
  let opened = 0;
  link.addEventListener('click', (event) => {
    opened += 1;
    event.preventDefault(); // jsdom cannot navigate
  });

  pointer(dom, 'pointerdown', link, 216);
  pointer(dom, 'pointermove', link, 219);
  pointer(dom, 'pointerup', link, 219);
  link.click();
  assert.equal(fav.querySelector('.fav__slot'), null, 'a 3px wobble is not a drag');
  assert.equal(opened, 1, 'so the click opens the page');

  pointer(dom, 'pointerdown', link, 216);
  pointer(dom, 'pointermove', link, 240);
  assert.ok(fav.querySelector('.fav__slot'));
  pointer(dom, 'pointermove', link, 220);
  pointer(dom, 'pointerup', link, 220);
  assert.equal(fav.querySelector('.fav__slot, .fav__row--lifted'), null);
  assert.equal(rows[0].style.transform, '', 'back in its place');
  assert.equal(toastOf(fav), null, 'dropped where it was: no toast');
  assert.deepEqual(storage.dump(), saved, 'and nothing saved');
  timers.tick(0); // no click came after the drag: later clicks still work
  link.click();
  assert.equal(opened, 2);

  pointer(dom, 'pointerdown', link, 216);
  pointer(dom, 'pointermove', link, 300);
  assert.equal(fav.querySelector('.fav__list').lastElementChild.className, 'fav__slot', 'over the last row');
  const escape = keyDown(dom, 'Escape', link);
  assert.equal(escape.defaultPrevented, true, 'Escape cancels the drag, not the Favorite Menu');
  assert.equal(fav.querySelector('.fav__slot, .fav__row--lifted'), null);
  pointer(dom, 'pointermove', link, 310);
  assert.equal(fav.querySelector('.fav__slot'), null, 'and it does not start again');
  pointer(dom, 'pointerup', link, 310);
  assert.equal(fav.open, true);

  pointer(dom, 'pointerdown', link, 216, 'touch');
  pointer(dom, 'pointermove', link, 300, 'touch');
  assert.equal(fav.querySelector('.fav__slot'), null, 'a finger on the link scrolls the list instead');
  pointer(dom, 'pointerup', link, 300, 'touch');
  const handle = rows[0].querySelector('.fav__handle');
  pointer(dom, 'pointerdown', handle, 216, 'touch');
  pointer(dom, 'pointermove', handle, 300, 'touch');
  assert.ok(fav.querySelector('.fav__slot'), 'a finger on the handle drags');
  pointer(dom, 'pointercancel', handle, 300, 'touch');
  assert.equal(fav.querySelector('.fav__slot'), null);

  assert.deepEqual(store.list(), ['credit-point', 'online-catalog', 'my-final-project']);
  assert.deepEqual(storage.dump(), saved);
});
