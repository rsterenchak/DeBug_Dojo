// History: every saved rep under its day, newest first, each row opening that
// rep's review. A row shows the item, the kind of rep, the time to start and
// the mark; a rep with no mark asks to be marked.
//
// historyState works out the days and rows from the items and rep records and
// never touches the DOM, so tests run it in Node. mountHistory only draws that
// state. A mark is changed on the review a row opens; the only writes here are
// deletes through the store: today's reps from the "clear" link on today's
// heading, or every rep from "Clear everything", each after its own inline
// confirmation. Deleted reps free their items and the streak and level follow,
// since all of those are worked out from the reps that remain.

import { repsByDay, timeToStart, todaysReps } from '../stats.js';

// Shown in place of the title of a rep whose item has left the content.
export const MISSING_TITLE = 'Item no longer available';

// Shown on the right of a row whose rep has no mark yet.
export const UNMARKED = 'mark it';

// Shown in place of the time for a rep that never committed a start.
export const NO_TIME = '-:--';

export const EMPTY_TEXT = 'No reps yet. Finished reps appear here.';

export const CLEAR_TODAY = 'clear';
export const CLEAR_ALL = 'Clear everything';

// The question asked before deleting today's `count` reps.
export function clearTodayText(count) {
  return count === 1
    ? "Delete today's 1 rep? Its item becomes unseen again."
    : `Delete today's ${count} reps? Their items become unseen again.`;
}

// The question asked before deleting all `count` reps.
export function clearAllText(count) {
  return count === 1
    ? 'Delete the 1 rep? Its item becomes unseen again and the streak resets.'
    : `Delete all ${count} reps? Every item becomes unseen again and the streak resets.`;
}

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
    isToday: day.label === 'today',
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

// The inline confirmation under a "clear" link: the question, then Cancel and
// the deleting button. Nothing is deleted until that button is chosen.
function buildConfirm(question, deleteText, onCancel, onDelete) {
  const box = el('div', 'history-confirm');
  box.setAttribute('role', 'group');
  const cancel = el('button', 'button-secondary', 'Cancel');
  cancel.type = 'button';
  cancel.addEventListener('click', onCancel);
  const remove = el('button', 'button-secondary history-delete', deleteText);
  remove.type = 'button';
  remove.addEventListener('click', onDelete);
  const actions = el('div', 'history-confirm-actions');
  actions.append(cancel, remove);
  box.append(el('p', 'history-confirm-text', question), actions);
  return { box, cancel };
}

// Mount History into `container`, reading and deleting the reps through
// `store`. Returns a cleanup that stops listening for Escape.
export function mountHistory(container, params, { store, items, show }) {
  // Which confirmation is open: 'today', 'all' or none. Only one at a time.
  let confirming = null;

  function draw(focus) {
    const today = new Date();
    const reps = store.listReps();
    const days = historyState(items, reps, today);
    const screen = el('section', 'screen history');
    let focusTarget = null;

    const top = el('div', 'screen-top');
    top.append(el('span', 'meta', 'debug dojo · history'), link('Home', () => show('home')));
    screen.append(top);

    if (days.length === 0) {
      confirming = null;
      screen.append(el('p', 'history-empty', EMPTY_TEXT), link('Back to home', () => show('home'), 'text-link history-home-link'));
      container.replaceChildren(screen);
      return;
    }

    for (const day of days) {
      const block = el('div', 'history-day');
      const head = el('div', 'history-day-head');
      head.append(el('h2', 'history-day-heading', day.heading));
      block.append(head);
      if (day.isToday) {
        const clear = link(CLEAR_TODAY, () => open('today'), 'text-link history-clear');
        head.append(clear);
        if (focus === 'today-link') focusTarget = clear;
        if (confirming === 'today') {
          const ids = todaysReps(reps, today).map((rep) => rep.id);
          const { box, cancel } = buildConfirm(clearTodayText(ids.length), 'Delete', () => close('today-link'), () => {
            store.removeReps(ids);
            confirming = null;
            draw();
          });
          block.append(box);
          if (focus === 'cancel') focusTarget = cancel;
        }
      }
      for (const row of day.rows) block.append(buildRow(row, show));
      screen.append(block);
    }

    const end = el('div', 'history-clear-all');
    const clearAll = link(CLEAR_ALL, () => open('all'), 'text-link history-clear');
    end.append(clearAll);
    if (focus === 'all-link') focusTarget = clearAll;
    if (confirming === 'all') {
      const { box, cancel } = buildConfirm(clearAllText(reps.length), 'Delete everything', () => close('all-link'), () => {
        store.clearReps();
        confirming = null;
        draw();
      });
      end.append(box);
      if (focus === 'cancel') focusTarget = cancel;
    }
    screen.append(end);

    container.replaceChildren(screen);
    focusTarget?.focus();
  }

  // Open one confirmation, closing the other, and move focus to its Cancel.
  function open(which) {
    confirming = which;
    draw('cancel');
  }

  // Close whichever confirmation is open without deleting anything, and put
  // focus back on the link that opened it.
  function close(focus) {
    confirming = null;
    draw(focus);
  }

  function onKeydown(event) {
    if (event.key === 'Escape' && confirming) close(confirming === 'today' ? 'today-link' : 'all-link');
  }

  draw();
  document.addEventListener('keydown', onKeydown);
  return () => document.removeEventListener('keydown', onKeydown);
}
