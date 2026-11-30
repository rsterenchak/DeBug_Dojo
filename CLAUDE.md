# CLAUDE.md

This file is the agent's primary architectural reference for this repository. It is read at the start of every Claude run, both by the in-app Claude assistant (Sonnet) when reasoning about this repo and by Claude Code (Opus) when implementing changes. Keep it current; if it drifts from the actual codebase, the agent's behavior drifts with it.

---

## What this project is

**Project name:** DeBug_Dojo

**Description:** Opening-move practice for timed coding assessments: short reps that train the first minutes of a coding question and of a fix-the-bug repo task. `project.md` is the brief.

**Stack:** Vanilla HTML, CSS and JavaScript as ES modules (`"type": "module"`). No framework, no bundler, no npm dependencies.

**Source directory:** `src/`

**Tests directory:** `tests/`

**Test command:** `npm run test:run`

**Build command:** None. There is no build step; the browser loads `index.html` and `src/` as they are.

**Deploys to:** Cloudflare, at `https://debug-dojo.rsterenchak.workers.dev`, by `.github/workflows/deploy-cloudflare.yml` on every push to `main`. GitHub Pages also serves `main` and is where the source manifest is published.

---



## System overview — how the Claude routine works

This repo is wired into a broader automation pipeline. Understanding the pipeline matters because it shapes what kinds of changes Claude can make and how.

**The pipeline at a high level:**
1. A user (typically Robert) opens the Claude assistant in his PWA and authors a TODO entry through chat with Sonnet, or pastes one into `TODO.md` directly via GitHub.
2. The entry injects into this repo's `TODO.md` via the Cloudflare worker `todo-injector-worker`.
3. `claude-run.yml` dispatches automatically on inject, picking up the new entry.
4. Claude Code (Opus, via Max plan) runs in CI, reads the entry, implements the change, runs tests, opens a PR.
5. If tests pass, the PR auto-merges. `deploy-cloudflare.yml` then publishes the site files to Cloudflare; nothing is built.
6. The PWA's Runs tab tracks the PR's status via localStorage-backed polling.

**Two distinct Claude roles in this pipeline:**
- **Conversational planner (Sonnet, API-billed):** Helps authoring entries in the chat UI. Drafts entries, asks clarifying questions, enumerates cross-cutting concerns for structural UI changes.
- **Agentic builder (Opus, Max-plan):** Runs in CI to implement entries. Reads the codebase autonomously, makes changes, runs tests, opens PRs. Operates inside the `claude-run.yml` workflow.

---

## Repos and the inject registry

The set of repos this routine can act on lives in the Supabase `inject_targets` table, not in the Worker's code. Each row carries `repo`, `file_path` (`TODO.md`), `src_prefix`, `shape`, and `enabled`; the Worker's `resolveTarget` reads the table live, so adding a repo needs no Worker redeploy.

**Recipe for adding a new repo:**
1. Add an `inject_targets` row — in the PWA via **Inject settings → + Add target**. Choose `src_prefix` by where source lives: `src/` for root-level, `subdir/src/` for nested, `""` for files at the repo root. (Onboarding through CI inserts this row for you.)
2. Ensure the GitHub PAT used by the worker has `Contents:write` and `Actions:read+write` scope on the new repo.
3. Add `scripts/gen-src-manifest.js` (or `.cjs` for ESM repos) to the new repo, plus the workflow step that runs it.

**Note on `.cjs` vs `.js`:** Use `.cjs` when the repo's `package.json` has `"type": "module"`. Otherwise use `.js`.

---

## Three context modes for the chat surface

The in-app Claude assistant's chat (Sonnet) gets context through three distinct mechanisms. Each has its own cost profile and trigger:

1. **ACTIVE REPO reframe (cheap):** When the user switches workspaces, the system prompt gets an "ACTIVE REPO" override that retargets Sonnet's framing toward the active repo. Typical input cost: ~1.7k tokens. Triggered by the `body.repo` field on every chat turn.

2. **Attached files (variable cost):** Files the user explicitly loads via the picker, or accepts via the one-tap suggestion chip. Loaded via the `body.attach_files` (manual, 40KB/file cap) or `body.suggested_attach_files` (suggestion-accepted, 20KB/file cap) field. Typical input cost: ~5-25k tokens depending on file count and size.

