import test from 'node:test';
import assert from 'node:assert/strict';
import { takeControl, mobilizationCount,
  newGame, applyAction, legalActions, activeFaction, autoBattle, cloneState, unitsOn, ownerOf,
  finalStandings, nextRandom, startCardsOf, newTurn, canAct, cardOptions, defaultParams,
} from '../js/engine/index.js';
import { getBoard } from '../js/board.js';

const { SPACES } = getBoard('original');

// A two-faction game with a hand-made position, where `f` is about to act.
function position(spaces, { f = 0, players = [0, 1], seed = 1 } = {}) {
  const g = newGame({ players, seed, starts: ['wrus', 'bra', 'jap', 'eau'].slice(0, players.length) });
  g.spaces = {};
  for (const [id, owner, units] of spaces) g.spaces[id] = { owner, units };
  g.cardHolder = {};
  for (const [id, owner] of spaces) if (SPACES.get(id).capital) g.cardHolder[id] = owner;
  g.deck = [];
  g.turn = newTurn(f);
  return g;
}

test('move: into an empty or own connected space, keeping 1 on a territory', () => {
  const g = position([['fra', 0, 4], ['ger', 0, 1], ['ita', 1, 2]]);
  assert.throws(() => applyAction(cloneState(g), { type: 'move', from: 'fra', to: 'ger', units: 4 }), /units/);
  assert.throws(() => applyAction(cloneState(g), { type: 'move', from: 'fra', to: 'pol', units: 1 }), /connected/);
  assert.throws(() => applyAction(cloneState(g), { type: 'move', from: 'fra', to: 'ita', units: 1 }), /held by/);
  applyAction(g, { type: 'move', from: 'fra', to: 'ibe', units: 3 });
  assert.equal(unitsOn(g, 'fra'), 1);
  assert.equal(ownerOf(g, 'ibe'), 0);
  // The action is spent; cards may still be played before ending the turn.
  assert.deepEqual(legalActions(g), [{ type: 'endTurn' }]);
  applyAction(g, { type: 'endTurn' });
  assert.equal(g.turn, null);
});

test('moving onto a point of interest draws a special card; a dealt capital takes its start card', () => {
  const g = position([['fra', 0, 3]]);
  assert.ok(SPACES.get('ibe').poi);
  applyAction(g, { type: 'move', from: 'fra', to: 'ibe', units: 1 });
  assert.equal(g.cards.hands[0].length, 1);
  // Berlin's card was never dealt: it is out of the game, so taking Berlin gives no card.
  const h = position([['fra', 0, 3]]);
  applyAction(h, { type: 'move', from: 'fra', to: 'ger', units: 1 });
  assert.deepEqual(startCardsOf(h, 0), []);
  // Berlin was faction 1's start: taking it takes faction 1's card.
  const k = position([['fra', 0, 3]]);
  k.cardHolder.ger = 1;
  applyAction(k, { type: 'move', from: 'fra', to: 'ger', units: 1 });
  assert.deepEqual(startCardsOf(k, 0), ['ger']);
});

test('sea zones can be emptied; sea to sea move gives a bonus action that must end at sea', () => {
  const g = position([['natl', 0, 3], ['north', 1, 1], ['gbr', 1, 1]]);
  applyAction(g, { type: 'move', from: 'natl', to: 'biscay', units: 3 });
  assert.equal(unitsOn(g, 'natl'), 0);
  assert.equal(ownerOf(g, 'natl'), null);
  assert.equal(g.turn.bonusFrom, 'biscay');
  const legal = legalActions(g);
  assert.ok(legal.every((a) => a.type === 'endTurn' || (a.from === 'biscay' && SPACES.get(a.to).kind === 'sea')));
  assert.throws(() => applyAction(cloneState(g), { type: 'attack', from: 'biscay', to: 'gbr' }), /sea zone/);
  applyAction(g, { type: 'attack', from: 'biscay', to: 'north' });
  assert.equal(g.battle.specialDice, 0);
  autoBattle(g);
  assert.equal(canAct(g.turn), false);
});

test('a land to sea move gives no bonus', () => {
  const g = position([['gbr', 0, 3]]);
  applyAction(g, { type: 'move', from: 'gbr', to: 'north', units: 2 });
  assert.equal(g.turn.bonusFrom, null);
  assert.equal(canAct(g.turn), false);
});

