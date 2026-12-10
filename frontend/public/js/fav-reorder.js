// AFL3-22: reorder the Favorite Menu list (Figma 02-4 and 02-4b).
// - Drag a row up or down: with a mouse from anywhere on the row, with touch
//   or a pen from its handle. The row lifts and a dashed slot shows where it
//   will land.
// - The handle also opens a menu (Move up / Move down / Move to top / Move to
//   bottom): the keyboard way, and a way that needs no dragging.
// Every move is saved in the favorites store, so the Main Menu's My Favorites
// card (AFL3-10) follows it. Afterwards the row is highlighted for 1.5 s,
// screen readers hear its new position, and a toast offers Undo.

import { h, icon } from './dom.js';
import { findPage } from './catalog.js';

export const HIGHLIGHT_MS = 1500;
export const REORDER_ICON = '/img/toast-reorder.svg';
const DRAG_THRESHOLD_PX = 4; // smaller movements are still clicks
const SLIDE_MS = 150;
const MENU_GAP_PX = 7; // Figma: the menu sits 7px below the row

const ACTIONS = [
  { action: 'up', label: 'Move up', icon: '/img/reorder-up.svg', target: (index) => index - 1 },
  { action: 'down', label: 'Move down', icon: '/img/reorder-down.svg', target: (index) => index + 1 },
  { action: 'top', label: 'Move to top', icon: '/img/reorder-top.svg', target: () => 0 },
  { action: 'bottom', label: 'Move to bottom', icon: '/img/reorder-bottom.svg', target: (index, count) => count - 1 },
];

/**
 * Adds dragging and the Reorder Menu to the Favorite Menu list.
 * @param {object} options
 * @param {HTMLUListElement} options.list Holds li.fav__row rows, each with a
 *   .fav__handle button and an a.fav__item[data-page-id]. While the list has
 *   the class fav__list--static (searching, or fewer than 2 rows) nothing moves.
 * @param {ReturnType<import('./favorites.js').createFavoritesStore>} options.store
 * @param {HTMLElement} options.status Visually hidden role=status element.
 * @param {ReturnType<import('./toast.js').createToaster>} options.toaster Its
 *   region must be inside the dialog: outside a modal dialog it is inert.
 * @param {{ setTimeout: Function, clearTimeout: Function }} options.timers
 * @param {HTMLElement} options.fallbackFocus Gets focus if the toast closes while focused.
 * @returns {{ menu: HTMLElement, reset: () => void }} Put `menu` in the
 *   dialog, and call `reset()` before the rows are rebuilt.
 */