3. **Iterate seed (heavy):** Sent on turn 1 of an iterate conversation via `body.entry_id`. Loads diff + sliced post-merge code from the PR that shipped the originating entry. Typical input cost: ~12-20k tokens.

---

## Key files in this repo

- `index.html` — the only page. Loads `src/style.css` and `src/main.js` with relative paths.
- `src/main.js` — entry point and screen router. `show(screen, params)` mounts one screen into `#app`, passing it the store, the items and `show`.
- `src/screens/home.js` — the home screen and the router's default. `homeState` works out the streak, level, time-to-start strip and supply notices from the items and reps; `mountHome` draws them with the start buttons.
- `src/screens/coding-opening.js` — the coding opening screen. `createSession` holds the step rules and builds the saved rep; `mountCodingOpening` draws it.
- `src/screens/repo-opening.js` — the repo opening screen. `createRepoSession` records the first source opened (the scored answer), the order of the rest and the step commits, and builds the saved rep; `mountRepoOpening` draws it.
- `src/screens/review.js` — the review screen. `compareRows` sets my start beside the answer key for a coding or repo rep; `mountReview` shows it with the time-to-start and writes the self-mark with `updateRep`, then returns home, or to History when it was opened from there.
- `src/screens/history.js` — the History screen, reached from home. `historyState` lists every rep under its day (grouped by `repsByDay` in `src/stats.js`) with its time-to-start and mark; `mountHistory` draws it, and a row reopens that rep's review. A "clear" link on today's heading deletes today's reps, and "Clear everything" at the bottom deletes every rep, each after an inline confirmation.
- `src/store.js` — rep records in local storage, one record per rep with an id and a creation time. ALL reads, writes and deletes of rep data go through `createStore` (`removeReps` and `clearReps` delete); nothing derived is stored.
- `src/stats.js` — pure functions that derive the streak, time-to-start, trend and current level from the rep records. Holds the level-up rule.
- `src/content.js` — loads practice items from `src/data/` through `src/data/index.json`, and validates each item with `checkItem`.
- `src/queue.js` — pure functions that pick the next unseen item for a kind and level, and count what is left.
- `src/data/index.json` — the list of batch files. `src/data/coding-batch-1.json` is the first batch of coding items; `src/data/repo-batch-1.json` is the first batch of repo items.
- `src/style.css` — all styling. The palette is a set of CSS variables at the top.
- `tests/` — one test file per module, plus `tests/site.test.js`, which checks that every file `index.html` references exists and is referenced by a relative path.
- `project.md` — the brief: goals, screens, look, constraints, out of scope.
- `docs/mockups/` — mockups for screens that are not built yet. A mockup is removed once its screen ships, so the folder is empty when nothing is waiting to be built.

---

## Conventions for this repo

These come from `project.md`. Where the two disagree, `project.md` wins.

- **No build step, no framework, no npm dependencies.** Do not add a bundler, a package, or a `build` script. Tests run on Node's built-in runner (`node --test`).
- **Relative paths only.** The same files are served from a GitHub Pages sub-path and from the root of the Cloudflare origin, so a path starting with `/` breaks one of them.
- **No backend and no sign-in.** All progress stays in the browser's local storage, per device. Do not add sync, accounts, or network calls for user data.
- **Rep records are the only stored state.** The streak, time-to-start and level are always recalculated in `src/stats.js`. Never store them as counters.
- **Content is data.** Practice items live in JSON batch files under `src/data/`. Adding a batch means adding its file and its name in `src/data/index.json`, never a code change. Every item is original and carries its level and an answer key.
- **Levels describe how hard an item is to decode, not how hard the algorithm is.** The table in `project.md` defines the three levels.
- **In the repo drill the tests are the keyed first source at every level.** An item whose tests show only a symptom also keys a second source (`key.secondSource`).
- **Phone width first.** The opening screens are designed at 390px wide. From 900px wide only the reading screens (the openings and the review) use two panes, reading on the left and work on the right, instead of a centred phone column; home and History use one wider centred column. The switch is a CSS media query only. Full runs are desktop only.
- **One theme, one accent.** Use the CSS variables in `src/style.css`. Do not add a light and dark switch or new accent colours.
- **Where a screen has a mockup in `docs/mockups/`, build it as drawn.** Do not invent a design for a screen that has none; keep to the palette and the existing screens.
- **Out of scope stays out.** `project.md` lists what this app deliberately is not: a built-in code editor or judge, a browsable problem bank, points or leaderboards, other users, time limits on reps. Do not add them.
- **Publishing.** The Cloudflare deploy publishes every file in the repo except those listed in `.siteignore`. A new top-level file or folder that is not part of the site needs a line there.

