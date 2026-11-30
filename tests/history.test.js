// History: the reps under their days with the time to start and mark, rows
// that reopen a rep's review, a rep whose item is gone, the empty state, and
// a mark changed from History reaching home's level.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { historyState, mountHistory, shortClock, dayHeading, clearTodayText, clearAllText, MISSING_TITLE, UNMARKED, EMPTY_TEXT, CLEAR_TODAY, CLEAR_ALL } from '../src/screens/history.js';
import { mountReview } from '../src/screens/review.js';
import { homeState } from '../src/screens/home.js';
import { createStore, STORAGE_KEY } from '../src/store.js';

const today = new Date(2026, 10, 30, 12);
const DAY = 24 * 60 * 60 * 1000;

const items = [
  { id: 'c-1', kind: 'coding', level: 1, title: 'Longest run of equal values', statement: 'Given an array.', key: { ask: 'a', example: { input: 'i', result: 'r' }, pattern: 'p', tells: [] } },
  { id: 'c-2', kind: 'coding', level: 1, title: 'Pairs that sum to a target', statement: 'Given an array.', key: { ask: 'a', example: { input: 'i', result: 'r' }, pattern: 'p', tells: [] } },
  { id: 'r-1', kind: 'repo', level: 1, title: 'Issue: cart total', report: 'The cart total is wrong.', key: { firstSource: 'tests', leadsTo: 'src/cart.js', broken: 'b', compare: 'c' } },
];

// A finished rep on `itemId`, `daysAgo` days before today and `minutes`
// minutes past noon, that took `seconds` to commit its start.
function rep(id, itemId, { daysAgo = 0, minutes = 0, seconds = 42, mark = null, kind = 'coding' } = {}) {
  const createdAt = today.getTime() - daysAgo * DAY + minutes * 60_000;
  return {
    id,
    createdAt,
    kind,
    level: 1,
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
    data,
  };
}

test('times show as m:ss and headings carry the rep count', () => {
  assert.equal(shortClock(42), '0:42');
  assert.equal(shortClock(125.4), '2:05');
  assert.equal(shortClock(600), '10:00');
  assert.equal(dayHeading('today', 1), 'today · 1 rep');
  assert.equal(dayHeading('yesterday', 2), 'yesterday · 2 reps');
});

test('historyState lists days newest first with each row\'s title, kind and detail', () => {
  const reps = [
    rep('a', 'c-1', { daysAgo: 1, mark: 'missed', seconds: 90 }),
    rep('b', 'c-2', { minutes: 5, mark: 'matched' }),
    rep('c', 'r-1', { minutes: 30, kind: 'repo' }),
  ];
  const days = historyState(items, reps, today);
  assert.deepEqual(days.map((day) => day.heading), ['today · 2 reps', 'yesterday · 1 rep']);
  assert.deepEqual(days[0].rows.map((row) => [row.title, row.kind, row.detail, row.marked]), [
    ['Issue: cart total', 'repo', UNMARKED, false],
    ['Pairs that sum to a target', 'coding', '0:42 · matched', true],
  ]);
  assert.deepEqual(days[1].rows.map((row) => row.detail), ['1:30 · missed']);
});

test('a rep whose item is gone keeps its time and mark but has no item', () => {
  const days = historyState(items, [rep('a', 'c-gone', { mark: 'partly' }), rep('b', 'c-gone', { minutes: 1 })], today);
  const [unmarked, marked] = days[0].rows;
  assert.equal(marked.title, MISSING_TITLE);
  assert.equal(marked.item, null);
  assert.equal(marked.detail, '0:42 · partly');
  assert.equal(unmarked.detail, '0:42');
});

// A minimal stand-in for the DOM, enough for the screens to build their trees
// and for the test to find and click a button by its text.
function fakeDocument() {
  function node(tag) {
    const listeners = {};
    const classes = new Set();
    const self = {
      tag,
      get className() { return [...classes].join(' '); },
      set className(value) { classes.clear(); for (const name of value.split(' ').filter(Boolean)) classes.add(name); },
      classList: { add: (name) => classes.add(name), contains: (name) => classes.has(name) },
      children: [],
      get textContent() { return self.children.map((kid) => (typeof kid === 'string' ? kid : kid.textContent)).join(''); },
      set textContent(value) { self.children = value === '' ? [] : [String(value)]; },
      append(...kids) { self.children.push(...kids); },
      replaceChildren(...kids) { self.children = [...kids]; },
      focus() { focused = self; },
      setAttribute() {},
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.(); },
    };
    return self;
  }
  let focused = null;
  const keyListeners = new Set();
  return {
    createElement: node,
    createElementNS: (ns, tag) => node(tag),
    addEventListener: (type, fn) => { if (type === 'keydown') keyListeners.add(fn); },
    removeEventListener: (type, fn) => { if (type === 'keydown') keyListeners.delete(fn); },
    press: (key) => { for (const fn of keyListeners) fn({ key }); },
    get focused() { return focused; },
    get keyListenerCount() { return keyListeners.size; },
  };
}

