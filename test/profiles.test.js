import test from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const { db, recordPastGame, excludeGame, findProfile, eloOf, recordVsAI } = await import('../js/profiles.js');
const person = (name) => ({ name, type: 'human', level: null });
const easy = { name: 'Easy AI', type: 'ai', level: 'low' };

test('finished games typed in by hand move the ratings and can be taken back', () => {
  recordPastGame([person('Ann'), easy], [1, 2], 3);
  const ann = findProfile('ann'); const first = eloOf(ann);
  assert.ok(first > 1000); assert.equal(ann.rating.games, 1);
  assert.deepEqual(recordVsAI(ann.id).low, { games: 1, beat: 1, lostTo: 0 });
  const id = recordPastGame([person(' ann '), person('Bob')], [1, 2], 3);
  assert.equal(Object.keys(db.profiles).length, 2);
  assert.ok(eloOf(ann) > first && eloOf(findProfile('Bob')) < 1000);
  assert.deepEqual(db.games.at(-1).factions, [0, 1, 0, 1, 0, 1]);
  assert.ok(!JSON.stringify(Object.values(db.games.at(-1))).includes('undefined'));
  assert.ok(excludeGame(id)); assert.equal(eloOf(ann), first); assert.equal(eloOf(findProfile('Bob')), 1000);
});

test('a game typed in by hand needs real, different names', () => {
  const n = db.games.length;
  assert.throws(() => recordPastGame([person(''), easy], [1, 2], 3), /name/);
  assert.throws(() => recordPastGame([person('Player 1'), easy], [1, 2], 3), /name/);
  assert.throws(() => recordPastGame([person('Ann'), person('ANN')], [1, 2], 3), /twice/);
  assert.throws(() => recordPastGame([easy, easy], [1, 2], 3), /person/);
  assert.equal(db.games.length, n);
});
