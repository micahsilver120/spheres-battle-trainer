import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, playerOf, CARD_KINDS } from '../js/engine/index.js';
import { mixedAction } from '../js/engine/search.js';
import { stepIns, ownChoices, finishCard } from '../js/engine/choices.js';
import { Net, setValueNet, featureCount } from '../js/engine/nn.js';

const all = () => true;
const few = { playouts: 6 };
const net = () => setValueNet(new Net([featureCount('original'), 8, 1], 3));
const toTurn = (g) => { for (let i = 0; i < 500 && !(g.phase === 'actions' && g.turn); i++) { if (g.phase === 'actions') activeFaction(g); else applyAction(g, mixedAction(g, all, () => 'rules')); } return g; };
// Hand a player exactly these kinds of card, taken from wherever they are.
function deal(g, player, kinds) {
  const { hands, deck } = g.cards;
  deck.push(...hands[player].splice(0));
  for (const k of kinds) for (const pile of [deck, g.cards.discard, ...Object.values(hands).filter((h) => h !== hands[player])]) {
    const i = pile.findIndex((c) => c.kind === k); if (i >= 0) { hands[player].push(...pile.splice(i, 1)); break; }
  }
  assert.deepEqual(hands[player].map((c) => c.kind), kinds);
}

test('neural players finish whole games on their own card decisions, and every move is legal', () => {
  net(); const how = {};
  for (const [players, seed] of [[[0, 1, 0, 1, 0, 1], 1], [[0, 1, 2, 0, 1, 2], 2], [[0, 1, 2, 3, 4], 3]]) {
    const g = newGame({ players, seed });
    for (let n = 0; g.phase !== 'over'; n++) {
      assert.ok(n < 5000, 'the game does not end');
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      const a = mixedAction(g, all, (p) => (seed === 3 && p === 1 ? 'rules' : 'nn'), false, few);
      how[a.type] = (how[a.type] || 0) + 1;
      applyAction(g, a);
    }
  }
  assert.ok(how.card > 10 && how.stop > 0, JSON.stringify(how));
  setValueNet(null);
});

test('every kind of card is something the neural AI can consider', () => {
  const seen = new Set();
  for (let seed = 1; seed < 60 && seen.size < CARD_KINDS.length; seed++) {
    const g = newGame({ players: [0, 1, 2, 0, 1, 2], seed });
    for (let n = 0; n < 5000 && g.phase !== 'over'; n++) {
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      const mover = g.stack.length ? null : g.phase === 'battle' ? playerOf(g, g.battle.attacker) : g.turn ? playerOf(g, g.turn.faction) : playerOf(g, g.mobilize.order[g.mobilize.index]);
      const cards = [...stepIns(g, all).flatMap((w) => w.cards), ...(mover === null ? [] : ownChoices(g, mover).cards)];
      for (const a of cards) seen.add(g.cards.hands[a.player].find((c) => c.id === a.card).kind);
      applyAction(g, mixedAction(g, all, () => 'rules'));
    }
  }
  assert.deepEqual(CARD_KINDS.filter((k) => !seen.has(k)), []);
});

test('Research is weighed up without peeking: the card to keep is chosen once it is played', () => {
  const g = toTurn(newGame({ players: [0, 1, 0, 1, 0, 1], seed: 5 }));
  const p = playerOf(g, g.turn.faction);
  deal(g, p, ['research']);
  const play = ownChoices(g, p).cards.find((a) => a.type === 'card');
  assert.equal(play.pick, undefined);
  const { ways, known } = finishCard(g, play);
  assert.equal(known, 3);
  assert.ok(ways.every((w) => g.cards.deck.slice(0, 3).some((c) => c.id === w.pick)));
});

test('an opponent may stop a turn with Spark Unrest, a teammate of the mover is never asked', () => {
  const g = toTurn(newGame({ players: [0, 1, 0, 1, 0, 1], seed: 6 }));
  const p = playerOf(g, g.turn.faction);
  deal(g, 1 - p, ['sparkUnrest']);
  const w = stepIns(g, all);
  assert.equal(w.length, 1); assert.equal(w[0].player, 1 - p); assert.equal(w[0].cards[0].type, 'card');
  assert.deepEqual(stepIns(g, (q) => q === p), []);
});

test('on a person\'s move the neural AI only steps in with a card or waits', () => {
  net();
  const g = toTurn(newGame({ players: [0, 1, 0, 1, 0, 1], seed: 7 }));
  const human = playerOf(g, g.turn.faction);
  deal(g, 1 - human, []);
  assert.equal(mixedAction(g, (p) => p !== human, () => 'nn', false, few), null);
  deal(g, 1 - human, ['sparkUnrest']);
  const a = mixedAction(g, (p) => p !== human, () => 'nn', false, few);
  assert.ok(a === null || (a.type === 'card' && a.player === 1 - human));
  setValueNet(null);
});
