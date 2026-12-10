// AFL3-8 "Favorite button on every page": acceptance criteria and states.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { PAGES, findPage } from '../public/js/catalog.js';
import { createFavoritesStore } from '../public/js/favorites.js';
import { ICON_ADDED, ICON_REMOVED, renderServicePage, startServicePage } from '../public/js/service-page.js';
import { STAR_LABEL, createStarButton } from '../public/js/star-button.js';
import { createToaster } from '../public/js/toast.js';
import { fakeApi, fakeLocation, fakeTimers, loadPage, memoryStorage } from './helpers.js';

const PAGE_ID = 'ukm-club-registration'; // the Figma example page; not a default favorite

async function openServicePage(pageId = PAGE_ID, { storage = memoryStorage(), timers = fakeTimers() } = {}) {
  const url = `http://localhost:8080/service.html?page=${encodeURIComponent(pageId)}`;
  const dom = loadPage('service.html', { url });
  const app = await startServicePage({ api: fakeApi(), storage, location: fakeLocation(url), timers });
  const star = () => document.querySelector('.panel__band [data-star-slot] .star');
  const toast = () => document.querySelector('[data-toast-region] .toast');
  return { dom, app, storage, timers, star, toast };
}

test('AC1: every catalog page shows the star in its header band', async () => {
  const { app } = await openServicePage();
  for (const id of PAGES.keys()) {
    renderServicePage({ pageId: id, store: app.store, toaster: app.toaster, menus: app.menus });
    const stars = document.querySelectorAll('.panel__band .star');
    assert.equal(stars.length, 1, `${id} has one star`);
    const star = stars[0];
    assert.equal(star.tagName, 'BUTTON', 'native button: Enter and Space work');
    assert.equal(star.getAttribute('type'), 'button');
    assert.equal(star.getAttribute('aria-label'), STAR_LABEL);
    assert.equal(star.getAttribute('aria-pressed'), String(app.store.has(id)));
    assert.equal(document.title, `${findPage(id).title} · CEdX`);
  }
});

test('AC2: one click saves the page, fills the star and confirms with a toast', async () => {
  const { app, star, toast } = await openServicePage();
  assert.equal(star().getAttribute('aria-pressed'), 'false');
  assert.equal(star().querySelector('.star__tip').textContent, 'Add to Favorites');

  star().click();

  assert.equal(app.store.has(PAGE_ID), true);
  assert.equal(star().getAttribute('aria-pressed'), 'true', 'CSS shows the filled amber star');
  assert.equal(star().querySelector('.star__tip').textContent, 'Remove from Favorites');
  assert.equal(star().querySelector('.star__icon--on').getAttribute('src'), '/img/star-filled.svg');
  assert.equal(toast().querySelector('.toast__message').textContent, 'UKM & CLUB Registration added to My Favorites');
  assert.equal(toast().querySelector('.toast__icon').getAttribute('src'), ICON_ADDED);
  assert.equal(toast().querySelector('.toast__action').textContent, 'View');
});

test('AC3: the saved state is still there on the next visit', async () => {
  const storage = memoryStorage();
  const first = await openServicePage(PAGE_ID, { storage });
  first.star().click();

  const revisit = await openServicePage(PAGE_ID, { storage });
  assert.equal(revisit.star().getAttribute('aria-pressed'), 'true');
  assert.equal(revisit.toast(), null, 'no toast on load');
});

test('clicking a saved star removes the page; Undo puts it back in place', async () => {
  const { app, star, toast } = await openServicePage('online-catalog'); // default favorite #2
  assert.equal(star().getAttribute('aria-pressed'), 'true');

  star().click();
  assert.equal(app.store.has('online-catalog'), false);
  assert.equal(star().getAttribute('aria-pressed'), 'false');
  assert.equal(toast().querySelector('.toast__message').textContent, 'Online Catalog removed from My Favorites');
  assert.equal(toast().querySelector('.toast__icon').getAttribute('src'), ICON_REMOVED);

  const undo = toast().querySelector('.toast__action');
  assert.equal(undo.textContent, 'Undo');
  undo.click();
  assert.deepEqual(app.store.list(), ['credit-point', 'online-catalog', 'my-final-project']);
  assert.equal(star().getAttribute('aria-pressed'), 'true');
  assert.equal(toast().querySelector('.toast__message').textContent, 'Online Catalog added to My Favorites');
});

