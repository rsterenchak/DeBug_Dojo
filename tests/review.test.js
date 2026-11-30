// Review: my start set beside the key for coding and repo reps, the
// time-to-start shown for the rep, and the self-mark written back to the
// stored rep so the level can move.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareRows, openedSources, startTime, mountReview, BLANK, STUCK, MARK_LABELS, NO_SECOND_SOURCE } from '../src/screens/review.js';
import { createSession } from '../src/screens/coding-opening.js';
import { createStore, MARKS } from '../src/store.js';
import { currentLevel } from '../src/stats.js';

const codingItem = {
  id: 'c-101',
  kind: 'coding',
  level: 1,
  title: 'Longest run of equal values',
  statement: 'Given an array of integers, return the length of the longest stretch of consecutive positions that all hold the same value.',
  key: {
    ask: 'Find the length of the longest block of adjacent equal numbers.',
    example: { input: '[4, 4, 1, 1, 1, 2]', result: '3 (the three 1s)' },
    pattern: 'Single pass with a running count that resets when the value changes.',
    tells: ['consecutive positions', 'longest stretch', 'same value'],
  },
};

const repoItem = {
  id: 'r-201',
  kind: 'repo',
  level: 2,
  title: 'Issue: booking cancellation',
  key: {
    firstSource: 'tests',
    leadsTo: 'src/middleware/requireOwner.js',
    compare: 'DELETE /bookings/:id returns 204 for the booking owner.',
  },
};

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
  };
}

function manualClock(start = 10_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

// A finished coding rep with the first two steps typed and the pattern
// committed as stuck, 125.4 seconds to start.
function finishedCodingRep() {
  const clock = manualClock();
  const session = createSession({ item: codingItem, level: 1, now: clock.now });
  session.setAnswer('Longest block of equal neighbours.');
  clock.advance(40_000);
  session.next();
  session.setAnswer('[2, 2, 5] gives 2');
  clock.advance(40_000);
  session.next();
  clock.advance(45_400);
  return session.stuck();
}

test('a coding rep sets each of my three answers beside the key', () => {
  const rows = compareRows(finishedCodingRep(), codingItem);
  assert.deepEqual(rows.map((row) => row.label), ['The ask', 'Worked example', 'Pattern']);
  assert.deepEqual(rows[0], {
    label: 'The ask',
    mine: ['Longest block of equal neighbours.'],
    key: ['Find the length of the longest block of adjacent equal numbers.'],
  });
  assert.deepEqual(rows[1].mine, ['[2, 2, 5] gives 2']);
  assert.deepEqual(rows[1].key, ['Input: [4, 4, 1, 1, 1, 2]', 'Result: 3 (the three 1s)']);
  assert.deepEqual(rows[2].key, [
    'Single pass with a running count that resets when the value changes.',
    'Tell-tale words: consecutive positions · longest stretch · same value',
  ]);
});

test('a step committed as stuck says so where the answer would be', () => {
  const rep = finishedCodingRep();
  assert.deepEqual(rep.stuck, ['pattern']);
  const rows = compareRows(rep, codingItem);
  assert.deepEqual(rows[2].mine, [STUCK]);
  assert.deepEqual(rows[2].mine, ['Stuck on this step.']);
  assert.deepEqual(rows[1].mine, ['[2, 2, 5] gives 2']);
});

test('an old rep with an answer left blank and no stuck list still says blank', () => {
  const { stuck, ...old } = finishedCodingRep();
  assert.deepEqual(stuck, ['pattern']);
  const rows = compareRows({ ...old, answers: { ...old.answers, example: '  ' } }, codingItem);
  assert.deepEqual(rows[1].mine, [BLANK]);
  assert.deepEqual(rows[2].mine, ['Left blank.']);
});

test('a repo step committed as stuck says so, and the other stays blank', () => {
  const rep = { kind: 'repo', events: [], answers: { broken: '', next: '' }, stuck: ['next'] };
  const rows = compareRows(rep, repoItem);
  assert.deepEqual(rows[1].mine, [BLANK]);
  assert.deepEqual(rows[2].mine, [STUCK]);
});

test('a repo rep shows my first source and later order beside the key', () => {
  const rep = {
    kind: 'repo',
    level: 2,
    events: [
      { type: 'shown', at: 0 },
      { type: 'source', source: 'contract', at: 1_000 },
      { type: 'source', source: 'tests', at: 2_000 },
      { type: 'source', source: 'contract', at: 3_000 },
      { type: 'source', source: 'tree', at: 4_000 },
    ],
    answers: { broken: 'The owner gets a 403 instead of a 204.', next: 'The ownership middleware, against the contract.' },
  };
  assert.deepEqual(openedSources(rep), ['contract', 'tests', 'tree']);

  const rows = compareRows(rep, repoItem);
  assert.deepEqual(rows.map((row) => row.label), ['First source', "What's broken", 'Where to look next']);
  assert.deepEqual(rows[0].mine, ['Opened first: API contract', 'Then: Run the tests, File tree']);
  assert.deepEqual(rows[0].key, ['Run the tests']);
  assert.deepEqual(rows[1].mine, ['The owner gets a 403 instead of a 204.']);
  assert.deepEqual(rows[1].key, ['It leads to src/middleware/requireOwner.js']);
  assert.deepEqual(rows[2].mine, ['The ownership middleware, against the contract.']);
  assert.deepEqual(rows[2].key, ['Compare against the contract: DELETE /bookings/:id returns 204 for the booking owner.']);
});

test('a repo rep for an item without a second source has no "Second source" row', () => {
  const rep = { kind: 'repo', events: [{ type: 'source', source: 'tests', at: 1 }, { type: 'source', source: 'app', at: 2 }], answers: {} };
  assert.ok(!compareRows(rep, repoItem).some((row) => row.label === 'Second source'));
});

test('a level 3 repo rep shows my first and second source beside the key', () => {
  const levelThree = { ...repoItem, level: 3, key: { ...repoItem.key, secondSource: 'app' } };
  const rep = {
    kind: 'repo',
    level: 3,
    events: [
      { type: 'shown', at: 0 },
      { type: 'source', source: 'tests', at: 1_000 },
      { type: 'source', source: 'contract', at: 2_000 },
      { type: 'source', source: 'app', at: 3_000 },
    ],
    answers: {},
  };
  const rows = compareRows(rep, levelThree);
  assert.deepEqual(rows.map((row) => row.label), ['First source', 'Second source', "What's broken", 'Where to look next']);
  assert.deepEqual(rows[0].mine, ['Opened first: Run the tests', 'Then: API contract, Run the app']);
  assert.deepEqual(rows[0].key, ['Run the tests']);
  assert.deepEqual(rows[1], { label: 'Second source', mine: ['API contract'], key: ['Run the app'] });

  const onlyOne = { ...rep, events: rep.events.slice(0, 2) };
  assert.deepEqual(compareRows(onlyOne, levelThree)[1].mine, [NO_SECOND_SOURCE]);
  assert.equal(NO_SECOND_SOURCE, 'None opened.');
});

test('a repo rep with no source opened says so', () => {
  const rows = compareRows({ kind: 'repo', events: [], answers: {} }, repoItem);
  assert.deepEqual(rows[0].mine, ['No source opened.']);
  assert.deepEqual(rows[1].mine, [BLANK]);
});

test('the time to start comes from stats.js and reads as mm:ss', () => {
  assert.equal(startTime(finishedCodingRep()), '02:05');
  assert.equal(startTime({ events: [{ type: 'shown', at: 0 }] }), null);
});

test('there is one button per self-mark, in the store order', () => {
  assert.deepEqual(Object.keys(MARK_LABELS), MARKS);
});

// A minimal stand-in for the DOM, enough for mountReview to build its tree
// and for the test to find and click a button by its text.
function fakeDocument() {
  function node(tag) {
    const listeners = {};
    return {
      tag,
      className: '',
      textContent: '',
      children: [],
      append(...kids) { this.children.push(...kids); },
      setAttribute() {},
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.(); },
    };
  }
  return { createElement: node };
}

