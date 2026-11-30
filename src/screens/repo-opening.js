// The repo opening: a bug report, then three steps in a fixed order. Step 1
// offers four closed sources and records the first one opened, with its time,
// as the scored answer; the tests are the keyed first source at every level.
// When an item's tests show only a symptom its key also names a second
// source, and step 1 is left only once a second source has been opened.
// Step 2 asks what is broken and step 3 where to look next. Layout follows
// docs/mockups/repo-opening.html.
//
// The rules of a rep (the first and second sources, the order of the rest,
// each commit timed, the saved record) live in createRepoSession, which never
// touches the DOM, so tests run it in Node. mountRepoOpening only draws the
// current state and forwards clicks.

import { REPO_SOURCES } from '../content.js';
import { SOURCE_LABELS } from './review.js';
import { STUCK_LABEL, formatClock, foldText, hasAnswer } from './coding-opening.js';

// The steps in the order they are taken. Step 1 is answered by opening a
// source rather than typing; the other two save their text under `answer`.
export const REPO_STEPS = [
  {
    answer: null,
    title: 'What do you open first?',
    hint: '',
    label: '',
    next: "Next: what's broken",
  },
  {
    answer: 'broken',
    title: "Say what's broken in one sentence",
    hint: 'What happens now, against what should happen.',
    label: 'What is broken in one sentence',
    next: 'Next: where to look',
  },
  {
    answer: 'next',
    title: 'Which file next, and what do you compare?',
    hint: "Name the file and the thing you'd check it against.",
    label: 'The file to open next and what to compare',
    next: 'Check my start',
  },
];

// Step 1's question once the first source is open.
export const NEXT_SOURCE_TITLE = 'What do you open next?';

const CLOCK_TICK_MS = 250;

// One repo rep in progress. `now` can be replaced so tests get predictable
// times. The bug report counts as shown the moment the session is created.
//
// Steps 2 and 3 are committed only with an answer, or deliberately as stuck,
// as in the coding opening: stuck saves an empty answer and lists the step's
// answer name in the rep's `stuck`, until a later commit with text.
export function createRepoSession({ item, level, now = () => Date.now() }) {
  const shownAt = now();
  const events = [{ type: 'shown', at: shownAt }];
  const answers = Object.fromEntries(
    REPO_STEPS.filter((step) => step.answer).map((step) => [step.answer, '']),
  );
  const stuck = new Set();
  const opened = [];
  // An item whose key names a second source needs two sources opened before
  // step 1 commits; any other item needs one.
  const sourcesNeeded = item.key?.secondSource ? 2 : 1;
  let index = 0;

  function sourceEvent(source) {
    return events.find((event) => event.type === 'source' && event.source === source) ?? null;
  }

  // Step 1 is committed once a source has been opened, or two when the
  // item's key names a second source; a typed step once it has an answer.
  function canAdvance() {
    if (index === 0) return opened.length >= sourcesNeeded;
    return hasAnswer(answers[REPO_STEPS[index].answer]);
  }

  // Record the commit of the step on screen and move on, or, on the last
  // step, return the fields for store.addRep with the report's shown time as
  // the rep's creation time.
  function commit(asStuck) {
    const name = REPO_STEPS[index].answer;
    if (name && asStuck) {
      answers[name] = '';
      stuck.add(name);
    } else if (name) {
      stuck.delete(name);
    }

    const at = now();
    events.push({ type: 'step', step: index + 1, at });
    if (index < REPO_STEPS.length - 1) {
      index += 1;
      return null;
    }
    events.push({ type: 'review', at });
    return {
      createdAt: shownAt,
      kind: 'repo',
      level,
      itemId: item.id,
      events: events.map((event) => ({ ...event })),
      answers: { ...answers },
      stuck: REPO_STEPS.map((step) => step.answer).filter((answer) => stuck.has(answer)),
      mark: null,
    };
  }

  return {
    shownAt,

    // Position of the step on screen, 0-based.
    get index() {
      return index;
    },

    get step() {
      return REPO_STEPS[index];
    },

    get isLast() {
      return index === REPO_STEPS.length - 1;
    },

    // The first source opened, or null before any. It never changes once set.
    get firstSource() {
      return opened[0] ?? null;
    },

    // Milliseconds from the report being shown to the first source opened.
    get firstElapsed() {
      return opened.length === 0 ? null : sourceEvent(opened[0]).at - shownAt;
    },

    // The second source opened, or null before there is one.
    get secondSource() {
      return opened[1] ?? null;
    },

    // Every source opened so far, in the order each was first opened.
    get opened() {
      return [...opened];
    },

    // Whether the step on screen can be committed with next or finish.
    get canAdvance() {
      return canAdvance();
    },

    // Record that `source` was opened. Only its first opening is recorded:
    // closing and reopening a source is just reading it again.
    open(source) {
      if (!REPO_SOURCES.includes(source)) throw new TypeError(`Unknown source: ${source}`);
      if (opened.includes(source)) return;
      opened.push(source);
      events.push({ type: 'source', source, at: now() });
    },

    answer(stepIndex = index) {
      const name = REPO_STEPS[stepIndex].answer;
      return name ? answers[name] : '';
    },

    setAnswer(text) {
      const name = REPO_STEPS[index].answer;
      if (name) answers[name] = text;
    },

    // Commit the step on screen and move to the next one. Committing a step
    // again after going back records it again, so the last commit wins.
    next() {
      if (index === REPO_STEPS.length - 1 || !canAdvance()) return;
      commit(false);
    },

    // Return to the previous step. Typed text and opened sources are kept,
    // and nothing is recorded: going back is not a commit.
    back() {
      if (index > 0) index -= 1;
    },

    // Commit the last step and open the review. Returns the fields for
    // store.addRep, or null while the last step has no answer.
    finish() {
      if (index !== REPO_STEPS.length - 1 || !canAdvance()) return null;
      return commit(false);
    },

    // Commit a typed step as stuck, exactly as next or finish would, with an
    // empty answer. Returns the rep's fields on the last step and null on the
    // others. Step 1 keeps its own rule, so stuck does nothing there.
    stuck() {
      if (index === 0) return null;
      return commit(true);
    },
  };
}

