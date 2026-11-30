// Rep records, kept as one JSON array in local storage.
//
// Every rep is its own record with an id and a creation time. Nothing derived
// (streak, time-to-start, level) is stored here: stats.js recalculates those
// from the records, so two devices' histories can later be merged as two lists.
//
// A record looks like:
//   {
//     id:        'rep-…',                    unique per rep
//     createdAt: 1764500000000,              epoch milliseconds
//     kind:      'coding' | 'repo',
//     level:     1 | 2 | 3,
//     itemId:    'c-014',                    the item from the content files
//     events:    [{ type, at, ... }],         in the order they happened
//     answers:   { ... },                    whatever the user typed, by step
//     stuck:     ['example'],                optional; the answer names of the
//                                           steps committed with "I'm stuck",
//                                           whose answers are saved empty
//     mark:      null | 'matched' | 'partly' | 'missed'
//   }
//
// Event types, each with an `at` timestamp in epoch milliseconds:
//   { type: 'shown' }                       the statement or bug report appeared
//   { type: 'step', step: 1 }               a step was committed (repeatable,
//                                           since going back a step is allowed)
//   { type: 'source', source: 'tests' }     a repo source was opened; the first
//                                           one is the scored answer, the rest
//                                           keep their order for the review
//   { type: 'review' }                      the review was opened

export const KINDS = ['coding', 'repo'];
export const MARKS = ['matched', 'partly', 'missed'];
export const STORAGE_KEY = 'debugdojo.reps';

// Fields a caller may never change after a rep is created.
const FIXED_FIELDS = ['id', 'createdAt'];

function defaultId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
    return `rep-${globalThis.crypto.randomUUID()}`;
  }
  return `rep-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function checkKind(kind) {
  if (!KINDS.includes(kind)) {
    throw new TypeError(`Unknown rep kind: ${kind}`);
  }
}

function checkMark(mark) {
  if (mark !== null && !MARKS.includes(mark)) {
    throw new TypeError(`Unknown self-mark: ${mark}`);
  }
}

// Build a store over `storage`, anything with getItem and setItem (the
// browser's localStorage, or a plain stand-in in tests). `now` and `makeId`
// can be replaced so tests get predictable times and ids.
export function createStore(storage, { key = STORAGE_KEY, now = () => Date.now(), makeId = defaultId } = {}) {
  // A missing, unreadable or non-array value reads as no reps rather than
  // throwing, so one bad write never locks the app out of its own history.
  function read() {
    const raw = storage.getItem(key);
    if (raw === null || raw === undefined) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function write(reps) {
    storage.setItem(key, JSON.stringify(reps));
  }

  // Save a new rep and return the stored record. `id` and `createdAt` are
  // filled in when the caller leaves them out.
  function addRep(fields) {
    const rep = {
      id: fields.id ?? makeId(),
      createdAt: fields.createdAt ?? now(),
      kind: fields.kind,
      level: fields.level ?? 1,
      itemId: fields.itemId ?? null,
      events: Array.isArray(fields.events) ? [...fields.events] : [],
      answers: fields.answers ? { ...fields.answers } : {},
      mark: fields.mark ?? null,
    };
    // Reps saved before stuck steps were recorded have no list, and keep none.
    if (Array.isArray(fields.stuck)) rep.stuck = [...fields.stuck];
    checkKind(rep.kind);
    checkMark(rep.mark);

    const reps = read();
    if (reps.some((existing) => existing.id === rep.id)) {
      throw new Error(`A rep with id ${rep.id} already exists`);
    }
    reps.push(rep);
    write(reps);
    return rep;
  }

  // Merge `changes` into the rep with `id` and return the updated record, or
  // null when no rep has that id. The id and creation time cannot change.
  function updateRep(id, changes) {
    const reps = read();
    const index = reps.findIndex((rep) => rep.id === id);
    if (index === -1) return null;

    const updated = { ...reps[index] };
    for (const [field, value] of Object.entries(changes)) {
      if (FIXED_FIELDS.includes(field)) continue;
      updated[field] = value;
    }
    checkKind(updated.kind);
    checkMark(updated.mark);

    reps[index] = updated;
    write(reps);
    return updated;
  }

  // Every stored rep, in the order they were added.
  function listReps() {
    return read();
  }

  // Delete the reps whose ids are in `ids` and return how many went. Ids with
  // no rep are ignored; storage is left alone when nothing matches.
  function removeReps(ids) {
    const doomed = new Set(ids);
    const reps = read();
    const kept = reps.filter((rep) => !doomed.has(rep.id));
    const removed = reps.length - kept.length;
    if (removed > 0) write(kept);
    return removed;
  }

  // Delete every rep and return how many there were.
  function clearReps() {
    const removed = read().length;
    write([]);
    return removed;
  }

  return { addRep, updateRep, listReps, removeReps, clearReps };
}
