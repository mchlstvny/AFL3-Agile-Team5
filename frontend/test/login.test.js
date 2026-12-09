import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MESSAGES, initLoginPage, rateLimitMessage } from '../public/js/login-page.js';
import { FakeApiError, fakeApi, fakeLocation, flush, loadPage } from './helpers.js';

function setup(apiOptions) {
  const dom = loadPage('login.html');
  const api = fakeApi(apiOptions);
  const location = fakeLocation('http://localhost:8080/login.html');
  initLoginPage({ api, location });
  const form = document.getElementById('login-form');
  const submit = () => form.dispatchEvent(new dom.window.Event('submit', { cancelable: true }));
  const field = (name) => form.elements.namedItem(name);
  const error = () => document.getElementById('login-error').textContent;
  const button = form.querySelector('[type="submit"]');
  return { dom, api, location, form, submit, field, error, button };
}

test('the page is a plain labelled form; submit is enabled once JS runs', () => {
  const html = loadPage('login.html').window.document;
  assert.equal(html.querySelector('[type="submit"]').disabled, true, 'disabled without JS');
  assert.equal(html.querySelector('label[for="username"]').textContent, 'Username');
  assert.equal(html.getElementById('password').getAttribute('type'), 'password');
  assert.equal(html.getElementById('password').getAttribute('autocomplete'), 'current-password');
  assert.equal(html.getElementById('login-error').getAttribute('role'), 'alert');

  const { button } = setup();
  assert.equal(button.disabled, false);
});

test('empty fields are caught before calling the server', () => {
  const { api, submit, error, field } = setup();
  field('username').value = '   ';
  submit();
  assert.equal(error(), MESSAGES.missing);
  assert.equal(document.activeElement, field('username'));
  assert.deepEqual(api.calls, []);
});

test('a successful login sends the trimmed username and goes to the dashboard', async () => {
  const { api, location, submit, field, button } = setup();
  field('username').value = ' bima01 ';
  field('password').value = 'pw from the PR';
  submit();
  assert.equal(button.disabled, true, 'no double submit while waiting');
  await flush();
  assert.deepEqual(api.calls, [['login', 'bima01', 'pw from the PR']]);
  assert.deepEqual(location.replaced, ['/']);
});

test('wrong credentials show one generic message and clear the password', async () => {
  const { submit, field, error, button, location } = setup({
    login: () => Promise.reject(new FakeApiError(401, 'Invalid username or password.')),
  });
  field('username').value = 'bima01';
  field('password').value = 'wrong';
  submit();
  await flush();
  assert.equal(error(), MESSAGES.invalid);
  assert.equal(field('password').value, '');
  assert.equal(document.activeElement, field('password'));
  assert.equal(button.disabled, false);
  assert.deepEqual(location.replaced, []);
});

test('rate limiting and network errors get their own messages', async () => {
  const limited = setup({ login: () => Promise.reject(new FakeApiError(429, 'x', 900)) });
  limited.field('username').value = 'bima01';
  limited.field('password').value = 'x';
  limited.submit();
  await flush();
  assert.equal(limited.error(), 'Too many failed attempts. Please try again in 15 minutes.');
  assert.equal(rateLimitMessage(30), 'Too many failed attempts. Please try again in 1 minute.');
  assert.equal(rateLimitMessage(null), 'Too many failed attempts. Please try again later.');

  const offline = setup({ login: () => Promise.reject(new FakeApiError(0, 'Cannot reach the server.')) });
  offline.field('username').value = 'bima01';
  offline.field('password').value = 'x';
  offline.submit();
  await flush();
  assert.equal(offline.error(), 'Cannot reach the server.');

  const broken = setup({ login: () => Promise.reject(new FakeApiError(500, '<b>stack trace</b>')) });
  broken.field('username').value = 'bima01';
  broken.field('password').value = 'x';
  broken.submit();
  await flush();
  assert.equal(broken.error(), MESSAGES.generic, 'server details are not shown');
});
