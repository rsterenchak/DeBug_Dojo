// Home: the streak, level and time-to-start strip worked out from the rep
// records, the low-supply and run-out notices, and the start buttons that
// serve the next unseen item.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeState, trendPoints, mountHome, TREND_LENGTH, TREND_WIDTH, TREND_HEIGHT } from '../src/screens/home.js';
import { createStore } from '../src/store.js';

const DAY = 24 * 60 * 60 * 1000;
const today = new Date(2026, 10, 30, 12);

function codingItems(count, level = 1) {
  return Array.from({ length: count }, (_, i) => ({ id: `c-${level}${i}`, kind: 'coding', level }));
}

// A finished coding rep on item `itemId`, `daysAgo` days before today, that
// took `seconds` to commit its start.
function codingRep(itemId, { daysAgo = 0, seconds = 60, level = 1, mark = null } = {}) {
  const createdAt = today.getTime() - daysAgo * DAY;
  return {
    id: `rep-${itemId}-${daysAgo}`,
    createdAt,
    kind: 'coding',
    level,
    itemId,
    events: [
      { type: 'shown', at: createdAt },
      { type: 'step', step: 3, at: createdAt + seconds * 1000 },
      { type: 'review', at: createdAt + seconds * 1000 },
    ],
    answers: {},
    mark,
  };
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  };
}

test('a fresh device shows no streak, level 1 and an empty trend', () => {
  const state = homeState(codingItems(8), [], today);
  assert.equal(state.streak, 0);
  assert.equal(state.coding.level, 1);
  assert.deepEqual(state.trend, []);
  assert.equal(state.latest, null);
  assert.equal(state.coding.item.id, 'c-10');
  assert.equal(state.coding.notice, null);
});

test('the streak and trend come from the rep records', () => {
  const reps = [
    codingRep('c-10', { daysAgo: 2, seconds: 150 }),
    codingRep('c-11', { daysAgo: 1, seconds: 95 }),
    codingRep('c-12', { daysAgo: 0, seconds: 72 }),
  ];
  const state = homeState(codingItems(10), reps, today);
  assert.equal(state.streak, 3);
  assert.deepEqual(state.trend, [150, 95, 72]);
  assert.equal(state.latest, '01:12');
  assert.equal(state.coding.item.id, 'c-13', 'seen items are not served again');
});

test('the trend keeps only the most recent figures at the current level', () => {
  const items = [...codingItems(20, 1), ...codingItems(20, 2)];
  const reps = [];
  for (let i = 0; i < 4; i += 1) reps.push(codingRep(`c-1${i}`, { daysAgo: 30 - i, seconds: 500, mark: 'matched' }));
  for (let i = 0; i < 12; i += 1) reps.push(codingRep(`c-2${i}`, { daysAgo: 20 - i, seconds: 10 + i, level: 2 }));
  const state = homeState(items, reps, today);
  assert.equal(state.coding.level, 2);
  assert.equal(state.trend.length, TREND_LENGTH);
  assert.deepEqual(state.trend, [12, 13, 14, 15, 16, 17, 18, 19, 20, 21]);
});

test('below five unseen items, a notice says how many are left at this level', () => {
  const items = codingItems(6);
  const reps = [codingRep('c-10'), codingRep('c-11')];
  const state = homeState(items, reps, today);
  assert.equal(state.coding.remaining, 4);
  assert.equal(state.coding.notice, '4 unseen coding items left at level 1.');
  assert.equal(homeState(items, [...reps, codingRep('c-12'), codingRep('c-13'), codingRep('c-14')], today).coding.notice,
    '1 unseen coding item left at level 1.');
});

test('with no unseen items left, there is nothing to serve and the notice says so', () => {
  const items = codingItems(2);
  const state = homeState(items, [codingRep('c-10'), codingRep('c-11')], today);
  assert.equal(state.coding.item, null);
  assert.equal(state.coding.remaining, 0);
  assert.match(state.coding.notice, /run out/);
});

test('repo reps are unavailable until repo items exist', () => {
  const state = homeState(codingItems(8), [], today);
  assert.equal(state.repo.available, false);
  assert.equal(state.repo.item, null);
  assert.match(state.repo.notice, /No repo items yet/);
});

test('trend points spread across the width, with a longer time drawn higher', () => {
  const points = trendPoints([120, 60, 90]);
  assert.equal(points.length, 3);
  assert.ok(points[0].x < points[1].x && points[1].x < points[2].x);
  assert.ok(points[0].y < points[2].y && points[2].y < points[1].y, 'the slowest is highest, the fastest lowest');
  for (const { x, y } of points) {
    assert.ok(x >= 0 && x <= TREND_WIDTH);
    assert.ok(y >= 0 && y <= TREND_HEIGHT);
  }
  assert.deepEqual(trendPoints([]), []);
  assert.deepEqual(trendPoints([45]), [{ x: TREND_WIDTH / 2, y: TREND_HEIGHT / 2 }]);
});

// A minimal stand-in for the DOM, enough for mountHome to build its tree and
// for the test to find and click a button by its text.
function fakeDocument() {
  function node(tag) {
    const listeners = {};
    return {
      tag,
      className: '',
      textContent: '',
      disabled: false,
      children: [],
      append(...kids) { this.children.push(...kids); },
      setAttribute() {},
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.(); },
    };
  }
  return { createElement: node, createElementNS: (ns, tag) => node(tag) };
}

