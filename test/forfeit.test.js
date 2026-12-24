import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, aiAction, playerPlaces, cloneState } from '../js/engine/index.js';

const start = (players) => { const g = newGame({ players, seed: 4 }); activeFaction(g); return g; };

test('1 vs 1: giving up ends the game and the other player wins', () => {
  const g = start([0, 1, 0, 1, 0, 1]);
  applyAction(g, { type: 'forfeit', player: 0 });
  assert.equal(g.phase, 'over');
  assert.equal(g.winner.winnerPlayer, 1);
  assert.equal(g.winner.summary, 'Player 1 forfeited: Player 2 wins');
  assert.deepEqual(playerPlaces(g).place, [2, 1]);
  assert.throws(() => applyAction(g, { type: 'forfeit', player: 1 }), /over/);
});

test('giving up while leading still finishes last', () => {
  const g = start([0, 1, 2, 0, 1, 2]);
  const { order } = playerPlaces(g);
  applyAction(g, { type: 'forfeit', player: order[0], end: true });
  assert.equal(g.phase, 'over');
  assert.equal(playerPlaces(g).place[order[0]], 3);
  assert.notEqual(g.winner.winnerPlayer, order[0]);
});

test('with others playing on, the game goes on to its end and who gave up is last', () => {
  const g = start([0, 1, 2, 0, 1, 2]);
  applyAction(g, { type: 'forfeit', player: 1 });
  assert.notEqual(g.phase, 'over');
  assert.throws(() => applyAction(cloneState(g), { type: 'forfeit', player: 1 }), /already/);
  for (let n = 0; n < 50000 && g.phase !== 'over'; n++) {
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    applyAction(g, aiAction(g, () => true));
  }
  assert.equal(g.phase, 'over');
  assert.equal(playerPlaces(g).place[1], 3);
  assert.notEqual(g.winner.winnerPlayer, 1);
});

test('two give up: the first to go is at the bottom, and the last player left wins', () => {
  const g = start([0, 1, 2, 0, 1, 2]);
  applyAction(g, { type: 'forfeit', player: 2 });
  applyAction(g, { type: 'forfeit', player: 0 });
  assert.equal(g.phase, 'over');
  assert.deepEqual(playerPlaces(g).place, [2, 1, 3]);
});
