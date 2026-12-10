// Main Menu (☰) and Favorite Menu (★) drawers, built on <dialog>, which
// gives a focus trap, Escape to close and a backdrop for free.
// - AFL3-8: the Main Menu is navigation; the Favorite Menu lists the saved
//   pages with a working filter.
// - AFL3-9: every page row in the Main Menu has a star that saves or removes
//   the page without opening it. It shows on hover or focus, and stays
//   (filled) while the page is saved. The saved state is the same everywhere.
// - AFL3-10: a My Favorites card at the top of the Main Menu lists the first
//   three favorites, in Favorite Menu order. It has an empty state, and a
//   "See all N favorites" button that opens the Favorite Menu.
// - AFL3-22: the Favorite Menu list can be reordered, by dragging a row or
//   from the menu on its handle (fav-reorder.js). The order is saved, so the
//   card above follows it.
// Removing from inside the Favorite Menu (AFL3-21) belongs to a later story.

import { h, icon } from './dom.js';
import { MENU, findPage, pageHref, pagePath } from './catalog.js';
import { createStarButton } from './star-button.js';
import { createToaster } from './toast.js';
import { attachReorder } from './fav-reorder.js';

const DEFAULT_OPEN_GROUP = 'my-activity'; // expanded in the Figma Main Menu
const MAIN_MENU_FAVORITES = 3; // AFL3-10: favorites shown in the Main Menu card

function createDrawer({ id, className, titleId }) {
  const dialog = h('dialog', { id, class: `drawer ${className}`, 'aria-labelledby': titleId });
  let returnFocus = null;

  // Clicking the dimmed backdrop closes the drawer.
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
  dialog.addEventListener('close', () => {
    const target = returnFocus;
    returnFocus = null;
    if (target && target.isConnected) target.focus();
  });

  return {
    dialog,
    /** Where focus goes when this drawer closes (usually its rail button). */
    openedBy: () => returnFocus,
    open(opener) {
      if (dialog.open) return;
      returnFocus = opener ?? document.activeElement;
      dialog.showModal();
    },
    close() {
      if (dialog.open) dialog.close();
    },
  };
}

function closeButton(label, src, onClick) {
  return h('button', { type: 'button', class: 'drawer__close', 'aria-label': label, onClick }, icon(src, 18));
}

// ---------------------------------------------------------------- Main Menu