function findAll(root, match, found = []) {
  if (match(root)) found.push(root);
  for (const child of root.children ?? []) findAll(child, match, found);
  return found;
}

function mount(items, reps, canShow) {
  const store = createStore(memoryStorage());
  for (const rep of reps) store.addRep(rep);
  const container = document.createElement('main');
  const shown = [];
  mountHome(container, {}, { store, items, show: (name, params) => shown.push([name, params]), canShow });
  const button = (label) => findAll(container, (n) => n.tag === 'button' && n.textContent === label)[0];
  return { container, shown, button };
}

test('the coding start opens the coding opening with the next unseen item', () => {
  globalThis.document = fakeDocument();
  try {
    const items = codingItems(8);
    const { shown, button, container } = mount(items, [codingRep('c-10', { seconds: 84 })], () => true);
    assert.equal(findAll(container, (n) => n.className === 'home-trend-latest narrow-only')[0].textContent, '01:24');
    button('Start coding rep').click();
    button('Start coding rep').click();
    assert.equal(shown.length, 1, 'a second press does not open a second rep');
    assert.equal(shown[0][0], 'coding-opening');
    assert.equal(shown[0][1].item.id, 'c-11');
    assert.equal(shown[0][1].level, 1);
  } finally {
    delete globalThis.document;
  }
});

test('the starts are disabled when the supply has run out or the opening is not built', () => {
  globalThis.document = fakeDocument();
  try {
    const items = [...codingItems(1), { id: 'r-10', kind: 'repo', level: 1 }];
    const { shown, button } = mount(items, [codingRep('c-10')], (name) => name === 'coding-opening');
    assert.equal(button('Start coding rep').disabled, true);
    assert.equal(button('Start repo rep').disabled, true);
    button('Start coding rep').click();
    button('Start repo rep').click();
    assert.deepEqual(shown, []);
  } finally {
    delete globalThis.document;
  }
});

test('the History link is shown with no reps and opens History', () => {
  globalThis.document = fakeDocument();
  try {
    const { shown, button } = mount(codingItems(8), [], () => true);
    const link = button('History');
    assert.ok(link, 'home has a History link');
    assert.equal(link.className, 'text-link');
    link.click();
    assert.deepEqual(shown, [['history', undefined]]);
  } finally {
    delete globalThis.document;
  }
});

test('the latest time is a wide-only third stat and a phone-only number in the trend heading', () => {
  globalThis.document = fakeDocument();
  try {
    const { container } = mount(codingItems(8), [codingRep('c-10', { seconds: 84 })], () => true);
    const stats = findAll(container, (n) => n.className === 'home-stats')[0];
    assert.deepEqual(stats.children.map((n) => n.className), ['home-stat', 'home-stat', 'home-stat wide-only']);
    const third = stats.children[2];
    assert.deepEqual(third.children.map((n) => n.textContent), ['latest start', '01:24']);

    const head = findAll(container, (n) => n.className === 'home-trend-head')[0];
    const [label, number] = head.children;
    assert.deepEqual(label.children.map((n) => [n.className, n.textContent]), [
      ['narrow-only', 'latest '],
      ['', 'time to start · level 1'],
    ]);
    assert.equal(number.className, 'home-trend-latest narrow-only');
    assert.equal(number.textContent, third.children[1].textContent, 'both show the same figure');
  } finally {
    delete globalThis.document;
  }
});

test('with no timed starts the latest start stat reads --:--', () => {
  globalThis.document = fakeDocument();
  try {
    const { container } = mount(codingItems(8), [], () => true);
    const third = findAll(container, (n) => n.className === 'home-stat wide-only')[0];
    assert.deepEqual(third.children.map((n) => n.textContent), ['latest start', '--:--']);
  } finally {
    delete globalThis.document;
  }
});

// From 900px home and History fill the window's height and centre their
// content with auto margins, which fall back to top alignment when the
// content is taller than the window. The openings and the review stay
// top-aligned. These read the stylesheet, since the tests run without a DOM.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

function wideBlock() {
  const start = css.indexOf('@media (min-width: 900px)');
  assert.ok(start >= 0, 'stylesheet has a 900px media query');
  let depth = 0;
  for (let i = css.indexOf('{', start); i < css.length; i += 1) {
    if (css[i] === '{') depth += 1;
    if (css[i] === '}') depth -= 1;
    if (depth === 0) return css.slice(start, i + 1);
  }
  throw new Error('unclosed media block');
}

test('from 900px home and History fill the window and centre their content vertically', () => {
  const wide = wideBlock();
  assert.match(wide, /\.home,\s*\.history\s*\{[^}]*min-height:\s*calc\(100vh - 64px\)/);
  assert.match(wide, /\.home > :first-child,\s*\.history > :first-child\s*\{[^}]*margin-top:\s*auto/);
  assert.match(wide, /\.home > :last-child,\s*\.history > :last-child\s*\{[^}]*margin-bottom:\s*auto/);
  assert.match(wide, /\.home \.grow\s*\{[^}]*flex:\s*none/);
  assert.doesNotMatch(wide, /\.home\s*\{[^}]*justify-content:\s*center/, 'plain centring would push tall content above the top');
});

test('from 900px the review stays top-aligned and collapses to its content', () => {
  const wide = wideBlock();
  assert.match(wide, /\.review\s*\{[^}]*min-height:\s*0/);
  assert.doesNotMatch(wide, /\.review[^{,]*:first-child/);
});
