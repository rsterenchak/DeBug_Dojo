// Derived figures: streak, time-to-start, trend and level are all worked out
// from rep records. Dates are built from local calendar fields so the tests
// mean the same thing in any time zone.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { streak, timeToStart, trend, currentLevel, repsByDay, todaysReps } from '../src/stats.js';

// A local time as epoch milliseconds. Months are 1-based here for reading.
const at = (year, month, day, hour = 12, minute = 0) =>
  new Date(year, month - 1, day, hour, minute).getTime();

const repAt = (createdAt, extra = {}) => ({ id: String(createdAt), createdAt, kind: 'coding', level: 1, ...extra });

test('streak is zero with no reps', () => {
  assert.equal(streak([], new Date(2026, 10, 30)), 0);
});

test('streak counts consecutive days ending today, several reps a day counting once', () => {
  const reps = [at(2026, 11, 28), at(2026, 11, 29, 9), at(2026, 11, 29, 21), at(2026, 11, 30)].map((t) => repAt(t));
  assert.equal(streak(reps, new Date(2026, 10, 30, 18)), 3);
});

test('streak stops at a missed day', () => {
  const reps = [at(2026, 11, 26), at(2026, 11, 28), at(2026, 11, 29), at(2026, 11, 30)].map((t) => repAt(t));
  assert.equal(streak(reps, new Date(2026, 10, 30)), 3);
});

test('reps either side of midnight fall on two days and keep the streak going', () => {
  const reps = [repAt(at(2026, 11, 29, 23, 50)), repAt(at(2026, 11, 30, 0, 10))];
  assert.equal(streak(reps, new Date(2026, 10, 30, 8)), 2);
});

test('two reps on one late evening do not make a two-day streak', () => {
  const reps = [repAt(at(2026, 11, 29, 23, 10)), repAt(at(2026, 11, 29, 23, 55))];
  assert.equal(streak(reps, new Date(2026, 10, 29, 23, 59)), 1);
});

test('a gap that spans midnight breaks the streak', () => {
  // Last rep at 00:05 on the 28th, next at 23:55 on the 29th: the 28th and
  // 29th are both covered. Moving the first back to 23:55 on the 27th leaves
  // the 28th empty, so only the 29th counts.
  const covered = [repAt(at(2026, 11, 28, 0, 5)), repAt(at(2026, 11, 29, 23, 55))];
  assert.equal(streak(covered, new Date(2026, 10, 29, 23, 58)), 2);
  const gap = [repAt(at(2026, 11, 27, 23, 55)), repAt(at(2026, 11, 29, 23, 55))];
  assert.equal(streak(gap, new Date(2026, 10, 29, 23, 58)), 1);
});

test('a day with no rep yet today keeps the streak from yesterday', () => {
  const reps = [at(2026, 11, 28), at(2026, 11, 29)].map((t) => repAt(t));
  assert.equal(streak(reps, new Date(2026, 10, 30, 7)), 2);
  // Two full days without a rep ends it.
  assert.equal(streak(reps, new Date(2026, 11, 1, 7)), 0);
});

test('streak runs across a month boundary', () => {
  const reps = [at(2026, 10, 31), at(2026, 11, 1), at(2026, 11, 2)].map((t) => repAt(t));
  assert.equal(streak(reps, new Date(2026, 10, 2)), 3);
});

test('timeToStart is seconds from shown to the last committed step', () => {
  const rep = {
    events: [
      { type: 'shown', at: 10_000 },
      { type: 'step', step: 1, at: 40_000 },
      { type: 'step', step: 2, at: 70_000 },
      { type: 'step', step: 3, at: 95_500 },
      { type: 'review', at: 96_000 },
    ],
  };
  assert.equal(timeToStart(rep), 85.5);
});

test('timeToStart counts a re-committed step after going back', () => {
  const rep = {
    events: [
      { type: 'shown', at: 0 },
      { type: 'step', step: 1, at: 20_000 },
      { type: 'step', step: 2, at: 50_000 },
      { type: 'step', step: 1, at: 80_000 },
      { type: 'step', step: 2, at: 90_000 },
      { type: 'step', step: 3, at: 120_000 },
    ],
  };
  assert.equal(timeToStart(rep), 120);
});

