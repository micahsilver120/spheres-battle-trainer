import test from 'node:test';
import assert from 'node:assert/strict';
import { getBoard, combatSituation } from '../js/board.js';
import { BOARD_LIST, DEFAULT_BOARD } from '../js/boards/index.js';

test('the original board is the default', () => {
  assert.equal(DEFAULT_BOARD, 'original');
  assert.equal(getBoard().id, 'original');
  assert.deepEqual(BOARD_LIST.map((b) => b.id), ['original', 'updated']);
});

for (const { id } of BOARD_LIST) {
  const B = getBoard(id);

  test(`${id}: every sphere has exactly one capital`, () => {
    for (const s of B.spheres) {
      const caps = B.SPHERE_TERRITORIES[s.id].filter((t) => B.SPACES.get(t).capital);
      assert.equal(caps.length, 1, `${s.id} capitals`);
    }
    assert.equal(B.CAPITALS.length, B.spheres.length);
  });

  test(`${id}: links reference real spaces, match space kinds, and are not duplicated`, () => {
    const seen = new Set();
    for (const [a, b, type] of B.links) {
      assert.ok(B.SPACES.has(a) && B.SPACES.has(b), `${a}-${b}`);
      const ka = B.SPACES.get(a).kind;
      const kb = B.SPACES.get(b).kind;
      if (type === 'land' || type === 'strait') assert.ok(ka === 'land' && kb === 'land', `${a}-${b}`);
      else if (type === 'sea' || type === 'wrap') assert.ok(ka === 'sea' && kb === 'sea', `${a}-${b}`);
      else if (type === 'coast') assert.notEqual(ka, kb, `${a}-${b}`);
      else assert.fail(`unknown link type ${type}`);
      const key = [a, b].sort().join('|');
      assert.ok(!seen.has(key), `duplicate ${key}`);
      seen.add(key);
    }
  });

  test(`${id}: every space is reachable, every sea zone and island is connected`, () => {
    const start = B.territories[0].id;
    const seen = new Set([start]);
    const queue = [start];
    while (queue.length) for (const n of B.neighbors(queue.shift())) if (!seen.has(n)) { seen.add(n); queue.push(n); }
    assert.equal(seen.size, B.territories.length + B.seas.length);
    for (const s of B.seas) assert.ok(B.neighbors(s.id).length >= 2, s.id);
    for (const t of B.territories) assert.ok(B.neighbors(t.id).length >= 1, t.id);
  });

  test(`${id}: territories have a value and a shape`, () => {
    for (const t of B.territories) {
      assert.ok(Number.isInteger(t.value) && t.value >= 1, t.id);
      assert.ok(t.d.startsWith('M'), t.id);
      assert.ok(B.SPHERE_BY_ID[t.sphere], t.id);
    }
  });
}

test('original board: known connections and spheres', () => {
  const B = getBoard('original');
  assert.ok(B.adjacent('fra', 'ger'));
  assert.equal(B.linkType('bkn', 'tur'), 'strait');
  assert.equal(B.linkType('npac', 'alaska'), 'coast');
  assert.ok(!B.adjacent('gbr', 'fra'));
  assert.equal(B.SPACES.get('col').sphere, 'cam');
  assert.equal(B.SPACES.get('ven').sphere, 'cam');
  assert.equal(B.territories.length, 75);
  assert.equal(B.spheres.length, 18);
});

test('updated board: known connections and spheres', () => {
  const B = getBoard('updated');
  assert.equal(B.territories.length, 79);
  assert.equal(B.spheres.length, 20);
  assert.equal(B.seas.length, 25);
  assert.ok(B.adjacent('france', 'germany'));
  assert.equal(B.linkType('greece', 'turkey'), 'strait');
  assert.equal(B.linkType('panama', 'colombia'), 'strait');
  assert.equal(B.SPACES.get('colombia').sphere, B.SPACES.get('mexico').sphere);
  assert.equal(B.SPACES.get('israel').sphere, B.SPACES.get('saudi').sphere);
  assert.ok(B.adjacent('npac', 'alaska') && B.adjacent('npac', 'japan'));
  assert.equal(B.linkType('epac', 'phil'), 'wrap');
});

test('combat situation sets the special dice', () => {
  const B = getBoard('original');
  assert.equal(B.combatSituation('fra', 'ger').specialDice, 1);
  assert.equal(B.combatSituation('fra', 'wmed').specialDice, 1);
  assert.equal(B.combatSituation('wmed', 'emed').specialDice, 0);
  assert.equal(B.combatSituation('wmed', 'fra').specialDice, 2);
  assert.equal(combatSituation(true, false).name, 'Storming the beach');
});
