// The unseen-item queue. An opening is spent once it has been seen, so the app
// serves items no rep has used yet instead of letting the user browse a bank.
// Both functions are pure: they read the item list from content.js and the rep
// records from store.js and keep no state of their own.

// Below this many unseen items at a kind and level, the UI warns that the
// supply is running low.
export const LOW_SUPPLY = 5;

// Items of `kind` at `level` that no rep has used, in content order. An item
// counts as seen once any rep names it, whether or not that rep was finished.
function unseen(items, reps, kind, level) {
  const seen = new Set(reps.map((rep) => rep.itemId).filter((id) => id !== null && id !== undefined));
  return items.filter((item) => item.kind === kind && item.level === level && !seen.has(item.id));
}

// The next item to serve, or null when every item at this kind and level has
// been seen. It never falls back to a repeat.
export function nextItem(items, reps, kind, level) {
  return unseen(items, reps, kind, level)[0] ?? null;
}

// How many unseen items are left at this kind and level.
export function remaining(items, reps, kind, level) {
  return unseen(items, reps, kind, level).length;
}
