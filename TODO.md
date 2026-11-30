# TODO LIST

- [x] **[MEDIUM]** Add a local-storage rep store with derived streak, time-to-start and level — Completed: 2026-11-30
  - Type: feature
  - Description: Create `src/store.js` that saves every rep as its own record — `id`, `createdAt` timestamp, `kind` (coding | repo), `level`, `itemId`, a per-step timestamp list (statement shown, each step committed, review opened; for repo reps also the first source opened and the order of later ones), the typed answers, and the self-mark (matched | partly | missed) — as an array in localStorage, with `addRep`, `updateRep` and `listReps`. Create `src/stats.js` with pure functions over that array: `streak(reps, today)` counts consecutive local calendar days with at least one rep, `timeToStart(rep)` returns the seconds from statement shown to the committed start, `trend(reps, kind, level)` returns those figures in date order, and `currentLevel(reps, kind)` starts at 1 and moves up one when four of the last five self-marked reps at the current level are matched (capped at 3).
  - Implementation notes: Per project.md Constraints, the streak, time-to-start and level are always recalculated from the records and never stored as counters. Pass the storage object into `src/store.js` so it can be tested in Node with an in-memory stand-in; cover streak gaps across midnight, the level-up rule and record round-trips in `tests/stats.test.js` and `tests/store.test.js`. No npm dependencies.
  - File: `src/store.js`, `src/stats.js`, `tests/store.test.js`, `tests/stats.test.js`
  <!-- id: 5f05754b-8c9d-4e3e-8b8f-f4311fef7229 -->

- [x] **[MEDIUM]** Add the item content format, a seed batch of coding items and an unseen-item queue — Completed: 2026-11-30
  - Type: feature
  - Description: Add `src/data/index.json`, which lists the content batch files, and `src/data/coding-batch-1.json` with original coding items — each with `id`, `kind: "coding"`, `level` (1–3), `title`, `statement`, and a `key` holding the ask in one sentence, a worked example with its result, the pattern, and the tell-tale words. Aim for at least six items per level, written to the decoding-difficulty table in project.md Constraints (level 1 plain and obvious, level 2 a story wrapper with one term of art, level 3 the ask defined through a process or table). Create `src/content.js` that fetches the index and every batch it lists, and `src/queue.js` with a pure `nextItem(items, reps, kind, level)` that returns an item never seen in a rep, plus `remaining(items, reps, kind, level)` so the UI can warn when fewer than five unseen items are left; when none are left it returns null rather than a repeat.
  - Implementation notes: Adding a batch must only mean adding a JSON file and its name in `src/data/index.json`. Every item must be original — no questions taken from any assessment platform. Fetch with relative paths so the site works from a sub-path. Test the queue and a schema check of every listed batch in `tests/content.test.js`.
  - File: `src/data/index.json`, `src/data/coding-batch-1.json`, `src/content.js`, `src/queue.js`, `tests/content.test.js`
  <!-- id: ff6c094f-16c7-4ce4-83df-c78ff77f1a8a -->

- [x] **[MEDIUM]** Build the coding opening screen from the mockup — Completed: 2026-11-30
  - Type: feature
  - Description: Implement `src/screens/coding-opening.js` following `docs/mockups/coding-opening.html`: a header with "coding · level N" and a count-up mm:ss timer that starts when the statement is shown and is always visible; the statement folded at the top with a "Show all" that expands it in place; a three-segment progress bar; and one textarea per step in a fixed order — 1 "Say the ask in one sentence", 2 "Work one example by hand", 3 "Name the pattern". The primary button names the next step; Back returns to the previous step with its text kept while the clock keeps running; step 3's "Check my start" saves the rep through `src/store.js` with each step's commit time and opens the review. Replace the placeholder in `src/main.js` with a small screen router (`show(screen, params)`) so later screens plug in the same way.
  - Implementation notes: There is no time limit — the clock only measures. Works at 390px wide and centres the same column on desktop. Use the palette variables already in `src/style.css`, monospace for the meta line, step label and timer. Build DOM with `textContent`, never `innerHTML`. Depends on the rep store and the coding item queue.
  - File: `src/screens/coding-opening.js`, `src/main.js`, `src/style.css`
  <!-- id: 23f5ac12-66dd-42c6-aff0-e7e0c48bef11 -->

