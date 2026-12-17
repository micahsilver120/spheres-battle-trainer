import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { isOwner } from '../js/online/owner.js';

test('only the owner\'s email counts as the owner', async () => {
  const mark = createHash('sha256').update('owner@example.com').digest('hex');
  assert.equal(await isOwner({ email: ' Owner@Example.com ' }, mark), true);
  for (const u of [null, {}, { email: '' }, { email: 'other@example.com' }]) assert.equal(await isOwner(u, mark), false);
  assert.equal(await isOwner({ email: 'owner@example.com' }), false); // the real one is someone else
});
