// AFL3-8 "Favorite button on every page": the star in a page's header band.
// A native toggle button: Enter and Space work, and aria-pressed tells
// screen readers whether the page is saved. The visible tooltip switches
// between "Add to Favorites" and "Remove from Favorites"; the accessible
// name stays the same so the toggle state is announced only once.

import { h, icon } from './dom.js';

export const STAR_LABEL = 'Add to Favorites';
const TIP_ADD = 'Add to Favorites';
const TIP_REMOVE = 'Remove from Favorites';

/**
 * @param {object} options
 * @param {{id: string, title: string}} options.page
 * @param {ReturnType<import('./favorites.js').createFavoritesStore>} options.store
 * @param {(change: {saved: boolean, index: number}) => void} [options.onToggle]
 *   Called after a click changes the saved state. `index` is the position the
 *   page had before it was removed (or -1 when it was added).
 */
export function createStarButton({ page, store, onToggle }) {
  const tip = h('span', { class: 'star__tip', 'aria-hidden': 'true' });
  const button = h(
    'button',
    { type: 'button', class: 'star', 'aria-label': STAR_LABEL, 'aria-pressed': 'false', dataset: { pageId: page.id } },
    icon('/img/star-hollow.svg', 20, 'star__icon star__icon--off'),
    icon('/img/star-filled.svg', 20, 'star__icon star__icon--on'),
    tip,
  );

  function render() {
    const saved = store.has(page.id);
    button.setAttribute('aria-pressed', String(saved));
    tip.textContent = saved ? TIP_REMOVE : TIP_ADD;
  }

  button.addEventListener('click', () => {
    if (store.has(page.id)) {
      const index = store.remove(page.id);
      button.classList.remove('star--pop');
      onToggle?.({ saved: false, index });
    } else if (store.add(page.id)) {
      // Restart the pop animation (CSS turns it off for reduced motion).
      button.classList.remove('star--pop');
      void button.offsetWidth;
      button.classList.add('star--pop');
      onToggle?.({ saved: true, index: -1 });
    }
  });
  button.addEventListener('animationend', () => button.classList.remove('star--pop'));

  // Escape hides the tooltip without moving focus (WCAG 1.4.13); it comes
  // back the next time the star is hovered or focused.
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') button.classList.add('star--tip-dismissed');
  });
  const showTipAgain = () => button.classList.remove('star--tip-dismissed');
  button.addEventListener('mouseleave', showTipAgain);
  button.addEventListener('blur', showTipAgain);

  // Saved state is the same everywhere: Undo, the menus and other tabs all
  // change the store, and the star follows.
  const unsubscribe = store.subscribe(render);
  render();

  return { button, render, destroy: unsubscribe };
}
