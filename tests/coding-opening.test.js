// Coding opening: the clock format, the statement fold, and the rules of a
// rep (fixed step order, back keeps text, each commit timed, the saved record
// round-trips through the store and yields a time-to-start).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, STUCK_LABEL, formatClock, foldText, hasAnswer, createSession, mountCodingOpening } from '../src/screens/coding-opening.js';
import { createStore } from '../src/store.js';
import { timeToStart } from '../src/stats.js';

const item = { id: 'c-101', statement: 'Given an array of integers, return the length.' };

// A clock the test moves by hand.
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

test('the steps run in the fixed order the brief sets', () => {
  assert.deepEqual(STEPS.map((step) => step.answer), ['ask', 'example', 'pattern']);
  assert.deepEqual(STEPS.map((step) => step.title), [
    'Say the ask in one sentence',
    'Work one example by hand',
    'Name the pattern',
  ]);
  assert.deepEqual(STEPS.map((step) => step.next), ['Next: worked example', 'Next: pattern guess', 'Check my start']);
});

test('formatClock counts up in mm:ss and never wraps past an hour', () => {
  assert.equal(formatClock(0), '00:00');
  assert.equal(formatClock(999), '00:00');
  assert.equal(formatClock(48_000), '00:48');
  assert.equal(formatClock(125_400), '02:05');
  assert.equal(formatClock(61 * 60_000 + 5_000), '61:05');
  assert.equal(formatClock(-500), '00:00');
});

test('foldText leaves short text whole and cuts long text at a word', () => {
  assert.deepEqual(foldText('Short statement.', 120), { text: 'Short statement.', folded: false });

  const long = 'During a warehouse audit, each shelf holds a row of bins with item counts. An auditor picks one unbroken run of bins and more.';
  const folded = foldText(long, 100);
  assert.equal(folded.folded, true);
  assert.ok(folded.text.endsWith('…'));
  assert.ok(folded.text.length <= 101);
  assert.ok(long.startsWith(folded.text.slice(0, -1)));
  assert.ok(!/\s…$/.test(folded.text));
});

test('a session starts on step 1 with the statement shown and nothing committed', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 2, now: clock.now });
  assert.equal(session.index, 0);
  assert.equal(session.shownAt, 10_000);
  assert.equal(session.isLast, false);
  assert.equal(session.answer(), '');
});

test('back returns to the previous step with its text kept and records nothing', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 1, now: clock.now });
  session.setAnswer('Longest block of equal numbers.');
  clock.advance(30_000);
  session.next();
  session.setAnswer('[4, 4, 1] gives 2');
  session.back();
  assert.equal(session.index, 0);
  assert.equal(session.answer(), 'Longest block of equal numbers.');
  assert.equal(session.answer(1), '[4, 4, 1] gives 2');
  session.back();
  assert.equal(session.index, 0);

  clock.advance(5_000);
  session.next();
  clock.advance(10_000);
  session.next();
  assert.equal(session.isLast, true);
  session.setAnswer('Running count.');
  const rep = session.finish();
  assert.deepEqual(rep.events.filter((event) => event.type === 'step').map((event) => [event.step, event.at]), [
    [1, 40_000],
    [1, 45_000],
    [2, 55_000],
    [3, 55_000],
  ]);
});

test('finish returns a coding rep with every commit time, the answers and the review event', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 2, now: clock.now });
  session.setAnswer('the ask');
  clock.advance(20_000);
  session.next();
  session.setAnswer('the example');
  clock.advance(40_000);
  session.next();
  session.setAnswer('the pattern');
  clock.advance(15_000);
  session.next(); // the last step commits only through finish
  assert.equal(session.index, 2);
  const rep = session.finish();

  assert.deepEqual(rep, {
    createdAt: 10_000,
    kind: 'coding',
    level: 2,
    itemId: 'c-101',
    events: [
      { type: 'shown', at: 10_000 },
      { type: 'step', step: 1, at: 30_000 },
      { type: 'step', step: 2, at: 70_000 },
      { type: 'step', step: 3, at: 85_000 },
      { type: 'review', at: 85_000 },
    ],
    answers: { ask: 'the ask', example: 'the example', pattern: 'the pattern' },
    stuck: [],
    mark: null,
  });
});