function buildMainMenu({ store, currentPageId, onSeeAll }) {
  const drawer = createDrawer({ id: 'main-menu', className: 'drawer--main', titleId: 'main-menu-title' });
  const current = findPage(currentPageId);
  const openGroups = new Set([current ? findGroupId(current) : DEFAULT_OPEN_GROUP]);
  const savedNotes = [];
  // Inside the dialog: everything outside a modal dialog is inert, so a toast
  // would sit behind the backdrop. The star's own change is the visual cue.
  const status = h('p', { class: 'visually-hidden', role: 'status' });

  function toggle(button, list) {
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    list.hidden = !expanded;
    button.closest('li')?.classList.toggle('is-open', expanded);
  }

  function disclosure({ id, title, children, rowClass, carets, level }) {
    const listId = `menu-${id}`;
    // Open the group/category that holds the current page (or My Activity).
    const open = openGroups.has(id) || Boolean(current && level > 0 && current.trail.includes(title));
    const list = h('ul', { id: listId, class: level === 0 ? 'menu__items' : 'menu__subitems', hidden: !open });
    const button = h(
      'button',
      { type: 'button', class: rowClass, 'aria-expanded': String(open), 'aria-controls': listId },
      h('span', { class: 'menu__label', text: title }),
      carets,
    );
    button.addEventListener('click', () => toggle(button, list));
    for (const child of children) list.append(item(child, level + 1));
    return h('li', { class: `${level === 0 ? 'menu__group' : 'menu__category'}${open ? ' is-open' : ''}` }, button, list);
  }

  function item(node, level) {
    if (node.children) {
      return disclosure({
        ...node,
        rowClass: 'menu__item menu__item--category',
        carets: [icon('/img/menu-caret-right.svg', 24, 'menu__caret')],
        level,
      });
    }
    const note = h('span', { class: 'visually-hidden', text: ', in My Favorites' });
    savedNotes.push({ id: node.id, note });
    // AFL3-9: the star is the link's sibling, never inside it, so selecting
    // it saves or removes the page without opening it. The menu stays open.
    const { button: star } = createStarButton({
      page: node,
      store,
      variant: 'menu',
      label: `Add ${node.title} to Favorites`,
      onToggle: ({ saved }) => {
        status.textContent = `${node.title} ${saved ? 'added to' : 'removed from'} My Favorites`;
      },
    });
    return h(
      'li',
      { class: 'menu__dest' },
      h(
        'a',
        {
          class: 'menu__item',
          href: pageHref(node.id),
          'aria-current': node.id === currentPageId ? 'page' : undefined,
          dataset: { pageId: node.id },
        },
        h('span', { class: 'menu__label', text: node.title }),
        note,
      ),
      star,
    );
  }

  const list = h('ul', { class: 'menu' });
  for (const node of MENU) {
    if (node.href) {
      list.append(h('li', {}, h('a', { class: 'menu__row', href: node.href, text: node.title })));
    } else {
      list.append(
        disclosure({
          ...node,
          rowClass: 'menu__row',
          // White caret-down when closed; brand caret-up on the open (white) card.
          carets: [
            icon('/img/menu-caret-down.svg', 12, 'menu__caret menu__caret--closed'),
            icon('/img/menu-caret-up.svg', 12, 'menu__caret menu__caret--open'),
          ],
          level: 0,
        }),
      );
    }
  }

  // AFL3-10: the first favorites, above the menu, as plain links. Saving and
  // removing stay on the stars of the page rows below.
  const favList = h('ul', { class: 'menu-favs__list' });
  const favEmpty = h('p', {
    class: 'menu-favs__empty',
    text: 'No favorites yet. Select the star next to any page to add it here.',
  });
  const seeAllLabel = h('span', { class: 'menu__label' });
  const seeAll = h(
    'button',
    { type: 'button', class: 'menu-favs__all', 'aria-haspopup': 'dialog', onClick: () => onSeeAll() },
    seeAllLabel,
    icon('/img/menu-caret-right.svg', 24, 'menu-favs__caret'),
  );
  const favSection = h(
    'section',
    { class: 'menu-favs', 'aria-labelledby': 'main-menu-favorites-title' },
    h(
      'h3',
      { id: 'main-menu-favorites-title', class: 'menu-favs__title' },
      icon('/img/menu-star-filled.svg', 16, 'menu-favs__icon'),
      'My Favorites',
    ),
    favList,
    favEmpty,
    seeAll,
  );

  drawer.dialog.append(
    h(
      'div',
      { class: 'drawer__head' },
      icon('/img/bars.svg', 20, 'drawer__icon'),
      h('h2', { id: 'main-menu-title', class: 'drawer__title', text: 'Main Menu' }),
      closeButton('Close Main Menu', '/img/menu-close.svg', () => drawer.close()),
    ),
    h('nav', { class: 'drawer__body', 'aria-labelledby': 'main-menu-title' }, favSection, list),
    status,
  );

  // The stars follow the store themselves; this keeps the link text in step.
  function renderSaved() {
    for (const { id, note } of savedNotes) note.hidden = !store.has(id);
  }

  // Favorite Menu order, so reordering it (AFL3-22) changes the card too.
  function renderFavorites() {
    const pages = store.list().map(findPage).filter(Boolean);
    const top = pages.slice(0, MAIN_MENU_FAVORITES);
    favList.replaceChildren(
      ...top.map((page) =>
        h(
          'li',
          {},
          h(
            'a',
            { class: 'menu-favs__item', href: pageHref(page.id) },
            h('span', { class: 'menu__label', text: page.title }),
          ),
        ),
      ),
    );
    favList.hidden = top.length === 0;
    favEmpty.hidden = top.length > 0;
    seeAll.hidden = pages.length <= top.length;
    seeAllLabel.textContent = `See all ${pages.length} favorites`;
  }

  function render() {
    renderSaved();
    renderFavorites();
  }
  store.subscribe(render);
  render();

  return {
    ...drawer,
    open(opener) {
      if (!drawer.dialog.open) status.textContent = '';
      drawer.open(opener);
    },
  };
}

function findGroupId(page) {
  const group = MENU.find((node) => node.title === page.trail[0]);
  return group ? group.id : DEFAULT_OPEN_GROUP;
}

// ----------------------------------------------------------- Favorite Menu

