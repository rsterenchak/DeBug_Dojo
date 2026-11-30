// Repo opening: the rules of a rep (the first source opened is recorded with
// its time and never changes, later sources keep their order, step 1 needs a
// source before it commits, back keeps text) and the mounted screen saving the
// rep and opening the review.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPO_STEPS, NEXT_SOURCE_TITLE, createRepoSession, lineClass, mountRepoOpening } from '../src/screens/repo-opening.js';
import { compareRows, openedSources, startTime } from '../src/screens/review.js';
import { createStore } from '../src/store.js';

const item = {
  id: 'r-201',
  kind: 'repo',
  level: 2,
  title: 'Issue: booking cancellation',
  report: 'Signed-in users can\'t cancel their own bookings. Pressing Cancel shows an error and the booking stays in My bookings.',
  sources: {
    tests: '$ npm test\n✕ owner can cancel their own booking\n    expected status 204, received 403\n✓ unknown booking returns 404',
    contract: 'DELETE /bookings/:id\n  204 when x-user-id equals ownerId',
    tree: '$ git ls-files\nsrc/middleware/requireOwner.js',
    app: '$ npm start\nlistening on :3000',
  },
  key: {
    firstSource: 'tests',
    leadsTo: 'src/middleware/requireOwner.js',
    compare: 'DELETE /bookings/:id returns 204 for the booking owner.',
  },
};

// A level 3 item: its tests show only a symptom, so the key names a second
// source to open.
const levelThreeItem = {
  ...item,
  id: 'r-301',
  level: 3,
  key: { ...item.key, secondSource: 'app' },
};

function manualClock(start = 10_000) {
  let t = start;
  return { now: () => t, advance: (ms) => { t += ms; } };
}

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
  };
}

test('the steps run in the order the brief sets', () => {
  assert.deepEqual(REPO_STEPS.map((step) => step.title), [
    'What do you open first?',
    "Say what's broken in one sentence",
    'Which file next, and what do you compare?',
  ]);
  assert.deepEqual(REPO_STEPS.map((step) => step.answer), [null, 'broken', 'next']);
  assert.deepEqual(REPO_STEPS.map((step) => step.next), ["Next: what's broken", 'Next: where to look', 'Check my start']);
});

test('step 1 cannot be committed until a source is opened', () => {
  const clock = manualClock();
  const session = createRepoSession({ item, level: 2, now: clock.now });
  assert.equal(session.firstSource, null);
  assert.equal(session.firstElapsed, null);
  assert.equal(session.canAdvance, false);
  session.next();
  assert.equal(session.index, 0);
});

test('the first source opened is recorded with its time and never replaced', () => {
  const clock = manualClock();
  const session = createRepoSession({ item, level: 2, now: clock.now });
  clock.advance(26_000);
  session.open('tests');
  clock.advance(5_000);
  session.open('contract');
  session.open('tests');
  clock.advance(5_000);
  session.open('tree');
  assert.equal(session.firstSource, 'tests');
  assert.equal(session.firstElapsed, 26_000);
  assert.deepEqual(session.opened, ['tests', 'contract', 'tree']);
  assert.equal(session.canAdvance, true);
  assert.throws(() => session.open('logs'), /Unknown source/);
});

test('an item keying a second source cannot leave step 1 with one source opened, whichever it was', () => {
  for (const first of ['tests', 'contract', 'tree', 'app']) {
    const clock = manualClock();
    const session = createRepoSession({ item: levelThreeItem, level: 3, now: clock.now });
    session.open(first);
    session.open(first);
    assert.equal(session.secondSource, null);
    assert.equal(session.canAdvance, false, first);
    session.next();
    assert.equal(session.index, 0, first);
  }

  const clock = manualClock();
  const session = createRepoSession({ item: levelThreeItem, level: 3, now: clock.now });
  session.open('tests');
  session.open('app');
  assert.equal(session.firstSource, 'tests');
  assert.equal(session.secondSource, 'app');
  assert.equal(session.canAdvance, true);
  session.next();
  assert.equal(session.index, 1);
});

