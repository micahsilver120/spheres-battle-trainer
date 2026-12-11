import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, aiAction, legalActions } from '../js/engine/index.js';

// Play a whole game with every faction run by the AI.
export function aiGame(seed, players, board = 'original') {
  const g = newGame({ players, seed, board });
  const all = () => true;
  for (let i = 0; i < 50000; i++) {
    if (g.phase === 'over') return g;
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    const a = aiAction(g, all);
    if (!a) throw new Error(`AI had no move: ${g.phase} ${JSON.stringify(legalActions(g))}`);
    applyAction(g, a);
  }
  throw new Error('game did not finish');
}

test('AI-only games finish on both boards', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = aiGame(seed, seed % 2 ? [0, 1, 2, 3] : [0, 1, 0, 1], seed % 3 ? 'original' : 'updated');
    assert.equal(g.phase, 'over');
  }
});

test('the AI attacks and takes territory', () => {
  const g = aiGame(7, [0, 1, 2]);
  const attacks = g.log.filter((l) => / attacks /.test(l)).length;
  const taken = g.log.filter((l) => / takes /.test(l)).length;
  assert.ok(attacks > 0, 'some attacks');
  assert.ok(taken > 0, 'some captures');
});

test('the AI waits for a human', () => {
  const g = newGame({ players: [0, 1], seed: 3 });
  activeFaction(g);
  const humanTurn = g.factions[g.turn.faction].player;
  assert.equal(aiAction(g, (p) => p !== humanTurn), null);
});
