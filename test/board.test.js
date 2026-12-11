import test from 'node:test';
import assert from 'node:assert/strict';
import { SPHERES, TERRITORIES, SEAS, LINKS } from '../js/board-data.js';
import { SPACES, neighbors, adjacent, linkType, combatSituation, SPHERE_TERRITORIES } from '../js/board.js';

test('board has 18 spheres, each with one capital territory', () => {
  assert.equal(SPHERES.length, 18);
  for (const s of SPHERES) {
    const caps = SPHERE_TERRITORIES[s.id].filter((id) => SPACES.get(id).capital);
    assert.equal(caps.length, 1, `${s.id} capitals`);
  }
});

test('links reference real spaces and are not duplicated', () => {
  const seen = new Set();
  for (const [a, b, type] of LINKS) {
    assert.ok(SPACES.has(a) && SPACES.has(b), `${a}-${b}`);
    assert.ok(['land', 'strait', 'sea', 'coast', 'wrap'].includes(type));
    const key = [a, b].sort().join('|');
    assert.ok(!seen.has(key), `duplicate ${key}`);
    seen.add(key);
  }
});

test('link types match the space kinds', () => {
  for (const [a, b, type] of LINKS) {
    const ka = SPACES.get(a).kind;
    const kb = SPACES.get(b).kind;
    if (type === 'land' || type === 'strait') assert.ok(ka === 'land' && kb === 'land', `${a}-${b}`);
    if (type === 'sea' || type === 'wrap') assert.ok(ka === 'sea' && kb === 'sea', `${a}-${b}`);
    if (type === 'coast') assert.notEqual(ka, kb, `${a}-${b}`);
  }
});

test('every space is reachable from every other', () => {
  const start = TERRITORIES[0].id;
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) for (const n of neighbors(queue.shift())) if (!seen.has(n)) { seen.add(n); queue.push(n); }
  assert.equal(seen.size, TERRITORIES.length + SEAS.length);
});

test('every sea zone touches land or another sea; every island has a coast', () => {
  for (const s of SEAS) assert.ok(neighbors(s.id).length >= 2, s.id);
  for (const id of ['ice', 'gbr', 'mad', 'nzl', 'jap', 'twn', 'phi', 'png', 'car']) {
    assert.ok(neighbors(id).some((n) => SPACES.get(n).kind === 'sea'), id);
  }
});

test('known adjacencies', () => {
  assert.ok(adjacent('fra', 'ger'));
  assert.equal(linkType('bkn', 'tur'), 'strait');
  assert.equal(linkType('npac', 'alaska'), 'coast');
  assert.ok(adjacent('epac', 'phil'));
  assert.ok(!adjacent('gbr', 'fra'));
});

test('combat situation sets the special dice', () => {
  assert.equal(combatSituation('fra', 'ger').specialDice, 1);
  assert.equal(combatSituation('fra', 'wmed').specialDice, 1);
  assert.equal(combatSituation('wmed', 'emed').specialDice, 0);
  assert.equal(combatSituation('wmed', 'fra').specialDice, 2);
});
