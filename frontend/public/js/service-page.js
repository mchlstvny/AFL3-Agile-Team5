// Service pages (/service.html?page=<id>): breadcrumb, header band with the
// AFL3-8 star, and the page body. Every catalog page gets the star. AFL3-16:
// on every visit to a page that isn't in Favorites yet, the star hints at
// itself (star-suggest.js).

import { findPage } from './catalog.js';
import { h, icon } from './dom.js';
import { initShell } from './shell.js';
import { createStarButton } from './star-button.js';
import { suggestFavorite } from './star-suggest.js';

export const ICON_ADDED = '/img/toast-star.svg';
export const ICON_REMOVED = '/img/toast-star-removed.svg';

export function pageIdFrom(search) {
  return new URLSearchParams(search).get('page');
}

function renderBreadcrumb(nav, items) {
  const list = h('ol', { class: 'breadcrumb__list' });
  items.forEach((text, i) => {
    const last = i === items.length - 1;
    if (i > 0) list.append(h('li', { class: 'breadcrumb__sep', 'aria-hidden': 'true', text: '/' }));
    list.append(
      h(
        'li',
        { class: last ? 'breadcrumb__item breadcrumb__item--current' : 'breadcrumb__item', 'aria-current': last ? 'page' : undefined },
        text,
        last ? icon('/img/breadcrumb-caret.svg', 12, 'breadcrumb__caret') : null,
      ),
    );
  });
  nav.replaceChildren(icon('/img/breadcrumb-info.svg', 16, 'breadcrumb__info'), list);
}

function renderBody(slot, page) {
  const template = document.getElementById(`tpl-${page.template ?? 'generic'}`);
  const content = template.content.cloneNode(true);
  for (const el of content.querySelectorAll('[data-slot="title"]')) el.textContent = page.title;
  slot.replaceChildren(content);
}

/**
 * Renders the page into service.html's skeleton. Exported for tests.
 * @returns {{page: object|null, star: object|null}}
 */
export function renderServicePage({ pageId, store, toaster, menus }) {
  const page = findPage(pageId);
  const breadcrumb = document.querySelector('[data-breadcrumb]');
  const title = document.querySelector('[data-panel-title]');
  const starSlot = document.querySelector('[data-star-slot]');
  const body = document.querySelector('[data-panel-body]');

  if (!page) {
    document.title = 'Page not found · CEdX';
    renderBreadcrumb(breadcrumb, ['Page not found']);
    title.textContent = 'Page not found';
    starSlot.replaceChildren();
    body.replaceChildren(document.getElementById('tpl-not-found').content.cloneNode(true));
    return { page: null, star: null };
  }

  document.title = `${page.title} · CEdX`;
  renderBreadcrumb(breadcrumb, [...page.trail, page.title]);
  title.textContent = page.panelTitle ?? page.title;
  renderBody(body, page);

  let star = null;
  const showAdded = () =>
    toaster.show({
      icon: ICON_ADDED,
      message: `${page.title} added to My Favorites`,
      actionLabel: 'View',
      onAction: () => menus.openFavorites(star.button),
      returnFocus: star.button,
    });
  const showRemoved = (index) =>
    toaster.show({
      icon: ICON_REMOVED,
      message: `${page.title} removed from My Favorites`,
      actionLabel: 'Undo',
      onAction: () => {
        if (store.add(page.id, index)) showAdded();
      },
      returnFocus: star.button,
    });

  star = createStarButton({
    page,
    store,
    onToggle: ({ saved, index }) => (saved ? showAdded() : showRemoved(index)),
  });
  starSlot.replaceChildren(star.button);
  return { page, star };
}

export async function startServicePage(deps = {}) {
  const location = deps.location ?? window.location;
  const timers = deps.timers ?? window;
  const pageId = pageIdFrom(location.search);
  const known = findPage(pageId);
  const shell = await initShell({ ...deps, location, timers, currentPageId: known ? known.id : null });
  if (!shell) return null;
  const view = renderServicePage({ pageId, ...shell });
  // The visit itself starts the hint; re-rendering doesn't.
  const suggestion = view.star
    ? suggestFavorite({ button: view.star.button, pageId: view.page.id, store: shell.store, timers })
    : null;
  return { ...shell, ...view, suggestion };
}