test('timeToStart ignores steps after the review opened and sources', () => {
  const rep = {
    events: [
      { type: 'shown', at: 0 },
      { type: 'source', source: 'tests', at: 5_000 },
      { type: 'step', step: 3, at: 60_000 },
      { type: 'review', at: 61_000 },
      { type: 'step', step: 3, at: 200_000 },
    ],
  };
  assert.equal(timeToStart(rep), 60);
});

test('timeToStart is null without a shown event or a committed step', () => {
  assert.equal(timeToStart({ events: [] }), null);
  assert.equal(timeToStart({}), null);
  assert.equal(timeToStart({ events: [{ type: 'shown', at: 0 }] }), null);
  assert.equal(timeToStart({ events: [{ type: 'step', step: 1, at: 5 }] }), null);
});

test('trend lists time-to-start for one kind and level in date order', () => {
  const withStart = (id, createdAt, seconds, extra) => ({
    id, createdAt, kind: 'coding', level: 1,
    events: [{ type: 'shown', at: createdAt }, { type: 'step', step: 3, at: createdAt + seconds * 1000 }],
    ...extra,
  });
  const reps = [
    withStart('c', 3000, 40),
    withStart('a', 1000, 90),
    withStart('other-kind', 1500, 10, { kind: 'repo' }),
    withStart('other-level', 1600, 10, { level: 2 }),
    { id: 'unfinished', createdAt: 2500, kind: 'coding', level: 1, events: [{ type: 'shown', at: 2500 }] },
    withStart('b', 2000, 60),
  ];
  assert.deepEqual(trend(reps, 'coding', 1), [
    { id: 'a', createdAt: 1000, seconds: 90 },
    { id: 'b', createdAt: 2000, seconds: 60 },
    { id: 'c', createdAt: 3000, seconds: 40 },
  ]);
  // The input order is untouched.
  assert.equal(reps[0].id, 'c');
});

// Marked reps of one kind, one per entry, at increasing times.
const marks = (list, kind = 'coding') =>
  list.map(([level, mark], i) => ({ id: `r${i}`, createdAt: 1000 + i, kind, level, mark }));

test('currentLevel starts at 1', () => {
  assert.equal(currentLevel([], 'coding'), 1);
});

test('four matched of the last five at the current level moves up one', () => {
  const three = marks([[1, 'matched'], [1, 'matched'], [1, 'missed'], [1, 'matched']]);
  assert.equal(currentLevel(three, 'coding'), 1);
  const four = marks([[1, 'matched'], [1, 'matched'], [1, 'missed'], [1, 'matched'], [1, 'matched']]);
  assert.equal(currentLevel(four, 'coding'), 2);
});

test('only the last five marks count', () => {
  // Two early matches roll out of the window: after them come missed, partly
  // and three matched, which is three of the last five, not four.
  const notYet = marks([[1, 'matched'], [1, 'matched'], [1, 'missed'], [1, 'partly'], [1, 'matched'], [1, 'matched'], [1, 'matched']]);
  assert.equal(currentLevel(notYet, 'coding'), 1);
  const now = marks([[1, 'matched'], [1, 'matched'], [1, 'missed'], [1, 'partly'], [1, 'matched'], [1, 'matched'], [1, 'matched'], [1, 'matched']]);
  assert.equal(currentLevel(now, 'coding'), 2);
});

test('partly is not matched', () => {
  const reps = marks([[1, 'matched'], [1, 'partly'], [1, 'matched'], [1, 'partly'], [1, 'matched']]);
  assert.equal(currentLevel(reps, 'coding'), 1);
});

test('marks at the old level do not count towards the next move', () => {
  const four = [[1, 'matched'], [1, 'matched'], [1, 'matched'], [1, 'matched']];
  const reps = marks([...four, [1, 'matched'], [2, 'matched'], [2, 'matched'], [2, 'matched']]);
  assert.equal(currentLevel(reps, 'coding'), 2);
  const more = marks([...four, [2, 'matched'], [2, 'matched'], [2, 'matched'], [2, 'matched']]);
  assert.equal(currentLevel(more, 'coding'), 3);
});