test('battle: special dice follow the situation; the winner moves in within limits', () => {
  const g = position([['natl', 0, 12], ['gbr', 1, 1]]);
  applyAction(g, { type: 'attack', from: 'natl', to: 'gbr' });
  assert.equal(g.battle.specialDice, 2);
  assert.equal(g.battle.situation, 'Storming the beach');
  while (!g.battle.won) applyAction(g, { type: 'round' });
  const { minMoveIn, maxMoveIn } = g.battle;
  assert.ok(minMoveIn >= 1 && maxMoveIn >= minMoveIn && maxMoveIn === unitsOn(g, 'natl'));
  assert.throws(() => applyAction(cloneState(g), { type: 'moveIn', units: maxMoveIn + 1 }));
  applyAction(g, { type: 'moveIn', units: maxMoveIn });
  assert.equal(ownerOf(g, 'gbr'), 0);
  assert.equal(g.cardHolder.gbr, 0);
  assert.equal(ownerOf(g, 'natl'), null);
  assert.equal(g.phase, 'actions');
});

test('battle: attacking from a territory leaves 1 home; the attacker may stop', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 9]]);
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  assert.equal(g.battle.att, 5);
  applyAction(g, { type: 'round', attDice: 2 });
  assert.equal(g.battle.last.k, 2);
  applyAction(g, { type: 'stop' });
  assert.equal(g.phase, 'actions');
  assert.ok(unitsOn(g, 'fra') >= 1 && unitsOn(g, 'ger') >= 1);
  assert.equal(canAct(g.turn), false);
});

test('both sides wiped: a territory gets local resistance, a sea zone is left empty', () => {
  let land = 0;
  let sea = 0;
  for (let seed = 1; seed < 400 && (!land || !sea); seed++) {
    const g = position([['fra', 0, 2], ['ger', 1, 1]], { seed });
    applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
    applyAction(g, { type: 'round' });
    if (g.phase === 'actions' && unitsOn(g, 'fra') === 1 && g.log.at(-1).includes('local resistance')) {
      assert.equal(ownerOf(g, 'ger'), 1);
      assert.equal(unitsOn(g, 'ger'), 1);
      land++;
    }
    const s = position([['natl', 0, 1], ['north', 1, 1]], { seed });
    applyAction(s, { type: 'attack', from: 'natl', to: 'north' });
    applyAction(s, { type: 'round' });
    if (s.log.at(-1).includes('is empty')) {
      assert.equal(ownerOf(s, 'north'), null);
      assert.equal(ownerOf(s, 'natl'), null);
      sea++;
    }
  }
  assert.ok(land > 0, 'saw local resistance');
  assert.ok(sea > 0, 'saw an emptied sea zone');
});

test('annex: same player, more units than are there, no card drawn', () => {
  const g = position([['fra', 0, 5], ['ibe', 1, 2]], { players: [0, 0] });
  assert.ok(legalActions(g).some((a) => a.type === 'annex' && a.to === 'ibe' && a.min === 3));
  assert.throws(() => applyAction(cloneState(g), { type: 'attack', from: 'fra', to: 'ibe' }), /annex/);
  assert.throws(() => applyAction(cloneState(g), { type: 'annex', from: 'fra', to: 'ibe', units: 2 }));
  applyAction(g, { type: 'annex', from: 'fra', to: 'ibe', units: 3 });
  assert.equal(ownerOf(g, 'ibe'), 0);
  assert.equal(unitsOn(g, 'ibe'), 3);
  assert.equal(g.cards.hands[0].length, 0);
});

test('scoring: spheres, then capitals; a tie between one player\'s factions is that player\'s win', () => {
  const g = position([['ice', 0, 1], ['gbr', 0, 1], ['sca', 0, 1], ['fin', 0, 1], ['ger', 1, 1]]);
  const r = finalStandings(g);
  assert.equal(r.winnerFaction, 0);
  const t = position([['ger', 0, 1], ['wrus', 1, 1]], { players: [0, 0] });
  const rt = finalStandings(t);
  assert.equal(rt.winnerFaction, null);
  assert.equal(rt.winnerPlayer, 0);
  const u = position([['ger', 0, 1], ['wrus', 1, 1]]);
  assert.equal(finalStandings(u).bonusRounds, true);
});

// Random legal play from start to finish, checking invariants after every action.
function randomGame(seed, players, board, { cards = true, played = new Set() } = {}) {
  const g = newGame({ players, seed, board });
  const B = getBoard(g.board);
  const pick = (n) => Math.floor(nextRandom(g) * n);
  let steps = 0;
  for (;;) {
    if (++steps > 20000) throw new Error('game did not finish');
    const legal = legalActions(g); // may finish the round, or the game, when the deck runs out
    if (!legal.length) break;
    // Now and then a random player plays a random card it may play, with valid targets.
    if (cards && pick(4) === 0) {
      const player = pick(g.players);
      const opts = cardOptions(g, player);
      if (opts.length) {
        const o = opts[pick(opts.length)];
        const params = defaultParams(g, player, o.card.id, o.faction, pick);
        if (params) { applyAction(g, { type: 'card', player, card: o.card.id, faction: o.faction, ...params }); played.add(o.kind); continue; }
      }
    }
    const a = legal[pick(legal.length)];
    const act = { ...a };
    if ('min' in a) act.units = a.min + pick(a.max - a.min + 1);
    if (a.type === 'roll') act.attDice = 1 + pick(a.maxAttDice);
    applyAction(g, act);
    for (const [id, s] of Object.entries(g.spaces)) {
      assert.ok(s.units >= 1, `${id} has ${s.units}`);
      assert.ok(s.owner >= 0 && s.owner < players.length);
    }
    if (g.battle) assert.ok(B.adjacent(g.battle.from, g.battle.to) || g.battle.oneRound);
    const held = Object.values(g.cards.hands).flat().length + g.stack.length + g.cards.table.length;
    assert.equal(held + g.cards.deck.length + g.cards.discard.length, 72, 'every special card is somewhere');
  }
  return g;
}

