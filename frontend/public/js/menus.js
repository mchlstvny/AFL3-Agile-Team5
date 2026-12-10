// Main Menu (☰) and Favorite Menu (★) drawers, built on <dialog>, which
// gives a focus trap, Escape to close and a backdrop for free.
// - AFL3-8: the Main Menu is navigation; the Favorite Menu lists the saved
//   pages with a working filter.
// - AFL3-9: every page row in the Main Menu has a star that saves or removes
//   the page without opening it. It shows on hover or focus, and stays
//   (filled) while the page is saved. The saved state is the same everywhere.
// A Favorites section in the Main Menu (AFL3-10) and remove/reorder inside
// the Favorite Menu (AFL3-21, AFL3-22) belong to later stories.

import { h, icon } from './dom.js';
import { MENU, findPage, pageHref, pagePath } from './catalog.js';
import { createStarButton } from './star-button.js';

const DEFAULT_OPEN_GROUP = 'my-activity'; // expanded in the Figma Main Menu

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

function buildMainMenu({ store, currentPageId }) {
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

  drawer.dialog.append(
    h(
      'div',
      { class: 'drawer__head' },
      icon('/img/bars.svg', 20, 'drawer__icon'),
      h('h2', { id: 'main-menu-title', class: 'drawer__title', text: 'Main Menu' }),
      closeButton('Close Main Menu', '/img/menu-close.svg', () => drawer.close()),
    ),
    h('nav', { class: 'drawer__body', 'aria-labelledby': 'main-menu-title' }, list),
    status,
  );

  // The stars follow the store themselves; this keeps the link text in step.
  function renderSaved() {
    for (const { id, note } of savedNotes) note.hidden = !store.has(id);
  }
  store.subscribe(renderSaved);
  renderSaved();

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

function buildFavoriteMenu({ store, currentPageId }) {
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

  // ★ in the toolbar saves the page being viewed, like the star in its band.
  addButton.addEventListener('click', () => {
    if (!current || !store.add(current.id)) return;
    status.textContent = `${current.title} added to My Favorites`;
    // The button disables itself once the page is saved; keep focus usable.
    search.focus();
  });
  search.addEventListener('input', render);

  function render() {
    const query = search.value.trim().toLowerCase();
    const pages = store.list().map(findPage).filter(Boolean);
    const shown = pages.filter((page) => `${page.title} ${pagePath(page)}`.toLowerCase().includes(query));

    list.replaceChildren(
      ...shown.map((page) =>
        h(
          'li',
          {},
          h(
            'a',
            { class: 'fav__item', href: pageHref(page.id), dataset: { pageId: page.id } },
            h('strong', { class: 'fav__name', text: page.title }),
            h('span', { class: 'fav__path', text: ` | ${pagePath(page)}` }),
          ),
        ),
      ),
    );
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
  );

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
 */
export function createMenus({ store, currentPageId = null }) {
  const main = buildMainMenu({ store, currentPageId });
  const favorites = buildFavoriteMenu({ store, currentPageId });
  document.body.append(main.dialog, favorites.dialog);
  return {
    main,
    favorites,
    openMain: (opener) => {
      favorites.close();
      main.open(opener);
    },
    openFavorites: (opener) => {
      main.close();
      favorites.open(opener);
    },
  };
}