test('level is capped at 3', () => {
  const run = (level) => Array.from({ length: 5 }, () => [level, 'matched']);
  const reps = marks([...run(1), ...run(2), ...run(3), ...run(3)]);
  assert.equal(currentLevel(reps, 'coding'), 3);
});

test('unmarked reps and the other kind do not affect the level', () => {
  const reps = [
    ...marks([[1, 'matched'], [1, 'matched'], [1, 'matched'], [1, 'matched']], 'repo'),
    { id: 'u', createdAt: 5000, kind: 'coding', level: 1, mark: null },
  ];
  assert.equal(currentLevel(reps, 'coding'), 1);
  assert.equal(currentLevel(reps, 'repo'), 2);
});

test('level is replayed in date order, not storage order', () => {
  // Four matched at level 1, then four matched at level 2, reaches level 3.
  // Read newest first, the level 2 marks would come while still at level 1
  // and be ignored, stopping at level 2.
  const run = (level) => Array.from({ length: 4 }, () => [level, 'matched']);
  const reps = marks([...run(1), ...run(2)]);
  assert.equal(currentLevel(reps, 'coding'), 3);
  assert.equal(currentLevel(reps.slice().reverse(), 'coding'), 3);
});

test('repsByDay groups by local day, newest day and newest rep first', () => {
  const today = new Date(2026, 10, 30, 9);
  const reps = [
    { id: 'old', createdAt: at(2026, 11, 20, 10) },
    { id: 'late', createdAt: at(2026, 11, 29, 23, 59) },
    { id: 'early', createdAt: at(2026, 11, 30, 0, 1) },
    { id: 'morning', createdAt: at(2026, 11, 30, 8) },
    { id: 'last-year', createdAt: at(2025, 12, 31, 12) },
  ];
  const days = repsByDay(reps, today);
  assert.deepEqual(days.map((day) => day.label), ['today', 'yesterday', '20 Nov', '31 Dec 2025']);
  assert.deepEqual(days.map((day) => day.reps.map((rep) => rep.id)), [
    ['morning', 'early'],
    ['late'],
    ['old'],
    ['last-year'],
  ]);
  assert.deepEqual(days.map((day) => day.day), ['2026-11-30', '2026-11-29', '2026-11-20', '2025-12-31']);
});

test('repsByDay and the streak agree on the day of a rep either side of midnight', () => {
  const today = new Date(2026, 10, 30, 9);
  const beforeMidnight = [{ id: 'a', createdAt: at(2026, 11, 29, 23, 59) }];
  const afterMidnight = [{ id: 'b', createdAt: at(2026, 11, 30, 0, 1) }];
  assert.equal(repsByDay(beforeMidnight, today)[0].label, 'yesterday');
  assert.equal(repsByDay(afterMidnight, today)[0].label, 'today');
  // Both count one day of streak; the two together count two days.
  assert.equal(streak(beforeMidnight, today), 1);
  assert.equal(streak([...beforeMidnight, ...afterMidnight], today), 2);
  assert.equal(repsByDay([...beforeMidnight, ...afterMidnight], today).length, 2);
});

test('repsByDay leaves the reps it is given untouched and returns no days for none', () => {
  const reps = [{ id: 'a', createdAt: 2 }, { id: 'b', createdAt: 1 }];
  repsByDay(reps);
  assert.deepEqual(reps.map((rep) => rep.id), ['a', 'b']);
  assert.deepEqual(repsByDay([]), []);
});

test('todaysReps takes a rep from 00:01 today but not one from 23:59 yesterday', () => {
  const today = new Date(2026, 10, 30, 9);
  const reps = [
    { id: 'late', createdAt: at(2026, 11, 29, 23, 59) },
    { id: 'early', createdAt: at(2026, 11, 30, 0, 1) },
    { id: 'morning', createdAt: at(2026, 11, 30, 8) },
  ];
  assert.deepEqual(todaysReps(reps, today).map((rep) => rep.id), ['early', 'morning']);
  // Exactly the reps repsByDay lists under "today".
  assert.deepEqual(repsByDay(reps, today)[0].reps.map((rep) => rep.id).sort(), ['early', 'morning']);
  assert.deepEqual(todaysReps([], today), []);
});
