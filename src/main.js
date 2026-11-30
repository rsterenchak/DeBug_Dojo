// App entry point and screen router. `show(name, params)` clears #app and
// mounts one screen into it. A screen is a function
// (container, params, context) that may return a cleanup, which runs before
// the next screen replaces it; the context carries the rep store, the loaded
// items, `show` itself and `canShow`, so screens never import this module.
// The app opens on the home screen.

import { createStore } from './store.js';
import { loadContent } from './content.js';
import { mountHome } from './screens/home.js';
import { mountCodingOpening } from './screens/coding-opening.js';
import { mountRepoOpening } from './screens/repo-opening.js';
import { mountReview } from './screens/review.js';
import { mountHistory } from './screens/history.js';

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

const screens = {
  home: mountHome,
  'coding-opening': mountCodingOpening,
  'repo-opening': mountRepoOpening,
  notice: mountNotice,
  review: mountReview,
  history: mountHistory,
};

// Whether a screen of this name exists, so home can leave a start disabled
// for an opening that is not built yet.
function canShow(name) {
  return Object.hasOwn(screens, name);
}

export function show(name, params = {}) {
  if (cleanup) cleanup();
  cleanup = null;
  app.replaceChildren();
  const screen = screens[name];
  if (!screen) throw new Error(`Unknown screen: ${name}`);
  cleanup = screen(app, params, { store, items, show, canShow }) ?? null;
  window.scrollTo(0, 0);
}

try {
  items = await loadContent();
  show('home');
} catch {
  show('notice', {
    title: 'Could not load the practice items',
    body: 'Check the connection and reload the page.',
  });
}