---

## Hard rollback

If a shipped change is bad in a way fix-forward via iterate cannot quickly cure: open the offending PR in GitHub mobile or web, tap **Revert**, merge the revert PR. `deploy-cloudflare.yml` runs automatically and rollback ships in ~2 minutes.

**There is no in-app revert button by design.** ~95% of issues fix-forward cleanly through iterate, and an unused safety button decays. For the ~5% case, the manual revert path above is the answer.

**Warning when reverting via GitHub mobile:** revert ONLY the original feature PR, never a revert PR. Revert PRs share titles with their originals (`Revert "[Claude] feature: X"`), and reverting a revert *re-applies* the original change — easy to do by mistake at a glance.

---

## Worker location and routes

`todo-injector-worker` is a separate repo (not part of this one). It's deployed via `npm run deploy` (Wrangler).

**Routes the worker exposes:**
- `inject` — write an entry to `TODO.md`
- `dispatch` — start the `claude-run.yml` workflow
- `status` — poll a workflow run by `correlation_id`
- `read` — read `TODO.md`
- `chat` — Sonnet proxy; accepts `messages`, `entry_id`, `attach_files`, `suggested_attach_files`, `repo`, `telemetry`
- `resolve` — find a merged PR by its `<!-- id: ... -->` marker

**Important:** SYSTEM_PROMPT and ITERATE_PREAMBLE live in the worker, NOT in this repo. Changes to chat behavior require editing and redeploying the worker, not the repo.

---

## Instrumentation & operating lessons

The build relies on a few verification habits worth knowing:

1. **`npx wrangler tail`** shows per-turn chat usage as `chat usage { iterate_seed: true|false, input_tokens, output_tokens, suggested_count }`. Healthy iterate-seed turn is ~12-20k tokens; follow-ups ~1-2k.
2. **DevTools console** for service worker state:
   ```js
   navigator.serviceWorker.getRegistration().then(r => console.log({
     waiting: !!r.waiting,
     installing: !!r.installing,
     active: r.active?.scriptURL
   }))
   ```
3. **View-source on live HTML** to verify content-hashed bundle filenames (proves SW revisions on each deploy, prevents the "byte-identical SW" stale-cache trap).
4. **Probe-injection into `todoapp_claudeRuns`** localStorage for testing reconcile logic.

**Operating principle: "Green Shipped status + a changelog entry is NOT proof a fix worked — only behavior on real data is. Always instrument, never trust the surface."**