test('an item with no second source leaves step 1 after one source, as before', () => {
  const session = createRepoSession({ item, level: 2, now: manualClock().now });
  session.open('tests');
  assert.equal(session.secondSource, null);
  session.next();
  assert.equal(session.index, 1);
});

test('back from step 2 of a level 3 rep keeps both sources, their order and the text', () => {
  const session = createRepoSession({ item: levelThreeItem, level: 3, now: manualClock().now });
  session.open('tests');
  session.open('app');
  session.next();
  session.setAnswer('The saved invoice has no amount.');
  session.back();
  assert.equal(session.index, 0);
  assert.equal(session.canAdvance, true);
  session.open('contract');
  assert.deepEqual(session.opened, ['tests', 'app', 'contract']);
  assert.equal(session.firstSource, 'tests');
  assert.equal(session.secondSource, 'app');
  session.next();
  assert.equal(session.answer(), 'The saved invoice has no amount.');
});

test('steps 2 and 3 need an answer or a deliberate stuck, saved in the stuck list', () => {
  const clock = manualClock();
  const session = createRepoSession({ item, level: 2, now: clock.now });
  assert.equal(session.stuck(), null);
  assert.equal(session.index, 0, 'stuck does nothing on step 1');
  session.open('tests');
  session.next();
  assert.equal(session.canAdvance, false);
  session.next();
  assert.equal(session.index, 1, 'an empty step 2 is not committed');
  session.setAnswer(' \n ');
  assert.equal(session.canAdvance, false);
  session.setAnswer('The owner gets a 403.');
  assert.equal(session.canAdvance, true);
  session.stuck();
  assert.equal(session.index, 2);
  assert.equal(session.answer(1), '');
  assert.equal(session.finish(), null, 'step 3 needs an answer too');
  clock.advance(30_000);
  const rep = session.stuck();
  assert.deepEqual(rep.answers, { broken: '', next: '' });
  assert.deepEqual(rep.stuck, ['broken', 'next']);
  assert.deepEqual(rep.events.map((event) => event.type), ['shown', 'source', 'step', 'step', 'step', 'review']);
  assert.equal(rep.mark, null);
  assert.equal(startTime(rep), '00:30');
  assert.deepEqual(compareRows(rep, item).slice(1).map((row) => row.mine), [['Stuck on this step.'], ['Stuck on this step.']]);
});

test('going back to a stuck repo step shows it empty, and a later answer clears it', () => {
  const session = createRepoSession({ item: levelThreeItem, level: 3, now: manualClock().now });
  session.open('tests');
  session.open('contract');
  session.next();
  session.stuck();
  session.back();
  assert.equal(session.answer(), '');
  assert.equal(session.canAdvance, false);
  session.setAnswer('The total ignores the discount.');
  session.next();
  session.setAnswer('cart.js against the contract.');
  const rep = session.finish();
  assert.deepEqual(rep.stuck, []);
  assert.equal(rep.answers.broken, 'The total ignores the discount.');
});

test('back keeps the typed text and the opened sources, and records nothing', () => {
  const clock = manualClock();
  const session = createRepoSession({ item, level: 2, now: clock.now });
  session.open('app');
  session.next();
  session.setAnswer('The owner gets a 403 instead of a 204.');
  session.next();
  session.setAnswer('requireOwner, against x-user-id in the contract.');
  session.back();
  assert.equal(session.index, 1);
  assert.equal(session.answer(), 'The owner gets a 403 instead of a 204.');
  session.back();
  assert.equal(session.index, 0);
  assert.equal(session.firstSource, 'app');
  assert.equal(session.answer(2), 'requireOwner, against x-user-id in the contract.');
});

