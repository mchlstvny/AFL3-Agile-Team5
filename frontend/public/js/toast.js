// Toast confirmation (Figma: "Toast · Added" / "Toast · Removed").
// One toast at a time, shown in a polite live region so screen readers read
// the message. It hides after `timeout` ms, but waits while the pointer is
// over it or focus is inside it, and Escape closes it.

import { h, icon } from './dom.js';

export const TOAST_TIMEOUT_MS = 3000;

export function createToaster(region, { timeout = TOAST_TIMEOUT_MS, timers = globalThis } = {}) {
  let current = null;

  function hide() {
    if (!current) return;
    const { el, timer, returnFocus } = current;
    current = null;
    timers.clearTimeout(timer);
    const hadFocus = el.contains(el.ownerDocument.activeElement);
    el.remove();
    // Don't strand keyboard users on <body> when the toast goes away.
    if (hadFocus && returnFocus && returnFocus.isConnected) returnFocus.focus();
  }

  function startTimer() {
    timers.clearTimeout(current.timer);
    const toast = current;
    toast.timer = timers.setTimeout(() => {
      if (current === toast) hide();
    }, timeout);
  }

  function pause() {
    if (current) timers.clearTimeout(current.timer);
  }

  function resume() {
    if (current && !current.hovered && !current.focused) startTimer();
  }

  /**
   * @param {object} options
   * @param {string} [options.icon]     Icon image URL.
   * @param {string} options.message    Plain text (never parsed as HTML).
   * @param {string} [options.actionLabel] e.g. "View" or "Undo".
   * @param {() => void} [options.onAction]
   * @param {HTMLElement} [options.returnFocus] Gets focus back if the toast
   *   closes while focus is inside it.
   */
  function show({ icon: iconSrc, message, actionLabel, onAction, returnFocus }) {
    hide();
    const parts = [iconSrc ? icon(iconSrc, 18, 'toast__icon') : null, h('p', { class: 'toast__message', text: message })];
    if (actionLabel && onAction) {
      parts.push(
        h('span', { class: 'toast__divider', 'aria-hidden': 'true' }),
        h('button', {
          type: 'button',
          class: 'toast__action',
          text: actionLabel,
          onClick: () => {
            hide();
            onAction();
          },
        }),
      );
    }
    const el = h('div', { class: 'toast' }, parts);
    const toast = { el, timer: undefined, hovered: false, focused: false, returnFocus };
    el.addEventListener('mouseenter', () => {
      toast.hovered = true;
      pause();
    });
    el.addEventListener('mouseleave', () => {
      toast.hovered = false;
      resume();
    });
    el.addEventListener('focusin', () => {
      toast.focused = true;
      pause();
    });
    el.addEventListener('focusout', (event) => {
      if (el.contains(event.relatedTarget)) return;
      toast.focused = false;
      resume();
    });
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      // Inside a dialog (the Favorite Menu's reorder toast), Escape closes
      // only the toast, not the dialog too.
      event.preventDefault();
      hide();
    });
    current = toast;
    region.append(el);
    startTimer();
    return el;
  }

  return { show, hide, get current() { return current ? current.el : null; } };
}
