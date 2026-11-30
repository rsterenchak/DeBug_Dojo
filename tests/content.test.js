// Content and queue: every batch the index lists is held to the item format,
// the loader reads what the index names, and the queue serves only unseen
// items and returns null rather than a repeat.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { checkItem, loadContent, DATA_DIR, LEVELS, REPO_SOURCES } from '../src/content.js';
import { nextItem, remaining, LOW_SUPPLY } from '../src/queue.js';

const dataDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data');
const readJson = (name) => JSON.parse(readFileSync(join(dataDir, name), 'utf8'));
const index = readJson('index.json');
const shippedItems = index.batches.flatMap((name) => readJson(name).items);
const shippedCoding = shippedItems.filter((entry) => entry.kind === 'coding');
const shippedRepo = shippedItems.filter((entry) => entry.kind === 'repo');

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
  for (const entry of shippedCoding) {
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

function repoItem(id, level = 1) {
  return {
    id, kind: 'repo', level, title: `Issue ${id}`, report: 'Something fails.',
    sources: { tests: '✕ it fails', contract: 'GET / → 200', tree: 'src/app.js', app: 'listening on :3000' },
    key: { firstSource: 'tests', leadsTo: 'src/app.js', broken: 'GET / fails, although it should return 200.', compare: 'The contract says GET / returns 200.' },
  };
}

test('the repo batch is listed in the index and holds only repo items', () => {
  assert.ok(index.batches.includes('repo-batch-1.json'));
  for (const entry of readJson('repo-batch-1.json').items) assert.equal(entry.kind, 'repo');
});

test('there is at least one repo item at every level, ready to serve', () => {
  for (const level of LEVELS) {
    const count = shippedRepo.filter((entry) => entry.level === level).length;
    assert.ok(count >= 1, `level ${level} has no repo items`);
    assert.notEqual(nextItem(shippedItems, [], 'repo', level), null);
  }
});

test('every repo item has a report, all four sources and a full key', () => {
  for (const entry of shippedRepo) {
    assert.ok(entry.report.trim().length > 0, `${entry.id}: report is empty`);
    assert.deepEqual(Object.keys(entry.sources).sort(), [...REPO_SOURCES].sort(), `${entry.id}: sources`);
    assert.ok(REPO_SOURCES.includes(entry.key.firstSource), `${entry.id}: firstSource`);
    assert.ok(entry.key.compare.trim().length > 0, `${entry.id}: compare is empty`);
    assert.ok(typeof entry.key.broken === 'string' && entry.key.broken.trim().length > 0, `${entry.id}: broken is empty`);
  }
});

test('every repo compare string reads as a full sentence', () => {
  for (const entry of shippedRepo) {
    assert.match(entry.key.compare, /^[A-Z]/, `${entry.id}: compare starts mid-sentence`);
  }
});

test('every repo item keys the tests first, and every level 3 item keys a second source', () => {
  for (const entry of shippedRepo) {
    assert.equal(entry.key.firstSource, 'tests', `${entry.id}: firstSource`);
    if (entry.level === 3) {
      assert.ok(REPO_SOURCES.includes(entry.key.secondSource), `${entry.id}: no secondSource`);
    }
    if (entry.key.secondSource !== undefined) {
      assert.notEqual(entry.key.secondSource, entry.key.firstSource, `${entry.id}: secondSource repeats firstSource`);
    }
  }
});

test('every repo key leads to a file that is in its file tree', () => {
  for (const entry of shippedRepo) {
    const files = entry.sources.tree.split('\n').map((line) => line.trim());
    assert.ok(files.includes(entry.key.leadsTo), `${entry.id}: ${entry.key.leadsTo} is not in the file tree`);
  }
});

test('repo items are Node (Express) repos', () => {
  for (const entry of shippedRepo) {
    assert.match(entry.sources.tree, /^package\.json$/m, `${entry.id}: no package.json`);
    assert.match(entry.sources.tests, /npm test/, `${entry.id}: tests are not run with npm`);
  }
});

test('a level 1 repo item has a failing test naming the function in the file it leads to', () => {
  for (const entry of shippedRepo.filter((candidate) => candidate.level === 1)) {
    assert.equal(entry.key.firstSource, 'tests', entry.id);
    const fn = entry.key.leadsTo.split('/').pop().replace(/\.js$/, '');
    const failing = entry.sources.tests.split('\n').filter((line) => line.trim().startsWith('✕'));
    assert.ok(failing.some((line) => line.includes(fn)), `${entry.id}: no failing test names ${fn}`);
  }
});

test('checkItem names what is wrong with a malformed repo item', () => {
  assert.deepEqual(checkItem(repoItem('r-ok')), []);

  const broken = repoItem('r-x');
  delete broken.report;
  delete broken.sources.app;
  broken.key.firstSource = 'logs';
  broken.key.leadsTo = ' ';
  const problems = checkItem(broken);
  assert.ok(problems.includes('report is missing'));
  assert.ok(problems.includes('sources.app is missing'));
  assert.ok(problems.some((p) => p.startsWith('key.firstSource')));
  assert.ok(problems.includes('key.leadsTo is missing'));
  assert.ok(!problems.includes('key.broken is missing'));
  assert.ok(!problems.some((p) => p.startsWith('statement')), 'a repo item needs no statement');
  assert.ok(checkItem({ ...repoItem('r-y'), sources: undefined }).includes('sources.tests is missing'));

  const noBroken = repoItem('r-b');
  delete noBroken.key.broken;
  assert.ok(checkItem(noBroken).includes('key.broken is missing'));
  assert.ok(checkItem({ ...repoItem('r-c'), key: { ...repoItem('r-c').key, broken: '  ' } }).includes('key.broken is missing'));

  const second = (secondSource) => checkItem({ ...repoItem('r-z'), key: { ...repoItem('r-z').key, secondSource } });
  assert.deepEqual(second('app'), []);
  assert.ok(second('logs').some((p) => p.startsWith('key.secondSource logs is not one of')));
  assert.ok(second('tests').includes('key.secondSource is the same as key.firstSource'));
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
      'index.json': { batches: [...index.batches, 'extra.json'] },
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