test('a finished rep saves through the store and gives its time-to-start', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 1, now: clock.now });
  session.setAnswer('the ask');
  clock.advance(12_000);
  session.next();
  session.setAnswer('the example');
  clock.advance(12_000);
  session.next();
  session.setAnswer('the pattern');
  clock.advance(6_000);

  const store = createStore(memoryStorage());
  const saved = store.addRep(session.finish());
  const [read] = store.listReps();
  assert.deepEqual(read, saved);
  assert.equal(read.itemId, 'c-101');
  assert.equal(timeToStart(read), 30);
});

test('an empty or whitespace-only field does not count as an answer', () => {
  assert.equal(hasAnswer(''), false);
  assert.equal(hasAnswer('   \n\t'), false);
  assert.equal(hasAnswer(undefined), false);
  assert.equal(hasAnswer(' x '), true);
});

test('a step can be committed only once its field has an answer', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 1, now: clock.now });
  assert.equal(session.canAdvance, false);
  session.next();
  assert.equal(session.index, 0, 'an empty step is not committed');
  session.setAnswer('   ');
  assert.equal(session.canAdvance, false);
  session.next();
  assert.equal(session.index, 0, 'whitespace is not an answer');
  session.setAnswer('L');
  assert.equal(session.canAdvance, true);
  session.setAnswer('');
  assert.equal(session.canAdvance, false, 'clearing the field takes it back');
  session.setAnswer('The ask.');
  session.next();
  session.setAnswer('An example.');
  session.next();
  assert.equal(session.finish(), null, 'the last step needs an answer too');
  session.setAnswer('A pattern.');
  const rep = session.finish();
  assert.deepEqual(rep.events.filter((event) => event.type === 'step').map((event) => event.step), [1, 2, 3]);
});

test('stuck commits the step as next does, with an empty answer, and lists it', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 2, now: clock.now });
  session.setAnswer('The ask.');
  clock.advance(10_000);
  session.next();
  session.setAnswer('half an example');
  clock.advance(20_000);
  assert.equal(session.stuck(), null, 'not the last step, so no rep yet');
  assert.equal(session.index, 2);
  assert.equal(session.answer(1), '', 'a stuck step saves an empty answer');

  session.back();
  assert.equal(session.index, 1);
  assert.equal(session.answer(), '', 'going back shows an empty field');
  assert.equal(session.canAdvance, false, 'and Next is disabled');
  session.next();
  session.back();
  assert.equal(session.index, 0);

  clock.advance(5_000);
  session.next();
  session.stuck();
  const rep = session.stuck();
  assert.deepEqual(rep.events, [
    { type: 'shown', at: 10_000 },
    { type: 'step', step: 1, at: 20_000 },
    { type: 'step', step: 2, at: 40_000 },
    { type: 'step', step: 1, at: 45_000 },
    { type: 'step', step: 2, at: 45_000 },
    { type: 'step', step: 3, at: 45_000 },
    { type: 'review', at: 45_000 },
  ]);
  assert.deepEqual(rep.answers, { ask: 'The ask.', example: '', pattern: '' });
  assert.deepEqual(rep.stuck, ['example', 'pattern']);
  assert.equal(rep.mark, null, 'nothing is marked automatically');
  assert.equal(timeToStart(rep), 35, 'a rep with stuck steps has a time like any other');
});

test('committing a stuck step later with text takes it off the list', () => {
  const session = createSession({ item, level: 1, now: manualClock().now });
  session.stuck();
  assert.equal(session.index, 1);
  session.back();
  session.setAnswer('Now I can say it.');
  session.next();
  session.setAnswer('An example.');
  session.next();
  session.setAnswer('A pattern.');
  const rep = session.finish();
  assert.deepEqual(rep.stuck, []);
  assert.equal(rep.answers.ask, 'Now I can say it.');
});

test('a rep with stuck steps saves its stuck list through the store', () => {
  const session = createSession({ item, level: 1, now: manualClock().now });
  session.setAnswer('The ask.');
  session.next();
  session.stuck();
  session.setAnswer('A pattern.');
  const storage = memoryStorage();
  createStore(storage).addRep(session.finish());
  const [read] = createStore(storage).listReps();
  assert.deepEqual(read.stuck, ['example']);
});

// A minimal stand-in for the DOM, enough for the screen to build its tree and
// for the test to click buttons and type into the field.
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