function findAll(root, match, found = []) {
  if (match(root)) found.push(root);
  for (const child of root.children ?? []) {
    if (typeof child !== 'string') findAll(child, match, found);
  }
  return found;
}

function withDocument(fn) {
  globalThis.document = fakeDocument();
  try {
    fn();
  } finally {
    delete globalThis.document;
  }
}

test('a row opens its rep\'s review from History; a gone item\'s row is not a button', () => {
  withDocument(() => {
    const store = createStore(memoryStorage());
    store.addRep(rep('a', 'c-1', { mark: 'matched' }));
    store.addRep(rep('b', 'c-gone', { minutes: 1 }));
    store.addRep(rep('c', 'c-2', { minutes: 2 }));
    const container = document.createElement('main');
    const shown = [];
    mountHistory(container, {}, { store, items, show: (name, params) => shown.push([name, params]) });

    const rows = findAll(container, (n) => n.classList?.contains('history-row'));
    assert.equal(rows.length, 3);
    // Rep c is today's newest, unmarked, and outlined.
    assert.equal(rows[0].tag, 'button');
    assert.ok(rows[0].classList.contains('unmarked'));
    assert.equal(findAll(rows[0], (n) => n.className === 'history-row-detail')[0].textContent, UNMARKED);
    assert.equal(rows[1].tag, 'div', 'a rep whose item is gone cannot be opened');
    assert.equal(findAll(rows[1], (n) => n.className === 'history-row-title')[0].textContent, MISSING_TITLE);
    assert.ok(!rows[2].classList.contains('unmarked'));

    rows[0].click();
    assert.equal(shown.length, 1);
    assert.equal(shown[0][0], 'review');
    assert.equal(shown[0][1].repId, 'c');
    assert.equal(shown[0][1].item.id, 'c-2');
    assert.equal(shown[0][1].from, 'history');

    // All three reps share one day; its label depends on the real date.
    const heading = findAll(container, (n) => n.className === 'history-day-heading');
    assert.equal(heading.length, 1);
    assert.match(heading[0].textContent, / · 3 reps$/);
  });
});

test('History with no reps shows one line and a way home, and stores nothing', () => {
  withDocument(() => {
    const storage = memoryStorage();
    const store = createStore(storage);
    const container = document.createElement('main');
    const shown = [];
    mountHistory(container, {}, { store, items, show: (name) => shown.push(name) });

    assert.deepEqual(findAll(container, (n) => n.className === 'history-empty').map((n) => n.textContent), [EMPTY_TEXT]);
    findAll(container, (n) => n.tag === 'button' && n.textContent === 'Home')[0].click();
    findAll(container, (n) => n.tag === 'button' && n.textContent === 'Back to home')[0].click();
    assert.deepEqual(shown, ['home', 'home']);
    assert.equal(storage.data.has(STORAGE_KEY), false, 'History writes nothing');
  });
});

test('marks changed from History reach the level shown on home', () => {
  withDocument(() => {
    const store = createStore(memoryStorage());
    const levelOne = Array.from({ length: 6 }, (_, i) => ({ id: `c-x${i}`, kind: 'coding', level: 1, title: `Item ${i}`, statement: 's', key: items[0].key }));
    for (let i = 0; i < 4; i += 1) store.addRep(rep(`r${i}`, `c-x${i}`, { minutes: i }));
    assert.equal(homeState(levelOne, store.listReps(), today).coding.level, 1);

    for (let i = 0; i < 4; i += 1) {
      const history = document.createElement('main');
      let opened = null;
      mountHistory(history, {}, { store, items: levelOne, show: (name, params) => { opened = params; } });
      const unmarked = findAll(history, (n) => n.classList?.contains('unmarked'));
      unmarked[0].click();

      const review = document.createElement('main');
      const shown = [];
      mountReview(review, opened, { store, show: (name) => shown.push(name) });
      findAll(review, (n) => n.tag === 'button' && n.textContent === 'Matched')[0].click();
      assert.deepEqual(shown, ['history']);
    }
    assert.equal(homeState(levelOne, store.listReps(), today).coding.level, 2);
  });
});

test('the confirmation questions match the count', () => {
  assert.equal(clearTodayText(1), "Delete today's 1 rep? Its item becomes unseen again.");
  assert.equal(clearTodayText(3), "Delete today's 3 reps? Their items become unseen again.");
  assert.equal(clearAllText(4), 'Delete all 4 reps? Every item becomes unseen again and the streak resets.');
});

test('historyState marks only today\'s day as today', () => {
  const days = historyState(items, [rep('a', 'c-1'), rep('b', 'c-2', { daysAgo: 1 })], today);
  assert.deepEqual(days.map((day) => day.isToday), [true, false]);
});

