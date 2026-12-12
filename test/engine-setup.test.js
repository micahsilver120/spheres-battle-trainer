import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame, roundsFor, productionUnits, production, mobilizationCount, placementOrder, startMobilization,
  placeUnits, mobilizingFaction, cloneState, spheresOf, unitsOn,
} from '../js/engine/game.js';
import { getBoard } from '../js/board.js';

const { CAPITALS, SPHERE_TERRITORIES } = getBoard('original');

test('production chart: units = floor(production / 3) + 1, capped at 49', () => {
  const chart = { 0: 1, 2: 1, 3: 2, 6: 3, 30: 11, 33: 12, 39: 14, 45: 16, 48: 17, 49: 17, 60: 17 };
  for (const [p, u] of Object.entries(chart)) assert.equal(productionUnits(Number(p)), u, `production ${p}`);
});

test('game length by faction count', () => {
  assert.equal(roundsFor(5), 6);
  assert.equal(roundsFor(7), 6);
  assert.equal(roundsFor(8), 5);
  assert.equal(roundsFor(4, true), 6);
});

test('setup: each faction starts with 3 units on a distinct capital and holds its card', () => {
  const g = newGame({ players: [0, 1, 2, 3, 4, 5], seed: 42 });
  const caps = Object.keys(g.spaces);
  assert.equal(caps.length, 6);
  assert.equal(new Set(caps).size, 6);
  for (const c of caps) {
    assert.ok(CAPITALS.includes(c));
    assert.equal(g.spaces[c].units, 3);
    assert.equal(g.cardHolder[c], g.spaces[c].owner);
  }
  assert.equal(g.rounds, 6);
});

test('setup is reproducible from the seed', () => {
  const a = newGame({ players: [0, 1, 0, 1], seed: 7 });
  const b = newGame({ players: [0, 1, 0, 1], seed: 7 });
  assert.deepEqual(a, b);
  const c = newGame({ players: [0, 1, 0, 1], seed: 8 });
  assert.notDeepEqual(a.spaces, c.spaces);
});

test('start choice callback picks between the two cards drawn', () => {
  const seen = [];
  newGame({ players: [0, 1, 2], seed: 3, chooseStart: (f, cards) => { seen.push(cards); return cards[1]; } });
  assert.equal(seen.length, 3);
  for (const pair of seen) assert.equal(pair.length, 2);
});

test('round 1 turn deck: 2 cards per faction', () => {
  const g = newGame({ players: [0, 1, 2, 3, 4], seed: 1 });
  assert.equal(g.deck.length, 10);
  for (let f = 0; f < 5; f++) assert.equal(g.deck.filter((x) => x === f).length, 2);
});

test('mobilization count: production units + start cards + spheres', () => {
  const g = newGame({ players: [0, 1], seed: 1, starts: ['wrus', 'bra'] });
  // Moscow alone: production 4 -> 2 units, +1 start card.
  assert.equal(production(g, 0), 4);
  assert.equal(mobilizationCount(g, 0), 3);
  // Give faction 1 the whole South America sphere.
  for (const id of SPHERE_TERRITORIES.sam) g.spaces[id] = { owner: 1, units: 1 };
  assert.deepEqual(spheresOf(g, 1), ['sam']);
  const p = production(g, 1);
  assert.equal(mobilizationCount(g, 1), Math.floor(p / 3) + 1 + 1 + 1);
});

test('placement order: higher production first', () => {
  const g = newGame({ players: [0, 1], seed: 1, starts: ['wrus', 'bra'] });
  for (const id of SPHERE_TERRITORIES.sam) g.spaces[id] = { owner: 1, units: 1 };
  assert.deepEqual(placementOrder(g), [1, 0]);
});

test('ties in placement order are broken by a roll and stay reproducible', () => {
  // Moscow and Tokyo: both production 4, no oil, one capital each.
  const firsts = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const g = newGame({ players: [0, 1], seed, starts: ['wrus', 'jap'] });
    const a = placementOrder(cloneState(g));
    assert.deepEqual(placementOrder(cloneState(g)), a);
    firsts.add(a[0]);
  }
  assert.equal(firsts.size, 2);
});

test('mobilization places units only on own territories, then deals the next deck', () => {
  const g = newGame({ players: [0, 1], seed: 2, starts: ['wrus', 'bra'] });
  g.round = 2;
  startMobilization(g);
  const first = mobilizingFaction(g);
  const home = first === 0 ? 'wrus' : 'bra';
  const away = first === 0 ? 'bra' : 'wrus';
  assert.throws(() => placeUnits(g, away, 1));
  assert.throws(() => placeUnits(g, 'natl', 1));
  const n = g.mobilize.remaining;
  assert.throws(() => placeUnits(g, home, n + 1));
  placeUnits(g, home, n);
  assert.equal(unitsOn(g, home), 3 + n);
  const second = mobilizingFaction(g);
  assert.notEqual(second, first);
  placeUnits(g, second === 0 ? 'wrus' : 'bra', g.mobilize.remaining);
  assert.equal(g.phase, 'actions');
  assert.ok(g.deck.length >= 4);
});

test('a game can use the updated board', () => {
  const g = newGame({ players: [0, 1, 2, 3, 4, 5], seed: 4, board: 'updated' });
  assert.equal(g.board, 'updated');
  const caps = getBoard('updated').CAPITALS;
  assert.equal(caps.length, 20);
  for (const id of Object.keys(g.spaces)) assert.ok(caps.includes(id));
});

test('oil: at most 7 extra turn cards, however many oil fields a faction holds', async () => {
  const { buildTurnDeck } = await import('../js/engine/game.js');
  const B = getBoard('original');
  const oil = [...B.SPACES.values()].filter((s) => s.kind === 'land' && s.oil).map((s) => s.id);
  assert.ok(oil.length > 7, 'the board has more than 7 oil fields');
  const s = newGame({ players: [0, 1], seed: 1 });
  s.round = 2;
  for (const id of oil) s.spaces[id] = { owner: 0, units: 1 };
  const deck = buildTurnDeck(s) || s.deck;
  assert.equal(deck.filter((f) => f === 0).length, 2 + 7);
});
