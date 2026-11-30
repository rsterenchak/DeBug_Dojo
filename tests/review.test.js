// Review: my start set beside the key for coding and repo reps, the
// time-to-start shown for the rep, and the self-mark written back to the
// stored rep so the level can move.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareRows, openedSources, startTime, mountReview, BLANK, STUCK, MARK_LABELS, NO_SECOND_SOURCE } from '../src/screens/review.js';
import { createSession, highlightPieces, clipPieces } from '../src/screens/coding-opening.js';
import { readFileSync } from 'node:fs';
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
  report: 'Owners cannot cancel their own bookings. The cancel button shows "Something went wrong" and the booking stays on the list.',
  key: {
    firstSource: 'tests',
    leadsTo: 'src/middleware/requireOwner.js',
    broken: 'The owner gets a 403 when cancelling their own booking, although the owner should get a 204.',
    compare: 'The contract says DELETE /bookings/:id returns 204 for the booking owner.',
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
  assert.deepEqual(rows[1].key, ['The owner gets a 403 when cancelling their own booking, although the owner should get a 204.']);
  assert.deepEqual(rows[2].mine, ['The ownership middleware, against the contract.']);
  assert.deepEqual(rows[2].key, [
    'Open src/middleware/requireOwner.js',
    'The contract says DELETE /bookings/:id returns 204 for the booking owner.',
  ]);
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
    const classes = new Set();
    const self = {
      tag,
      get className() { return [...classes].join(' '); },
      set className(value) { classes.clear(); for (const name of value.split(' ').filter(Boolean)) classes.add(name); },
      classList: { add: (name) => classes.add(name), contains: (name) => classes.has(name) },
      children: [],
      // As in the DOM, setting textContent replaces every child.
      get textContent() { return self.children.map((kid) => (typeof kid === 'string' ? kid : kid.textContent)).join(''); },
      set textContent(value) { self.children = value === '' ? [] : [String(value)]; },
      append(...kids) { self.children.push(...kids); },
      setAttribute() {},
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.(); },
    };
    return self;
  }
  return { createElement: node };
}

function findAll(root, match, found = []) {
  if (match(root)) found.push(root);
  for (const child of root.children ?? []) {
    if (typeof child !== 'string') findAll(child, match, found);
  }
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

    const buttons = findAll(container, (n) => n.tag === 'button' && n.classList.contains('mark-button'));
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

const join = (pieces) => pieces.map((piece) => piece.text).join('');
const marked = (pieces) => pieces.filter((piece) => piece.mark).map((piece) => piece.text);

test('each tell-tale phrase is marked wherever it appears, in any case', () => {
  const text = 'Longest stretch first. Then the longest STRETCH again.';
  const pieces = highlightPieces(text, ['longest stretch']);
  assert.deepEqual(marked(pieces), ['Longest stretch', 'longest STRETCH']);
  assert.equal(join(pieces), text);
  assert.ok(pieces.every((piece) => piece.text !== ''), 'no empty pieces');
});

test('overlapping and repeated phrases are marked once and drop no text', () => {
  const text = 'the same value in consecutive positions';
  const pieces = highlightPieces(text, ['same value', 'value in', 'same value', 'consecutive', 'consecutive positions']);
  assert.deepEqual(marked(pieces), ['same value in', 'consecutive positions']);
  assert.equal(join(pieces), text);
  assert.deepEqual(pieces.map((piece) => piece.mark), [false, true, false, true]);
});

test('touching phrases join into one mark, and a phrase not found changes nothing', () => {
  assert.deepEqual(highlightPieces('abcd', ['ab', 'cd']), [{ text: 'abcd', mark: true }]);
  const text = 'Up, down, left or right (one cell).';
  assert.deepEqual(highlightPieces(text, ['diagonal', '', '(one cell)']).filter((p) => p.mark), [{ text: '(one cell)', mark: true }]);
  assert.deepEqual(highlightPieces(text, ['diagonal']), [{ text, mark: false }]);
  assert.deepEqual(highlightPieces(text), [{ text, mark: false }]);
});

test('line breaks survive the split', () => {
  const text = 'Return the fewest minutes.\n\nS.#\n#..\n..T';
  const pieces = highlightPieces(text, ['fewest minutes', '#..']);
  assert.equal(join(pieces), text);
  assert.deepEqual(marked(pieces), ['fewest minutes', '#..']);
});

test('clipping keeps the highlights in the visible part', () => {
  const pieces = highlightPieces('one longest stretch two', ['longest stretch']);
  assert.deepEqual(clipPieces(pieces, 11), [{ text: 'one ', mark: false }, { text: 'longest', mark: true }]);
  assert.equal(join(clipPieces(pieces, 100)), 'one longest stretch two');
});

// Every <mark> under `root`, by its text.
function marksIn(root) {
  return findAll(root, (n) => n.tag === 'mark').map((n) => n.textContent);
}

test('a coding review shows the statement in both panes with the tells highlighted', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep(finishedCodingRep());
    const container = document.createElement('main');
    mountReview(container, { repId: rep.id, item: codingItem }, { store, show: () => {} });

    const [screen] = container.children;
    assert.equal(screen.className, 'screen panes review');
    const [read, work] = screen.children;
    assert.equal(read.className, 'pane pane-read');
    assert.equal(work.className, 'pane pane-work');

    const [full] = read.children;
    assert.equal(full.textContent, codingItem.statement);
    assert.deepEqual(marksIn(full), ['longest stretch', 'consecutive positions', 'same value']);
    assert.ok(findAll(full, (n) => n.tag === 'mark').every((n) => n.className === 'tell'));

    const folded = work.children[1];
    assert.equal(folded.className, 'statement narrow-only');
    assert.deepEqual(marksIn(folded), ['longest stretch', 'consecutive positions', 'same'], 'a phrase cut by the fold is marked as far as it shows');
    const toggle = findAll(folded, (n) => n.tag === 'button')[0];
    assert.equal(toggle.textContent, 'Show all');
    toggle.click();
    assert.deepEqual(marksIn(folded), ['longest stretch', 'consecutive positions', 'same value']);
    assert.ok(folded.textContent.startsWith(codingItem.statement));

    // The comparisons and the marks are in the work pane.
    assert.equal(findAll(read, (n) => n.className === 'compare-row').length, 0);
    assert.equal(findAll(work, (n) => n.className === 'compare-row').length, 3);
    assert.equal(findAll(work, (n) => n.tag === 'button' && MARK_LABELS.matched === n.textContent).length, 1);
  } finally {
    delete globalThis.document;
  }
});

