# TODO LIST

- [x] **[MEDIUM]** Add a local-storage rep store with derived streak, time-to-start and level — Completed: 2026-11-30
  - Type: feature
  - Description: Create `src/store.js` that saves every rep as its own record — `id`, `createdAt` timestamp, `kind` (coding | repo), `level`, `itemId`, a per-step timestamp list (statement shown, each step committed, review opened; for repo reps also the first source opened and the order of later ones), the typed answers, and the self-mark (matched | partly | missed) — as an array in localStorage, with `addRep`, `updateRep` and `listReps`. Create `src/stats.js` with pure functions over that array: `streak(reps, today)` counts consecutive local calendar days with at least one rep, `timeToStart(rep)` returns the seconds from statement shown to the committed start, `trend(reps, kind, level)` returns those figures in date order, and `currentLevel(reps, kind)` starts at 1 and moves up one when four of the last five self-marked reps at the current level are matched (capped at 3).
  - Implementation notes: Per project.md Constraints, the streak, time-to-start and level are always recalculated from the records and never stored as counters. Pass the storage object into `src/store.js` so it can be tested in Node with an in-memory stand-in; cover streak gaps across midnight, the level-up rule and record round-trips in `tests/stats.test.js` and `tests/store.test.js`. No npm dependencies.
  - File: `src/store.js`, `src/stats.js`, `tests/store.test.js`, `tests/stats.test.js`
  <!-- id: 5f05754b-8c9d-4e3e-8b8f-f4311fef7229 -->
