// History: every saved rep under its day, newest first, each row opening that
// rep's review. A row shows the item, the kind of rep, the time to start and
// the mark; a rep with no mark asks to be marked.
//
// historyState works out the days and rows from the items and rep records and
// never touches the DOM, so tests run it in Node. mountHistory only draws that
// state. Nothing here writes: a mark is changed on the review it opens.

import { repsByDay, timeToStart } from '../stats.js';

// Shown in place of the title of a rep whose item has left the content.
export const MISSING_TITLE = 'Item no longer available';

// Shown on the right of a row whose rep has no mark yet.
export const UNMARKED = 'mark it';

// Shown in place of the time for a rep that never committed a start.
export const NO_TIME = '-:--';

export const EMPTY_TEXT = 'No reps yet. Finished reps appear here.';

// A time to start in seconds as m:ss, e.g. 42 → '0:42', 125.4 → '2:05'.
export function shortClock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// A day's heading, e.g. 'today · 2 reps' or 'yesterday · 1 rep'.
export function dayHeading(label, count) {
  return `${label} · ${count} ${count === 1 ? 'rep' : 'reps'}`;
}

// What one row shows: the rep's item (null when the content no longer has
// it), the title, the kind, and the text on the right.
function rowState(rep, items) {
  const item = items.find((candidate) => candidate.id === rep.itemId) ?? null;
  const seconds = timeToStart(rep);
  const time = seconds === null ? NO_TIME : shortClock(seconds);
  return {
    rep,
    item,
    title: item ? item.title : MISSING_TITLE,
    kind: rep.kind,
    marked: Boolean(rep.mark),
    // A rep whose item is gone cannot open its review to be marked, so it
    // shows its time and mark, or just its time.
    detail: rep.mark ? `${time} · ${rep.mark}` : item ? UNMARKED : time,
  };
}

// The days History lists, newest first, as [{ heading, rows }].
export function historyState(items, reps, today = new Date()) {
  return repsByDay(reps, today).map((day) => ({
    heading: dayHeading(day.label, day.reps.length),
    rows: day.reps.map((rep) => rowState(rep, items)),
  }));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function link(text, action, className = 'text-link') {
  const button = el('button', className, text);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

// One rep's row: a button that opens its review, or plain text when its item
// is gone. An unmarked rep that can be opened is outlined in the accent.
function buildRow(row, show) {
  const openable = row.item !== null;
  const node = el(openable ? 'button' : 'div', 'history-row');
  if (openable && !row.marked) node.className = 'history-row unmarked';
  if (!openable) node.className = 'history-row missing';

  const left = el('span', 'history-row-main');
  left.append(el('span', 'history-row-title', row.title), el('span', 'history-row-kind', row.kind));
  node.append(left, el('span', 'history-row-detail', row.detail));

  if (openable) {
    node.type = 'button';
    node.addEventListener('click', () => {
      show('review', { repId: row.rep.id, item: row.item, from: 'history' });
    });
  }
  return node;
}

// Mount History into `container`, reading the reps through `store`.
export function mountHistory(container, params, { store, items, show }) {
  const days = historyState(items, store.listReps());
  const screen = el('section', 'screen history');

  const top = el('div', 'screen-top');
  top.append(el('span', 'meta', 'debug dojo · history'), link('Home', () => show('home')));
  screen.append(top);

  if (days.length === 0) {
    screen.append(el('p', 'history-empty', EMPTY_TEXT), link('Back to home', () => show('home'), 'text-link history-home-link'));
    container.append(screen);
    return;
  }

  for (const day of days) {
    const block = el('div', 'history-day');
    block.append(el('h2', 'history-day-heading', day.heading));
    for (const row of day.rows) block.append(buildRow(row, show));
    screen.append(block);
  }
  container.append(screen);
}
