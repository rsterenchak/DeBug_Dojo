// Practice items, loaded from the JSON files under src/data/.
//
// src/data/index.json names every batch file; each batch is { "items": [...] }.
// Adding a batch means adding its file and its name in the index, never a code
// change. Paths resolve against this module's own URL, so the site works the
// same from a sub-path as from the root of an origin.
//
// A coding item looks like:
//   {
//     id:        'c-101',                    unique across every batch
//     kind:      'coding',
//     level:     1 | 2 | 3,                  decoding difficulty, see project.md
//     title:     'Longest run of equal values',
//     statement: '…',                        what the user reads
//     key: {
//       ask:     '…',                        the ask in one sentence
//       example: { input: '…', result: '…' },
//       pattern: '…',
//       tells:   ['…'],                      phrases from the statement that
//                                            point to the pattern
//     }
//   }
//
// A repo item looks like:
//   {
//     id:      'r-201',
//     kind:    'repo',
//     level:   1 | 2 | 3,
//     title:   'Issue: booking cancellation',   the bug report's title
//     report:  '…',                             the bug report's body
//     sources: {                                canned output of each source,
//       tests: '…', contract: '…',              shown as monospace text
//       tree:  '…', app: '…',
//     },
//     key: {
//       firstSource:  'tests',                  one of REPO_SOURCES; the tests
//                                               are keyed first at every level
//       secondSource: 'app',                    optional: when the tests show
//                                               only a symptom, the source to
//                                               open next; another of
//                                               REPO_SOURCES
//       leadsTo:      'src/middleware/…',       the file it leads to
//       broken:       '…',                      what is broken, in one
//                                               sentence: what happens now
//                                               against what should happen
//       compare:      '…',                      what to compare against the
//                                               contract, as a full sentence
//     }
//   }

export const DATA_DIR = new URL('./data/', import.meta.url);
export const INDEX_FILE = 'index.json';
export const LEVELS = [1, 2, 3];

// The four sources a repo opening offers, in the order it lists them.
export const REPO_SOURCES = ['tests', 'contract', 'tree', 'app'];

const ITEM_KINDS = ['coding', 'repo'];

function isText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// What a coding item shows: its statement.
function codingTextProblems(item) {
  return isText(item.statement) ? [] : ['statement is missing'];
}

// What a coding key needs: the ask, a worked example, the pattern and its tells.
function codingKeyProblems(key) {
  const problems = [];
  if (!isText(key.ask)) problems.push('key.ask is missing');
  if (!key.example || !isText(key.example.input) || !isText(key.example.result)) {
    problems.push('key.example needs an input and a result');
  }
  if (!isText(key.pattern)) problems.push('key.pattern is missing');
  if (!Array.isArray(key.tells) || key.tells.length === 0 || !key.tells.every(isText)) {
    problems.push('key.tells needs at least one word or phrase');
  }
  return problems;
}

// What a repo item shows: the bug report and the output of all four sources.
function repoTextProblems(item) {
  const problems = [];
  if (!isText(item.report)) problems.push('report is missing');
  const sources = item.sources && typeof item.sources === 'object' ? item.sources : {};
  for (const source of REPO_SOURCES) {
    if (!isText(sources[source])) problems.push(`sources.${source} is missing`);
  }
  return problems;
}

// What a repo key needs: the efficient first source, the second source when
// there is one, the file it leads to, what is broken, and what to compare
// against the contract.
function repoKeyProblems(key) {
  const problems = [];
  if (!REPO_SOURCES.includes(key.firstSource)) {
    problems.push(`key.firstSource ${key.firstSource} is not one of ${REPO_SOURCES.join(', ')}`);
  }
  if (key.secondSource !== undefined) {
    if (!REPO_SOURCES.includes(key.secondSource)) {
      problems.push(`key.secondSource ${key.secondSource} is not one of ${REPO_SOURCES.join(', ')}`);
    } else if (key.secondSource === key.firstSource) {
      problems.push('key.secondSource is the same as key.firstSource');
    }
  }
  if (!isText(key.leadsTo)) problems.push('key.leadsTo is missing');
  if (!isText(key.broken)) problems.push('key.broken is missing');
  if (!isText(key.compare)) problems.push('key.compare is missing');
  return problems;
}

// Every way `item` falls short of the item format for its kind, as readable
// sentences. An empty list means the item is usable.
export function checkItem(item) {
  if (!item || typeof item !== 'object') return ['item is not an object'];

  const repo = item.kind === 'repo';
  const problems = [];
  if (!isText(item.id)) problems.push('id is missing');
  if (!ITEM_KINDS.includes(item.kind)) problems.push(`kind ${item.kind} is not one of ${ITEM_KINDS.join(', ')}`);
  if (!LEVELS.includes(item.level)) problems.push(`level ${item.level} is not 1, 2 or 3`);
  if (!isText(item.title)) problems.push('title is missing');
  problems.push(...(repo ? repoTextProblems(item) : codingTextProblems(item)));

  const key = item.key;
  if (!key || typeof key !== 'object') {
    problems.push('key is missing');
    return problems;
  }
  problems.push(...(repo ? repoKeyProblems(key) : codingKeyProblems(key)));
  return problems;
}

async function getJson(fetchFn, url) {
  const response = await fetchFn(url);
  if (!response.ok) {
    throw new Error(`Could not load ${url} (${response.status})`);
  }
  return response.json();
}

// Fetch the index and every batch it lists, and return their items in index
// order. An item that fails checkItem, or repeats an id already loaded, is
// left out rather than failing the whole load; tests/content.test.js holds the
// shipped files to the format, so this only guards the user from a bad edit.
// `fetchFn` and `base` can be replaced so tests run without a server.
export async function loadContent({ fetchFn = globalThis.fetch, base = DATA_DIR } = {}) {
  const index = await getJson(fetchFn, new URL(INDEX_FILE, base));
  const names = Array.isArray(index.batches) ? index.batches : [];
  const batches = await Promise.all(names.map((name) => getJson(fetchFn, new URL(name, base))));

  const items = [];
  const ids = new Set();
  for (const batch of batches) {
    for (const item of Array.isArray(batch.items) ? batch.items : []) {
      if (checkItem(item).length > 0 || ids.has(item.id)) continue;
      ids.add(item.id);
      items.push(item);
    }
  }
  return items;
}
