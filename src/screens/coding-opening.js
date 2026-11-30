// The coding opening: a statement, then three steps in a fixed order, each
// committed with its own time, ending in a saved rep. Layout follows
// docs/mockups/coding-opening.html.
//
// The rules of a rep (step order, what each commit records, the saved record)
// live in createSession, which never touches the DOM, so tests run it in Node.
// mountCodingOpening only draws the current state and forwards clicks.

// The steps in the order they are taken. `answer` is the key the typed text is
// saved under in the rep's answers.
export const STEPS = [
  {
    answer: 'ask',
    title: 'Say the ask in one sentence',
    hint: 'Plain words. No story, no code.',
    label: 'The ask in one sentence',
    next: 'Next: worked example',
  },
  {
    answer: 'example',
    title: 'Work one example by hand',
    hint: 'Pick a small input and write the answer you expect.',
    label: 'A worked example',
    next: 'Next: pattern guess',
  },
  {
    answer: 'pattern',
    title: 'Name the pattern',
    hint: 'Your best guess, and the words in the statement that point to it.',
    label: 'Pattern guess',
    next: 'Check my start',
  },
];

// The link that commits a typed step as stuck.
export const STUCK_LABEL = "I'm stuck on this step";

// Statements longer than this many characters are folded until "Show all".
export const FOLD_AT = 120;

const MS_PER_SECOND = 1000;
const CLOCK_TICK_MS = 250;

// Elapsed time as mm:ss. Minutes keep counting past 59, because a rep has no
// time limit and the clock never wraps.
export function formatClock(elapsedMs) {
  const totalSeconds = Math.max(0, Math.floor(elapsedMs / MS_PER_SECOND));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// The folded form of `text`: cut at the last space before `limit` and marked
// with an ellipsis. Text that already fits is returned whole with
// `folded: false`, so the screen knows to leave out "Show all".
export function foldText(text, limit = FOLD_AT) {
  if (text.length <= limit) return { text, folded: false };
  const cut = text.lastIndexOf(' ', limit);
  const head = text.slice(0, cut > 0 ? cut : limit).replace(/[\s,.;:]+$/, '');
  return { text: `${head}…`, folded: true };
}

// Escape `text` so a RegExp matches it literally.
function literal(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// `text` split into pieces of { text, mark }, where `mark` is true for a piece
// that is one of `phrases`, matched without regard to case. Phrases that
// overlap or touch are joined into one marked piece, so no character is marked
// twice, and joining every piece's text gives back `text` exactly.
export function highlightPieces(text, phrases = []) {
  const spans = [];
  for (const phrase of phrases) {
    if (typeof phrase !== 'string' || phrase.trim() === '') continue;
    for (const match of text.matchAll(new RegExp(literal(phrase), 'gi'))) {
      spans.push([match.index, match.index + match[0].length]);
    }
  }
  spans.sort((a, b) => a[0] - b[0]);

  const pieces = [];
  let at = 0;
  for (const [start, end] of spans) {
    if (end <= at) continue;
    const from = Math.max(start, at);
    if (from > at) pieces.push({ text: text.slice(at, from), mark: false });
    const last = pieces[pieces.length - 1];
    if (last && last.mark && from === at) last.text += text.slice(from, end);
    else pieces.push({ text: text.slice(from, end), mark: true });
    at = end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), mark: false });
  return pieces;
}

// The first `length` characters of `pieces`, cutting the piece that crosses
// the limit, so a folded statement keeps the highlights it still shows.
export function clipPieces(pieces, length) {
  const clipped = [];
  let left = length;
  for (const piece of pieces) {
    if (left <= 0) break;
    clipped.push({ text: piece.text.slice(0, left), mark: piece.mark });
    left -= piece.text.length;
  }
  return clipped;
}

// Whether `text` counts as an answer: anything but nothing or only whitespace.
export function hasAnswer(text) {
  return typeof text === 'string' && text.trim() !== '';
}

// One rep in progress. `now` can be replaced so tests get predictable times.
// The statement counts as shown the moment the session is created.
//
// A step is committed only with an answer, or deliberately as stuck: stuck
// saves an empty answer and lists the step's answer name in the rep's `stuck`.
// Committing the step again with text takes it off that list, so the last
// commit wins as it does for the times.
export function createSession({ item, level, now = () => Date.now() }) {
  const shownAt = now();
  const events = [{ type: 'shown', at: shownAt }];
  const answers = Object.fromEntries(STEPS.map((step) => [step.answer, '']));
  const stuck = new Set();
  let index = 0;

  // The step on screen can be committed only once its field has an answer.
  function canAdvance() {
    return hasAnswer(answers[STEPS[index].answer]);
  }

  // Record the commit of the step on screen and move on, or, on the last
  // step, return the fields for store.addRep with the statement's shown time
  // as the rep's creation time.
  function commit(asStuck) {
    const name = STEPS[index].answer;
    if (asStuck) {
      answers[name] = '';
      stuck.add(name);
    } else {
      stuck.delete(name);
    }

    const at = now();
    events.push({ type: 'step', step: index + 1, at });
    if (index < STEPS.length - 1) {
      index += 1;
      return null;
    }
    events.push({ type: 'review', at });
    return {
      createdAt: shownAt,
      kind: 'coding',
      level,
      itemId: item.id,
      events: events.map((event) => ({ ...event })),
      answers: { ...answers },
      stuck: STEPS.map((step) => step.answer).filter((answer) => stuck.has(answer)),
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
      return STEPS[index];
    },

    get isLast() {
      return index === STEPS.length - 1;
    },

    get canAdvance() {
      return canAdvance();
    },

    answer(stepIndex = index) {
      return answers[STEPS[stepIndex].answer];
    },

    setAnswer(text) {
      answers[STEPS[index].answer] = text;
    },

    // Commit the step on screen and move to the next one. Committing a step
    // again after going back records it again, so the last commit wins. An
    // empty step is not committed, and the last step commits through finish.
    next() {
      if (index === STEPS.length - 1 || !canAdvance()) return;
      commit(false);
    },

    // Return to the previous step. The typed text of every step is kept, and
    // nothing is recorded: going back is not a commit.
    back() {
      if (index > 0) index -= 1;
    },

    // Commit the last step and open the review. Returns the fields for
    // store.addRep, or null while the last step has no answer.
    finish() {
      if (index !== STEPS.length - 1 || !canAdvance()) return null;
      return commit(false);
    },

    // Commit the step on screen as stuck, exactly as next or finish would,
    // with an empty answer. Returns the rep's fields on the last step and
    // null on the others.
    stuck() {
      return commit(true);
    },
  };
}

