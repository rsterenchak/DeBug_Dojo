// The home screen: the streak, the current level, the recent time-to-start
// figures at that level, and the buttons that start a rep.
//
// homeState and trendPoints work out everything the screen shows from the
// items and rep records and never touch the DOM, so tests run them in Node.
// mountHome only draws that state and starts a rep when a button is pressed.

import { streak, trend, currentLevel } from '../stats.js';
import { nextItem, remaining, LOW_SUPPLY } from '../queue.js';
import { formatClock } from './coding-opening.js';

const MS_PER_SECOND = 1000;
const SVG_NS = 'http://www.w3.org/2000/svg';

// How many of the most recent time-to-start figures the strip draws.
export const TREND_LENGTH = 10;

// The size of the strip's drawing area, in SVG units. The stylesheet scales
// it to the column's width.
export const TREND_WIDTH = 300;
export const TREND_HEIGHT = 60;

// Room left round the line so its end dots are not cut off at the edges.
const TREND_PAD = 6;

// The screen each kind of rep opens.
export const OPENING_SCREENS = {
  coding: 'coding-opening',
  repo: 'repo-opening',
};

// What one kind of rep looks like on the home screen: its level, the item a
// start would serve, how many unseen items are left at that level, and the
// one-line notice to show, if any. `available` is false when the content has
// no items of this kind at any level.
function kindState(items, reps, kind) {
  const level = currentLevel(reps, kind);
  const left = remaining(items, reps, kind, level);
  const available = items.some((item) => item.kind === kind);
  let notice = null;
  if (!available) {
    notice = `No ${kind} items yet. They arrive with a later content batch.`;
  } else if (left === 0) {
    notice = `The ${kind} items at level ${level} have run out. New ones arrive with the next content batch.`;
  } else if (left < LOW_SUPPLY) {
    notice = `${left} unseen ${kind} ${left === 1 ? 'item' : 'items'} left at level ${level}.`;
  }
  return { level, remaining: left, available, item: nextItem(items, reps, kind, level), notice };
}

// Everything the home screen shows, worked out from the loaded items and the
// stored reps. The trend is the coding time-to-start at the current coding
// level, oldest first, cut to the last TREND_LENGTH figures.
export function homeState(items, reps, today = new Date()) {
  const coding = kindState(items, reps, 'coding');
  const repo = kindState(items, reps, 'repo');
  const recent = trend(reps, 'coding', coding.level).slice(-TREND_LENGTH);
  const latest = recent.length > 0 ? recent[recent.length - 1].seconds : null;
  return {
    streak: streak(reps, today),
    coding,
    repo,
    trend: recent.map((point) => point.seconds),
    latest: latest === null ? null : formatClock(latest * MS_PER_SECOND),
  };
}

// The strip's points for a list of seconds, in SVG units: spread evenly
// across the width, with a longer time drawn higher so a falling line means
// getting faster. Equal times sit on the middle line. A single figure sits in
// the middle of the strip.
export function trendPoints(seconds, width = TREND_WIDTH, height = TREND_HEIGHT) {
  if (seconds.length === 0) return [];
  const max = Math.max(...seconds);
  const min = Math.min(...seconds);
  const span = max - min;
  const innerWidth = width - TREND_PAD * 2;
  const innerHeight = height - TREND_PAD * 2;
  return seconds.map((value, i) => {
    const x = seconds.length === 1 ? width / 2 : TREND_PAD + (innerWidth * i) / (seconds.length - 1);
    const y = span === 0 ? height / 2 : TREND_PAD + innerHeight * (1 - (value - min) / span);
    return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
  });
}

// Build one element with a class and, optionally, its text. Text always goes
// through textContent, never innerHTML.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function svg(tag, attributes) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, String(value));
  return node;
}

// One figure: a small label above a monospace value. `only` is an extra class
// such as wide-only for a figure shown at one width.
function buildStat(label, value, only) {
  const stat = el('div', only ? `home-stat ${only}` : 'home-stat');
  stat.append(el('span', 'home-stat-label', label), el('span', 'home-stat-value', value));
  return stat;
}

// The time-to-start strip: a line through the recent figures with the latest
// one marked, or a line of text while there are none. In the phone column the
// heading carries the latest figure; on a desktop that figure is the third
// stat instead, so the heading's number and its "latest" are phone-only.
function buildTrend(seconds, latest, level) {
  const block = el('div', 'home-trend');
  const head = el('div', 'home-trend-head');
  const label = el('span', 'home-stat-label');
  label.append(el('span', 'narrow-only', 'latest '), el('span', null, `time to start · level ${level}`));
  head.append(label, el('span', 'home-trend-latest narrow-only', latest ?? '--:--'));
  block.append(head);

  if (seconds.length === 0) {
    block.append(el('p', 'home-trend-empty', 'No timed starts at this level yet.'));
    return block;
  }

  const points = trendPoints(seconds);
  const chart = svg('svg', {
    class: 'home-trend-chart',
    viewBox: `0 0 ${TREND_WIDTH} ${TREND_HEIGHT}`,
    role: 'img',
    'aria-label': `Time to start for the last ${seconds.length} coding ${seconds.length === 1 ? 'rep' : 'reps'} at level ${level}, latest ${latest}`,
  });
  if (points.length > 1) {
    chart.append(svg('polyline', {
      class: 'home-trend-line',
      points: points.map((point) => `${point.x},${point.y}`).join(' '),
    }));
  }
  const last = points[points.length - 1];
  chart.append(svg('circle', { class: 'home-trend-dot', cx: last.x, cy: last.y, r: 3.5 }));
  block.append(chart);
  return block;
}

// Mount the home screen into `container`. A start button opens the opening
// for its kind with the next unseen item; it is disabled when there is none
// or when that opening is not part of the app yet (`canShow` says which
// screens exist). The History link under the starts is always shown.
export function mountHome(container, params, { store, items, show, canShow = () => true }) {
  const state = homeState(items, store.listReps());
  const screen = el('section', 'screen home');

  const top = el('div', 'screen-top');
  top.append(el('span', 'meta', 'debug dojo'));

  const stats = el('div', 'home-stats');
  stats.append(
    buildStat('streak', `${state.streak} ${state.streak === 1 ? 'day' : 'days'}`),
    buildStat('level', String(state.coding.level)),
    buildStat('latest start', state.latest ?? '--:--', 'wide-only'),
  );

  const notices = el('div', 'home-notices');
  for (const kind of ['coding', 'repo']) {
    if (state[kind].notice) notices.append(el('p', 'home-notice', state[kind].notice));
  }

  const actions = el('div', 'actions home-actions');
  const buttons = [
    { kind: 'coding', className: 'button-primary', label: 'Start coding rep' },
    { kind: 'repo', className: 'button-secondary', label: 'Start repo rep' },
  ];
  for (const { kind, className, label } of buttons) {
    const { item, level } = state[kind];
    const screenName = OPENING_SCREENS[kind];
    const button = el('button', className, label);
    button.type = 'button';
    button.disabled = !item || !canShow(screenName);
    button.addEventListener('click', () => {
      if (button.disabled) return;
      button.disabled = true;
      show(screenName, { item, level });
    });
    actions.append(button);
  }

  const history = el('button', 'text-link', 'History');
  history.type = 'button';
  history.addEventListener('click', () => show('history'));

  screen.append(
    top,
    stats,
    buildTrend(state.trend, state.latest, state.coding.level),
    notices,
    el('div', 'grow'),
    actions,
    history,
  );
  container.append(screen);
}
