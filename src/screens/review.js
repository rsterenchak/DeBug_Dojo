// The review: the statement or bug report the start came from, my start
// beside the item's answer key, the time I took to commit to it, and a
// self-mark of matched, partly or missed. Laid out in the same two panes as
// the openings: the text on the left from 900px, folded at the top below it.
//
// compareRows turns a saved rep and its item into labelled pairs of text and
// never touches the DOM, so tests run it in Node. mountReview only draws those
// pairs and writes the self-mark. The mark is the only thing this screen
// writes: the level is recalculated from the records in stats.js.

import { MARKS } from '../store.js';
import { timeToStart } from '../stats.js';
import { formatClock, buildStatement, buildFullStatement } from './coding-opening.js';
import { buildReport } from './repo-opening.js';

const MS_PER_SECOND = 1000;

// The button text for each self-mark, in the order MARKS lists them.
export const MARK_LABELS = {
  matched: 'Matched',
  partly: 'Partly',
  missed: 'Missed',
};

// What each repo source is called on the repo opening.
export const SOURCE_LABELS = {
  tests: 'Run the tests',
  contract: 'API contract',
  tree: 'File tree',
  app: 'Run the app',
};

// Shown in place of an answer left blank, so an empty box never reads as a
// rendering fault. Only reps saved before a step needed an answer have one.
export const BLANK = 'Left blank.';

// Shown in place of the answer to a step committed with "I'm stuck".
export const STUCK = 'Stuck on this step.';

// Shown as my second source when only one source was opened.
export const NO_SECOND_SOURCE = 'None opened.';

// My answer saved under `name`, or what stood in its place. Reps saved
// before stuck steps were recorded have no `stuck` list.
function answerText(rep, name) {
  const value = (rep.answers ?? {})[name];
  if (typeof value === 'string' && value.trim() !== '') return value;
  return Array.isArray(rep.stuck) && rep.stuck.includes(name) ? STUCK : BLANK;
}

function sourceLabel(source) {
  return SOURCE_LABELS[source] ?? source;
}

// The repo sources in the order they were opened, each listed once.
export function openedSources(rep) {
  const events = Array.isArray(rep.events) ? rep.events : [];
  const order = [];
  for (const event of events) {
    if (event.type === 'source' && !order.includes(event.source)) order.push(event.source);
  }
  return order;
}

function codingRows(rep, item) {
  const key = item.key;
  return [
    {
      label: 'The ask',
      mine: [answerText(rep, 'ask')],
      key: [key.ask],
    },
    {
      label: 'Worked example',
      mine: [answerText(rep, 'example')],
      key: [`Input: ${key.example.input}`, `Result: ${key.example.result}`],
    },
    {
      label: 'Pattern',
      mine: [answerText(rep, 'pattern')],
      key: [key.pattern, `Tell-tale words: ${key.tells.join(' · ')}`],
    },
  ];
}

function repoRows(rep, item) {
  const key = item.key;
  const [first, ...later] = openedSources(rep);
  const mineSources = first
    ? [`Opened first: ${sourceLabel(first)}`]
    : ['No source opened.'];
  if (later.length > 0) mineSources.push(`Then: ${later.map(sourceLabel).join(', ')}`);

  const rows = [
    {
      label: 'First source',
      mine: mineSources,
      key: [sourceLabel(key.firstSource)],
    },
  ];
  // Only an item whose tests show just a symptom keys a second source.
  if (key.secondSource) {
    rows.push({
      label: 'Second source',
      mine: [later.length > 0 ? sourceLabel(later[0]) : NO_SECOND_SOURCE],
      key: [sourceLabel(key.secondSource)],
    });
  }
  rows.push(
    {
      label: "What's broken",
      mine: [answerText(rep, 'broken')],
      key: [key.broken],
    },
    {
      label: 'Where to look next',
      mine: [answerText(rep, 'next')],
      key: [`Open ${key.leadsTo}`, key.compare],
    },
  );
  return rows;
}