test('a finished rep round-trips through the store and the review', () => {
  const clock = manualClock();
  const session = createRepoSession({ item, level: 2, now: clock.now });
  clock.advance(26_000);
  session.open('tests');
  clock.advance(8_000);
  session.next();
  session.open('contract');
  session.setAnswer('The owner gets a 403 when cancelling, and it should be a 204.');
  clock.advance(60_000);
  session.next();
  session.setAnswer('src/middleware/requireOwner.js, against x-user-id in the contract.');
  clock.advance(56_000);

  const store = createStore(memoryStorage(), { makeId: () => 'rep-1' });
  const rep = store.addRep(session.finish());
  assert.equal(rep.kind, 'repo');
  assert.equal(rep.level, 2);
  assert.equal(rep.itemId, 'r-201');
  assert.equal(rep.createdAt, 10_000);
  assert.deepEqual(rep.answers, {
    broken: 'The owner gets a 403 when cancelling, and it should be a 204.',
    next: 'src/middleware/requireOwner.js, against x-user-id in the contract.',
  });
  assert.deepEqual(rep.events.map((event) => event.type), ['shown', 'source', 'step', 'source', 'step', 'step', 'review']);
  assert.deepEqual(openedSources(rep), ['tests', 'contract']);
  assert.equal(startTime(rep), '02:30');
  assert.deepEqual(compareRows(rep, item)[0].mine, ['Opened first: Run the tests', 'Then: API contract']);
});

test('failing test lines stand out and passing ones are dimmed', () => {
  assert.equal(lineClass('✕ owner can cancel their own booking'), 'fail');
  assert.equal(lineClass('  ✓ unknown booking returns 404'), 'dim');
  assert.equal(lineClass('    expected status 204, received 403'), '');
});

// A minimal stand-in for the DOM, enough for mountRepoOpening to build its
// tree and for the test to click buttons and type into the field.
function fakeDocument() {
  function node(tag) {
    const listeners = {};
    const classes = new Set();
    const self = {
      tag,
      textContent: '',
      value: '',
      hidden: false,
      disabled: false,
      children: [],
      attributes: {},
      get className() { return [...classes].join(' '); },
      set className(value) { classes.clear(); for (const name of value.split(' ').filter(Boolean)) classes.add(name); },
      classList: {
        add: (name) => classes.add(name),
        contains: (name) => classes.has(name),
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
      },
      append(...kids) { self.children.push(...kids); },
      setAttribute(name, value) { self.attributes[name] = value; },
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { listeners.click?.(); },
      type(text) { self.value = text; listeners.input?.(); },
      focus() {},
    };
    return self;
  }
  return { createElement: node };
}

function findAll(root, match, found = []) {
  if (match(root)) found.push(root);
  for (const child of root.children ?? []) if (typeof child === 'object') findAll(child, match, found);
  return found;
}

