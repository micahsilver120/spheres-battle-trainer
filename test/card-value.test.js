import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, CARD_KINDS, DECK_SIZE } from '../js/engine/index.js';
import { mixedAction } from '../js/engine/search.js';
import { Net, setValueNet, featureCount } from '../js/engine/nn.js';
import { withCard, withoutCard, chances, compare, cardTrial, mover } from '../tools/card-value.mjs';
import { summarize } from '../tools/cards.mjs';

const all = () => true;
const cardCount = (g) => g.cards.deck.length + g.cards.discard.length + g.cards.table.length + Object.values(g.cards.hands).flat().length;
const net = () => setValueNet(new Net([featureCount('original'), 8, 1], 3));
// Plays a rule AI game and calls see(g, next) before every move.
function walk(seed, see) {
  const g = newGame({ players: [0, 1, 2, 0, 1, 2], seed });
  while (g.phase !== 'over') {
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    const a = mixedAction(g, all, () => 'rules');
    if (see(g, a) === false) return;
    applyAction(g, a);
  }
}

test('a tested card is swapped in without touching the game or the number of cards', () => {
  const g = newGame({ players: [0, 1, 2, 0, 1, 2], seed: 4 }); const before = JSON.stringify(g);
  for (const kind of CARD_KINDS) {
    const { state, card } = withCard(g, 1, kind);
    assert.ok(state.cards.hands[1].some((c) => c.id === card && c.kind === kind));
    assert.equal(cardCount(state), DECK_SIZE);
    const none = withoutCard(state, 1, card);
    assert.ok(!none.cards.hands[1].some((c) => c.id === card));
    assert.equal(cardCount(none), DECK_SIZE);
  }
  assert.equal(JSON.stringify(g), before);
});

test('every kind of card gets a chance to be played somewhere, and every line is legal', () => {
  net(); const seen = new Set();
  for (let seed = 1; seed < 40 && seen.size < CARD_KINDS.length; seed++) walk(seed, (g, next) => {
    for (const kind of CARD_KINDS) {
      if (seen.has(kind)) continue;
      const c = chances(g, 1, kind, next)[0];
      if (!c) continue;
      const r = compare(c.play, c.none, 1, 2, 5); // throws if the play is not legal
      assert.ok(Number.isFinite(r.gain)); seen.add(kind);
    }
    return seen.size < CARD_KINDS.length;
  });
  assert.deepEqual(CARD_KINDS.filter((k) => !seen.has(k)), []);
  setValueNet(null);
});

test('a line compared with itself gains exactly nothing', () => {
  net();
  walk(2, (g) => {
    if (g.phase !== 'actions' || mover(g) !== 0) return true;
    const x = { state: g, actions: [] };
    assert.deepEqual(compare(x, x, 0, 10, 9), { gain: 0, se: 0 });
    return false;
  });
  setValueNet(null);
});

test('a trial follows a card through a round and reports one measured result', () => {
  net();
  const trial = cardTrial(0, 'surface', 11, { first: 2, second: 2, last: 4, next: 4 });
  walk(3, (g, next) => { if (g.round > 1) return false; trial.see(g, next); return true; });
  const r = trial.done();
  assert.ok(r.moments > 0 && Number.isFinite(r.gain) && r.se >= 0, JSON.stringify(r));
  assert.deepEqual(cardTrial(0, 'surface', 1).done(), { moments: 0, gain: null, se: null });
  setValueNet(null);
});

test('the summary counts unplayable rounds, small gains and 5-player games correctly', () => {
  const rows = summarize([
    { setup: '3p', rounds: 6, tests: [['draft', 0, 1, 3, 10, 0.1], ['draft', 1, 6, 2, 1, 0.1], ['draft', 2, 6, 0, null, null]] },
    { setup: '5p', rounds: 6, tests: [['draft', 0, 1, 1, 4, 0.1], ['draft', 0, 4, 1, -6, 0.1]] },
  ]);
  const d = rows.find((r) => r.kind === 'draft');
  assert.equal(d.tests, 5); assert.equal(d.could, 3 / 4); assert.equal(d.helps, 1.5 / 4);
  assert.equal(d.when, 8); assert.equal(d.value, 13 / 4); assert.equal(d.sizes['3p'], 1 / 3); assert.equal(d.stages.early, 1);
});
