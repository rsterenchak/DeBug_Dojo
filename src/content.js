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

export const DATA_DIR = new URL('./data/', import.meta.url);
export const INDEX_FILE = 'index.json';
export const LEVELS = [1, 2, 3];

const ITEM_KINDS = ['coding'];

function isText(value) {
  return typeof value === 'string' && value.trim() !== '';
}

// Every way `item` falls short of the item format, as readable sentences. An
// empty list means the item is usable.
export function checkItem(item) {
  if (!item || typeof item !== 'object') return ['item is not an object'];

  const problems = [];
  if (!isText(item.id)) problems.push('id is missing');
  if (!ITEM_KINDS.includes(item.kind)) problems.push(`kind ${item.kind} is not one of ${ITEM_KINDS.join(', ')}`);
  if (!LEVELS.includes(item.level)) problems.push(`level ${item.level} is not 1, 2 or 3`);
  if (!isText(item.title)) problems.push('title is missing');
  if (!isText(item.statement)) problems.push('statement is missing');

  const key = item.key;
  if (!key || typeof key !== 'object') {
    problems.push('key is missing');
    return problems;
  }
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
