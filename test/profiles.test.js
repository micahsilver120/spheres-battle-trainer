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

const { linkUser, profileOfUser, addPerson, setEmail, mergeProfiles, recordGame } = await import('../js/profiles.js');
const reset = () => { db.profiles = {}; db.games = []; };
const at = (n) => { db.games.at(-1).date = `2026-01-0${n}T00:00:00.000Z`; };

test('a typed name can be moved onto the Google account, with the rating it would have had', () => {
  reset();
  // What it should end up as: all three games under one name.
  for (const [s, n] of [[[person('Me'), easy], 1], [[person('Me'), person('Sue')], 2], [[easy, person('Me')], 3]]) { recordPastGame(s, [1, 2], 3); at(n); }
  const want = { ...findProfile('Me').rating };
  reset();
  const me = linkUser({ id: 'u1', name: 'Me Myself', email: 'Me@Example.com' });
  assert.equal(me.email, 'me@example.com');
  recordPastGame([person('Me Myself'), easy], [1, 2], 3); at(1);
  recordPastGame([person('memo'), person('Sue')], [1, 2], 3); at(2);
  recordPastGame([easy, person('Me Myself')], [1, 2], 3); at(3);
  const sue = { ...findProfile('Sue').rating };
  assert.ok(mergeProfiles(findProfile('memo').id, me.id));
  assert.ok(Math.abs(me.rating.mu - want.mu) < 1e-9 && Math.abs(me.rating.sigma - want.sigma) < 1e-9); assert.equal(me.rating.games, 3);
  assert.deepEqual(findProfile('Sue').rating, sue);
  assert.equal(findProfile('MEMO'), me); // the old name still finds them
  assert.ok(db.games.every((g) => g.seats.some((s) => s.profileId === me.id)));
  assert.ok(excludeGame(db.games[2].id)); assert.equal(me.rating.games, 2);
});

test('games rated on another device stay in the rating when a profile is moved in', () => {
  reset();
  const me = linkUser({ id: 'u1', name: 'Me', email: 'me@example.com' });
  me.rating = { mu: 30, sigma: 3, games: 12 }; // came from the cloud
  recordPastGame([person('typo'), easy], [1, 2], 3);
  mergeProfiles(findProfile('typo').id, me.id);
  assert.ok(me.rating.mu > 30 && me.rating.sigma < 3); assert.equal(me.rating.games, 13);
});

test('two people in one game, or two accounts, are never merged', () => {
  reset();
  recordPastGame([person('A'), person('B')], [1, 2], 3);
  assert.throws(() => mergeProfiles(findProfile('A').id, findProfile('B').id), /same game/);
  const a = linkUser({ id: 'ua', name: 'A', email: 'a@x.com' }); const c = linkUser({ id: 'uc', name: 'C', email: 'c@x.com' });
  assert.throws(() => mergeProfiles(a.id, c.id), /different accounts/);
});

test('people are found by account first, then email, then name', () => {
  reset();
  const s = addPerson('Sue', 'sue@x.com');
  assert.equal(linkUser({ id: 'us', name: 'Susan Q', email: 'SUE@x.com' }), s);
  assert.equal(profileOfUser('us'), s);
  const other = linkUser({ id: 'us2', name: 'Sue', email: 'other@x.com' }); // same name, someone else
  assert.notEqual(other, s); assert.equal(other.name, 'Sue (2)');
  assert.throws(() => addPerson('Bo', 'sue@x.com'), /already has that email/);
  assert.throws(() => addPerson('Sue', 'x@x.com'), /another email/);
  assert.throws(() => addPerson('Cy', 'nonsense'), /look right/); assert.equal(findProfile('Cy'), null);
  setEmail(addPerson('Di').id, 'di@x.com'); assert.equal(findProfile('Di').email, 'di@x.com');
});

test('an online game is rated for the account, whatever name it shows', () => {
  reset();
  const me = linkUser({ id: 'u1', name: 'Me', email: 'me@x.com' });
  const g = { board: 'original', players: 2, factions: [0, 1, 0, 1, 0, 1].map((player, id) => ({ id, player })), round: 5, spaces: {}, cardHolder: {}, winner: null };
  const r = recordGame(g, [{ ...person('Nickname'), uid: 'u1' }, { ...person('Pat'), uid: 'u2' }], null, 'room-1');
  assert.equal(r[0].profileId, me.id); assert.equal(profileOfUser('u2').name, 'Pat'); assert.equal(findProfile('Nickname'), null);
  assert.ok(!JSON.stringify(db.games).includes('@')); // emails never go out with a game
});
