// App entry point. Mounts the current screen into #app; until the first screen
// exists it renders a placeholder, which also proves that ES modules load on
// the deployed origin.

const app = document.querySelector('#app');

// Build one element with a class and text. Text always goes through
// textContent, never innerHTML, so nothing rendered here can inject markup.
function el(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

app.append(
  el('p', 'app-name', 'debug dojo'),
  el('h1', 'placeholder-title', 'No screens yet'),
  el('p', 'placeholder-body', 'The coding opening is the first one to build. See project.md.'),
);