- [x] **[MEDIUM]** Lay out the coding opening in two panes on desktop — Completed: 2026-11-30
  - Type: feature
  - Description: On a wide window the coding opening keeps the 430px phone column, so most of the window is empty and the primary button sits at the bottom of the viewport, far from the field. From 900px wide, lay the screen out in two panes: the statement on the left, shown in full with no fold and no toggle, and on the right the header (meta and timer), the step bars, the step count, title, hint and field, with the actions directly under the field. Below 900px nothing changes. At 1300x900 and 1000x700 the render must show two panes side by side, the whole statement on the left with no "Show all", and the button immediately below the field with no large gap; at 390x844 it must be the same single column as today, with the folded statement and "Show all".
  - Acceptance criteria:
    - At 900px and wider, `#app` widens (about 1100px maximum) and the screen is two columns of roughly equal width with a gap between them. The left pane holds the full statement, top-aligned. The right pane holds everything else, in today's order.
    - On desktop the actions row sits immediately under the field; the `.grow` spacer and the `min-height` on `.screen` must not push it to the bottom of the window.
    - The statement's line breaks are kept in the left pane. Items c-204, c-301 and c-306 carry a grid or a table in their statement, and each row must stay on its own line.
    - Below 900px the screen is unchanged: folded statement with its toggle, actions at the bottom of the column.
    - The switch between the two layouts is CSS only, by media query. No resize listener and no reading of the window width in JavaScript.
    - Step order, Back keeping the typed text, the running timer and the saved rep record are untouched; `createSession` and its tests do not change.
    - Notice screens (`mountNotice` in `src/main.js`) stay a single centred column at every width.
  - Implementation notes:
    - Folding is done in JavaScript (`foldText` and `FOLD_AT` in `src/screens/coding-opening.js`), so CSS cannot unfold the existing box. Render the full statement as its own element that the stylesheet shows only at 900px and wider, and hide the folded box with its toggle there.
    - Put the two-pane rules on reusable classes rather than on `.coding-opening`, because the review screen and the repo opening will use the same layout.
    - Update the "Phone width first" line under "Conventions for this repo" in `CLAUDE.md`: on desktop the opening screens use two panes, reading on the left and work on the right, instead of a centred phone column.
  - Out of scope: any change to the phone layout, the steps, the copy, or the saved record; a light and dark switch.
  - File: `src/screens/coding-opening.js`, `src/style.css`, `tests/coding-opening.test.js`, `CLAUDE.md`
  - Verify: 1300x900, 1000x700, 390x844 → /
  <!-- id: e0f9b38d-9df4-40f1-ac4a-27da5737fb32 -->

- [x] **[MEDIUM]** Build the review screen with the answer key and a self-mark — Completed: 2026-11-30
  - Type: feature
  - Description: Implement `src/screens/review.js`, opened by "Check my start". For a coding rep it shows each of my three answers beside the key's ask, worked example and pattern (plus the key's tell-tale words); for a repo rep it shows my first source and later opening order, my "what's broken" sentence and my "where to look next" answer beside the key's efficient first source, the file it leads to, and what to compare against the contract. Show the time-to-start for this rep from `src/stats.js`, then three buttons — matched, partly, missed — whose choice is written to the rep with `updateRep` in `src/store.js` before returning home. One primary action per screen.
  - Implementation notes: Stacked rather than side by side at phone width, side by side on a wider window. Use `textContent` for all item and answer text. The level is recalculated from the records, so the self-mark is the only thing this screen writes.
  - File: `src/screens/review.js`, `src/style.css`
  <!-- id: edf5ed2c-ec3a-4513-bd52-5ddcfe705f74 -->

- [x] **[MEDIUM]** Build the home screen with streak, time-to-start trend, level and rep start buttons — Completed: 2026-11-30
  - Type: feature
  - Description: Implement `src/screens/home.js` as the router's default screen. Show the streak from `streak()` in `src/stats.js`, the current level, and the recent time-to-start figures at that level as a small inline SVG line or bar strip with the latest value in monospace. A primary "Start coding rep" button pulls `nextItem()` from `src/queue.js` and opens the coding opening; a secondary repo rep button does the same for repo items once they exist. When `remaining()` is below five, show a one-line notice saying how many unseen items are left at this level; when it is zero, disable the start and say the supply has run out instead of serving a repeat.
  - Implementation notes: No points, badges or other scores — the streak and time-to-start are the only figures shown. Phone width first. No mockup exists, so follow the look of the two opening mockups.
  - File: `src/screens/home.js`, `src/main.js`, `src/style.css`
  <!-- id: fac88f2b-5bff-4367-b3b0-3c0712d4d936 -->