// The class a line of source output is drawn with: failing tests stand out,
// passing ones are dimmed, everything else is plain.
export function lineClass(line) {
  const text = line.trimStart();
  if (text.startsWith('✕')) return 'fail';
  if (text.startsWith('✓')) return 'dim';
  return '';
}

// Build one element with a class and, optionally, its text. Text always goes
// through textContent, never innerHTML, so item content cannot inject markup.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// The bug report: its title, then the body folded until "Show all". On a wide
// window the folded box is hidden and `full` sits in the reading pane.
export function buildReport(item, full) {
  const box = el('div', full ? 'statement report statement-full' : 'statement report');
  box.append(el('strong', 'report-title', item.title));
  const body = el('span', 'statement-text');
  box.append(body);

  const short = foldText(item.report);
  if (full || !short.folded) {
    body.textContent = item.report;
    return box;
  }

  const toggle = el('button', 'statement-toggle');
  toggle.type = 'button';
  let open = false;
  function render() {
    body.textContent = open ? item.report : short.text;
    toggle.textContent = open ? 'Show less' : 'Show all';
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => {
    open = !open;
    render();
  });
  render();
  box.append(' ', toggle);
  return box;
}

// A source's canned output, one span per line so failing and passing tests
// can be coloured.
function buildOutput(text) {
  const output = el('pre', 'source-output');
  for (const [i, line] of text.split('\n').entries()) {
    if (i > 0) output.append('\n');
    output.append(el('span', lineClass(line), line));
  }
  return output;
}

