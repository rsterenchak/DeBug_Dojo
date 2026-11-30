// Site integrity checks. There is no build step, so the files in the repo are
// exactly what the browser gets: a path that points at nothing ships as a
// broken page. These tests catch that before a change merges.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');

// Every src="" and href="" value in index.html.
const references = [...html.matchAll(/\b(?:src|href)="([^"]+)"/g)].map((m) => m[1]);

// A local reference is anything that is not a full URL, an in-page anchor,
// or a data/mailto link.
const isLocal = (ref) => !/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref);

test('index.html references at least one stylesheet and one script', () => {
  assert.ok(references.some((ref) => ref.endsWith('.css')), 'no stylesheet found');
  assert.ok(references.some((ref) => ref.endsWith('.js')), 'no script found');
});

test('every local file index.html references exists', () => {
  for (const ref of references.filter(isLocal)) {
    const path = ref.split(/[?#]/)[0];
    assert.ok(existsSync(join(root, path)), `index.html references a missing file: ${ref}`);
  }
});

test('local references are relative, so the site works from a sub-path and from a root', () => {
  for (const ref of references.filter(isLocal)) {
    assert.ok(!ref.startsWith('/'), `use a relative path instead of ${ref}`);
  }
});