- [x] **[MEDIUM]** Build the repo opening screen and a seed batch of repo items — Completed: 2026-11-30
  - Type: feature
  - Description: Add `src/data/repo-batch-1.json` (listed in `src/data/index.json`) with original Node/Express repo items, each with `id`, `kind: "repo"`, `level`, a bug report title and body, the canned content of four sources (test run output, API contract, file tree, app run output), and a `key` holding the efficient first source, the file it leads to, and what to compare against the contract — written to the repo column of the levels table in project.md. Implement `src/screens/repo-opening.js` following `docs/mockups/repo-opening.html`: the bug report folded at the top with "Show all"; step 1 offers Run the tests, API contract, File tree and Run the app, all closed; the first one opened is recorded with its time as the scored answer and marked "opened first · mm:ss"; the others stay openable and their order is recorded; step 2 asks what is broken in one sentence; step 3 asks which file to open next and what to compare it against; "Check my start" saves the rep and opens the review.
  - Implementation notes: Count-up timer always visible, Back allowed with the clock running, no time limit. Designed at 390px. Repo items are Node (Express) only. Test the schema of the new batch in `tests/content.test.js`.
  - File: `src/screens/repo-opening.js`, `src/data/repo-batch-1.json`, `src/data/index.json`, `src/style.css`, `tests/content.test.js`
  <!-- id: f8c691d8-e8c9-4bb9-81f4-5be0828004e2 -->

- [x] **[MEDIUM]** Key the tests as the first source at every level and score the second source at level 3 in the repo opening — Completed: 2026-11-30
  - Type: feature
  - Description: The repo opening scores the first source opened. Levels 1 and 2 key `tests`, but the three level 3 items (r-301, r-302, r-303) key `app`, `contract` and `app`, because that is where the deciding clue sits. That cannot be known before anything is opened, so running the tests first, which is the habit the drill should build, reads as a miss. Change the rule: running the tests is the keyed first source at every level, and an item whose tests show only a symptom also keys the second source to open. At 1300x900 and 390x844, after "Start repo rep" and then "Run the tests", the render must show the test output open and marked as opened first, the heading reading "What do you open next?", and the Next button visible.
  - Behavior:
    1. Repo keys gain an optional `secondSource`. When present it must be one of `REPO_SOURCES` and different from `firstSource`; `checkItem` in `src/content.js` reports a problem otherwise.
    2. In step 1, once a source has been opened the heading stays visible and changes from "What do you open first?" to "What do you open next?". Today it is hidden after the first tap.
    3. For an item whose key has a `secondSource`, step 1 can be left only after a second source has been opened. Items without one advance after the first source, as today.
    4. The session exposes the second source opened (the second entry of `opened`, or null). The saved rep needs no new field, since the open events already carry the order.
    5. On the review, an item with a `secondSource` gets a "Second source" row after "First source": mine is the second source opened, or "None opened." when there was none; the key is the label of `key.secondSource`. The "First source" row's "Then:" line stays as it is.
  - Content changes in `src/data/repo-batch-1.json` (use these keys as written; the reports and sources do not change):
    - r-301: `firstSource` `tests`, `secondSource` `app`, `leadsTo` `src/routes/invoices.js`, `compare`: "The failing test only shows the email printing NaN. The app output shows the saved invoice already has amountCents null, so the fault is before the email. The contract says the POST body carries amountCents as an integer and a missing one gets a 400, so check which field the handler reads and saves."
    - r-302: `firstSource` `tests`, `secondSource` `contract`, `leadsTo` `src/routes/export.js`, `compare`: "The failing test shows the export one day early, and its command line sets TZ=America/Chicago. The contract says date is a calendar date with no time zone, stored and returned exactly as sent, and GET returns it correctly, so the stored value is right. Check how the export, or the csv helper it calls, turns the date into text: reading it as a UTC timestamp and formatting it in Chicago time gives the day before." This also corrects `leadsTo`, which named the booking model although the item's own tests show the stored date coming back right.
    - r-303: `firstSource` `tests`, `secondSource` `app`, `leadsTo` `src/services/tokens.js`, `compare`: "The failing test only shows a fresh token answered with 410. The app log shows expiresAt 60 milliseconds after createdAt, and the contract says a token expires 60 minutes after it is created, so check how the token service turns RESET_TTL_MINUTES into expiresAt."
  - Acceptance criteria:
    - Every shipped repo item keys `tests` as `firstSource`, and every level 3 repo item has a `secondSource`. `tests/content.test.js` enforces both, so later batches follow the rule.
    - A level 1 or 2 repo rep plays exactly as today apart from the heading text after the first tap.
    - A level 3 repo rep cannot move past step 1 with only one source opened, whichever source that was.
    - Back from step 2 keeps the opened sources, their order and the typed text; the first source never changes once set.
    - The review of a level 3 rep shows both the first and the second source beside the key; the review of a level 1 or 2 rep has no "Second source" row.
    - Update the repo key description in the header comment of `src/content.js`, the step 1 description in `src/screens/repo-opening.js`, the Repo opening line under Surfaces in `project.md`, and add one line under "Conventions for this repo" in `CLAUDE.md`: in the repo drill the tests are the keyed first source at every level, and an item whose tests show only a symptom also keys a second source.
  - Out of scope: the review's "What's broken" row, which sets the answer beside the file the key leads to and is tracked separately; any layout change; the coding opening.
  - File: `src/data/repo-batch-1.json`, `src/content.js`, `src/screens/repo-opening.js`, `src/screens/review.js`, `tests/content.test.js`, `tests/repo-opening.test.js`, `tests/review.test.js`, `CLAUDE.md`, `project.md`
  - Verify: 1300x900, 390x844 → / ; click "Start repo rep" ; click "Run the tests"
  <!-- id: 5b185978-d719-4def-b287-e4c519bede33 -->

