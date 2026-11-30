// Content and queue: every batch the index lists is held to the item format,
// the loader reads what the index names, and the queue serves only unseen
// items and returns null rather than a repeat.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkItem, loadContent, DATA_DIR, LEVELS } from '../src/content.js';
import { nextItem, remaining, LOW_SUPPLY } from '../src/queue.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const readJson = (name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
const index = readJson('index.json');
const shippedItems = index.batches.flatMap((name) => readJson(name).items);

// A fetch stand-in that serves files from disk, or from `overrides` by name.
function diskFetch(overrides = {}) {
  return async (url) => {
    const name = String(url).split('/').pop();
    if (name in overrides) {
      return { ok: true, status: 200, json: async () => structuredClone(overrides[name]) };
    }
    const path = fileURLToPath(url);
    if (!existsSync(path)) return { ok: false, status: 404, json: async () => null };
    return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(path, 'utf8')) };
  };
}

function item(id, level = 1, kind = 'coding') {
  return {
    id, kind, level, title: `Item ${id}`, statement: 'Find the thing.',
    key: { ask: 'Find it.', example: { input: '1', result: '1' }, pattern: 'Scan.', tells: ['thing'] },
  };
}

test('the index lists at least one batch, and every listed file exists', () => {
  assert.ok(Array.isArray(index.batches) && index.batches.length > 0);
  for (const name of index.batches) {
    assert.ok(existsSync(join(dataDir, name)), `index lists a missing batch: ${name}`);
  }
});

test('every listed item passes the item format', () => {
  for (const entry of shippedItems) {
    assert.deepEqual(checkItem(entry), [], `${entry.id}: ${checkItem(entry).join('; ')}`);
  }
});

test('item ids are unique across every batch', () => {
  const ids = shippedItems.map((entry) => entry.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('every tell is a phrase that actually appears in its statement', () => {
  for (const entry of shippedItems) {
    for (const tell of entry.key.tells) {
      assert.ok(
        entry.statement.toLowerCase().includes(tell.toLowerCase()),
        `${entry.id}: tell "${tell}" is not in the statement`,
      );
    }
  }
});

test('there are at least six coding items at every level', () => {
  for (const level of LEVELS) {
    const count = shippedItems.filter((entry) => entry.kind === 'coding' && entry.level === level).length;
    assert.ok(count >= 6, `level ${level} has only ${count} coding items`);
  }
});

test('checkItem names what is wrong with a malformed item', () => {
  assert.deepEqual(checkItem(item('ok')), []);
  assert.deepEqual(checkItem(null), ['item is not an object']);

  const broken = item('x', 4);
  broken.key.tells = [];
  delete broken.key.example.result;
  const problems = checkItem(broken);
  assert.ok(problems.some((p) => p.startsWith('level')));
  assert.ok(problems.some((p) => p.startsWith('key.tells')));
  assert.ok(problems.some((p) => p.startsWith('key.example')));
  assert.ok(checkItem({ ...item('y'), key: undefined }).includes('key is missing'));
});

test('the data folder resolves relative to the module, not the site root', () => {
  assert.equal(DATA_DIR.href, pathToFileURL(dataDir + '/').href);
});

test('loadContent reads every batch the index lists, in index order', async () => {
  const items = await loadContent({ fetchFn: diskFetch() });
  assert.deepEqual(items.map((entry) => entry.id), shippedItems.map((entry) => entry.id));
});

test('a new batch needs only its file and its name in the index', async () => {
  const items = await loadContent({
    fetchFn: diskFetch({
      'index.json': { batches: ['coding-batch-1.json', 'extra.json'] },
      'extra.json': { items: [item('extra-1', 2)] },
    }),
  });
  assert.equal(items.at(-1).id, 'extra-1');
  assert.equal(items.length, shippedItems.length + 1);
});

test('loadContent leaves out malformed items and repeated ids', async () => {
  const items = await loadContent({
    base: new URL('https://example.test/sub/path/src/data/'),
    fetchFn: diskFetch({
      'index.json': { batches: ['a.json', 'b.json'] },
      'a.json': { items: [item('a-1'), { id: 'bad' }] },
      'b.json': { items: [item('a-1', 3), item('b-1')] },
    }),
  });
  assert.deepEqual(items.map((entry) => [entry.id, entry.level]), [['a-1', 1], ['b-1', 1]]);
});

test('loadContent fails clearly when a listed batch is missing', async () => {
  await assert.rejects(
    loadContent({ fetchFn: diskFetch({ 'index.json': { batches: ['nowhere.json'] } }) }),
    /Could not load .*nowhere\.json \(404\)/,
  );
});

test('nextItem serves unseen items of the asked kind and level, in content order', () => {
  const items = [item('a', 1), item('b', 2), item('c', 1), item('r', 1, 'repo')];
  assert.equal(nextItem(items, [], 'coding', 1).id, 'a');
  assert.equal(nextItem(items, [{ itemId: 'a' }], 'coding', 1).id, 'c');
  assert.equal(nextItem(items, [{ itemId: 'a' }], 'coding', 2).id, 'b');
  assert.equal(nextItem(items, [], 'repo', 1).id, 'r');
});

test('nextItem returns null rather than a repeat when every item is seen', () => {
  const items = [item('a'), item('b')];
  const reps = [{ itemId: 'a' }, { itemId: 'b' }, { itemId: 'a' }];
  assert.equal(nextItem(items, reps, 'coding', 1), null);
  assert.equal(nextItem([], [], 'coding', 1), null);
});

test('remaining counts unseen items, so the UI can warn below LOW_SUPPLY', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => item(id));
  assert.equal(remaining(items, [], 'coding', 1), 6);
  assert.equal(remaining(items, [{ itemId: 'a' }, { itemId: null }, {}], 'coding', 1), 5);
  assert.equal(remaining(items, [{ itemId: 'a' }, { itemId: 'b' }], 'coding', 1) < LOW_SUPPLY, true);
  assert.equal(remaining(items, [], 'coding', 2), 0);
});

test('the shipped batch alone supports a first rep at every level', () => {
  for (const level of LEVELS) {
    assert.notEqual(nextItem(shippedItems, [], 'coding', level), null);
    assert.ok(remaining(shippedItems, [], 'coding', level) >= LOW_SUPPLY);
  }
});
