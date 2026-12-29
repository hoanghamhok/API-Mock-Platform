import assert from 'node:assert/strict';
import test from 'node:test';
import { findFreeSlug, toSlug } from './slug';

test('toSlug drops accents and symbols', () => {
  assert.equal(toSlug('  Đồ ăn & Nước uống! '), 'do-an-nuoc-uong');
  assert.equal(toSlug('日本'), '');
});

test('findFreeSlug counts up until a slug is free', async () => {
  const taken = new Set(['team', 'team-2']);
  assert.equal(await findFreeSlug('Team', 'x', async (slug) => taken.has(slug)), 'team-3');
  assert.equal(await findFreeSlug('日本', 'workspace', async () => false), 'workspace');
});