- [x] **[MEDIUM]** Require an answer to move on from a typed step, with a deliberate "I'm stuck" link — Completed: 2026-11-30
  - Type: feature
  - Description: Every typed step can be passed with an empty box: pressing Next three times in the coding opening saves a rep with no answers, spends the item for good, and puts a few-second start into the time-to-start trend. Make moving on require an answer, and make skipping a deliberate choice. On each typed step the Next button is disabled while the field is empty, and a quiet text link under the actions, "I'm stuck on this step", records the step as stuck and moves on. At 390x844 and 1300x900 the first step of a new coding rep must show the primary button in its disabled style and the link beneath it in the accent colour, with nothing else moved.
  - Behavior:
    1. A field counts as empty when it holds no text or only whitespace. While it is empty the primary button is disabled; typing a character enables it, and clearing the field disables it again.
    2. The link reads "I'm stuck on this step". It is a real button styled as a text link, like `.statement-toggle`, centred under the actions row, and it is shown on every typed step whether or not the field has text.
    3. Choosing the link commits the step exactly as Next does (same step event, same move to the next step or to the review on the last step), saves an empty answer for that step, and records the step as stuck.
    4. Stuck is saved on the rep as a list of the answer names that were skipped, for example `stuck: ['example']`, beside `answers`. Committing the same step later with text, after going back, removes it from the list, so the last commit wins as it does for the times.
    5. On the review, a step recorded as stuck shows "Stuck on this step." where the answer would be. "Left blank." stays for old reps that have an empty answer and no stuck record.
    6. The clock keeps running, the rep is saved and still uses up its item, and the mark is still chosen by hand on the review. Nothing is marked automatically.
  - Acceptance criteria:
    - Applies to all three steps of the coding opening and to steps 2 and 3 of the repo opening. Step 1 of the repo opening is answered by opening sources and keeps its own rule, including the second source required on level 3 items.
    - The rule lives in the sessions (`createSession`, `createRepoSession`), not in the click handlers: each exposes whether the current step can be committed and a way to commit it as stuck, so the tests cover it in Node without a DOM.
    - Going Back to a step that was skipped shows an empty field with Next disabled and the link available.
    - Reps saved before this change still open on the review without error.
    - `timeToStart` and the level rule in `src/stats.js` are unchanged: a rep with stuck steps has a time like any other.
    - The link is reachable by keyboard and has the same focus style as the other buttons.
  - Implementation notes:
    - `tests/store.test.js` documents the rep record; add the optional `stuck` list to the record comment in `src/store.js` and make sure `addRep` keeps it.
    - The review's `answerText` in `src/screens/review.js` needs the rep's stuck list to choose between the two messages.
  - Out of scope: any automatic mark for a rep with stuck steps; a confirmation dialog; changes to the home screen or the trend; the "what's broken" key for repo items.
  - File: `src/screens/coding-opening.js`, `src/screens/repo-opening.js`, `src/screens/review.js`, `src/store.js`, `src/style.css`, `tests/coding-opening.test.js`, `tests/repo-opening.test.js`, `tests/review.test.js`, `tests/store.test.js`
  - Verify: 1300x900, 390x844 → / ; click "Start coding rep"
  <!-- id: fc11a180-e120-4097-b36a-d06c71f725eb -->