// Mount the repo opening for `item` at `level` into `container`. When the
// last step is committed the rep is saved through `store` and `show` opens the
// review with the saved rep's id. Returns a cleanup that stops the clock.
export function mountRepoOpening(container, { item, level }, { store, show, now = () => Date.now() }) {
  const session = createRepoSession({ item, level, now });

  // Two panes: the full report on the left, work on the right. Below 900px
  // the reading pane is hidden and the folded report sits under the header.
  const screen = el('section', 'screen panes repo-opening');
  const readPane = el('div', 'pane pane-read');
  const workPane = el('div', 'pane pane-work');

  const top = el('div', 'screen-top');
  const timer = el('span', 'timer', formatClock(0));
  timer.setAttribute('role', 'timer');
  timer.setAttribute('aria-label', 'Time since the bug report was shown');
  top.append(el('span', 'meta', `repo · level ${level}`), timer);

  const bars = el('div', 'step-bars');
  const segments = REPO_STEPS.map(() => el('span'));
  bars.append(...segments);

  const stepCount = el('p', 'step-count');
  const title = el('h1', 'step-title');
  const hint = el('p', 'step-hint');
  const field = el('textarea', 'step-field');
  // Step 1: one button per source, each followed by its output, closed until
  // pressed. Pressing an open source closes it again.
  const sourceList = el('div', 'sources');
  const sources = REPO_SOURCES.map((source) => {
    const button = el('button', 'source-button');
    button.type = 'button';
    const name = el('span', 'source-name', SOURCE_LABELS[source]);
    const status = el('span', 'source-status');
    button.append(name, status);
    const output = buildOutput(item.sources[source]);
    output.hidden = true;
    button.addEventListener('click', () => {
      session.open(source);
      output.hidden = !output.hidden;
      renderStep();
    });
    sourceList.append(button, output);
    return { source, button, status, output };
  });

  const note = el('p', 'source-note', 'your first tap is recorded');

  const actions = el('div', 'actions');
  const backButton = el('button', 'button-secondary', 'Back');
  backButton.type = 'button';
  const nextButton = el('button', 'button-primary');
  nextButton.type = 'button';
  actions.append(backButton, nextButton);

  // On the typed steps, skipping is a deliberate choice, never an empty Next.
  const stuckButton = el('button', 'stuck-link', STUCK_LABEL);
  stuckButton.type = 'button';

  field.addEventListener('input', () => {
    session.setAnswer(field.value);
    nextButton.disabled = !session.canAdvance;
  });

  const folded = buildReport(item, false);
  folded.classList.add('narrow-only');

  readPane.append(buildReport(item, true));
  workPane.append(
    top,
    folded,
    bars,
    stepCount,
    title,
    hint,
    sourceList,
    field,
    el('div', 'grow'),
    note,
    actions,
    stuckButton,
  );
  screen.append(readPane, workPane);
  container.append(screen);

  // Redraw everything that depends on the current step and the sources.
  function renderStep() {
    const { step, index, firstSource } = session;
    const choosing = index === 0;
    segments.forEach((segment, i) => segment.classList.toggle('on', i <= index));
    stepCount.textContent = `step ${index + 1} of ${REPO_STEPS.length}`;

    // Once the first source is open, step 1 asks what to open next.
    title.textContent = choosing && firstSource !== null ? NEXT_SOURCE_TITLE : step.title;
    hint.textContent = step.hint;
    hint.hidden = !step.hint;

    sourceList.hidden = !choosing;
    for (const { source, button, status, output } of sources) {
      const first = source === firstSource;
      button.classList.toggle('first', first);
      button.setAttribute('aria-expanded', String(!output.hidden));
      if (first) status.textContent = `opened first · ${formatClock(session.firstElapsed)}`;
      else status.textContent = output.hidden ? '›' : '⌄';
    }
    note.hidden = !choosing || firstSource !== null;

    field.hidden = choosing;
    field.value = session.answer();
    field.setAttribute('aria-label', step.label);

    backButton.hidden = choosing;
    // Step 1 hides Next until its sources are open; a typed step shows it
    // disabled until the field has an answer.
    nextButton.hidden = choosing && !session.canAdvance;
    nextButton.disabled = !session.canAdvance;
    nextButton.textContent = step.next;
    stuckButton.hidden = choosing;
    actions.hidden = backButton.hidden && nextButton.hidden;
  }

  backButton.addEventListener('click', () => {
    session.back();
    renderStep();
    if (session.index > 0) field.focus();
  });

  // Show the step the session moved to, or save the rep once `fields` says
  // the last step was committed.
  let finished = false;
  function afterCommit(fields) {
    if (!fields) {
      renderStep();
      field.focus();
      return;
    }
    finished = true;
    const rep = store.addRep(fields);
    show('review', { repId: rep.id, item });
  }

  nextButton.addEventListener('click', () => {
    if (finished || !session.canAdvance) return;
    if (!session.isLast) {
      session.next();
      afterCommit(null);
      return;
    }
    afterCommit(session.finish());
  });

  stuckButton.addEventListener('click', () => {
    if (finished || session.index === 0) return;
    afterCommit(session.stuck());
  });

  function tick() {
    timer.textContent = formatClock(now() - session.shownAt);
  }
  const clock = setInterval(tick, CLOCK_TICK_MS);

  renderStep();
  return () => clearInterval(clock);
}
