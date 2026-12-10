// AFL3-16 "Suggest adding pages": on every visit to a page that isn't in
// Favorites, the star spins and amber specks fall off the screen. With
// reduced motion, Figma's still ring and dot show instead.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ICON_ADDED, startServicePage } from '../public/js/service-page.js';
import {
  BURST_AT_MS,
  HINT_DOT,
  HINT_MS,
  HINT_RING,
  HINT_STAR,
  SPECK_COUNT,
  SPIN_MS,
  SUGGEST_DELAY_MS,
} from '../public/js/star-suggest.js';
import { fakeApi, fakeLocation, fakeTimers, loadPage, memoryStorage } from './helpers.js';

const PAGE_ID = 'ukm-club-registration'; // not a default favorite
const SAVED_ID = 'online-catalog'; // default favorite #2
const STAR_BOX = { left: 1200, top: 150, width: 36, height: 36 }; // jsdom has no layout
const CENTRE = { x: STAR_BOX.left + STAR_BOX.width / 2, y: STAR_BOX.top + STAR_BOX.height / 2 };

/**
 * Opens a service page the way a visit does. Options describe the browser:
 * `animate` (Web Animations, recorded), `reduce` (prefers-reduced-motion) and
 * `hidden` (opened in a background tab).
 */
async function visit(pageId = PAGE_ID, { storage = memoryStorage(), animate = true, reduce = false, hidden = false } = {}) {
  const url = `http://localhost:8080/service.html?page=${encodeURIComponent(pageId)}`;
  const dom = loadPage('service.html', { url });
  const { window } = dom;

  const animations = [];
  if (animate) {
    window.Element.prototype.animate = function animate(keyframes, options) {
      animations.push({ el: this, keyframes, options });
      return { cancel() {}, finished: Promise.resolve() };
    };
  }
  window.matchMedia = (query) => ({ media: query, matches: reduce && query === '(prefers-reduced-motion: reduce)' });
  let visibility = hidden ? 'hidden' : 'visible';
  Object.defineProperty(window.document, 'visibilityState', { configurable: true, get: () => visibility });

  const timers = fakeTimers();
  const app = await startServicePage({ api: fakeApi(), storage, location: fakeLocation(url), timers });
  const star = () => document.querySelector('.panel__band [data-star-slot] .star');
  if (star()) {
    star().getBoundingClientRect = () => ({
      ...STAR_BOX,
      x: STAR_BOX.left,
      y: STAR_BOX.top,
      right: STAR_BOX.left + STAR_BOX.width,
      bottom: STAR_BOX.top + STAR_BOX.height,
    });
  }
  return {
    window,
    app,
    storage,
    timers,
    animations,
    star,
    spinning: () => star().classList.contains('star--spin'),
    burst: () => document.querySelector('body > .star-burst'),
    specks: () => [...document.querySelectorAll('body > .star-burst > .star-burst__speck')],
    hint: () => star().querySelector(':scope > .star__hint'),
    setVisibility(state) {
      visibility = state;
      document.dispatchEvent(new window.Event('visibilitychange'));
    },
    page(type, persisted) {
      window.dispatchEvent(new window.PageTransitionEvent(type, { persisted }));
    },
  };
}

const px = (value) => Number.parseFloat(value);
const lastY = (keyframes) => px(keyframes.at(-1).translate.split(' ')[1]);

// fakeTimers.tick() doesn't run timers that are set during the same tick, so
// the hint's chained steps (spin → specks → clean-up) get a tick each.
function playThrough(timers) {
  timers.tick(SUGGEST_DELAY_MS);
  timers.tick(BURST_AT_MS);
  timers.tick(10_000);
}