function findAll(root, match, found = []) {
  if (match(root)) found.push(root);
  for (const child of root.children ?? []) findAll(child, match, found);
  return found;
}

test('choosing a mark writes it to the rep, then returns home', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep(finishedCodingRep());
    const container = document.createElement('main');
    const shown = [];
    mountReview(container, { repId: rep.id, item: codingItem }, { store, show: (name) => shown.push(name) });

    const time = findAll(container, (n) => n.className === 'review-time-value');
    assert.equal(time[0].textContent, '02:05');

    const buttons = findAll(container, (n) => n.tag === 'button');
    assert.deepEqual(buttons.map((b) => b.textContent), ['Matched', 'Partly', 'Missed']);

    buttons.find((b) => b.textContent === 'Partly').click();
    buttons.find((b) => b.textContent === 'Matched').click();

    const stored = store.listReps();
    assert.equal(stored.length, 1);
    assert.equal(stored[0].mark, 'partly', 'only the first choice is written');
    assert.deepEqual(shown, ['home']);
  } finally {
    delete globalThis.document;
  }
});

test('marks written by the review move the level by the stats rule', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    for (let i = 0; i < 4; i += 1) {
      const rep = store.addRep({ ...finishedCodingRep(), createdAt: 1_000 + i });
      const container = document.createElement('main');
      mountReview(container, { repId: rep.id, item: codingItem }, { store, show: () => {} });
      findAll(container, (n) => n.textContent === 'Matched' && n.tag === 'button')[0].click();
    }
    assert.equal(currentLevel(store.listReps(), 'coding'), 2);
  } finally {
    delete globalThis.document;
  }
});

test('a rep that is not in the store shows a notice instead of a review', () => {
  const store = createStore(memoryStorage());
  const shown = [];
  mountReview({}, { repId: 'rep-missing', item: codingItem }, { store, show: (name) => shown.push(name) });
  assert.deepEqual(shown, ['notice']);
});