test('a repo review shows the bug report with no highlights', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep({ kind: 'repo', level: 2, itemId: repoItem.id, events: [], answers: {}, mark: null });
    const container = document.createElement('main');
    mountReview(container, { repId: rep.id, item: repoItem }, { store, show: () => {} });

    const [read, work] = container.children[0].children;
    assert.equal(read.children[0].className, 'statement report statement-full');
    assert.ok(read.children[0].textContent.includes(repoItem.report));
    assert.equal(work.children[1].className, 'statement report narrow-only');
    assert.deepEqual(marksIn(container), []);
  } finally {
    delete globalThis.document;
  }
});

test('the review stacks each comparison at every width and highlights with a tint', () => {
  const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../src/screens/review.js', import.meta.url), 'utf8');
  assert.doesNotMatch(css, /\.compare-row\s*\{[^}]*grid-template-columns/);
  assert.match(css, /\.statement mark\s*\{[^}]*background:[^;]*var\(--accent\)/);
  assert.match(css, /\.statement mark\s*\{[^}]*color:\s*var\(--text\)/);
  assert.doesNotMatch(source, /innerHTML|innerWidth|matchMedia/);
  const opening = readFileSync(new URL('../src/screens/coding-opening.js', import.meta.url), 'utf8');
  assert.doesNotMatch(opening, /\.innerHTML\s*=/);
});

test('a review opened from History links back to it and a mark returns there', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep(finishedCodingRep());
    const container = document.createElement('main');
    const shown = [];
    mountReview(container, { repId: rep.id, item: codingItem, from: 'history' }, { store, show: (name) => shown.push(name) });

    const back = findAll(container, (n) => n.tag === 'button' && n.textContent === 'Back to history');
    assert.equal(back.length, 1);
    back[0].click();
    findAll(container, (n) => n.tag === 'button' && n.textContent === 'Missed')[0].click();
    assert.deepEqual(shown, ['history', 'history']);
    assert.equal(store.listReps()[0].mark, 'missed');
  } finally {
    delete globalThis.document;
  }
});

test('a review at the end of a rep has no link to History', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep(finishedCodingRep());
    const container = document.createElement('main');
    mountReview(container, { repId: rep.id, item: codingItem }, { store, show: () => {} });
    assert.equal(findAll(container, (n) => n.textContent === 'Back to history').length, 0);
  } finally {
    delete globalThis.document;
  }
});

test('a reopened review shows the existing mark selected, and another choice changes it', () => {
  globalThis.document = fakeDocument();
  try {
    const store = createStore(memoryStorage());
    const rep = store.addRep({ ...finishedCodingRep(), mark: 'partly' });
    const container = document.createElement('main');
    mountReview(container, { repId: rep.id, item: codingItem, from: 'history' }, { store, show: () => {} });

    const buttons = findAll(container, (n) => n.tag === 'button' && n.classList.contains('mark-button'));
    assert.deepEqual(buttons.filter((b) => b.classList.contains('selected')).map((b) => b.textContent), ['Partly']);
    buttons.find((b) => b.textContent === 'Matched').click();
    assert.equal(store.listReps()[0].mark, 'matched');
  } finally {
    delete globalThis.document;
  }
});