Specifically: retroactive promotion and run dedup both have regression tests because the "no-op pattern" (agent ships an entry without doing the real work, but tests pass because they're too loose) shipped once. We don't trust ourselves to catch it by code review alone.

---

## Cross-cutting verification discipline for structural UI changes

When describing a UI move/relocate/restructure in chat, the system prompt instructs the chat agent (Sonnet) to lead with **proactive enumeration** of cross-cutting concerns BEFORE drafting an entry. The categories Sonnet enumerates:

1. Direct behaviors on the element (listeners, state reads, ARIA wiring)
2. Paired UI (popovers, dropdowns, menus that appear *near* the element — they have a spatial contract)
3. Mount-path-registered behaviors (listeners set up during the element's old parent's build function — they silently don't fire after a move)
4. DOM-traversal dependencies (queries from the element's old parent or siblings)
5. Architectural role conflations (elements that are both display and control)

**User's role in the flow:** Verify the enumeration is complete, add anything Sonnet missed from local knowledge, confirm. Outcome: defensive entries with explicit, verifiable acceptance criteria.

**Failure modes this defends against:** structural moves of UI elements that silently break load-bearing flows (e.g. the workspace pill move that broke injection by detaching state wiring; the file picker button move that orphaned its panel at the old location; the file picker panel move that lost its outside-click listener). After the prompt addition, subsequent structural moves shipped clean because their entries named these concerns as explicit acceptance criteria.

---

## Entry format

Entries in `TODO.md` follow a strict format because an automated parser reads them:
```
- [ ] **[PRIORITY]** Imperative verb + specific change
  - Type: bug | feature
  - Description: 2-4 concrete sentences — what's wrong or what to build, expected behavior, likely code locations.
  - File: `src/main.js`, `src/style.css`
  - Completed: YYYY-MM-DD (PR #<number>)
```

**Priority levels:**
- `**[HIGH]**` — broken functionality, blocking
- `**[MEDIUM]**` — noticeable UX issue or moderate feature (the common case)
- `**[LOW]**` — cosmetic / nice-to-have

**Critical format rules:**
- Priority MUST be inside literal square brackets within bold markers: `**[HIGH]**`, NOT `**HIGH**`. A non-bracketed priority is a parse failure — the parser silently downgrades to MEDIUM.
- File paths MUST be full repo-relative paths, never bare filenames.
- Title is always imperative and specific (e.g. "Fix font size growing after deletion"), never a noun phrase.

---

## Placeholder text

**This repo is an exception to the lorem ipsum rule below.** Reading real text is what the app trains, so its text is the product:

- Practice items in `src/data/` are always real and complete: statements, bug reports, API contracts, test output, and every field of an answer key. Never lorem ipsum, at any length.
- On-screen copy is always real, at any length: prompts, hints, review text, empty states and notices.
- A wrong answer key trains a wrong start. When a change adds or edits an item, check its worked example by working it through, and keep every tell a phrase that appears in the statement.

The rest of this section still applies, including the rule on comments and the rule against AI references in shipped artifacts.

- This rule applies to user-facing display prose only. Code comments are NOT
  placeholder text — they are always real, meaningful, and written per
  `commenting-style.md`, regardless of length. Never lorem-ipsum a comment.
- Any generated display prose longer than one sentence (page copy, section
  descriptions, marketing text, sample paragraphs, about/intro blocks) must be
  lorem ipsum, not real content.
- Rationale: real copy is authored manually and swapped in at will later.
  Agent-written prose creates review burden and risks shipping unvetted wording.
  Do not "improve" lorem ipsum blocks into real text — that is a regression,
  not a fix.
- Exception: single-sentence display strings stay real and meaningful — labels,
  buttons, headings, nav items, alt text, error messages, form hints, table
  headers.
- Exception: `codetour.json` and `codebook.json` are authored explanations of
  this codebase — tour step `why` text, recap cards and chapter paragraphs are
  real prose that describes the real code, never lorem ipsum. They are read in
  the Structure and Understanding tabs, and a placeholder there is a bug. Every
  backticked name in them must resolve: `scripts/gen-src-manifest.js` validates
  them on each run and flags a chapter stale when one stops resolving, so when a
  change renames or moves code they anchor to, update them in the same PR.
- On coursework repos: lorem ipsum is a build-time convention only. Real content
  must be swapped in before submission — evaluators grade the copy. Treat the
  swap as a mandatory pre-submission step.
- No AI/LLM references in shipped artifacts: comments, display text, HTML
  meta/tags, file headers, and docs must never mention Claude, AI, LLMs,
  "generated," or assistant tooling. The code reads as human-authored, full
  stop. (TODO.md and workflow files under `.github/` are pipeline plumbing,
  not shipped artifacts — this rule does not apply to them.)

---

## Operating principles worth banking

**Don't pre-add prompt clauses for hypothetical failures.** Add them when a specific pattern bites and add only what would catch that specific pattern. Pre-adding clauses produces prompt bloat that degrades response quality.

**Adjacent UI changes always look guilty when behavior shifts.** Verify the actual cause before assuming a recent move broke something — workflow gaps and timing coincidences look identical to regressions from the outside.

**Symmetric round-trips matter.** UTF-8 safety on one half of a read/write round trip is worse than no UTF-8 handling — lopsided correctness compounds invisibly. (See: the encoding bug that bloated TODO.md exponentially because read-side `atob` was Latin-1 while write-side `TextEncoder` was UTF-8.)

**Self-report of own context is unreliable.** Trust observable instruments (`wrangler tail` token counts, actual diff content, real behavior on real data) over claims about what context was used.

**Each prompt clause is earned by observed failures, not hypothesized ones.** When a clause is added, it includes a concrete past failure as a motivating example. This prevents the prompt from drifting into checklist soup.
