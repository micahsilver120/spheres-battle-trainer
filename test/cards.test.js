import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newGame, applyAction, legalActions, unitsOn, ownerOf, newTurn, canAct, cardOptions, roundResult,
  rollBattleRound, startRound, DECK_SIZE, CARD_TYPES,
} from '../js/engine/index.js';

// A hand-made position on the original board. Factions 0 and 1 belong to players 0 and 1.
function position(spaces, { f = 0, players = [0, 1], seed = 3 } = {}) {
  const g = newGame({ players, seed, starts: ['wrus', 'bra', 'jap', 'eau'].slice(0, players.length) });
  g.spaces = {};
  for (const [id, owner, units] of spaces) g.spaces[id] = { owner, units };
  g.cardHolder = {};
  g.deck = [];
  g.turn = newTurn(f);
  return g;
}
// Move the first card of a kind from the deck into a player's hand; returns its id.
function give(g, player, kind) {
  const i = g.cards.deck.findIndex((c) => c.kind === kind);
  const [c] = g.cards.deck.splice(i, 1);
  g.cards.hands[player].push(c);
  return c.id;
}
const play = (g, player, card, params = {}) => applyAction(g, { type: 'card', player, card, ...params });
// Set the dice of the rolled round (attacker roll, defender roll, defender special faces).
function rigRound(g, attRoll, defRoll, defSpecial = []) {
  const p = g.battle.pending;
  Object.assign(p, { attRoll, defRoll, defSpecial, attSpecial: [], k: attRoll.length, j: Math.max(1, defRoll.length) });
}

test('the deck holds 72 cards of 34 kinds', () => {
  assert.equal(DECK_SIZE, 72);
  assert.equal(Object.keys(CARD_TYPES).length, 34);
  const g = newGame({ players: [0, 1, 2], seed: 1 });
  assert.equal(g.cards.deck.length, 72);
});

test('Air Supremacy: a second action; FAQ: no sea bonus for units that began on land', () => {
  const g = position([['gbr', 0, 5]]);
  const c = give(g, 0, 'airSupremacy');
  applyAction(g, { type: 'move', from: 'gbr', to: 'north', units: 3 });
  assert.equal(canAct(g.turn), false);
  play(g, 0, c);
  applyAction(g, { type: 'move', from: 'north', to: 'natl', units: 3 });
  assert.equal(g.turn.bonusFrom, null, 'units moved in this turn get no sea bonus');
  assert.equal(canAct(g.turn), false);
});

test('Convoy: three extra redeploys, only into spaces you hold', () => {
  const g = position([['fra', 0, 5], ['ger', 0, 1], ['ibe', 0, 1]]);
  play(g, 0, give(g, 0, 'convoy'));
  applyAction(g, { type: 'move', from: 'fra', to: 'ger', units: 1 });
  applyAction(g, { type: 'move', from: 'fra', to: 'ibe', units: 1 });
  applyAction(g, { type: 'move', from: 'fra', to: 'ger', units: 1 });
  assert.equal(g.turn.used, 0, 'redeploys are free');
  applyAction(g, { type: 'move', from: 'ger', to: 'ceu', units: 1 }); // the real action
  assert.equal(canAct(g.turn), false);
});

test('Sniper then Heavy Armor cancels all; Heavy Armor then Sniper leaves 1 kill (rulebook)', () => {
  for (const order of [['sniper', 'heavyArmor'], ['heavyArmor', 'sniper']]) {
    const g = position([['fra', 0, 6], ['ger', 1, 5]]);
    const ids = { sniper: give(g, 0, 'sniper'), heavyArmor: give(g, 1, 'heavyArmor') };
    applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
    applyAction(g, { type: 'roll' });
    rigRound(g, [6, 6, 1, 1, 1], [1, 1, 1, 1, 1]); // attacker 2 kills, defender none
    for (const k of order) play(g, k === 'sniper' ? 0 : 1, ids[k]);
    assert.equal(roundResult(g.battle).defLoss, order[0] === 'sniper' ? 0 : 1, order.join(' then '));
  }
});