function buildFavoriteMenu({ store, currentPageId, timers }) {
  const drawer = createDrawer({ id: 'favorite-menu', className: 'drawer--fav', titleId: 'favorite-menu-title' });
  const current = findPage(currentPageId);

  const search = h('input', {
    id: 'favorite-search',
    class: 'fav__search',
    type: 'search',
    placeholder: 'Search favorite menu',
    autocomplete: 'off',
    spellcheck: 'false',
    maxlength: 100,
    autofocus: true,
  });
  const addButton = h(
    'button',
    { type: 'button', class: 'fav__tool fav__tool--add', 'aria-label': 'Add this page to Favorites' },
    icon('/img/fav-add-star.svg', 16),
  );
  const list = h('ul', { class: 'fav__list', 'aria-label': 'My Favorites' });
  const empty = h('p', { class: 'fav__empty', hidden: true });
  const status = h('p', { class: 'visually-hidden', role: 'status' });
  // AFL3-22: the "order updated · Undo" toast lives inside the dialog; the
  // page's own toast region is inert while this modal dialog is open.
  const toastRegion = h('div', { class: 'toast-region', role: 'status', 'aria-live': 'polite' });
  const toaster = createToaster(toastRegion, { timers });
  const reorder = attachReorder({ list, store, status, toaster, timers, fallbackFocus: search });

  // ★ in the toolbar saves the page being viewed, like the star in its band.
  addButton.addEventListener('click', () => {
    if (!current || !store.add(current.id)) return;
    status.textContent = `${current.title} added to My Favorites`;
    // The button disables itself once the page is saved; keep focus usable.
    search.focus();
  });
  search.addEventListener('input', render);

  // AFL3-22: the handle drags the row and opens its Reorder Menu. Only shown
  // when the whole list is visible: moving within search results is unclear.
  function row(page, reorderable) {
    const handle =
      reorderable &&
      h(
        'button',
        {
          type: 'button',
          class: 'fav__handle',
          'aria-label': `Reorder ${page.title}`,
          'aria-haspopup': 'menu',
          'aria-expanded': 'false',
          dataset: { focusKey: `${page.id}:handle` },
        },
        icon('/img/fav-drag-handle.svg', 16),
      );
    return h(
      'li',
      { class: 'fav__row' },
      handle,
      h(
        'a',
        {
          class: 'fav__item',
          href: pageHref(page.id),
          // Rows are dragged by our own code, never as a browser link drag.
          draggable: 'false',
          dataset: { pageId: page.id, focusKey: `${page.id}:link` },
        },
        h('strong', { class: 'fav__name', text: page.title }),
        h('span', { class: 'fav__path', text: ` | ${pagePath(page)}` }),
      ),
    );
  }

  function render() {
    reorder.reset();
    const query = search.value.trim().toLowerCase();
    const pages = store.list().map(findPage).filter(Boolean);
    const shown = pages.filter((page) => `${page.title} ${pagePath(page)}`.toLowerCase().includes(query));
    const reorderable = query === '' && shown.length > 1;

    // Rebuilding the rows must not drop keyboard focus: it goes to the same
    // control of the same page, wherever that row is now.
    const active = document.activeElement;
    const focusKey = list.contains(active) ? active.dataset.focusKey : undefined;
    list.replaceChildren(...shown.map((page) => row(page, reorderable)));
    list.classList.toggle('fav__list--static', !reorderable);
    if (focusKey) {
      [...list.querySelectorAll('[data-focus-key]')].find((el) => el.dataset.focusKey === focusKey)?.focus();
    }

    if (pages.length === 0) {
      empty.textContent = 'No favorites yet. Select the star on any page to add it here.';
    } else if (shown.length === 0) {
      empty.textContent = `No favorites match "${search.value.trim()}".`;
    }
    empty.hidden = shown.length > 0;
    list.hidden = shown.length === 0;

    const canAdd = Boolean(current) && !store.has(current.id);
    addButton.disabled = !canAdd;
  }

  drawer.dialog.append(
    h(
      'div',
      { class: 'fav__head' },
      icon('/img/fav-title-star.svg', 22, 'fav__title-icon'),
      h('h2', { id: 'favorite-menu-title', class: 'fav__title', text: 'Favorite Menu' }),
      closeButton('Close Favorite Menu', '/img/fav-close.svg', () => drawer.close()),
    ),
    h(
      'div',
      { class: 'fav__toolbar' },
      h('span', { class: 'fav__tool fav__tool--search', 'aria-hidden': 'true' }, icon('/img/fav-search.svg', 16)),
      h('label', { class: 'visually-hidden', for: 'favorite-search', text: 'Search favorite menu' }),
      search,
      h(
        'button',
        { type: 'button', class: 'fav__tool', disabled: true, 'aria-label': 'Favorite settings (coming later)' },
        icon('/img/fav-cog.svg', 17),
      ),
      addButton,
    ),
    h(
      'div',
      { class: 'fav__body' },
      h('div', { class: 'fav__folder' }, icon('/img/fav-folder.svg', 16), h('span', { text: 'My Favorites' })),
      h('div', { class: 'fav__content' }, list, empty, status),
    ),
    reorder.menu,
    toastRegion,
  );
  drawer.dialog.addEventListener('close', () => {
    toaster.hide();
    reorder.reset();
  });

  store.subscribe(render);
  render();

  return {
    ...drawer,
    open(opener) {
      search.value = '';
      status.textContent = '';
      render();
      drawer.open(opener);
    },
  };
}

// ------------------------------------------------------------------ public

/**
 * Builds both drawers and adds them to <body>.
 * @param {object} options
 * @param {ReturnType<import('./favorites.js').createFavoritesStore>} options.store
 * @param {string|null} [options.currentPageId] Service page being viewed, if any.
 * @param {{ setTimeout: Function, clearTimeout: Function }} [options.timers]
 *   For the Favorite Menu's toast and highlight; tests pass fake timers.
 */
export function createMenus({ store, currentPageId = null, timers = globalThis }) {
  // "See all" hands on the Main Menu's opener (☰): when the Favorite Menu
  // closes, focus goes back there, not to a button in the closed Main Menu.
  const main = buildMainMenu({ store, currentPageId, onSeeAll: () => openFavorites(main.openedBy()) });
  const favorites = buildFavoriteMenu({ store, currentPageId, timers });
  document.body.append(main.dialog, favorites.dialog);

  function openMain(opener) {
    favorites.close();
    main.open(opener);
  }

  function openFavorites(opener) {
    main.close();
    favorites.open(opener);
  }

  return { main, favorites, openMain, openFavorites };
}