test('random games run to the end without breaking any rule', () => {
  const played = new Set();
  let bonusSeen = false;
  for (let seed = 1; seed <= 25; seed++) {
    const players = seed % 2 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 0, 1];
    const g = randomGame(seed, players, seed % 3 ? 'original' : 'updated', { played });
    assert.equal(g.phase, 'over');
    assert.equal(g.round, g.rounds + g.bonusRound); // ties for first play bonus rounds (rulebook)
    if (g.bonusRound) bonusSeen = true;
    assert.ok(!g.winner.bonusRounds); // a game only ends once the tie is broken
    assert.ok(g.winner && g.winner.standings.length === players.length);
    assert.equal(activeFaction(g), null);
  }
  void bonusSeen;
});

test('a tie for first goes to bonus rounds, tied factions get 3 more units', async () => {
  const { aiAction } = await import('../js/engine/ai.js');
  // Find a game that ties after the last round.
  for (let seed = 1; seed < 400; seed++) {
    const g = newGame({ players: [0, 1, 2, 3], seed, board: 'original' });
    let sawBonusMobilization = false;
    for (let i = 0; i < 50000 && g.phase !== 'over'; i++) {
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      if (g.phase === 'mobilize' && g.bonusFactions.length && g.mobilize.index === 0 && !g.mobilize.placedAny) {
        const f = g.mobilize.order[0];
        const base = mobilizationCount({ ...g, bonusFactions: [] }, f);
        assert.equal(mobilizationCount(g, f) - base, g.bonusFactions.includes(f) ? 3 : 0);
        sawBonusMobilization = true;
      }
      applyAction(g, aiAction(g, () => true));
    }
    if (g.bonusRound) {
      assert.ok(sawBonusMobilization);
      assert.equal(g.round, g.rounds + g.bonusRound);
      assert.ok(g.winner.winnerPlayer !== null || g.optionalTiebreakUsed);
      return;
    }
  }
  assert.fail('no tied game found to test');
});

test('a game replays exactly from its seed and actions', () => {
  const a = randomGame(99, [0, 1, 2, 3, 4]);
  const b = randomGame(99, [0, 1, 2, 3, 4]);
  assert.deepEqual(a, b);
});

test('only dealt start-location cards count: taking an unchosen capital gives no card', () => {
  const g = newGame({ players: [0, 1], seed: 4, board: 'original', starts: ['seus', 'wrus'] });
  const B = getBoard('original');
  const free = B.CAPITALS.find((c) => !['seus', 'wrus'].includes(c));
  g.spaces[free] = { owner: 0, units: 1 };
  takeControl(g, 0, free, 2); // reinforce: no change
  delete g.spaces[free];
  takeControl(g, 0, free, 2);
  assert.deepEqual(startCardsOf(g, 0), ['seus']);
  takeControl(g, 0, 'wrus', 3); // conquering the other faction's start takes its card
  assert.deepEqual(startCardsOf(g, 0).sort(), ['seus', 'wrus']);
  assert.deepEqual(startCardsOf(g, 1), []);
});

test('a whole battle is one action, however many rounds are rolled; the result is kept for everyone', async () => {
  const { newGame, applyAction, newTurn } = await import('../js/engine/index.js');
  const g = newGame({ players: [0, 1], seed: 4, starts: ['wrus', 'bra'] });
  g.spaces = { fra: { owner: 0, units: 20 }, ger: { owner: 1, units: 15 } };
  g.cardHolder = {}; g.deck = []; g.turn = newTurn(0);
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  assert.equal(g.turn.used, 1);
  for (let i = 0; i < 3 && g.phase === 'battle' && !g.battle.won; i++) applyAction(g, { type: 'round' });
  assert.equal(g.turn.used, 1, 'rounds cost nothing extra');
  if (g.phase === 'battle' && !g.battle.won) applyAction(g, { type: 'stop' });
  assert.equal(g.lastBattle.from, 'fra');
  assert.equal(g.lastBattle.to, 'ger');
  assert.ok(g.lastBattle.rounds >= 1 && g.lastBattle.last);
});