test('AFL3-16: an unsaved page spins its star and drops amber specks off the bottom of the screen', async () => {
  const v = await visit();
  const focused = document.activeElement;

  v.timers.tick(SUGGEST_DELAY_MS - 1);
  assert.equal(v.spinning(), false, 'nothing until the page has settled');
  v.timers.tick(1);
  assert.equal(v.spinning(), true, 'the star spins');
  assert.equal(v.burst(), null, 'the specks come a moment later');

  v.timers.tick(BURST_AT_MS);
  const layer = v.burst();
  assert.ok(layer, 'a layer for the specks, outside the transformed band');
  assert.equal(layer.getAttribute('aria-hidden'), 'true', 'decorative: screen readers skip it');
  const specks = v.specks();
  assert.equal(specks.length, SPECK_COUNT);
  assert.equal(specks.filter((s) => s.classList.contains('star-burst__speck--deep')).length, SPECK_COUNT / 3, 'two ambers');

  let longest = 0;
  for (const speck of specks) {
    const size = px(speck.style.width);
    assert.ok(size >= 4 && size <= 8, 'small');
    assert.equal(px(speck.style.height), size);
    assert.equal(px(speck.style.left) + size / 2, CENTRE.x, "starts at the star's centre");
    assert.equal(px(speck.style.top) + size / 2, CENTRE.y);

    const [drift, flight] = v.animations.filter((a) => a.el === speck);
    assert.ok(drift && flight, 'two animations: sideways drift, then rise and fall');
    assert.deepEqual(
      [drift.options.duration, drift.options.delay],
      [flight.options.duration, flight.options.delay],
      'in step',
    );
    const [, apex] = flight.keyframes;
    assert.equal(px(flight.keyframes[0].translate.split(' ')[1]), 0);
    assert.ok(px(apex.translate.split(' ')[1]) < 0, 'it is thrown upwards first');
    assert.ok(apex.offset > 0 && apex.offset < 1);
    assert.ok(px(speck.style.top) + lastY(flight.keyframes) >= window.innerHeight, 'then falls past the bottom edge');
    longest = Math.max(longest, flight.options.delay + flight.options.duration);
  }

  assert.equal(document.activeElement, focused, 'focus stays where it was');
  assert.equal(v.star().getAttribute('aria-pressed'), 'false');
  assert.equal(v.app.store.has(PAGE_ID), false, 'nothing is saved until the student clicks');

  v.timers.tick(SPIN_MS - BURST_AT_MS);
  assert.equal(v.spinning(), false, 'two turns, then the star rests');
  assert.ok(v.burst(), 'the specks are still falling');
  v.timers.tick(longest - (SPIN_MS - BURST_AT_MS));
  assert.ok(v.burst(), 'kept until the last speck is gone');
  v.timers.tick(100);
  assert.equal(v.burst(), null, 'then the layer is removed');
  assert.equal(v.timers.pending, 0, 'no stray timers');
});

test('AFL3-16: it plays on every visit, not only the first, and stores nothing', async () => {
  const storage = memoryStorage();
  let stored;
  for (let i = 1; i <= 3; i += 1) {
    const v = await visit(PAGE_ID, { storage });
    v.timers.tick(SUGGEST_DELAY_MS);
    assert.equal(v.spinning(), true, `visit ${i} spins`);
    v.timers.tick(BURST_AT_MS);
    assert.equal(v.specks().length, SPECK_COUNT, `visit ${i} drops specks`);
    v.timers.tick(10_000);
    if (i === 1) stored = JSON.stringify(storage.dump());
    else assert.equal(JSON.stringify(storage.dump()), stored, 'no visit counting');
  }
});

test('AFL3-16: pages already in Favorites never play it', async () => {
  const saved = await visit(SAVED_ID);
  assert.equal(saved.star().getAttribute('aria-pressed'), 'true');
  assert.equal(saved.timers.pending, 0, 'nothing is scheduled');
  saved.timers.tick(10_000);
  assert.equal(saved.spinning(), false);
  assert.equal(saved.burst(), null);
  assert.equal(saved.animations.length, 0);

  const quick = await visit();
  quick.star().click(); // saved before the page settled
  quick.timers.tick(10_000);
  assert.equal(quick.app.store.has(PAGE_ID), true);
  assert.equal(quick.animations.length, 0, 'no specks');
  assert.equal(quick.burst(), null);

  // Removing the page while on it doesn't replay it: only a visit does.
  const v = await visit();
  playThrough(v.timers);
  assert.equal(v.animations.length, SPECK_COUNT * 2, 'the visit played it once');
  v.star().click(); // save
  v.star().click(); // and remove again
  playThrough(v.timers);
  assert.equal(v.app.store.has(PAGE_ID), false);
  assert.equal(v.spinning(), false);
  assert.equal(v.animations.length, SPECK_COUNT * 2, 'no new specks');
});

test('AFL3-16: clicking the star during the hint saves the page and stops the spin', async () => {
  const v = await visit();
  v.timers.tick(SUGGEST_DELAY_MS);
  v.timers.tick(BURST_AT_MS);
  assert.equal(v.spinning(), true);
  const falling = v.specks().length;
  assert.equal(falling, SPECK_COUNT);

  v.star().click();
  assert.equal(v.app.store.has(PAGE_ID), true, 'the star is the Add');
  assert.equal(v.star().getAttribute('aria-pressed'), 'true');
  assert.equal(document.querySelector('[data-toast-region] .toast__icon').getAttribute('src'), ICON_ADDED, 'the AFL3-8 toast');
  assert.equal(v.spinning(), false, 'the spin stops at once');
  assert.equal(v.specks().length, falling, 'specks already falling finish their fall');

  // Saved from somewhere else (a menu, another tab) after the spin started but
  // before the specks were thrown: they stay put, even if the page is removed
  // again straight away.
  const early = await visit();
  early.timers.tick(SUGGEST_DELAY_MS);
  early.app.store.add(PAGE_ID);
  assert.equal(early.spinning(), false);
  early.app.store.remove(PAGE_ID);
  playThrough(early.timers);
  assert.equal(early.burst(), null);
  assert.equal(early.animations.length, 0);
  assert.equal(early.spinning(), false);
});