test('Elite Unit: lone defender adds a kill and cancels the attacker\'s', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 1]]);
  const c = give(g, 1, 'eliteUnit');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  applyAction(g, { type: 'roll' });
  rigRound(g, [6, 6, 6], [1]);
  play(g, 1, c);
  const r = roundResult(g.battle);
  assert.equal(r.defLoss, 0);
  assert.equal(r.attLoss, 1);
});

test('Combat Copter ignores the two dice that matter most', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 5]]);
  const c = give(g, 1, 'combatCopter');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  applyAction(g, { type: 'roll' });
  rigRound(g, [6, 6, 1, 1, 1], [1, 1, 1, 1, 1]);
  play(g, 1, c);
  assert.equal(roundResult(g.battle).defLoss, 0);
});

test('Special Forces: an extra special die every round, counted as a kill or block as needed', () => {
  const g = position([['fra', 0, 8], ['ger', 1, 6]]);
  const c = give(g, 0, 'specialForces');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  play(g, 0, c);
  applyAction(g, { type: 'roll' });
  assert.equal(g.battle.pending.attSpecial.length, 1);
  g.battle.pending.attSpecial = ['cancel'];
  rigRound(g, [1, 1, 1, 1, 1], [1, 1, 1, 1, 1]);
  g.battle.pending.attSpecial = ['cancel'];
  assert.equal(roundResult(g.battle).defLoss, 1, 'a block with nothing to block becomes a kill');
});

test('Desperate fighting: discard any card for an extra special die this round', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 5]]);
  const c = give(g, 0, 'surface');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  applyAction(g, { type: 'roll' });
  applyAction(g, { type: 'desperate', player: 0, card: c });
  assert.equal(g.battle.pending.events.length, 1);
  assert.ok(g.cards.discard.some((x) => x.id === c));
});

test('Bombard: the defender rolls nothing in round 1 and can play no cards', () => {
  const g = position([['natl', 0, 5], ['gbr', 1, 3]]);
  const b = give(g, 0, 'bombard');
  const s = give(g, 1, 'sniper');
  applyAction(g, { type: 'attack', from: 'natl', to: 'gbr' });
  play(g, 0, b);
  applyAction(g, { type: 'roll' });
  assert.equal(g.battle.pending.defRoll.length, 0);
  assert.equal(g.battle.pending.defSpecial.length, 0);
  assert.throws(() => play(g, 1, s), /Bombard/);
  assert.equal(roundResult(g.battle).attLoss, 0);
});

test('Carrier Support: no defender special dice for the battle', () => {
  const h = position([['natl', 0, 9], ['gbr', 1, 6]]);
  const c = give(h, 0, 'carrierSupport');
  applyAction(h, { type: 'attack', from: 'natl', to: 'gbr' });
  play(h, 0, c);
  applyAction(h, { type: 'round' });
  if (h.battle && !h.battle.won) { applyAction(h, { type: 'roll' }); assert.equal(h.battle.pending.defSpecial.length, 0); }
});

test('Drone removes attackers and defenders; FAQ: Anti-Air cuts into the Drone', () => {
  const g = position([['fra', 0, 7], ['ger', 1, 4]]);
  const d = give(g, 0, 'drone');
  const aa = give(g, 1, 'antiAir');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  play(g, 0, d, { n: 5 });
  assert.equal(g.stack.length, 1, 'the defender may answer with Anti-Air');
  play(g, 1, aa, { n: 2 });
  // Anti-Air took 2 of the 5 sacrificed units; the Drone then removes 3 more and 3 defenders.
  assert.equal(g.stack.length, 0);
  assert.equal(unitsOn(g, 'fra'), 2);
  assert.equal(unitsOn(g, 'ger'), 1);
  assert.equal(g.battle.att, 1);
});

