// App entry point and screen router. `show(name, params)` clears #app and
// mounts one screen into it. A screen is a function
// (container, params, context) that may return a cleanup, which runs before
// the next screen replaces it; the context carries the rep store, the loaded
// items and `show` itself, so screens never import this module.

import { createStore } from './store.js';
import { loadContent } from './content.js';
import { currentLevel } from './stats.js';
import { nextItem } from './queue.js';
import { mountCodingOpening } from './screens/coding-opening.js';

const app = document.querySelector('#app');
const store = createStore(window.localStorage);
let items = [];
let cleanup = null;

// Build one element with a class and text. Text always goes through
// textContent, never innerHTML, so nothing rendered here can inject markup.
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

// A plain message screen, with an optional button that runs `action`.
function mountNotice(container, { title, body, button, action }) {
  const screen = el('section', 'screen notice', '');
  screen.append(el('p', 'app-name', 'debug dojo'), el('h1', 'notice-title', title), el('p', 'notice-body', body));
  if (button) {
    const next = el('button', 'button-primary', button);
    next.type = 'button';
    next.addEventListener('click', action);
    screen.append(next);
  }
  container.append(screen);
}

// Serve the next unseen coding item at the current level, or say that the
// level has run out rather than repeating one.
function startCodingRep() {
  const level = currentLevel(store.listReps(), 'coding');
  const item = nextItem(items, store.listReps(), 'coding', level);
  if (!item) {
    show('notice', {
      title: 'No unseen coding items left',
      body: `Every coding item at level ${level} has been used. New ones arrive with the next content batch.`,
    });
    return;
  }
  show('coding-opening', { item, level });
}

const screens = {
  'coding-opening': mountCodingOpening,
  notice: mountNotice,
  // The review screen is not built yet; until it is, confirm the save and
  // offer the next rep.
  review: (container) => mountNotice(container, {
    title: 'Start saved',
    body: 'Your answers and times are stored on this device. The review screen is not built yet.',
    button: 'Next rep',
    action: startCodingRep,
  }),
};

export function show(name, params = {}) {
  if (cleanup) cleanup();
  cleanup = null;
  app.replaceChildren();
  const screen = screens[name];
  if (!screen) throw new Error(`Unknown screen: ${name}`);
  cleanup = screen(app, params, { store, items, show }) ?? null;
  window.scrollTo(0, 0);
}

try {
  items = await loadContent();
  startCodingRep();
} catch {
  show('notice', {
    title: 'Could not load the practice items',
    body: 'Check the connection and reload the page.',
  });
}