- [x] **[MEDIUM]** Show the statement on the review screen with the tell-tale words highlighted — Completed: 2026-11-30
  - Type: feature
  - Description: The review sets my start beside the answer key but does not show the text both came from, so the tell-tale words are listed without the sentence they sit in. Add the statement to the review using the same two-pane layout as the opening screens: at 900px and wider the statement is in the left pane in full and the comparisons are in the right pane; below 900px the statement is a folded box at the top with "Show all", as on the coding opening. In a coding review, every tell-tale phrase from the key is highlighted inside the statement. At 1300x900 the render must show the statement on the left with highlighted phrases and the three comparisons on the right with my start above the key in each; at 390x844 it must show the folded statement at the top and the comparisons below it.
  - Behavior:
    1. Reuse the existing pane classes (`pane pane-read`, `pane pane-work`) and the statement builders from the opening screens rather than adding a second layout. The header, time to start, title, comparisons, question and mark buttons all go in the work pane.
    2. In the work pane each comparison stacks my start above the answer key at every width, so both stay readable in the narrower column.
    3. Highlighting: each phrase in `key.tells` is marked wherever it appears in the statement, matched without regard to case, with the statement's own capitalisation kept. Use a real `<mark>` element styled with the accent colour as a tint and the normal text colour, so it reads in the dark theme.
    4. Build the highlighted statement from text nodes and `<mark>` elements. Never assign the statement to `innerHTML`.
    5. Line breaks in the statement are kept in both the full and the folded form; items c-204, c-301 and c-306 carry a grid or a table.
    6. In the folded form on a phone, highlights show in whatever part of the text is visible, and "Show all" reveals the rest with its highlights.
    7. A repo review shows the bug report in the same place, with no highlights, since repo keys have no tells.
  - Acceptance criteria:
    - The split of a statement into plain and highlighted pieces is a pure function, tested in Node: overlapping or repeated phrases never double-mark or drop text, a phrase that is not found changes nothing, and joining the pieces back together gives the original statement exactly.
    - The switch between the two layouts is CSS only, by the existing 900px media query.
    - The statement comes from the item passed to the review, so reps saved before this change open with it.
    - Choosing a mark still writes it with `updateRep` and returns home; the "Second source" row and the "Stuck on this step." message are unchanged.
    - Update the review line under "Key files in this repo" in `CLAUDE.md` if the function names it mentions change.
  - Out of scope: the "what's broken" key for repo items; reopening past reviews; highlighting anything in repo sources; the home screen.
  - File: `src/screens/review.js`, `src/screens/coding-opening.js`, `src/screens/repo-opening.js`, `src/style.css`, `tests/review.test.js`, `CLAUDE.md`
  - Verify: 1300x900, 390x844 → / ; click "Start coding rep" ; click "I'm stuck on this step" ; click "I'm stuck on this step" ; click "I'm stuck on this step"
  <!-- id: 1fcb2a66-5371-4118-8d4e-2b312fe31489 -->

