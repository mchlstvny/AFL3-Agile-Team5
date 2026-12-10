// AFL3-16 "Suggest adding pages". Every time a student opens a page that is
// not in their Favorites, the star in the header band spins twice and a few
// amber specks burst out of it and fall off the bottom of the screen. It is a
// hint only: nothing is saved until the student clicks the star. With reduced
// motion, Figma's still amber ring and dot (variant 2:285) show for 2 s
// instead. All of it is decorative: hidden from screen readers, no focus
// change, no layout shift, and clicks go straight through.

import { h, icon } from './dom.js';

export const SUGGEST_DELAY_MS = 400; // let the page settle first
export const SPIN_MS = 1000; // .star--spin in app.css
export const BURST_AT_MS = 300; // into the spin
export const SPECK_COUNT = 12;
export const HINT_MS = 2000; // the still ring and dot (reduced motion)

export const HINT_RING = '/img/suggest-ring.svg';
export const HINT_STAR = '/img/suggest-star.svg';
export const HINT_DOT = '/img/suggest-dot.svg';

const GRAVITY = 1800; // px/s²
const DRIFT_S = 0.35; // seconds of sideways travel before air drag stops it
const STAGGER_MS = 150;
const CLEANUP_MARGIN_MS = 100;
// Quadratic curves (2s − s² and s²): the rise slows down and the fall speeds
// up exactly like a thrown object.
const EASE_OUT_QUAD = 'cubic-bezier(0.33, 0.67, 0.67, 1)';
const EASE_IN_QUAD = 'cubic-bezier(0.33, 0, 0.67, 0.33)';
const DRIFT_EASE = 'cubic-bezier(0.2, 0.7, 0.4, 1)';

/**
 * Starts the hint for the star of one page. Back/Forward from the browser's
 * page cache counts as a new visit; leaving the page ends it.
 * @returns {{stop: () => void}} stop() ends the hint at once.
 */
export function suggestFavorite({ button, pageId, store, timers = globalThis, win = window, random = Math.random }) {
  const doc = button.ownerDocument;
  const pending = new Set();
  let active = false; // from play() until the hint ends
  let burst = null;
  let unsubscribe = null;

  function later(fn, ms) {
    const id = timers.setTimeout(() => {
      pending.delete(id);
      fn();
    }, ms);
    pending.add(id);
  }

  function start() {
    if (store.has(pageId)) return;
    if (doc.visibilityState === 'hidden') {
      doc.addEventListener('visibilitychange', onVisible);
      return;
    }
    later(play, SUGGEST_DELAY_MS);
  }

  // A page opened in a background tab waits until the student looks at it.
  function onVisible() {
    doc.removeEventListener('visibilitychange', onVisible);
    start(); // still hidden: start() waits again
  }

  function play() {
    if (store.has(pageId) || !button.isConnected) return;
    active = true;
    // Saving the page (with the star, from a menu or in another tab) ends it,
    // even if the page is removed again straight after.
    unsubscribe = store.subscribe(() => {
      if (store.has(pageId)) endHint();
    });
    if (win.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      button.classList.add('star--hint');
      button.append(
        h(
          'span',
          { class: 'star__hint', 'aria-hidden': 'true' },
          icon(HINT_RING, 46, 'star__hint-ring'),
          icon(HINT_STAR, 20, 'star__hint-star'),
          icon(HINT_DOT, 9, 'star__hint-dot'),
        ),
      );
      later(endHint, HINT_MS);
      return;
    }
    button.classList.add('star--spin');
    later(endHint, SPIN_MS);
    later(spray, BURST_AT_MS);
  }

  function endHint() {
    active = false; // specks not thrown yet stay put; falling ones finish
    button.classList.remove('star--spin', 'star--hint');
    button.querySelector('.star__hint')?.remove();
    unsubscribe?.();
    unsubscribe = null;
  }

  function spray() {
    if (!active || !button.isConnected) return;
    if (typeof button.animate !== 'function') return; // no Web Animations: the spin is enough
    const box = button.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const layer = h('div', { class: 'star-burst', 'aria-hidden': 'true' });
    clearBurst();
    burst = layer;
    doc.body.append(layer);
    let longest = 0;
    for (let i = 0; i < SPECK_COUNT; i += 1) longest = Math.max(longest, launch(layer, x, y, i));
    later(() => {
      layer.remove();
      if (burst === layer) burst = null;
    }, longest + CLEANUP_MARGIN_MS);
  }

  // One speck, thrown up and out from the star's centre; gravity then takes
  // it past the bottom edge of the window. Returns when it's gone (ms).
  function launch(layer, x, y, i) {
    const size = 4 + Math.floor(random() * 5); // 4–8 px
    const angle = ((20 + random() * 140) * Math.PI) / 180; // 20°–160° above horizontal
    const speed = 280 + random() * 240; // px/s
    const vx = Math.cos(angle) * speed;
    const vy = Math.sin(angle) * speed; // upwards
    const top = y - size / 2;
    const rise = (vy * vy) / (2 * GRAVITY);
    const fall = win.innerHeight - top; // its top edge ends on the bottom edge
    const up = vy / GRAVITY;
    const down = Math.sqrt((2 * (rise + fall)) / GRAVITY);
    const duration = (up + down) * 1000;
    const delay = random() * STAGGER_MS;

    const speck = h('span', { class: i % 3 === 2 ? 'star-burst__speck star-burst__speck--deep' : 'star-burst__speck' });
    Object.assign(speck.style, { left: `${x - size / 2}px`, top: `${top}px`, width: `${size}px`, height: `${size}px` });
    layer.append(speck);
    const timing = { duration, delay, fill: 'both' };
    speck.animate([{ transform: 'translateX(0px)' }, { transform: `translateX(${vx * DRIFT_S}px)` }], {
      ...timing,
      easing: DRIFT_EASE,
    });
    speck.animate(
      [
        { translate: '0px 0px', easing: EASE_OUT_QUAD },
        { translate: `0px ${-rise}px`, offset: up / (up + down), easing: EASE_IN_QUAD },
        { translate: `0px ${fall}px` },
      ],
      timing,
    );
    return delay + duration;
  }

  function clearBurst() {
    burst?.remove();
    burst = null;
  }

  function stop() {
    for (const id of pending) timers.clearTimeout(id);
    pending.clear();
    doc.removeEventListener('visibilitychange', onVisible);
    endHint();
    clearBurst();
  }

  win.addEventListener('pagehide', stop);
  win.addEventListener('pageshow', (event) => {
    if (event.persisted) start();
  });

  start();
  return { stop };
}
