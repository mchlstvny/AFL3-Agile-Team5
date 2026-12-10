import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

import { TOAST_TIMEOUT_MS, createToaster } from '../public/js/toast.js';
import { fakeTimers, loadPage } from './helpers.js';

let dom;
let region;
let timers;
let toaster;

beforeEach(() => {
  dom = loadPage('service.html');
  region = document.querySelector('[data-toast-region]');
  timers = fakeTimers();
  toaster = createToaster(region, { timers });
});

const message = () => region.querySelector('.toast__message')?.textContent ?? null;

test('the toast region is a polite live region that exists before any toast', () => {
  assert.equal(region.getAttribute('role'), 'status');
  assert.equal(region.getAttribute('aria-live'), 'polite');
});

test('shows the message with its icon and hides after 3 seconds', () => {
  toaster.show({ icon: '/img/toast-star.svg', message: 'Survey added to My Favorites' });
  assert.equal(message(), 'Survey added to My Favorites');
  assert.equal(region.querySelector('.toast__icon').getAttribute('src'), '/img/toast-star.svg');
  assert.equal(TOAST_TIMEOUT_MS, 3000);

  timers.tick(2999);
  assert.ok(message());
  timers.tick(1);
  assert.equal(message(), null);
});

test('waits while hovered or focused, then hides', () => {
  const el = toaster.show({ message: 'Hello', actionLabel: 'View', onAction() {} });
  el.dispatchEvent(new dom.window.MouseEvent('mouseenter'));
  timers.tick(10_000);
  assert.ok(message(), 'stays while the pointer is over it');

  el.dispatchEvent(new dom.window.MouseEvent('mouseleave'));
  el.dispatchEvent(new dom.window.FocusEvent('focusin'));
  timers.tick(10_000);
  assert.ok(message(), 'stays while focus is inside');

  el.dispatchEvent(new dom.window.FocusEvent('focusout'));
  timers.tick(TOAST_TIMEOUT_MS);
  assert.equal(message(), null);
});

test('the action runs once and closes the toast; Escape closes it too', () => {
  let runs = 0;
  toaster.show({ message: 'Removed', actionLabel: 'Undo', onAction: () => runs++ });
  const action = region.querySelector('.toast__action');
  assert.equal(action.tagName, 'BUTTON');
  assert.equal(action.textContent, 'Undo');
  action.click();
  assert.equal(runs, 1);
  assert.equal(message(), null);

  const el = toaster.show({ message: 'Again' });
  const escape = new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  el.dispatchEvent(escape);
  assert.equal(message(), null);
  assert.equal(escape.defaultPrevented, true, 'AFL3-22: a dialog around the toast stays open');
  assert.equal(timers.pending, 0, 'no stray timers left');
});

test('a new toast replaces the current one', () => {
  toaster.show({ message: 'First' });
  toaster.show({ message: 'Second' });
  assert.equal(region.querySelectorAll('.toast').length, 1);
  assert.equal(message(), 'Second');
});

test('focus goes back to the given element if the toast closes while focused', () => {
  const star = document.createElement('button');
  document.body.append(star);
  toaster.show({ message: 'Removed', actionLabel: 'Undo', onAction() {}, returnFocus: star });
  region.querySelector('.toast__action').focus();
  region.querySelector('.toast__action').click();
  assert.equal(document.activeElement, star);
});

test('messages are text, never HTML', () => {
  toaster.show({ message: '<img src=x onerror=alert(1)> added' });
  assert.equal(message(), '<img src=x onerror=alert(1)> added');
  assert.equal(region.querySelector('.toast__message img'), null);
});