test("AFL3-16: with reduced motion, Figma's still ring and dot show for 2 s instead", async () => {
  const v = await visit(PAGE_ID, { reduce: true });
  v.timers.tick(SUGGEST_DELAY_MS);
  assert.equal(v.spinning(), false, 'no spin');
  assert.ok(v.star().classList.contains('star--hint'), 'the amber star stands in for the white one');
  const hint = v.hint();
  assert.ok(hint, 'the ring and dot sit on the star chip');
  assert.equal(hint.getAttribute('aria-hidden'), 'true');
  const marks = [...hint.querySelectorAll('img')].map((img) => [
    img.className,
    img.getAttribute('src'),
    img.getAttribute('width'),
    img.getAttribute('height'),
    img.getAttribute('alt'),
  ]);
  assert.deepEqual(marks, [
    ['star__hint-ring', HINT_RING, '46', '46', ''],
    ['star__hint-star', HINT_STAR, '20', '20', ''],
    ['star__hint-dot', HINT_DOT, '9', '9', ''],
  ]);
  assert.equal(v.star().getAttribute('aria-label'), 'Add to Favorites', 'the name is unchanged');

  v.timers.tick(BURST_AT_MS);
  assert.equal(v.burst(), null, 'no specks');
  assert.equal(v.animations.length, 0, 'nothing moves');
  v.timers.tick(HINT_MS - BURST_AT_MS - 1);
  assert.ok(v.hint(), 'still there just before 2 s');
  v.timers.tick(1);
  assert.equal(v.hint(), null, 'gone after 2 s');
  assert.equal(v.star().classList.contains('star--hint'), false);
  assert.equal(v.timers.pending, 0);

  const s = await visit(PAGE_ID, { reduce: true });
  s.timers.tick(SUGGEST_DELAY_MS);
  s.star().click();
  assert.equal(s.hint(), null, 'saving ends it straight away');
  assert.equal(s.star().classList.contains('star--hint'), false);
});

test('AFL3-16: without Web Animations the star still spins and no layer is left behind', async () => {
  const v = await visit(PAGE_ID, { animate: false });
  v.timers.tick(SUGGEST_DELAY_MS);
  assert.equal(v.spinning(), true);
  v.timers.tick(BURST_AT_MS);
  assert.equal(v.burst(), null);
  v.timers.tick(SPIN_MS);
  assert.equal(v.spinning(), false);
  assert.equal(v.timers.pending, 0);
});

test('AFL3-16: a page opened in a background tab waits until the student looks at it', async () => {
  const v = await visit(PAGE_ID, { hidden: true });
  v.timers.tick(10_000);
  assert.equal(v.spinning(), false, 'nobody would see it');
  assert.equal(v.timers.pending, 0);

  v.setVisibility('hidden'); // still hidden
  v.timers.tick(10_000);
  assert.equal(v.spinning(), false);

  v.setVisibility('visible');
  v.timers.tick(SUGGEST_DELAY_MS);
  assert.equal(v.spinning(), true, 'plays once the tab is shown');
  v.timers.tick(BURST_AT_MS);
  assert.equal(v.specks().length, SPECK_COUNT);

  v.timers.tick(10_000);
  v.setVisibility('hidden');
  v.setVisibility('visible');
  playThrough(v.timers);
  assert.equal(v.spinning(), false);
  assert.equal(v.animations.length, SPECK_COUNT * 2, 'switching tabs later is not a new visit');
});

test('AFL3-16: leaving clears it; coming back from the page cache plays it again', async () => {
  const v = await visit();
  v.timers.tick(SUGGEST_DELAY_MS);
  v.timers.tick(BURST_AT_MS);
  assert.ok(v.spinning() && v.burst());

  v.page('pagehide', true);
  assert.equal(v.spinning(), false);
  assert.equal(v.burst(), null);
  assert.equal(v.timers.pending, 0);

  v.page('pageshow', false); // a normal load: already played above
  v.timers.tick(SUGGEST_DELAY_MS);
  assert.equal(v.spinning(), false);

  v.page('pageshow', true); // Back/Forward from the page cache is a visit too
  v.timers.tick(SUGGEST_DELAY_MS);
  assert.equal(v.spinning(), true);
  v.timers.tick(BURST_AT_MS);
  assert.equal(v.specks().length, SPECK_COUNT);
});