test('View opens the Favorite Menu, which lists the new page', async () => {
  const { star, toast } = await openServicePage();
  star().click();
  toast().querySelector('.toast__action').click();

  const menu = document.getElementById('favorite-menu');
  assert.equal(menu.open, true);
  const names = [...menu.querySelectorAll('.fav__name')].map((el) => el.textContent);
  assert.deepEqual(names, ['Credit Point', 'Online Catalog', 'My Final Project', 'UKM & CLUB Registration']);

  menu.close();
  assert.equal(document.activeElement, star(), 'focus returns to the star');
});

test('the star follows changes made elsewhere (menu button, other tabs)', async () => {
  const { app, star } = await openServicePage();
  document.querySelector('#favorite-menu .fav__tool--add').click();
  assert.equal(star().getAttribute('aria-pressed'), 'true');
  app.store.remove(PAGE_ID);
  assert.equal(star().getAttribute('aria-pressed'), 'false');
});

test('AFL3-9: a page saved from the Main Menu shows as saved on the page itself', async () => {
  const storage = memoryStorage();
  const { app, star, toast } = await openServicePage(PAGE_ID, { storage });
  const menuStar = (id) => document.querySelector(`#main-menu a[data-page-id="${id}"]`).closest('li').querySelector('.star--menu');
  app.menus.openMain();

  menuStar(PAGE_ID).click();
  assert.equal(star().getAttribute('aria-pressed'), 'true', 'the band star follows straight away');
  assert.equal(toast(), null, 'no toast: it would sit behind the open menu');
  menuStar(PAGE_ID).click();
  assert.equal(star().getAttribute('aria-pressed'), 'false');

  // Saved without opening it; the page shows it as saved on the next visit.
  menuStar('ukm-club-attendance').click();
  const later = await openServicePage('ukm-club-attendance', { storage });
  assert.equal(later.star().getAttribute('aria-pressed'), 'true');
});

test('Escape hides the tooltip until the pointer or focus leaves', async () => {
  const { dom, star } = await openServicePage();
  star().dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.ok(star().classList.contains('star--tip-dismissed'));
  star().dispatchEvent(new dom.window.FocusEvent('blur'));
  assert.ok(!star().classList.contains('star--tip-dismissed'));
});

test('page titles are shown as text, never parsed as HTML', () => {
  loadPage('service.html');
  const page = { id: 'evil', title: '<img src=x onerror=alert(1)>' };
  const store = createFavoritesStore({ username: 'bima01', storage: memoryStorage(), isKnown: () => true, defaults: [] });
  const region = document.querySelector('[data-toast-region]');
  const toaster = createToaster(region, { timers: fakeTimers() });
  const star = createStarButton({
    page,
    store,
    onToggle: () => toaster.show({ message: `${page.title} added to My Favorites` }),
  });
  document.body.append(star.button);
  star.button.click();
  assert.equal(region.querySelector('.toast__message').textContent, '<img src=x onerror=alert(1)> added to My Favorites');
  assert.equal(region.querySelectorAll('img:not(.toast__icon)').length, 0);
});

test('an unknown page id shows "Page not found" without a star', async () => {
  await openServicePage('does-not-exist');
  assert.equal(document.querySelector('[data-panel-title]').textContent, 'Page not found');
  assert.equal(document.querySelector('.panel__band .star'), null);
  assert.equal(document.title, 'Page not found · CEdX');
});

test('the UKM page renders the Figma body; others get the generic body', async () => {
  await openServicePage();
  assert.equal(document.querySelector('[data-panel-title]').textContent, 'MY UKM/CLUB DATA');
  assert.ok(document.querySelector('[data-panel-body] .club-table'));
  const crumbs = [...document.querySelectorAll('.breadcrumb__item')].map((el) => el.textContent);
  assert.deepEqual(crumbs, ['My Activity', 'UKM & CLUB', 'UKM & CLUB Registration']);

  await openServicePage('survey');
  assert.equal(document.querySelector('[data-panel-title]').textContent, 'Survey');
  assert.equal(document.querySelector('[data-panel-body] [data-slot="title"]').textContent, 'Survey');
});