test('the mounted screen disables Next on an empty step and commits a stuck step through the link', () => {
  globalThis.document = fakeDocument();
  const timers = { set: globalThis.setInterval, clear: globalThis.clearInterval };
  globalThis.setInterval = () => 1;
  globalThis.clearInterval = () => {};
  try {
    const store = createStore(memoryStorage(), { makeId: () => 'rep-3' });
    const shown = [];
    const container = document.createElement('main');
    const cleanup = mountCodingOpening(container, { item, level: 1 }, {
      store, show: (name, params) => shown.push([name, params]), now: manualClock().now,
    });
    const byClass = (name) => findAll(container, (n) => n.classList?.contains(name));
    const next = byClass('button-primary')[0];
    const back = byClass('button-secondary')[0];
    const stuck = byClass('stuck-link')[0];
    const field = byClass('step-field')[0];
    const count = byClass('step-count')[0];

    assert.equal(stuck.tag, 'button', 'the link is a real button');
    assert.equal(stuck.type, 'button');
    assert.equal(stuck.textContent, STUCK_LABEL);
    assert.equal(stuck.textContent, "I'm stuck on this step");
    assert.equal(next.disabled, true, 'Next starts disabled');
    next.click();
    assert.equal(count.textContent, 'step 1 of 3');

    field.type('a');
    assert.equal(next.disabled, false);
    field.type('  ');
    assert.equal(next.disabled, true);
    field.type('The longest run.');
    assert.equal(stuck.hidden, false, 'the link shows with text in the field');
    next.click();
    assert.equal(count.textContent, 'step 2 of 3');
    assert.equal(next.disabled, true);

    stuck.click();
    assert.equal(count.textContent, 'step 3 of 3');
    back.click();
    assert.equal(field.value, '', 'a skipped step comes back empty');
    assert.equal(next.disabled, true);
    assert.equal(stuck.hidden, false);
    stuck.click();
    stuck.click();
    stuck.click();

    assert.equal(shown.length, 1, 'a second press does not save a second rep');
    assert.equal(shown[0][0], 'review');
    const [rep] = store.listReps();
    assert.deepEqual(rep.stuck, ['example', 'pattern']);
    assert.deepEqual(rep.answers, { ask: 'The longest run.', example: '', pattern: '' });
    cleanup();
  } finally {
    delete globalThis.document;
    globalThis.setInterval = timers.set;
    globalThis.clearInterval = timers.clear;
  }
});

// The two-pane desktop layout is switched by a media query alone. These read
// the stylesheet and the screen's source, since the tests run without a DOM.
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const screenSource = readFileSync(new URL('../src/screens/coding-opening.js', import.meta.url), 'utf8');

// The body of the first `@media (min-width: 900px)` block.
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

test('from 900px the screen is two panes and the full statement replaces the folded one', () => {
  const wide = wideBlock();
  assert.match(wide, /\.screen\.panes\s*\{[^}]*grid-template-columns:\s*1fr 1fr/);
  assert.match(wide, /\.screen\.panes\s*\{[^}]*min-height:\s*0/);
  assert.match(wide, /#app\s*\{[^}]*max-width:\s*1100px/);
  assert.match(wide, /\.pane-read,\s*\.wide-only\s*\{[^}]*display:\s*block/);
  assert.match(wide, /\.narrow-only,\s*\.panes \.grow\s*\{[^}]*display:\s*none/);
});

test('below 900px the reading pane is hidden and the work pane keeps the phone column', () => {
  const narrow = css.replace(wideBlock(), '');
  assert.match(narrow, /\.pane-read,\s*\.wide-only\s*\{[^}]*display:\s*none/);
  assert.match(narrow, /\.pane-work\s*\{[^}]*flex-direction:\s*column/);
  assert.match(narrow, /\.statement\s*\{[^}]*white-space:\s*pre-line/);
  assert.match(narrow, /\.notice\s*\{[^}]*max-width:\s*390px/);
});

test('the stuck link is a quiet accent text link centred under the actions', () => {
  assert.match(css, /\.stuck-link\s*\{[^}]*background:\s*none/);
  assert.match(css, /\.stuck-link\s*\{[^}]*border:\s*none/);
  assert.match(css, /\.stuck-link\s*\{[^}]*color:\s*var\(--accent\)/);
  assert.match(css, /\.stuck-link\s*\{[^}]*align-self:\s*center/);
  assert.doesNotMatch(css, /\.stuck-link:focus[^{]*\{[^}]*outline:\s*(none|0)/, 'keeps the default focus ring');
});

test('the screen never reads the window width; the layout switch is CSS only', () => {
  assert.doesNotMatch(screenSource, /innerWidth|matchMedia|'resize'|"resize"/);
  assert.match(screenSource, /'screen panes coding-opening'/);
  assert.match(screenSource, /'statement statement-full'/);
  assert.match(screenSource, /classList\.add\('narrow-only'\)/);
});