- [x] **[MEDIUM]** Give the repo review a real answer for "what's broken" — Completed: 2026-11-30
  - Type: bug
  - Description: Step 2 of a repo rep asks what is broken in one sentence, but the review sets that answer beside "It leads to <file>", which answers where to look, not what is wrong. Repo answer keys have no statement of the fault at all. Add a one-sentence `broken` to every repo key, show it in the "What's broken" row, and move the file into the "Where to look next" row with the comparison. After a repo rep at level 1, at 1300x900 and 390x844, the review's "What's broken" key must read as a sentence about the fault, and the "Where to look next" key must name the file to open followed by what to compare.
  - Behavior:
    1. Repo keys gain a required `broken`: one sentence saying what happens now against what should happen. `checkItem` in `src/content.js` reports `key.broken is missing` when it is absent or empty.
    2. On the review, the "What's broken" row shows my answer beside `key.broken`.
    3. The "Where to look next" row shows my answer beside two lines: "Open <leadsTo>" and then `key.compare` as written, with no "Compare against the contract:" prefix added by the code.
    4. The "First source" and "Second source" rows, the stuck message and the mark buttons are unchanged.
  - Content changes in `src/data/repo-batch-1.json` (use these sentences as written):
    - r-101 `broken`: "A cart item's quantity is ignored, so the total counts each item once instead of price times quantity."
    - r-102 `broken`: "An email typed with capital letters fails to sign in, although emails should match without regard to case."
    - r-103 `broken`: "A due date lands on a Saturday, although terms count business days only, so Friday plus one day should be Monday."
    - r-201 `broken`: "The owner gets a 403 when cancelling their own booking, although the owner should get a 204."
    - r-202 `broken`: "Sign-up rejects an email with a plus tag as not valid, although plus tags are valid and should return 201."
    - r-203 `broken`: "A new task is created with done set to true, although every new task should start with done false."
    - r-301 `broken`: "A new invoice is saved without its amount, so the email prints NaN, although the amount sent should be stored and shown."
    - r-302 `broken`: "The export prints each booking's date one day early, although a date should come out exactly as it was sent."
    - r-303 `broken`: "A fresh reset link is rejected as expired, although a token should last 60 minutes."
    - The six level 1 and 2 `compare` strings were written to follow the old prefix and start mid-sentence. Put "The contract says " in front of each and change nothing else in them, for example "The contract says total is price × quantity summed over every item, so the sum cartTotal builds must use the quantity: two $12 mugs total 24." The three level 3 `compare` strings are already full sentences and stay as they are.
  - Acceptance criteria:
    - Every shipped repo item has a non-empty `key.broken`, enforced in `tests/content.test.js`.
    - No repo `compare` string starts with a lower-case letter.
    - The review of a repo rep saved before this change still opens.
    - The repo key description in the header comment of `src/content.js` lists `broken`.
  - Out of scope: any layout change; coding items; reopening past reviews.
  - File: `src/data/repo-batch-1.json`, `src/content.js`, `src/screens/review.js`, `tests/content.test.js`, `tests/review.test.js`
  - Verify: 1300x900, 390x844 → / ; click "Start repo rep" ; click "Run the tests" ; click "Next: what's broken" ; click "I'm stuck on this step" ; click "I'm stuck on this step"
  <!-- id: 5bce0f69-9d46-48ff-9397-f33b7c45e445 -->

- [x] **[MEDIUM]** Add a History screen that lists past reps by day and reopens their reviews — Completed: 2026-11-30
  - Type: feature
  - Description: The review opens only at the end of a rep and choosing a mark returns home, so a past review can never be reopened, and a rep left unmarked (by closing the tab on its review) stays unmarked for good and never counts toward levelling up. Add a History screen, reached from a "History" link on home, that lists every saved rep grouped under day headings, newest first, and opens a rep's review when its row is chosen. At 390x844 and 1300x900, after one finished rep, History must show a "today · 1 rep" heading with one row carrying the item title on the left and "mark it" on the right in the accent colour, with the row outlined in the accent colour.
  - Behavior:
    1. Home gets a text link reading "History" under the two start buttons, styled like the other text links. It is shown even when there are no reps.
    2. History groups reps by the local calendar day of `createdAt`, newest day first and newest rep first within a day. The heading for the current day reads "today", the day before reads "yesterday", and older days show the date, each followed by the count, for example "today · 2 reps" or "yesterday · 1 rep".
    3. Each row is a button showing the item title, a small "coding" or "repo" label, and on the right the time to start as m:ss followed by the mark, for example "0:42 · matched". A rep with no mark shows "mark it" instead and has an accent outline.
    4. Choosing a row opens that rep's review with the item looked up by the rep's `itemId`. If the item is no longer in the content, the row shows the title "Item no longer available", is not a button, and still shows its time and mark.
    5. A review opened from History has a "Back to history" link, and choosing a mark returns to History rather than home. A review opened at the end of a rep behaves as today and returns home.
    6. In a review opened from History, a rep that already has a mark shows that mark's button as selected, and choosing another one changes the mark.
    7. With no reps, History shows one line: "No reps yet. Finished reps appear here." and a link back to home.
    8. History has a "Home" link at the top.
  - Acceptance criteria:
    - The grouping is a pure function in `src/stats.js` that takes the reps and today's date and returns the days with their reps, reusing the existing day logic there so History and the streak can never disagree about which day a rep belongs to. It is tested in Node, including a rep made just before midnight and one just after.
    - History reads reps only through `createStore`, and nothing new is stored: no counters, no cached groups.
    - Nothing can be deleted or edited from History other than a rep's mark.
    - Changing a mark from History is reflected on home's level and trend the next time home is shown.
    - History uses the single centred column at every width, like home.
    - Add `src/screens/history.js` to "Key files in this repo" in `CLAUDE.md`, and update the review line there to mention that it can return to History.
  - Out of scope: filters, search or sorting options; deleting reps; charts on History; a desktop layout for home or History; the full run.
  - File: `src/screens/history.js`, `src/screens/home.js`, `src/screens/review.js`, `src/main.js`, `src/stats.js`, `src/style.css`, `tests/history.test.js`, `tests/stats.test.js`, `tests/review.test.js`, `tests/home.test.js`, `CLAUDE.md`
  - Verify: 1300x900, 390x844 → / ; click "Start coding rep" ; click "I'm stuck on this step" ; click "I'm stuck on this step" ; click "I'm stuck on this step" ; click "Missed" ; click "History"
  <!-- id: c53a540c-3dd7-4a3b-95d6-e24803b9bc52 -->