// Build one element with a class and, optionally, its text. Text always goes
// through textContent, never innerHTML, so item content cannot inject markup.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Fill `body` with `pieces`: plain pieces as text nodes, highlighted pieces
// as <mark> elements, never through innerHTML. Clearing textContent first
// removes whatever the last render drew.
export function renderPieces(body, pieces) {
  body.textContent = '';
  body.append(...pieces.map((piece) => (piece.mark ? el('mark', 'tell', piece.text) : piece.text)));
}

// The folded statement with its "Show all" / "Show less" toggle. Each of
// `phrases` is highlighted wherever it appears in the part that is shown.
export function buildStatement(statement, phrases = []) {
  const box = el('div', 'statement');
  const body = el('span', 'statement-text');
  box.append(body);

  const pieces = highlightPieces(statement, phrases);
  const short = foldText(statement);
  if (!short.folded) {
    renderPieces(body, pieces);
    return box;
  }

  // The folded text is a prefix of the statement followed by an ellipsis.
  const head = clipPieces(pieces, short.text.length - 1);
  head.push({ text: '…', mark: false });

  const toggle = el('button', 'statement-toggle');
  toggle.type = 'button';
  let open = false;
  function render() {
    renderPieces(body, open ? pieces : head);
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

// The whole statement, never folded, with `phrases` highlighted. The
// stylesheet shows it only on a wide window, in the reading pane, where the
// folded box and its toggle are hidden.
export function buildFullStatement(statement, phrases = []) {
  const box = el('div', 'statement statement-full');
  renderPieces(box, highlightPieces(statement, phrases));
  return box;
}

// Mount the coding opening for `item` at `level` into `container`. When the
// last step is committed the rep is saved through `store` and `show` opens the
// review with the saved rep's id. Returns a cleanup that stops the clock.
export function mountCodingOpening(container, { item, level }, { store, show, now = () => Date.now() }) {
  const session = createSession({ item, level, now });

  // Two panes: reading on the left, work on the right. Below 900px the
  // reading pane is hidden and the work pane is the single phone column, with
  // the folded statement in its place under the header.
  const screen = el('section', 'screen panes coding-opening');
  const readPane = el('div', 'pane pane-read');
  const workPane = el('div', 'pane pane-work');

  const top = el('div', 'screen-top');
  const timer = el('span', 'timer', formatClock(0));
  timer.setAttribute('role', 'timer');
  timer.setAttribute('aria-label', 'Time since the statement was shown');
  top.append(el('span', 'meta', `coding · level ${level}`), timer);

  const bars = el('div', 'step-bars');
  const segments = STEPS.map(() => el('span'));
  bars.append(...segments);

  const stepCount = el('p', 'step-count');
  const title = el('h1', 'step-title');
  const hint = el('p', 'step-hint');
  const field = el('textarea', 'step-field');
  const actions = el('div', 'actions');
  const backButton = el('button', 'button-secondary', 'Back');
  backButton.type = 'button';
  const nextButton = el('button', 'button-primary');
  nextButton.type = 'button';
  actions.append(backButton, nextButton);

  // Skipping a step is a deliberate choice, never an empty Next.
  const stuckButton = el('button', 'stuck-link', STUCK_LABEL);
  stuckButton.type = 'button';

  field.addEventListener('input', () => {
    session.setAnswer(field.value);
    nextButton.disabled = !session.canAdvance;
  });

  const folded = buildStatement(item.statement);
  folded.classList.add('narrow-only');

  readPane.append(buildFullStatement(item.statement));
  workPane.append(
    top,
    folded,
    bars,
    stepCount,
    title,
    hint,
    field,
    el('div', 'grow'),
    actions,
    stuckButton,
  );
  screen.append(readPane, workPane);
  container.append(screen);

  // Redraw everything that depends on the current step.
  function renderStep() {
    const { step, index } = session;
    segments.forEach((segment, i) => segment.classList.toggle('on', i <= index));
    stepCount.textContent = `step ${index + 1} of ${STEPS.length}`;
    title.textContent = step.title;
    hint.textContent = step.hint;
    field.value = session.answer();
    field.setAttribute('aria-label', step.label);
    backButton.hidden = index === 0;
    nextButton.textContent = step.next;
    nextButton.disabled = !session.canAdvance;
  }

  backButton.addEventListener('click', () => {
    session.back();
    renderStep();
    field.focus();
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
    if (finished) return;
    afterCommit(session.stuck());
  });

  function tick() {
    timer.textContent = formatClock(now() - session.shownAt);
  }
  const clock = setInterval(tick, CLOCK_TICK_MS);

  renderStep();
  return () => clearInterval(clock);
}
