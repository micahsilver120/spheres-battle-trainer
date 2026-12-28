import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, newTurn, aiPause } from '../js/engine/index.js';

// Player 0 is the computer, player 1 a person (and player 2, when there is one, the computer).
const isAI = (p) => p !== 1;
function position(spaces, { f = 0, players = [0, 1] } = {}) {
  const g = newGame({ players, seed: 3, starts: ['wrus', 'bra', 'jap', 'eau'].slice(0, players.length) });
  g.spaces = {};
  for (const [id, owner, units] of spaces) g.spaces[id] = { owner, units };
  g.cardHolder = {};
  g.deck = [];
  g.phase = 'actions'; g.mobilize = null;
  for (const p of Object.keys(g.cards.hands)) g.cards.hands[p] = [];
  g.turn = newTurn(f);
  return g;
}
let id = 900;
const give = (g, p, kind) => { const c = { id: id++, kind }; g.cards.hands[p].push(c); return c.id; };
const kinds = (w, p = 1) => w.options[p].map((o) => o.kind);

test('Spark Unrest: a pause before each AI turn, none without the card or on a person\'s turn', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 2]]);
  assert.equal(aiPause(g, isAI), null);
  give(g, 1, 'sniper'); give(g, 0, 'sparkUnrest');
  assert.equal(aiPause(g, isAI), null, 'a card that does not fit, or one the AI holds');
  const c = give(g, 1, 'sparkUnrest');
  const w = aiPause(g, isAI);
  assert.equal(w.reason, 'turn');
  assert.deepEqual(kinds(w), ['sparkUnrest']);
  g.drawn++;
  assert.notEqual(aiPause(g, isAI).key, w.key, 'the next AI turn asks again');
  applyAction(g, { type: 'card', player: 1, card: c });
  assert.equal(g.turn, null, 'their turn is over');
  g.turn = newTurn(1);
  give(g, 1, 'sparkUnrest');
  assert.equal(aiPause(g, isAI), null, 'my own turn');
});

test('A declared AI attack: Spark Unrest for anyone, Anti-Air for the defender, once per attack', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 2], ['ita', 2, 2]], { players: [0, 1, 2] });
  give(g, 1, 'antiAir'); give(g, 1, 'heavyArmor');
  assert.equal(aiPause(g, isAI), null, 'Anti-Air waits for an attack');
  const other = structuredClone(g);
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  assert.deepEqual(kinds(aiPause(g, isAI)), ['antiAir']);
  applyAction(g, { type: 'roll' });
  assert.equal(aiPause(g, isAI), null, 'rolled: that is the losses window');
  applyAction(other, { type: 'attack', from: 'fra', to: 'ita' });
  assert.equal(aiPause(other, isAI), null, 'not my territory');
  give(other, 1, 'sparkUnrest');
  assert.deepEqual(kinds(aiPause(other, isAI)), ['sparkUnrest']);
});

test('Sub Strike: a pause after an AI moves to sea, not after a move on land', () => {
  const g = position([['gbr', 0, 5], ['fra', 0, 3], ['ger', 1, 2]]);
  give(g, 1, 'subStrike');
  assert.equal(aiPause(g, isAI), null);
  const land = structuredClone(g);
  applyAction(g, { type: 'move', from: 'gbr', to: 'north', units: 3 });
  assert.equal(aiPause(g, isAI).reason, 'sea');
  applyAction(land, { type: 'move', from: 'fra', to: 'ita', units: 1 });
  assert.equal(aiPause(land, isAI), null);
});

test('Mobilization cards: one pause, before the last faction places, if that is the AI\'s', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 2]]);
  g.phase = 'mobilize'; g.turn = null;
  g.mobilize = { order: [0, 1], index: 0, remaining: 2, placedAny: false };
  give(g, 1, 'ceaseFire');
  assert.equal(aiPause(g, isAI), null, 'my own placing is still to come');
  g.mobilize.order = [1, 0];
  assert.equal(aiPause(g, isAI), null, 'I am placing now');
  g.mobilize.index = 1;
  assert.equal(aiPause(g, isAI).reason, 'mobilize');
  g.cards.hands[1] = [{ id: 1, kind: 'draft' }];
  assert.equal(aiPause(g, isAI), null, 'Draft is for my own placing');
});