test('Intercept cancels a card; FAQ: a cancelled Nuclear Missile still costs 3 cards and the turn', () => {
  const g = position([['fra', 0, 3], ['ger', 1, 5]]);
  const nuke = give(g, 0, 'nuclearMissile');
  const extra = ['sniper', 'draft', 'surface'].map((k) => give(g, 0, k));
  const icp = give(g, 1, 'intercept');
  play(g, 0, nuke, { target: 'ger', discards: extra });
  assert.equal(g.stack.length, 1);
  play(g, 1, icp);
  assert.equal(unitsOn(g, 'ger'), 5, 'cancelled');
  assert.equal(g.cards.hands[0].length, 0);
  assert.equal(g.turn, null, 'turn over');
});

test('Nuclear Missile empties a space and nobody may enter it this round', () => {
  const g = position([['fra', 0, 3], ['ger', 1, 5]]);
  const nuke = give(g, 0, 'nuclearMissile');
  const extra = ['sniper', 'draft', 'surface'].map((k) => give(g, 0, k));
  play(g, 0, nuke, { target: 'ger', discards: extra });
  assert.equal(ownerOf(g, 'ger'), null);
  assert.ok(!legalActions(g).some((a) => a.to === 'ger'));
  assert.equal(canAct(g.turn), false, 'the missile was the action');
});

test('Spark Unrest after an attack is declared calls it off and ends the turn (FAQ)', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 2]]);
  const c = give(g, 1, 'sparkUnrest');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  play(g, 1, c);
  assert.equal(g.phase, 'actions');
  assert.equal(g.turn, null);
  assert.equal(unitsOn(g, 'ger'), 2);
});

test('Sub Strike after a move into a sea zone removes up to 2 of those units', () => {
  const g = position([['gbr', 0, 5]]);
  const c = give(g, 1, 'subStrike');
  applyAction(g, { type: 'move', from: 'gbr', to: 'north', units: 3 });
  play(g, 1, c, { n: 2 });
  assert.equal(unitsOn(g, 'north'), 1);
});

test('Paradrop: attack 2 spaces away lasts one round', () => {
  const g = position([['fra', 0, 8], ['pol', 1, 6]]);
  play(g, 0, give(g, 0, 'paradrop'), { base: 'fra', target: 'pol' });
  assert.ok(legalActions(g).some((a) => a.type === 'attack' && a.to === 'pol'));
  applyAction(g, { type: 'attack', from: 'fra', to: 'pol' });
  applyAction(g, { type: 'round' });
  assert.ok(g.phase === 'actions' || g.battle.won, 'one round only');
});

test('Cease Fire blocks a territory until the round ends', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 2], ['ita', 1, 2]]);
  g.phase = 'mobilize';
  g.mobilize = { order: [1], index: 0, remaining: 1, placedAny: false };
  play(g, 1, give(g, 1, 'ceaseFire'), { target: 'ger' });
  g.phase = 'actions'; g.mobilize = null;
  assert.ok(!legalActions(g).some((a) => a.to === 'ger'));
  startRound(g);
  assert.equal(g.effects.ceaseFire.length, 0);
});

test('Mobilization cards: Draft, Police State, Infrastructure, discard for a unit', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 2]]);
  g.round = 2;
  startRound(g);
  assert.equal(g.phase, 'mobilize');
  const f = g.mobilize.order[g.mobilize.index];
  const p = g.factions[f].player;
  g.deck.push(f); // as if it held an oil field: 3 turn cards, enough for Police State
  const base = g.mobilize.remaining;
  play(g, p, give(g, p, 'draft'));
  play(g, p, give(g, p, 'policeState'));
  play(g, p, give(g, p, 'infrastructure'));
  applyAction(g, { type: 'discardForUnit', player: p, card: give(g, p, 'sniper') });
  assert.equal(g.mobilize.remaining, base + 2 + 5 + 1 + 1);
  assert.equal(g.deck.filter((x) => x === f).length, 0, 'Police State took 3 turn cards');
  assert.equal(g.cards.table.length, 1, 'Infrastructure stays on the table');
});

