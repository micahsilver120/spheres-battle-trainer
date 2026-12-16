import test from 'node:test';
import assert from 'node:assert/strict';
import { targets } from '../tools/targets.mjs';
import { tracker } from '../tools/track.mjs';
import { newGame, applyAction, activeFaction, aiAction } from '../js/engine/index.js';

test('what to learn: estimates soon after a position, mixed with the final result', () => {
  const g = { out: [2, 0], vals: [[10, 0, 1], [20, 1, 0.5], [30, 0, 1.5]] };
  const goal = targets(g, 0.8);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(goal(25, 0), 0.8 * 2 + 0.2 * 1.5);
  near(goal(5, 0), 0.8 * 1.9 + 0.2 * 1);
  near(goal(5, 1), 0.2 * 0.5);
  near(goal(31, 0), 2); // nothing after it: the result
  near(targets({ out: [2, 0] }, 0.8)(undefined, 1), 0); // games without estimates
  near(targets({ out: g.out, vals: [[10, 0, 1]] }, 1)(0, 0), 2); // blend 1: the result only
});

test('game tracking: every card drawn is accounted for, attacks and rounds are kept', () => {
  for (const seed of [1, 2, 3]) {
    const g = newGame({ players: [0, 1, 2, 0, 1, 2], seed });
    const t = tracker(g); const starts = { ...g.cardHolder }; const drawn = new Set(); let attacks = 0;
    while (g.phase !== 'over') {
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      const a = aiAction(g, () => true);
      if (a.type === 'attack') attacks++;
      t.before(a); applyAction(g, a); t.after(a);
      for (const h of Object.values(g.cards.hands)) for (const c of h) drawn.add(c.id);
    }
    const r = t.done();
    r.starts.forEach((id, f) => assert.equal(starts[id], f));
    assert.equal(r.rounds.length, g.round);
    assert.equal(r.attacks.length, attacks);
    assert.ok(r.attacks.every((a) => a.length === 10 && a[4] >= 1));
    assert.ok(r.cards.length >= drawn.size);
    const left = Object.values(g.cards.hands).reduce((s, h) => s + h.length, 0);
    assert.equal(r.cards.filter((c) => c[4] === 'held').length, left);
  }
});
