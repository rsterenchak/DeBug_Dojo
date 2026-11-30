// Coding opening: the clock format, the statement fold, and the rules of a
// rep (fixed step order, back keeps text, each commit timed, the saved record
// round-trips through the store and yields a time-to-start).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, formatClock, foldText, createSession } from '../src/screens/coding-opening.js';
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
    mark: null,
  });
});

test('a finished rep saves through the store and gives its time-to-start', () => {
  const clock = manualClock();
  const session = createSession({ item, level: 1, now: clock.now });
  clock.advance(12_000);
  session.next();
  clock.advance(12_000);
  session.next();
  clock.advance(6_000);

  const store = createStore(memoryStorage());
  const saved = store.addRep(session.finish());
  const [read] = store.listReps();
  assert.deepEqual(read, saved);
  assert.equal(read.itemId, 'c-101');
  assert.equal(timeToStart(read), 30);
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

test('the screen never reads the window width; the layout switch is CSS only', () => {
  assert.doesNotMatch(screenSource, /innerWidth|matchMedia|'resize'|"resize"/);
  assert.match(screenSource, /'screen panes coding-opening'/);
  assert.match(screenSource, /'statement statement-full'/);
  assert.match(screenSource, /classList\.add\('narrow-only'\)/);
});