- [x] **[MEDIUM]** Give home and History a wider desktop column, label the latest time, and line up the two panes — Completed: 2026-11-30
  - Type: feature
  - Description: On a wide window home and History still sit in the 430px phone column, the time-to-start number on home does not say it is the latest rep, and on the two-pane screens the statement box starts slightly higher than the header line beside it. From 900px wide, give home and History one centred column about 720px wide; on home, show three stats in a row and put the two start buttons side by side. At 1300x900 home must show streak, level and latest start in one row, the trend below them across the column, and the two start buttons side by side; History must use the same column; and on the coding opening the top edge of the statement box must sit level with the "coding · level 1" line. At 390x844 home must look as it does today apart from the trend label, which must begin with "latest".
  - Behavior:
    1. At 900px and wider, `.home` and `.history` are a single centred column about 720px wide. They do not use the two-pane grid and do not stretch to the full 1100px.
    2. Home on desktop shows three stats in one row: streak, level, and a third labelled "latest start" holding the latest rep's time to start at the current level, or "--:--" when there is none. The trend block below keeps its "time to start · level N" label but no longer repeats the number. The "Start coding rep" and "Start repo rep" buttons sit side by side at equal width, coding on the left, with any supply notices above them and the History link centred below.
    3. Home on a phone keeps its current arrangement: two stats, then the trend with the number in its heading. Only the heading text changes, to "latest time to start · level N".
    4. History on desktop keeps its day headings and rows exactly as they are, in the wider column.
    5. On every screen that uses the two-pane layout (coding opening, repo opening, review), at 900px and wider the top edge of the statement or bug report box lines up with the top edge of the first line of the work pane.
  - Acceptance criteria:
    - Every difference between phone and desktop is CSS, by the existing 900px media query. The third stat and the trend heading's number use the existing `.wide-only` and `.narrow-only` classes rather than different markup per width, and no JavaScript reads the window width.
    - `homeState` and the values it returns do not change; the latest time comes from the same field the trend heading uses now.
    - At 899px wide home and History are still the phone column.
    - The two-pane alignment fix does not move anything at phone width.
    - Update the "Phone width first" line under "Conventions for this repo" in `CLAUDE.md`: home and History use one wider centred column on desktop, and only the reading screens use two panes.
  - Out of scope: adding recent reps to home; any new chart; changes to History's rows; the full run.
  - File: `src/style.css`, `src/screens/home.js`, `tests/home.test.js`, `CLAUDE.md`
  - Verify: 1300x900, 390x844 → /, / ; click "History", / ; click "Start coding rep"
  <!-- id: a1e5fb38-4ff1-4288-a012-9070f0f45899 -->