test('the mounted screen records the first tap, then saves the rep and opens the review', () => {
  globalThis.document = fakeDocument();
  const timers = { set: globalThis.setInterval, clear: globalThis.clearInterval };
  globalThis.setInterval = () => 1;
  globalThis.clearInterval = () => {};
  try {
    const clock = manualClock();
    const store = createStore(memoryStorage(), { makeId: () => 'rep-7' });
    const shown = [];
    const container = document.createElement('main');
    const cleanup = mountRepoOpening(container, { item, level: 2 }, {
      store, show: (name, params) => shown.push([name, params]), now: clock.now,
    });

    const byClass = (name) => findAll(container, (n) => n.classList?.contains(name));
    const source = (label) => byClass('source-button').find((b) => b.children[0].textContent === label);
    const next = byClass('button-primary')[0];
    const note = byClass('source-note')[0];
    const field = byClass('step-field')[0];
    const heading = byClass('step-title')[0];

    assert.equal(byClass('source-button').length, 4);
    assert.ok(byClass('source-output').every((output) => output.hidden), 'every source starts closed');
    assert.equal(next.hidden, true, 'no next step before a source is opened');
    assert.equal(note.hidden, false);
    assert.equal(heading.textContent, 'What do you open first?');
    assert.equal(heading.hidden, false);

    clock.advance(26_000);
    source('Run the tests').click();
    assert.equal(source('Run the tests').children[1].textContent, 'opened first · 00:26');
    assert.ok(source('Run the tests').classList.contains('first'));
    assert.equal(byClass('source-output')[0].hidden, false);
    assert.equal(note.hidden, true);
    assert.equal(next.hidden, false);
    assert.equal(next.textContent, "Next: what's broken");
    assert.equal(heading.textContent, NEXT_SOURCE_TITLE);
    assert.equal(heading.textContent, 'What do you open next?');
    assert.equal(heading.hidden, false, 'the heading stays after the first tap');

    clock.advance(4_000);
    source('API contract').click();
    assert.equal(source('API contract').children[1].textContent, '⌄');
    assert.equal(source('Run the tests').children[1].textContent, 'opened first · 00:26', 'the first tap stays first');

    const stuck = byClass('stuck-link')[0];
    assert.equal(stuck.hidden, true, 'step 1 keeps its own rule and has no stuck link');
    stuck.click();
    assert.equal(field.hidden, true, 'the link does nothing on step 1');

    next.click();
    assert.equal(field.hidden, false);
    assert.equal(stuck.hidden, false);
    assert.equal(next.hidden, false, 'a typed step shows Next');
    assert.equal(next.disabled, true, 'but disabled while the field is empty');
    next.click();
    assert.equal(byClass('step-count')[0].textContent, 'step 2 of 3', 'an empty Next does not move on');
    field.type('The owner gets a 403, and it should be a 204.');
    assert.equal(next.disabled, false);
    next.click();
    field.type('requireOwner, against x-user-id.');
    next.click();
    next.click();

    assert.equal(shown.length, 1, 'a second press does not save a second rep');
    assert.equal(shown[0][0], 'review');
    assert.equal(shown[0][1].repId, 'rep-7');
    const [rep] = store.listReps();
    assert.deepEqual(openedSources(rep), ['tests', 'contract']);
    assert.deepEqual(rep.answers, { broken: 'The owner gets a 403, and it should be a 204.', next: 'requireOwner, against x-user-id.' });
    assert.equal(typeof cleanup, 'function');
    cleanup();
  } finally {
    delete globalThis.document;
    globalThis.setInterval = timers.set;
    globalThis.clearInterval = timers.clear;
  }
});

test('the mounted screen holds a level 3 rep on step 1 until a second source is opened', () => {
  globalThis.document = fakeDocument();
  const timers = { set: globalThis.setInterval, clear: globalThis.clearInterval };
  globalThis.setInterval = () => 1;
  globalThis.clearInterval = () => {};
  try {
    const container = document.createElement('main');
    const cleanup = mountRepoOpening(container, { item: levelThreeItem, level: 3 }, {
      store: createStore(memoryStorage()), show: () => {}, now: manualClock().now,
    });
    const byClass = (name) => findAll(container, (n) => n.classList?.contains(name));
    const source = (label) => byClass('source-button').find((b) => b.children[0].textContent === label);
    const next = byClass('button-primary')[0];
    const heading = byClass('step-title')[0];

    source('Run the tests').click();
    assert.equal(heading.textContent, 'What do you open next?');
    assert.equal(next.hidden, true, 'one source is not enough at level 3');
    next.click();
    assert.equal(byClass('step-field')[0].hidden, true, 'still on step 1');

    source('Run the app').click();
    assert.equal(next.hidden, false);
    next.click();
    assert.equal(byClass('step-field')[0].hidden, false, 'on step 2');
    cleanup();
  } finally {
    delete globalThis.document;
    globalThis.setInterval = timers.set;
    globalThis.clearInterval = timers.clear;
  }
});