// Reps relative to the real clock, since History reads the real date: one
// made a minute ago, and one made a minute before today began.
function realReps() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const todayAt = Math.max(startOfToday, now.getTime() - 60_000);
  return {
    todayRep: (id, itemId, offset = 0) => ({ ...rep(id, itemId), createdAt: todayAt + offset }),
    yesterdayRep: (id, itemId) => ({ ...rep(id, itemId), createdAt: startOfToday - 60_000 }),
  };
}

const byText = (root, text) => findAll(root, (n) => n.tag === 'button' && n.textContent === text);
const confirms = (root) => findAll(root, (n) => n.className === 'history-confirm');

test('"clear" sits only on today\'s heading and deletes today\'s reps after its confirmation', () => {
  withDocument(() => {
    const store = createStore(memoryStorage());
    const { todayRep, yesterdayRep } = realReps();
    store.addRep(yesterdayRep('y', 'c-1'));
    store.addRep(todayRep('t1', 'c-2'));
    store.addRep(todayRep('t2', 'r-1', 1));
    const container = document.createElement('main');
    const cleanup = mountHistory(container, {}, { store, items, show: () => {} });

    const heads = findAll(container, (n) => n.className === 'history-day-head');
    assert.equal(heads.length, 2);
    assert.equal(byText(heads[0], CLEAR_TODAY).length, 1);
    assert.equal(byText(heads[1], CLEAR_TODAY).length, 0, 'other days have no link');
    assert.equal(byText(container, CLEAR_ALL).length, 1);
    assert.equal(confirms(container).length, 0);

    // Opening shows the question above today's rows and deletes nothing.
    byText(container, CLEAR_TODAY)[0].click();
    const [box] = confirms(container);
    assert.equal(findAll(box, (n) => n.className === 'history-confirm-text')[0].textContent, clearTodayText(2));
    const todayBlock = findAll(container, (n) => n.className === 'history-day')[0];
    assert.equal(todayBlock.children[1], box, 'the confirmation sits directly under the heading');
    assert.equal(document.focused?.textContent, 'Cancel');
    assert.equal(store.listReps().length, 3);

    // Cancel closes it and changes nothing.
    byText(container, 'Cancel')[0].click();
    assert.equal(confirms(container).length, 0);
    assert.equal(store.listReps().length, 3);

    // Escape does the same.
    byText(container, CLEAR_TODAY)[0].click();
    document.press('Escape');
    assert.equal(confirms(container).length, 0);
    assert.equal(store.listReps().length, 3);

    // Delete removes only today's reps and redraws.
    byText(container, CLEAR_TODAY)[0].click();
    byText(container, 'Delete')[0].click();
    assert.deepEqual(store.listReps().map((r) => r.id), ['y']);
    assert.equal(findAll(container, (n) => n.className === 'history-day').length, 1);
    assert.equal(byText(container, CLEAR_TODAY).length, 0);
    assert.equal(confirms(container).length, 0);

    cleanup();
    assert.equal(document.keyListenerCount, 0, 'leaving History stops listening for Escape');
  });
});

test('"Clear everything" deletes every rep after its confirmation, and only one confirmation is open', () => {
  withDocument(() => {
    const store = createStore(memoryStorage());
    const { todayRep, yesterdayRep } = realReps();
    store.addRep(yesterdayRep('y', 'c-1'));
    store.addRep(todayRep('t', 'c-2'));
    const container = document.createElement('main');
    mountHistory(container, {}, { store, items, show: () => {} });

    byText(container, CLEAR_TODAY)[0].click();
    byText(container, CLEAR_ALL)[0].click();
    assert.equal(confirms(container).length, 1, 'opening one closes the other');
    assert.equal(findAll(confirms(container)[0], (n) => n.className === 'history-confirm-text')[0].textContent, clearAllText(2));
    assert.equal(byText(container, 'Delete').length, 0);
    assert.equal(store.listReps().length, 2);

    byText(container, 'Delete everything')[0].click();
    assert.deepEqual(store.listReps(), []);
    assert.deepEqual(findAll(container, (n) => n.className === 'history-empty').map((n) => n.textContent), [EMPTY_TEXT]);
    assert.equal(byText(container, CLEAR_TODAY).length, 0);
    assert.equal(byText(container, CLEAR_ALL).length, 0);
  });
});

test('clearing today frees its items and home recalculates from what remains', () => {
  withDocument(() => {
    const store = createStore(memoryStorage());
    const { todayRep } = realReps();
    store.addRep(todayRep('t', 'c-1'));
    const before = homeState(items, store.listReps());
    assert.equal(before.streak, 1);

    const container = document.createElement('main');
    mountHistory(container, {}, { store, items, show: () => {} });
    byText(container, CLEAR_TODAY)[0].click();
    assert.equal(findAll(container, (n) => n.className === 'history-confirm-text')[0].textContent, clearTodayText(1));
    byText(container, 'Delete')[0].click();

    const after = homeState(items, store.listReps());
    assert.equal(after.streak, 0);
    assert.deepEqual(store.listReps(), []);
  });
});