- [x] **[MEDIUM]** Centre home vertically in the window when its content is shorter than the window — Completed: 2026-11-30
  - Type: bug
  - Description: On desktop the home screen starts 32px from the top and leaves the rest of the window empty: in a 1331x1247 window about 880px of blank space sits under the History link, so the content looks stuck to the top. It is already centred side to side. Centre home vertically when its content is shorter than the window, and do the same for History, which shares the layout. At 1300x900 home must sit with roughly equal space above its first line and below the History link; at 390x844 it must look exactly as it does today.
  - Behavior:
    1. At 900px and wider, when home's content is shorter than the window, the space above the "debug dojo" line and the space below the History link are equal, to within a few pixels.
    2. When the content is taller than the window it starts at the top with the normal page padding and the page scrolls, as now. Content must never be pushed above the top edge or cut off.
    3. History follows the same rule: its empty state and short lists are centred; a list taller than the window starts at the top and scrolls.
    4. The coding opening, the repo opening and the review stay top-aligned at every width. Their height changes from step to step, and centring them would make the content jump during a rep.
    5. Nothing changes below 900px.
  - Implementation notes:
    - The 900px media query in `src/style.css` sets `min-height: 0` on `.home` and `.history`, which is what collapses them to their content and leaves the gap below. Centring needs the screen to fill the window's height again (the base `.screen` rule uses `calc(100vh - 48px)`; the desktop `#app` padding is 32px top and bottom, so use the matching value) with its content centred on the vertical axis.
    - Use a method that falls back to top alignment when the content overflows, such as auto margins on the first and last child or `justify-content: safe center`, so a long History never loses its top rows.
    - This is a CSS-only change. No JavaScript reads the window height.
  - Acceptance criteria:
    - At 1300x900 and 1600x900 the gap above home's first line and the gap below its last line differ by no more than 8px.
    - At 1000x500, where home is taller than the window, the first line is fully visible at the top and the page scrolls to the History link.
    - Home's horizontal centring and 720px column are unchanged.
    - The opening screens and the review render exactly as before at 1300x900.
  - Out of scope: any change to what home shows; the phone layout; vertical centring of the opening screens or the review.
  - File: `src/style.css`
  - Verify: 1300x900, 1600x900, 1000x500, 390x844 → /, / ; click "History"
  <!-- id: 63562fc4-66e4-4f0c-8945-3fbadb93bf09 -->

- [x] **[MEDIUM]** Add a "clear" link on today's heading in History, and a "Clear everything" link at the bottom — Completed: 2026-11-30
  - Type: feature
  - Description: The only way to remove test reps is to clear the site's stored data in the browser. Add a "clear" link beside today's day heading in History that deletes today's reps after an inline confirmation, and a quieter "Clear everything" link at the bottom of History that deletes all reps after its own confirmation. Deleted reps free their items, so those items are served again, and the streak, level and trend follow at once because they are always derived from the reps that remain. At 390x844 and 1300x900, with one rep made today, History must show "today · 1 rep" with a "clear" link at the right end of that heading in the fail colour, and a "Clear everything" link below the last day.
  - Behavior:
    1. The "clear" link appears only on the heading for the current day, at the right end of the heading row. Other days have no link.
    2. Choosing it replaces nothing and opens an inline confirmation directly under the heading, above that day's rows: "Delete today's N reps? Their items become unseen again." with "Cancel" and "Delete" buttons. The count and the singular or plural form match the day ("Delete today's 1 rep? Its item becomes unseen again.").
    3. Cancel closes the confirmation and changes nothing. Pressing Escape while it is open does the same. Delete removes every rep whose local calendar day is today, then redraws History.
    4. "Clear everything" sits below the last day, set apart by a rule. Its confirmation reads "Delete all N reps? Every item becomes unseen again and the streak resets." with "Cancel" and "Delete everything".
    5. Only one confirmation is open at a time: opening one closes the other.
    6. When the last rep is deleted, History shows its empty state, and neither link is shown while there are no reps.
    7. Both links and the confirming Delete buttons use the fail colour (`--fail`) for their text. They are real buttons, reachable by keyboard, with the same focus style as the other buttons.
  - Acceptance criteria:
    - `createStore` in `src/store.js` gains the means to delete reps (for example `removeReps(ids)` returning how many were removed, and `clearReps()`), and History deletes only through it. Nothing else is stored or cached.
    - Which reps count as today's is decided by the same day logic in `src/stats.js` that `repsByDay` and the streak use, so the link deletes exactly the rows shown under "today".
    - A rep made yesterday at 23:59 is not deleted by clearing today, and one made today at 00:01 is. Tested in Node.
    - After clearing, home shows the streak, level, latest start and supply notices recalculated from what remains.
    - Deleting cannot be triggered by a single tap: every delete goes through its confirmation.
    - Update the History and store lines under "Key files in this repo" in `CLAUDE.md` to mention deleting.
  - Out of scope: clearing a day other than today; deleting a single rep; undo; exporting reps before deleting.
  - File: `src/screens/history.js`, `src/store.js`, `src/stats.js`, `src/style.css`, `tests/history.test.js`, `tests/store.test.js`, `tests/stats.test.js`, `CLAUDE.md`
  - Verify: 1300x900, 390x844 → / ; click "Start coding rep" ; click "I'm stuck on this step" ; click "I'm stuck on this step" ; click "I'm stuck on this step" ; click "Missed" ; click "History" ; click "clear"
  <!-- id: 95ab1778-6646-4ca9-a9cf-9fc1d48875ee -->
