import assert from 'node:assert/strict';
import { test } from 'node:test';

import { MENU, PAGES, findPage, isKnownPage, pageHref, pagePath } from '../public/js/catalog.js';
import { DEFAULT_FAVORITES } from '../public/js/favorites.js';

function countLeaves(nodes) {
  return nodes.reduce((n, node) => n + (node.children ? countLeaves(node.children) : node.href ? 0 : 1), 0);
}

test('every menu leaf becomes exactly one page with a unique id', () => {
  assert.equal(PAGES.size, countLeaves(MENU));
  for (const [id, page] of PAGES) {
    assert.equal(page.id, id);
    assert.match(id, /^[a-z0-9-]+$/);
    assert.ok(page.title.length > 0);
    assert.ok(page.trail.length > 0, `${id} has a menu path`);
  }
});

test('the Figma pages are in the catalog with their menu paths', () => {
  assert.equal(pagePath(findPage('ukm-club-registration')), 'My Activity > UKM & CLUB > UKM & CLUB Registration');
  assert.equal(pagePath(findPage('online-catalog')), 'My Activity > Library > Online Catalog');
  assert.equal(pagePath(findPage('credit-point')), 'My Information > Credit Point');
  assert.equal(pagePath(findPage('my-final-project')), 'My Activity > My Final Project');
});

test('default favorites are real pages', () => {
  for (const id of DEFAULT_FAVORITES) assert.ok(isKnownPage(id), id);
});

test('lookups only accept known string ids', () => {
  for (const id of ['__proto__', 'constructor', 'toString', '', null, undefined, 42, {}]) {
    assert.equal(findPage(id), null);
    assert.equal(isKnownPage(id), false);
  }
});

test('page links stay on the service page and encode the id', () => {
  assert.equal(pageHref('online-catalog'), '/service.html?page=online-catalog');
  assert.equal(pageHref('a&b=c#d'), '/service.html?page=a%26b%3Dc%23d');
  assert.equal(pageHref('javascript:alert(1)'), '/service.html?page=javascript%3Aalert(1)');
});
