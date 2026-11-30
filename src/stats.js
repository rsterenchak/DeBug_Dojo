// Figures derived from the rep records in store.js. Every function here is
// pure: it reads the array it is given and never touches storage, so the
// streak, time-to-start and level are always recalculated and never kept as
// counters.

export const MAX_LEVEL = 3;

// The level-up rule: this many matched marks among the last LEVEL_WINDOW
// self-marked reps at the current level moves the level up by one.
export const LEVEL_WINDOW = 5;
export const LEVEL_UP_MATCHES = 4;

const MS_PER_SECOND = 1000;

// A local calendar day as a sortable string, e.g. '2026-11-30'. Local, not
// UTC, so a rep at 23:50 and one at 00:10 fall on different days for the user.
function dayKey(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

// The local day before `date`. Built from the calendar fields rather than by
// subtracting 24 hours, which lands on the wrong day across a clock change.
function previousDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
}

function byCreatedAt(a, b) {
  return a.createdAt - b.createdAt;
}

// Consecutive local calendar days, ending today, with at least one rep. A day
// with no rep yet today does not break the streak until the day is over, so
// the count then runs back from yesterday.
export function streak(reps, today = new Date()) {
  const days = new Set(reps.map((rep) => dayKey(new Date(rep.createdAt))));

  let day = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!days.has(dayKey(day))) {
    day = previousDay(day);
  }

  let count = 0;
  while (days.has(dayKey(day))) {
    count += 1;
    day = previousDay(day);
  }
  return count;
}

// Seconds from the statement being shown to the committed start: the last
// step committed before the review opened (going back and re-committing a
// step moves it later). Null when the rep has not got that far.
export function timeToStart(rep) {
  const events = Array.isArray(rep.events) ? rep.events : [];
  const shown = events.find((event) => event.type === 'shown');
  if (!shown) return null;

  const reviewIndex = events.findIndex((event) => event.type === 'review');
  const beforeReview = reviewIndex === -1 ? events : events.slice(0, reviewIndex);
  const steps = beforeReview.filter((event) => event.type === 'step' && event.at >= shown.at);
  if (steps.length === 0) return null;

  const committed = Math.max(...steps.map((event) => event.at));
  return (committed - shown.at) / MS_PER_SECOND;
}

// Time-to-start for every rep of one kind at one level, oldest first. Reps
// without a committed start are left out.
export function trend(reps, kind, level) {
  return reps
    .filter((rep) => rep.kind === kind && rep.level === level)
    .slice()
    .sort(byCreatedAt)
    .map((rep) => ({ id: rep.id, createdAt: rep.createdAt, seconds: timeToStart(rep) }))
    .filter((point) => point.seconds !== null);
}

// The level for one kind of rep, replayed from the start of the history. It
// begins at 1; whenever LEVEL_UP_MATCHES of the last LEVEL_WINDOW self-marked
// reps at the current level are matched, it moves up one, up to MAX_LEVEL.
// Only marks earned at the new level count towards the next move.
export function currentLevel(reps, kind) {
  const marked = reps
    .filter((rep) => rep.kind === kind && rep.mark)
    .slice()
    .sort(byCreatedAt);

  let level = 1;
  let recent = [];
  for (const rep of marked) {
    if (level === MAX_LEVEL) break;
    if (rep.level !== level) continue;

    recent.push(rep.mark);
    const window = recent.slice(-LEVEL_WINDOW);
    const matched = window.filter((mark) => mark === 'matched').length;
    if (matched >= LEVEL_UP_MATCHES) {
      level += 1;
      recent = [];
    }
  }
  return level;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// What a day is called on History: "today", "yesterday", or the date, with
// the year only when it is not the current one.
function dayLabel(date, today) {
  const key = dayKey(date);
  if (key === dayKey(today)) return 'today';
  if (key === dayKey(previousDay(today))) return 'yesterday';
  const label = `${date.getDate()} ${MONTHS[date.getMonth()]}`;
  return date.getFullYear() === today.getFullYear() ? label : `${label} ${date.getFullYear()}`;
}

// The reps made on the local calendar day of `today`, by the same day key
// repsByDay and the streak use, so they are exactly the reps History lists
// under "today".
export function todaysReps(reps, today = new Date()) {
  const key = dayKey(today);
  return reps.filter((rep) => dayKey(new Date(rep.createdAt)) === key);
}

// The reps grouped by the local calendar day of their creation, newest day
// first and newest rep first within a day, as [{ day, label, reps }]. `day`
// is the same day key the streak counts, so History and the streak always
// agree on which day a rep belongs to.
export function repsByDay(reps, today = new Date()) {
  const days = new Map();
  const newestFirst = reps.slice().sort((a, b) => byCreatedAt(b, a));
  for (const rep of newestFirst) {
    const date = new Date(rep.createdAt);
    const day = dayKey(date);
    if (!days.has(day)) days.set(day, { day, label: dayLabel(date, today), reps: [] });
    days.get(day).reps.push(rep);
  }
  return [...days.values()];
}
