import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newRating, rateGame, toElo, winChance } from '../js/engine/ratings.js';
import { newGame, playerPlaces } from '../js/engine/index.js';
import { playout, outcome } from '../js/engine/search.js';

test('a game moves ratings by finishing place', () => {
  const r = rateGame([newRating(), newRating(), newRating(), newRating()], [1, 2, 3, 4]);
  assert.ok(r[0].mu > r[1].mu && r[1].mu > r[2].mu && r[2].mu > r[3].mu);
  assert.ok(r[0].mu > 25 && r[3].mu < 25);
  assert.ok(r.every((x) => x.sigma < 25 / 3)); // more certain after a game
  assert.ok(Math.abs(r.reduce((t, x) => t + x.mu, 0) - 100) < 1e-9); // skill is passed around, not created
});

test('tied players get the same rating', () => {
  const r = rateGame([newRating(), newRating(), newRating()], [1, 2, 2]);
  assert.ok(Math.abs(r[1].mu - r[2].mu) < 1e-9);
  assert.ok(r[0].mu > r[1].mu);
});

test('a half-weight game moves ratings about half as far', () => {
  const full = rateGame([newRating(), newRating()], [1, 2]);
  const half = rateGame([newRating(), newRating()], [1, 2], 0.5);
  assert.ok(Math.abs((half[0].mu - 25) / (full[0].mu - 25) - 0.5) < 1e-9);
});

test('repeated wins raise the Elo-scale rating and the win chance', () => {
  let [a, b] = [newRating(), newRating()];
  for (let i = 0; i < 20; i++) [a, b] = rateGame([a, b], i % 3 === 2 ? [2, 1] : [1, 2]); // a wins 2 in 3
  assert.ok(toElo(a) > toElo(b));
  assert.ok(winChance(a, b) > 0.5 && winChance(a, b) < 0.9);
});

test('players are placed by their best faction, then their next best', () => {
  const g = newGame({ players: [0, 1, 0, 1], seed: 3, board: 'original' });
  playout(g, 0);
  const { place, order } = playerPlaces(g);
  assert.equal(place.length, 2);
  assert.deepEqual([...order].sort(), [0, 1]);
  const first = order[0];
  assert.equal(place[first], 1);
  assert.ok(outcome(g, first) >= outcome(g, 1 - first));
});
