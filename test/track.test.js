import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, totalUnits } from '../js/engine/index.js';
import { mixedAction } from '../js/engine/search.js';
import { tracker } from '../tools/track.mjs';

test('the record of a game has land, armies, cards and attack losses for every round', () => {
  let losses = 0;
  for (const seed of [1, 2, 3]) {
    const g = newGame({ players: [0, 1, 2, 0, 1, 2], seed }); const t = tracker(g);
    while (g.phase !== 'over') {
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      const a = mixedAction(g, () => true, () => 'rules');
      t.before(a); applyAction(g, a); t.after(a);
    }
    const r = t.done();
    assert.equal(r.forces.length, r.rounds.length);
    assert.deepEqual(r.forces.at(-1).map(([land, sea]) => land + sea), g.factions.map((f) => totalUnits(g, f.id)));
    assert.ok(r.attacks.length > 0 && r.cards.length > 0);
    for (const x of r.attacks) {
      assert.equal(x.length, 10);
      const [, , , , att, def, , taken, lostA, lostD] = x;
      assert.ok(lostA <= att && lostD <= def, JSON.stringify(x));
      if (taken) assert.equal(lostD, def, JSON.stringify(x)); // a taken space has no defenders left
      losses += lostA + lostD;
    }
  }
  assert.ok(losses > 0);
});