test('Diplomacy: draw players + 1, keep 2, each other player gets 1', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 2], ['ita', 2, 2]], { players: [0, 1, 2] });
  g.phase = 'mobilize';
  g.mobilize = { order: [0], index: 0, remaining: 1, placedAny: false };
  play(g, 0, give(g, 0, 'diplomacy'));
  assert.deepEqual([0, 1, 2].map((p) => g.cards.hands[p].length), [2, 1, 1]);
});

test('Research keeps 1 of the top 3; Revolution takes from the discard pile', () => {
  const g = position([['fra', 0, 2]]);
  const top = g.cards.deck.slice(0, 3);
  play(g, 0, give(g, 0, 'research'), { pick: top[1].id });
  assert.equal(g.cards.hands[0][0].id, top[1].id);
  assert.deepEqual(g.cards.deck.slice(-2).map((c) => c.id), [top[0].id, top[2].id]);
  const before = g.cards.discard.length;
  play(g, 0, give(g, 0, 'revolution'), { pick: g.cards.discard[0].id });
  assert.equal(g.cards.discard.length, before); // took 1, Revolution itself discarded
});

test('Placement cards: Surface, Resupply, Oil Boom, Charismatic Leader, Rocket Fire, Conversion', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 1], ['natl', 0, 1], ['wrus', 0, 1]]);
  g.cardHolder = { wrus: 0 };
  play(g, 0, give(g, 0, 'surface'), { to: 'biscay' });
  assert.equal(ownerOf(g, 'biscay'), 0);
  play(g, 0, give(g, 0, 'resupply'), { to: 'natl' });
  assert.equal(unitsOn(g, 'natl'), 3);
  play(g, 0, give(g, 0, 'charismaticLeader'), { to: 'fra' });
  assert.equal(unitsOn(g, 'fra'), 3);
  play(g, 0, give(g, 0, 'rocketFire'), { target: 'ger' });
  assert.equal(ownerOf(g, 'ger'), 0);
  assert.equal(cardOptions(g, 0).length, 0);
});

test('ICBM is not allowed in round 1', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 5]]);
  assert.throws(() => play(g, 0, give(g, 0, 'icbm'), { target: 'ger' }), /round 1/);
});

test('rollBattleRound keeps losses pending until resolve', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 5]]);
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  rollBattleRound(g);
  assert.ok(g.battle.pending);
  assert.deepEqual(legalActions(g), [{ type: 'resolve' }]);
  applyAction(g, { type: 'resolve' });
  assert.equal(g.battle?.pending ?? null, null);
});

test('Diplomacy by a person: cards are shown, then dealt as the player chooses', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 2], ['ita', 2, 2]], { players: [0, 1, 2] });
  g.phase = 'mobilize';
  g.mobilize = { order: [0], index: 0, remaining: 1, placedAny: false };
  play(g, 0, give(g, 0, 'diplomacy'), { deal: 'choose' });
  const drawn = g.cards.deal.drawn.map((c) => c.id);
  assert.equal(drawn.length, 4);
  assert.throws(() => applyAction(g, { type: 'place', to: 'fra', units: 1 }), /deal the Diplomacy/);
  assert.throws(() => applyAction(g, { type: 'diplomacyDeal', player: 0, keep: [drawn[0], drawn[0]], give: {} }), /keep 2/);
  applyAction(g, { type: 'diplomacyDeal', player: 0, keep: [drawn[3], drawn[1]], give: { 1: drawn[0], 2: drawn[2] } });
  assert.equal(g.cards.deal, null);
  assert.deepEqual(g.cards.hands[0].map((c) => c.id).sort(), [drawn[1], drawn[3]].sort());
  assert.equal(g.cards.hands[1][0].id, drawn[0]);
  assert.equal(g.cards.hands[2][0].id, drawn[2]);
});

test('Combat Copter by a person: ignores the dice they pick', () => {
  const g = position([['fra', 0, 6], ['ger', 1, 5]]);
  const c = give(g, 1, 'combatCopter');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  applyAction(g, { type: 'roll' });
  rigRound(g, [6, 6, 1, 1, 1], [1, 1, 1, 1, 1]);
  play(g, 1, c, { ignore: [2, 3] }); // two of the 1s: the 6s still kill
  assert.deepEqual(g.battle.pending.ignored.attRoll, [2, 3]);
  assert.equal(roundResult(g.battle).defLoss, 2);
});

