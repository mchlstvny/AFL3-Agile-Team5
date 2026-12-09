// Login page. The form only works with JS: the submit button starts
// disabled and is enabled here, so the browser never posts form-encoded data.

import { createApi } from './api.js';

export const MESSAGES = Object.freeze({
  missing: 'Enter your username and password.',
  invalid: 'Invalid username or password.',
  generic: 'Something went wrong. Please try again.',
});

export function rateLimitMessage(retryAfterSeconds) {
  if (!retryAfterSeconds || retryAfterSeconds <= 0) return 'Too many failed attempts. Please try again later.';
  const minutes = Math.ceil(retryAfterSeconds / 60);
  return `Too many failed attempts. Please try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`;
}

export function messageFor(error) {
  if (error && error.status === 401) return MESSAGES.invalid;
  if (error && error.status === 429) return rateLimitMessage(error.retryAfterSeconds);
  if (error && error.status === 0) return error.message; // offline
  return MESSAGES.generic;
}

export function initLoginPage({ api = createApi(), location = window.location } = {}) {
  const form = document.getElementById('login-form');
  const username = form.elements.namedItem('username');
  const password = form.elements.namedItem('password');
  const submit = form.querySelector('[type="submit"]');
  const error = document.getElementById('login-error');
  let busy = false;

  // #login-error is a role="alert" region that stays in the page (it only
  // collapses when empty), so every new message is announced.
  function showError(message) {
    error.textContent = message;
  }

  function setBusy(value) {
    busy = value;
    submit.disabled = value;
    submit.textContent = value ? 'Logging in…' : 'Log in';
    form.setAttribute('aria-busy', String(value));
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const name = username.value.trim();
    if (!name || !password.value) {
      showError(MESSAGES.missing);
      (name ? password : username).focus();
      return;
    }

    error.textContent = '';
    setBusy(true);
    try {
      await api.login(name, password.value);
      location.replace('/');
      return; // keep the button disabled while the dashboard loads
    } catch (err) {
      password.value = '';
      showError(messageFor(err));
      password.focus();
    }
    setBusy(false);
  });

  setBusy(false); // JS is running: allow submitting
  return { form };
}
