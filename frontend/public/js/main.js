// Entry point for every page; <body data-page> says which one this is.
// Tests import the page modules directly, never this file.

import { initLoginPage } from './login-page.js';
import { startServicePage } from './service-page.js';
import { initShell } from './shell.js';

const page = document.body.dataset.page;

if (page === 'login') {
  initLoginPage();
} else if (page === 'dashboard') {
  initShell();
} else if (page === 'service') {
  startServicePage();
}
