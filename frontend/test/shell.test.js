import assert from 'node:assert/strict';
import { test } from 'node:test';

import { createApi } from '../public/js/api.js';
import { greetingFor, initShell, initialsFor } from '../public/js/shell.js';
import { FakeApiError, fakeApi, fakeLocation, fakeTimers, flush, loadPage, memoryStorage } from './helpers.js';

async function openDashboard(apiOptions) {
  const dom = loadPage('index.html');
  const api = fakeApi(apiOptions);
  const location = fakeLocation('http://localhost:8080/');
  const shell = await initShell({ api, location, storage: memoryStorage(), timers: fakeTimers() });
  return { dom, api, location, shell };
}

test('signed-out visitors are sent to the login page', async () => {
  const { location, shell } = await openDashboard({ meError: new FakeApiError(401) });
  assert.equal(shell, null);
  assert.deepEqual(location.replaced, ['/login.html']);
});

test('the header greets the signed-in user', async () => {
  const { shell } = await openDashboard();
  assert.equal(shell.username, 'bima01');
  assert.equal(document.querySelector('[data-username]').textContent, 'Hi, bima01');
  assert.equal(document.querySelector('[data-initials]').textContent, 'BI');
  assert.match(document.querySelector('[data-greeting]').textContent, /^Good (morning|afternoon|evening)$/);
  assert.equal(greetingFor(new Date(2026, 11, 10, 9)), 'Good morning');
  assert.equal(greetingFor(new Date(2026, 11, 10, 14)), 'Good afternoon');
  assert.equal(greetingFor(new Date(2026, 11, 10, 20)), 'Good evening');
  assert.equal(initialsFor('42'), '42');
});

test('the dashboard has no page star; pages are saved from the Main Menu (Figma scope note)', async () => {
  await openDashboard();
  assert.equal(document.querySelector('#main .star'), null);
  assert.ok(document.querySelector('#main-menu .star--menu'), 'AFL3-9 stars in the Main Menu instead');
});

test('the ☰ and ★ rail buttons open the two menus', async () => {
  await openDashboard();
  document.querySelector('[data-open="main-menu"]').click();
  assert.equal(document.getElementById('main-menu').open, true);
  document.querySelector('[data-open="favorite-menu"]').click();
  assert.equal(document.getElementById('favorite-menu').open, true);
  assert.equal(document.getElementById('main-menu').open, false);
});

test('Log out ends the session and goes to the login page', async () => {
  const { api, location } = await openDashboard();
  document.querySelector('[data-logout]').click();
  await flush();
  assert.deepEqual(api.calls.at(-1), ['logout']);
  assert.deepEqual(location.replaced, ['/login.html']);
});

test('a failed log out says so and lets the user retry', async () => {
  const { location } = await openDashboard({ logoutError: new FakeApiError(0) });
  const button = document.querySelector('[data-logout]');
  button.click();
  await flush();
  assert.deepEqual(location.replaced, []);
  assert.equal(button.disabled, false);
  assert.equal(document.querySelector('.toast__message').textContent, 'Could not log out. Please try again.');
});

test('the API client sends same-origin JSON and maps errors', async () => {
  const requests = [];
  const reply = (status, body, headers = {}) =>
    new Response(body === null ? null : JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    });
  const responses = [
    reply(200, { username: 'bima01' }),
    reply(401, { error: 'Invalid username or password.' }),
    reply(429, { error: 'Too many failed attempts. Please try again later.' }, { 'Retry-After': '900' }),
    new Response(null, { status: 204 }),
  ];
  const api = createApi(async (path, init) => {
    requests.push({ path, init });
    return responses.shift();
  });

  assert.deepEqual(await api.login('bima01', 'secret'), { username: 'bima01' });
  assert.equal(requests[0].path, '/api/login');
  assert.equal(requests[0].init.method, 'POST');
  assert.equal(requests[0].init.credentials, 'same-origin');
  assert.equal(requests[0].init.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requests[0].init.body), { username: 'bima01', password: 'secret' });

  await assert.rejects(api.login('bima01', 'nope'), { status: 401, message: 'Invalid username or password.' });
  await assert.rejects(api.login('bima01', 'nope'), { status: 429, retryAfterSeconds: 900 });
  assert.equal(await api.logout(), null);

  const offline = createApi(async () => {
    throw new TypeError('Failed to fetch');
  });
  await assert.rejects(offline.me(), { status: 0 });
});
