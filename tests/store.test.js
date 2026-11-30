// Rep store: records round-trip through storage unchanged, ids and creation
// times are fixed once set, and a damaged stored value never throws.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, STORAGE_KEY } from '../src/store.js';

// The part of the Storage interface the store uses, backed by a Map.
function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => values.set(key, String(value)),
  };
}

function fixedStore(storage = memoryStorage()) {
  let next = 0;
  return createStore(storage, { now: () => 1_000_000, makeId: () => `rep-${++next}` });
}

test('an empty storage lists no reps', () => {
  assert.deepEqual(fixedStore().listReps(), []);
});

test('a rep round-trips through storage with every field intact', () => {
  const storage = memoryStorage();
  const rep = {
    kind: 'repo',
    level: 2,
    itemId: 'r-007',
    events: [
      { type: 'shown', at: 1000 },
      { type: 'source', source: 'tests', at: 4000 },
      { type: 'source', source: 'contract', at: 9000 },
      { type: 'step', step: 2, at: 20000 },
      { type: 'step', step: 3, at: 31000 },
      { type: 'review', at: 32000 },
    ],
    answers: { broken: 'The total ignores the discount', next: 'cart.js against the contract' },
    mark: 'partly',
  };
  const saved = fixedStore(storage).addRep(rep);

  // A fresh store over the same storage reads exactly what was written.
  const [read] = createStore(storage).listReps();
  assert.deepEqual(read, { id: 'rep-1', createdAt: 1_000_000, ...rep });
  assert.deepEqual(read, saved);
  assert.ok(storage.getItem(STORAGE_KEY).startsWith('['));
});

test('a rep with a stuck list keeps it, and a rep without one gets none', () => {
  const storage = memoryStorage();
  const store = fixedStore(storage);
  store.addRep({ kind: 'coding', answers: { ask: 'a', example: '', pattern: 'p' }, stuck: ['example'] });
  store.addRep({ kind: 'coding', answers: { ask: 'a', example: '', pattern: 'p' } });
  const [stuck, old] = createStore(storage).listReps();
  assert.deepEqual(stuck.stuck, ['example']);
  assert.equal('stuck' in old, false);
});

test('addRep fills defaults and keeps reps in the order they were added', () => {
  const store = fixedStore();
  store.addRep({ kind: 'coding', itemId: 'c-1' });
  store.addRep({ kind: 'repo', itemId: 'r-1', createdAt: 5 });

  const reps = store.listReps();
  assert.deepEqual(reps.map((rep) => rep.id), ['rep-1', 'rep-2']);
  assert.deepEqual(reps[0], {
    id: 'rep-1', createdAt: 1_000_000, kind: 'coding', level: 1, itemId: 'c-1',
    events: [], answers: {}, mark: null,
  });
  assert.equal(reps[1].createdAt, 5);
});

test('addRep rejects an unknown kind, an unknown mark and a duplicate id', () => {
  const store = fixedStore();
  assert.throws(() => store.addRep({ kind: 'essay' }), TypeError);
  assert.throws(() => store.addRep({ kind: 'coding', mark: 'great' }), TypeError);
  store.addRep({ kind: 'coding', id: 'same' });
  assert.throws(() => store.addRep({ kind: 'coding', id: 'same' }), /already exists/);
  assert.equal(store.listReps().length, 1);
});

test('updateRep merges changes, persists them and leaves other reps alone', () => {
  const storage = memoryStorage();
  const store = fixedStore(storage);
  store.addRep({ kind: 'coding', events: [{ type: 'shown', at: 0 }] });
  store.addRep({ kind: 'coding' });

  const updated = store.updateRep('rep-1', {
    events: [{ type: 'shown', at: 0 }, { type: 'step', step: 1, at: 1500 }],
    mark: 'matched',
  });
  assert.equal(updated.mark, 'matched');
  assert.equal(updated.events.length, 2);

  const [first, second] = createStore(storage).listReps();
  assert.deepEqual(first, updated);
  assert.equal(second.mark, null);
});

test('updateRep never changes the id or the creation time', () => {
  const store = fixedStore();
  store.addRep({ kind: 'coding' });
  const updated = store.updateRep('rep-1', { id: 'other', createdAt: 1, level: 2 });
  assert.equal(updated.id, 'rep-1');
  assert.equal(updated.createdAt, 1_000_000);
  assert.equal(updated.level, 2);
});

test('updateRep returns null for an unknown id and rejects a bad mark', () => {
  const store = fixedStore();
  store.addRep({ kind: 'coding' });
  assert.equal(store.updateRep('missing', { mark: 'matched' }), null);
  assert.throws(() => store.updateRep('rep-1', { mark: 'nearly' }), TypeError);
  assert.equal(store.listReps()[0].mark, null);
});

test('a damaged stored value reads as no reps instead of throwing', () => {
  for (const raw of ['not json', '{"a":1}', 'null']) {
    const storage = memoryStorage();
    storage.setItem(STORAGE_KEY, raw);
    assert.deepEqual(createStore(storage).listReps(), []);
  }
});

test('listReps returns a copy, so changing it does not change storage', () => {
  const store = fixedStore();
  store.addRep({ kind: 'coding' });
  store.listReps()[0].mark = 'matched';
  assert.equal(store.listReps()[0].mark, null);
});

test('removeReps deletes only the given ids and returns how many went', () => {
  const storage = memoryStorage();
  const store = fixedStore(storage);
  store.addRep({ kind: 'coding' });
  store.addRep({ kind: 'coding' });
  store.addRep({ kind: 'repo' });
  assert.equal(store.removeReps(['rep-1', 'rep-3', 'missing']), 2);
  assert.deepEqual(createStore(storage).listReps().map((rep) => rep.id), ['rep-2']);
  assert.equal(store.removeReps(['missing']), 0);
  assert.equal(store.listReps().length, 1);
});

test('clearReps deletes every rep and returns how many there were', () => {
  const storage = memoryStorage();
  const store = fixedStore(storage);
  store.addRep({ kind: 'coding' });
  store.addRep({ kind: 'repo' });
  assert.equal(store.clearReps(), 2);
  assert.deepEqual(createStore(storage).listReps(), []);
  assert.equal(store.clearReps(), 0);
});