export function attachReorder({ list, store, status, toaster, timers, fallbackFocus }) {
  const doc = list.ownerDocument;
  const win = doc.defaultView;
  let press = null; // pointer held on a row: { row, startY, pointerId, dragged }
  let drag = null; // the row being dragged, see startDrag()
  let openFor = null; // { handle, id } while the menu is open
  let highlightTimer;
  let suppressClick = false;

  const items = ACTIONS.map(({ action, label, icon: src }) =>
    h(
      'button',
      { type: 'button', role: 'menuitem', tabindex: -1, class: 'fav__reorder-item', dataset: { action } },
      icon(src, 16),
      h('span', { text: label }),
    ),
  );
  const menu = h('div', { class: 'fav__reorder', role: 'menu', hidden: true }, items);

  const rows = () => [...list.children].filter((el) => el.classList.contains('fav__row'));
  const idOf = (row) => row.querySelector('.fav__item').dataset.pageId;
  const rowFor = (id) => rows().find((row) => idOf(row) === id) ?? null;
  const titleOf = (id) => findPage(id)?.title ?? id;
  const canReorder = () => !list.classList.contains('fav__list--static');

  function positionOf(id) {
    const ids = store.list();
    return `position ${ids.indexOf(id) + 1} of ${ids.length}`;
  }

  // Figma "Reordered": the moved row stands out for a moment.
  function highlight(id) {
    clearHighlight();
    rowFor(id)?.classList.add('fav__row--moved');
    highlightTimer = timers.setTimeout(clearHighlight, HIGHLIGHT_MS);
  }

  function clearHighlight() {
    timers.clearTimeout(highlightTimer);
    for (const row of rows()) row.classList.remove('fav__row--moved');
  }

  /** Saves a move, then gives feedback. Does nothing if the order stays the same. */
  function commit(id, to) {
    const from = store.move(id, to); // re-renders this list and the AFL3-10 card
    if (from === -1) return;
    status.textContent = `${titleOf(id)} moved to ${positionOf(id)}.`;
    highlight(id);
    toaster.show({
      icon: REORDER_ICON,
      message: 'Favorites order updated',
      actionLabel: 'Undo',
      returnFocus: fallbackFocus,
      onAction: () => {
        if (store.move(id, from) === -1) return;
        status.textContent = `${titleOf(id)} moved back to ${positionOf(id)}.`;
        highlight(id);
        rowFor(id)?.querySelector('.fav__handle')?.focus();
      },
    });
  }

  // ------------------------------------------------ Reorder Menu (02-4b)

  function openMenu(handle) {
    const row = handle.closest('.fav__row');
    const id = idOf(row);
    const ids = store.list();
    const index = ids.indexOf(id);
    closeMenu();
    openFor = { handle, id };
    menu.setAttribute('aria-label', `Move ${titleOf(id)}`);
    ACTIONS.forEach(({ target }, i) => {
      const to = target(index, ids.length);
      items[i].disabled = to < 0 || to >= ids.length || to === index;
    });
    handle.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    place(handle, row);
    items.find((item) => !item.disabled)?.focus({ preventScroll: true });
  }

  // Fixed, so it can reach past the panel as in Figma 02-4b. It opens above
  // the row when there is no room below.
  function place(handle, row) {
    const handleBox = handle.getBoundingClientRect();
    const rowBox = row.getBoundingClientRect();
    const height = menu.offsetHeight;
    const below = rowBox.bottom + MENU_GAP_PX;
    const above = rowBox.top - MENU_GAP_PX - height;
    menu.style.left = `${Math.max(4, handleBox.left - 5)}px`;
    menu.style.top = `${below + height > win.innerHeight && above >= 0 ? above : below}px`;
  }

  function closeMenu({ focus = false } = {}) {
    if (!openFor) return;
    const { handle } = openFor;
    const hadFocus = menu.contains(doc.activeElement);
    openFor = null;
    menu.hidden = true;
    handle.setAttribute('aria-expanded', 'false');
    // Never leave focus on a menu item that is no longer shown.
    if ((focus || hadFocus) && handle.isConnected) handle.focus();
  }

  menu.addEventListener('click', (event) => {
    const item = event.target.closest('.fav__reorder-item');
    if (!item || item.disabled || !openFor) return;
    const { id } = openFor;
    const ids = store.list();
    const { target } = ACTIONS.find(({ action }) => action === item.dataset.action);
    // Focus goes back to the handle; the re-render keeps it on this row's
    // handle in its new place.
    closeMenu({ focus: true });
    commit(id, target(ids.indexOf(id), ids.length));
  });

  function nextItem(key, enabled, at) {
    switch (key) {
      case 'ArrowDown':
        return enabled[(at + 1) % enabled.length];
      case 'ArrowUp':
        return enabled[(at <= 0 ? enabled.length : at) - 1];
      case 'Home':
        return enabled[0];
      case 'End':
        return enabled.at(-1);
      default:
        return null;
    }
  }

  menu.addEventListener('keydown', (event) => {
    const enabled = items.filter((item) => !item.disabled);
    const next = nextItem(event.key, enabled, enabled.indexOf(doc.activeElement));
    if (next) {
      event.preventDefault();
      next.focus();
    } else if (event.key === 'Escape') {
      event.preventDefault(); // closes the menu, not the whole Favorite Menu
      closeMenu({ focus: true });
    } else if (event.key === 'Tab') {
      // Back on the handle, the browser's Tab then moves on from there.
      closeMenu({ focus: true });
    }
  });

  // A press anywhere else closes the menu (the handle toggles it itself).
  doc.addEventListener(
    'pointerdown',
    (event) => {
      if (openFor && !menu.contains(event.target) && !openFor.handle.contains(event.target)) closeMenu();
    },
    true,
  );

  // Scrolling the Favorite Menu moves the rows away from the menu and the
  // drag's measurements, so both stop.
  doc.addEventListener(
    'scroll',
    (event) => {
      if (event.target !== doc && event.target.contains?.(list)) interrupt();
    },
    true,
  );
  win.addEventListener('resize', interrupt);

  function interrupt() {
    closeMenu();
    endDrag();
  }

  // The handle opens and closes the menu (click, Enter or Space).
  list.addEventListener('click', (event) => {
    const handle = event.target.closest('.fav__handle');
    if (!handle || !canReorder()) return;
    if (openFor?.handle === handle) closeMenu({ focus: true });
    else openMenu(handle);
  });

  // ---------------------------------------------------- dragging (02-4)

  list.addEventListener('pointerdown', (event) => {
    if (press || !canReorder() || event.button !== 0) return;
    const row = event.target.closest('.fav__row');
    if (!row) return;
    // Touch and pen drag by the handle only, so the list still scrolls.
    if (event.pointerType && event.pointerType !== 'mouse' && !event.target.closest('.fav__handle')) return;
    press = { row, startY: event.clientY, pointerId: event.pointerId, dragged: false };
    // On the document while the button is down, so a release anywhere counts.
    doc.addEventListener('pointermove', onPointerMove, true);
    doc.addEventListener('pointerup', onPointerUp, true);
    doc.addEventListener('pointercancel', onPointerCancel, true);
  });

  function onPointerMove(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    if (!press.dragged && Math.abs(event.clientY - press.startY) > DRAG_THRESHOLD_PX) startDrag();
    if (drag) follow(event.clientY);
  }

  function onPointerUp(event) {
    if (!press || event.pointerId !== press.pointerId) return;
    const { dragged } = press;
    const done = drag; // null if Escape or a scroll stopped the drag
    endPress();
    if (!dragged) return; // a plain click: it opens the page or the menu
    suppressNextClick();
    if (done && done.to !== done.from) commit(done.id, done.to);
  }

  function onPointerCancel(event) {
    if (press && event.pointerId === press.pointerId) endPress();
  }

  function startDrag() {
    const { row, startY, pointerId } = press;
    press.dragged = true;
    closeMenu();
    clearHighlight(); // the last move's highlight would hide the lifted look
    const all = rows();
    const box = row.getBoundingClientRect();
    const listBox = list.getBoundingClientRect();
    const centre = box.top + box.height / 2;
    drag = {
      row,
      id: idOf(row),
      from: all.indexOf(row),
      to: all.indexOf(row),
      startY,
      centre,
      // The row's centre stays inside the list, so it never stretches the panel.
      minDy: listBox.top - centre,
      maxDy: listBox.bottom - centre,
      // Middles of the other rows where they start. Fixed points keep the
      // slot from jumping back and forth while the rows slide.
      mids: all
        .filter((other) => other !== row)
        .map((other) => {
          const r = other.getBoundingClientRect();
          return r.top + r.height / 2;
        }),
      slot: h('li', { class: 'fav__slot', 'aria-hidden': 'true' }),
    };
    drag.slot.style.height = `${box.height}px`;
    row.before(drag.slot);
    row.classList.add('fav__row--lifted');
    row.style.top = `${box.top - listBox.top}px`;
    list.classList.add('fav__list--dragging');
    try {
      row.setPointerCapture?.(pointerId);
    } catch {
      // Not an active pointer (a synthetic event); the document still hears it.
    }
    doc.addEventListener('keydown', onDragKey, true);
  }

  function follow(clientY) {
    const dy = Math.min(Math.max(clientY - drag.startY, drag.minDy), drag.maxDy);
    drag.row.style.transform = `translateY(${dy}px)`;
    const to = drag.mids.filter((mid) => mid < drag.centre + dy).length;
    if (to === drag.to) return;
    drag.to = to;
    const others = rows().filter((other) => other !== drag.row);
    slide(others, () => list.insertBefore(drag.slot, others[to] ?? null));
  }

  // The other rows glide to their new places instead of jumping.
  function slide(others, change) {
    const still = win.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const before = still ? null : others.map((row) => row.getBoundingClientRect().top);
    change();
    if (!before) return;
    others.forEach((row, i) => {
      const delta = before[i] - row.getBoundingClientRect().top;
      if (!delta) return;
      row.style.transition = 'none';
      row.style.transform = `translateY(${delta}px)`;
      row.getBoundingClientRect(); // start from the old place
      row.style.transition = `transform ${SLIDE_MS}ms ease`;
      row.style.transform = '';
    });
  }

  function onDragKey(event) {
    if (event.key !== 'Escape' || !drag) return;
    // Cancels the drag only: the Favorite Menu and any toast stay open.
    event.preventDefault();
    event.stopPropagation();
    endDrag();
  }

  function endDrag() {
    if (!drag) return;
    const { row, slot } = drag;
    drag = null;
    doc.removeEventListener('keydown', onDragKey, true);
    slot.remove();
    list.classList.remove('fav__list--dragging');
    row.classList.remove('fav__row--lifted');
    for (const other of rows()) {
      other.style.top = '';
      other.style.transform = '';
      other.style.transition = '';
    }
  }

  function endPress() {
    endDrag();
    press = null;
    doc.removeEventListener('pointermove', onPointerMove, true);
    doc.removeEventListener('pointerup', onPointerUp, true);
    doc.removeEventListener('pointercancel', onPointerCancel, true);
  }

  // The click that ends a drag must not open the page or the menu.
  function suppressNextClick() {
    suppressClick = true;
    timers.setTimeout(() => {
      suppressClick = false;
    }, 0);
  }

  list.addEventListener(
    'click',
    (event) => {
      if (!suppressClick) return;
      suppressClick = false;
      event.preventDefault();
      event.stopPropagation();
    },
    true,
  );

  /** Closes the menu and drops a drag in progress (the rows are being rebuilt). */
  function reset() {
    closeMenu();
    endPress();
  }

  return { menu, reset };
}
