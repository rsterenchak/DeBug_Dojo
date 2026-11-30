# DeBug Dojo

## Overview

Timed coding assessments of the kind used in hiring have two sections with no going back: one coding question (about 40 minutes) and one task to fix a bug in an existing repository (about 60 minutes). In both, the time is lost at the start. In the coding section the statement is dense, and turning it into a plain ask takes so long that the pattern is spotted too late to finish. In the repo section the difficulty is choosing where to look first: tracing with `console.log` gets some way, then stalls on why a request fails.

Existing practice sites don't train this. They assume the question is already understood and judge finished code. DeBug Dojo trains the opening move on its own, in reps of a few minutes: commit to a start, then compare it with an efficient one. Full timed runs exist as an occasional check that the reps transfer, not as the daily habit.

It is a single-user tool, built for Robert. All content is original. It follows the format of these assessments (two sections, a bug report with an API contract, a count-up clock) and uses none of their questions or branding.

## Goals

- A coding rep takes a few minutes on a phone or a desktop: read a statement, then commit, in this order, to the ask in one sentence, a hand-worked example, and a pattern guess, and see an efficient start beside mine.
- A repo rep records where I chose to look first for a bug report, and afterwards shows how an efficient start would have gone.
- After every rep I can see how long I took to commit to a start, and over weeks I can see whether that time is falling at my current level.
- The items I'm given sit at my level. There are three levels, defined by how hard an item is to decode, and my results move me up.
- I can see a streak of the days I practised on this device.
- There are enough unseen openings at each level to practise daily for the first few weeks, and I'm told when the supply is running low instead of being served repeats silently.
- A full timed run of a repo task happens in a real editor with a terminal and tests, on the real section clock, so I can check that the reps transfer.

## Surfaces

- **Home.** The streak, the time-to-start trend, the current level, and a way to start a coding rep or a repo rep. No mockup.
- **Coding opening.** As in `docs/mockups/coding-opening.html`. Stepped, one field per step in a fixed order (the ask in one sentence, a worked example, a pattern guess), with the statement folded at the top and a count-up timer always visible. Going back a step is allowed and the clock keeps running. There is no time limit.
- **Repo opening.** As in `docs/mockups/repo-opening.html`. The bug report is shown from the start, folded at the top. Four sources start closed: run the tests, API contract, file tree, run the app. The first one opened is recorded and is the scored answer; running the tests is the keyed first source at every level. When an item's tests show only a symptom, its key also names the second source to open, and step 1 is left only once a second source has been opened. After the first tap the question reads "What do you open next?"; the rest can be opened afterwards and their order is recorded for the review. Step 2 asks what is broken in one sentence; step 3 asks which file to open next and what to compare it against.
- **Review.** My start beside the item's answer key, the time I took, and a self-mark of matched, partly, or missed. No mockup.
- **Full run.** Desktop only. Starts a timed run of a repo task by opening the practice repository in a Codespace and keeping the 60-minute section clock. Whether coding questions also get full runs is undecided. No mockup.
- **History.** Past reps and how time-to-start has moved. No mockup.

## Look and feel

Dark and dense, close to the conditions of the real thing without copying it. Slate background `#14202B`, raised surfaces `#1B2A37`, hairlines `#2A3B4A`, text `#E6EDF2`, secondary text `#8DA2B3`. One accent, mint `#5DCAA5`, with `#04342C` text on it. Monospace for labels, the timer and stats; sans-serif for statements and prompts. One primary action per screen. A single theme in the first version.

The app has its own identity. It borrows nothing from Void and nothing from the look of any assessment platform or employer.

## Constraints

- No build step. Vanilla ES modules loaded directly by the browser: no bundler, no framework, no runtime npm dependencies.
- Hosted on Cloudflare as static files, deployed from the GitHub repository's `main` branch by a workflow. The app must not depend on `*.github.io` being reachable.
- No backend and no sign-in in the first version. All progress is kept in the browser's local storage, per device.
- Each rep is stored as its own record with an id and a timestamp. The streak and the time-to-start figures are calculated from those records and never stored as counters, so that syncing later is a merge of two lists.
- Content lives in JSON data files in the repository, separate from code. Adding a batch of items must not require a code change.
- Every item is original and carries its level and an answer key. A coding key holds the ask in one sentence, a worked example with its result, the pattern, and the tell-tale words. A repo key holds the efficient first source, the file it leads to, and what to compare against the contract.
- Levels describe decoding difficulty, not algorithm difficulty:

  | Level | Coding | Repo |
  |---|---|---|
  | 1 | Plain statement, pattern obvious | The failing test names the broken function |
  | 2 | Story wrapper, one term of art, pattern visible after an example | Cause is one step away: validation, middleware, model |
  | 3 | Ask defined indirectly through a process or table, pattern disguised | Error shows up far from its cause, tests show only a symptom |

- Marking is self-reported against the key. A rule on recent results at the current level (for example, four of the last five matched) moves the level up.
- The coding opening works at phone width from the first version. The repo opening is designed at phone width and may follow after the coding opening.
- Repo practice uses Node (Express) only.

## Out of scope

- **A built-in code editor or judge.** A Codespace and plain test runs cover it. Rebuilding them is the expensive part of an assessment simulator and trains nothing.
- **A browsable problem bank.** An opening is spent once it has been seen, so the app serves a queue. Volume practice on finished solutions is what LeetCode is for.
- **Points, badges, leaderboards.** A personal streak and time-to-start are the only scores. Anything more rewards showing up over getting faster.
- **Sync across devices and automatic checking of answers.** Both are wanted later and both need a backend and a sign-in. The first version is per-device and self-marked, so do not propose them yet.
- **Stacks other than Node for the repo section.** Django, Spring Boot and C++ come later or never; one stack done well comes first.
- **Other users.** No accounts, sharing, or onboarding. It is one person's training tool.
- **Full runs on a phone.** They need a real editor and terminal.
- **A time limit on reps.** The clock measures; it does not cut a rep off.
- **A light and dark switch.** One theme until the app is in daily use.
- **Real assessment content or branding.** No copied questions and no imitation of an assessment platform's interface. Original items are also better practice, since a memorised item teaches nothing the second time.