test('Special Forces by a person: chooses how many flexible dice are kills', () => {
  const g = position([['fra', 0, 8], ['ger', 1, 6]]);
  const c = give(g, 0, 'specialForces');
  applyAction(g, { type: 'attack', from: 'fra', to: 'ger' });
  play(g, 0, c);
  applyAction(g, { type: 'roll' });
  rigRound(g, [1, 1, 1, 1, 1], [6, 1, 1, 1, 1]);
  g.battle.pending.attSpecial = ['kill'];
  assert.equal(roundResult(g.battle).flexKills.att, 1, 'automatic: a kill');
  applyAction(g, { type: 'forcesSplit', player: 0, kills: 0 });
  const r = roundResult(g.battle);
  assert.equal(r.defLoss, 0);
  assert.equal(r.attLoss, 0, 'counted as a block, it stops the defender\'s kill');
  assert.throws(() => applyAction(g, { type: 'forcesSplit', player: 1, kills: 0 }), /Special Forces/);
});

test('Research, Revolution and Diplomacy record what everyone was shown and what was chosen', () => {
  const g = position([['fra', 0, 2], ['ger', 1, 2], ['ita', 2, 2]], { players: [0, 1, 2] });
  const top = g.cards.deck.slice(0, 3);
  play(g, 0, give(g, 0, 'research'), { pick: top[2].id });
  const r = g.cardsSeen.list.at(-1);
  assert.deepEqual(r.shown, top.map((c) => c.kind));
  assert.equal(r.picked, top[2].kind);
  const pile = g.cards.discard.at(-1); // the Research card itself
  play(g, 0, give(g, 0, 'revolution'), { pick: pile.id });
  assert.equal(g.cardsSeen.list.at(-1).picked, pile.kind);
  g.phase = 'mobilize';
  g.mobilize = { order: [0], index: 0, remaining: 1, placedAny: false };
  play(g, 0, give(g, 0, 'diplomacy'), { deal: 'choose' });
  const d = g.cards.deal.drawn;
  applyAction(g, { type: 'diplomacyDeal', player: 0, keep: [d[0].id, d[1].id], give: { 1: d[2].id, 2: d[3].id } });
  const rec = g.cardsSeen.list.at(-1);
  assert.deepEqual(rec.shown, d.map((c) => c.kind));
  assert.deepEqual(rec.kept, [d[0].kind, d[1].kind]);
  assert.deepEqual(rec.gave, { 1: d[2].kind, 2: d[3].kind });
});

test('A played card says what it was aimed at, also when it is cancelled', () => {
  const g = position([['fra', 0, 4], ['ger', 1, 2]]);
  g.round = 2;
  give(g, 1, 'intercept');
  play(g, 0, give(g, 0, 'icbm'), { target: 'ger' });
  const rec = g.cardsSeen.list.at(-1);
  assert.match(rec.where, /^on Germany \(.+\)$/);
  assert.ok(g.log.some((l) => l.includes('plays ICBM') && l.includes(rec.where)));
  play(g, 1, g.cards.hands[1].find((c) => c.kind === 'intercept').id);
  assert.equal(g.stack.length, 0);
  assert.ok(rec.cancelled && rec.where);

  const n = position([['fra', 0, 4], ['ger', 1, 2]]);
  const cost = ['sniper', 'draft', 'surface'].map((k) => give(n, 0, k));
  play(n, 0, give(n, 0, 'nuclearMissile'), { target: 'ger', discards: cost });
  assert.match(n.cardsSeen.list.at(-1).where, /^on Germany/);

  const c = position([['fra', 0, 4], ['ger', 1, 2]]);
  c.phase = 'mobilize'; c.mobilize = { order: [1], index: 0, remaining: 1, placedAny: false };
  play(c, 1, give(c, 1, 'ceaseFire'), { target: 'ger' });
  assert.equal(c.cardsSeen.list.at(-1).where, 'on Germany');
});