// The comparison for one rep, as rows of { label, mine, key }, where `mine`
// and `key` are lists of lines. A repo key is expected to carry
// `firstSource` (one of the SOURCE_LABELS keys), optionally `secondSource`
// (another of them), `leadsTo` (the file the sources lead to), `broken` (what
// is broken, in one sentence) and `compare` (what to compare against the
// contract, as a full sentence); a repo rep's answers are saved under `broken`
// and `next`.
export function compareRows(rep, item) {
  return rep.kind === 'repo' ? repoRows(rep, item) : codingRows(rep, item);
}

// The rep's time-to-start as mm:ss, or null when it never got that far.
export function startTime(rep) {
  const seconds = timeToStart(rep);
  return seconds === null ? null : formatClock(seconds * MS_PER_SECOND);
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// One side of a row: a small heading and its lines, one paragraph each.
function buildSide(className, heading, lines) {
  const side = el('div', `compare-side ${className}`);
  side.append(el('p', 'compare-heading', heading));
  for (const line of lines) side.append(el('p', 'compare-line', line));
  return side;
}

// Mount the review of the rep with `repId` into `container`. Choosing a mark
// writes it to the rep through `store`, then `show` returns home, or to
// History when the review was opened from there (`from: 'history'`). A rep
// that already has a mark shows it selected; choosing another changes it.
export function mountReview(container, { repId, item, from }, { store, show }) {
  const rep = store.listReps().find((candidate) => candidate.id === repId);
  if (!rep || !item) {
    show('notice', {
      title: 'This rep could not be found',
      body: 'It may have been saved on another device or cleared from this one.',
    });
    return;
  }

  // The text the start came from, full in the reading pane and folded under
  // the header in the phone column. A coding statement has the key's
  // tell-tale words highlighted; repo keys have none.
  const screen = el('section', 'screen panes review');
  const readPane = el('div', 'pane pane-read');
  const workPane = el('div', 'pane pane-work');
  let full;
  let folded;
  if (rep.kind === 'repo') {
    full = buildReport(item, true);
    folded = buildReport(item, false);
  } else {
    const tells = item.key?.tells ?? [];
    full = buildFullStatement(item.statement ?? '', tells);
    folded = buildStatement(item.statement ?? '', tells);
  }
  folded.classList.add('narrow-only');
  readPane.append(full);

  const fromHistory = from === 'history';
  const returnTo = fromHistory ? 'history' : 'home';

  const top = el('div', 'screen-top');
  top.append(el('span', 'meta', `${rep.kind} · level ${rep.level} · review`));
  if (fromHistory) {
    const back = el('button', 'text-link', 'Back to history');
    back.type = 'button';
    back.addEventListener('click', () => show('history'));
    top.append(back);
  }

  const time = startTime(rep);
  const timeBlock = el('div', 'review-time');
  timeBlock.append(
    el('span', 'review-time-label', 'time to start'),
    el('span', 'review-time-value', time ?? '--:--'),
  );

  const title = el('h1', 'step-title', item.title);

  const rows = el('div', 'compare');
  for (const row of compareRows(rep, item)) {
    const block = el('div', 'compare-row');
    block.append(
      el('h2', 'compare-label', row.label),
      buildSide('compare-mine', 'my start', row.mine),
      buildSide('compare-key', 'answer key', row.key),
    );
    rows.append(block);
  }

  const question = el('p', 'step-count', 'How did my start compare?');
  const marks = el('div', 'actions marks');
  let marked = false;
  for (const mark of MARKS) {
    const selected = rep.mark === mark;
    const button = el('button', selected ? 'button-secondary mark-button selected' : 'button-secondary mark-button', MARK_LABELS[mark]);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(selected));
    button.addEventListener('click', () => {
      if (marked) return;
      marked = true;
      store.updateRep(rep.id, { mark });
      show(returnTo);
    });
    marks.append(button);
  }

  workPane.append(top, folded, timeBlock, title, rows, question, marks);
  screen.append(readPane, workPane);
  container.append(screen);
}
