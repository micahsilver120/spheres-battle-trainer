// Every choice the neural AI makes itself: special cards (which, when, on what, or keeping them),
// discards, answers to other players' cards, when to stop a battle and how many units move in.
// This file only lists sensible options that the rules allow; search.js tries them out and the
// value network says which one is best.
//
// An option is an action, or null for "do nothing now, let the game go on".
import { getBoard } from '../board.js';
import { ownerOf, unitsOn, spacesOf, territoriesOf, playerOf, mobilizingFaction, cloneState } from './game.js';
import { applyAction, isBlocked, roundResult, sameOwnerPlayer } from './actions.js';
import { cardOptions, cardFactions, checkCard, battleSide, discardOptions, paradropTargets, resolveStack } from './cards.js';
import { spaceValue, placementScore } from './ai.js';

const top = (list, n, score) => list.map((x) => [x, score(x)]).sort((a, b) => b[1] - a[1]).slice(0, n).map((x) => x[0]);
const oneOfEach = (cards) => [...new Map(cards.map((c) => [c.kind, c])).values()];

// Targets worth looking at for one card, as a list of parameter sets. Illegal ones are dropped later.
function targets(state, player, card, f) {
  const B = getBoard(state.board);
  const lands = B.territories.map((t) => t.id); const seas = B.seas.map((s) => s.id);
  const mine = territoriesOf(state, f);
  const empty = (id) => ownerOf(state, id) === null && !isBlocked(state, id);
  const enemy = (id) => { const o = ownerOf(state, id); return o !== null && o !== f && !sameOwnerPlayer(state, f, o); };
  const nextTo = (id) => B.neighbors(id).some((n) => ownerOf(state, n) === f && !B.isSea(n));
  const want = (id) => spaceValue(state, f, id);
  const beyond = (z) => Math.max(0, ...B.neighbors(z).filter((n) => !B.isSea(n) && ownerOf(state, n) !== f).map(want));
  const place = (id) => placementScore(state, f, id);
  switch (card.kind) {
    case 'charismaticLeader': return top(mine, 3, place).map((to) => ({ to }));
    case 'conversion': {
      const out = [];
      for (const first of top(lands.filter((id) => empty(id) && nextTo(id) && B.SPACES.get(id).value <= 2), 3, want)) {
        const second = top(lands.filter((id) => id !== first && empty(id) && B.SPACES.get(id).value <= 1 && (nextTo(id) || B.adjacent(first, id))), 1, want)[0];
        out.push(second ? { first, second } : { first });
      }
      return out;
    }
    case 'paradrop': {
      const pairs = mine.filter((id) => unitsOn(state, id) > 1).flatMap((base) => paradropTargets(state, base)
        .filter((t) => !isBlocked(state, t) && (ownerOf(state, t) === null || enemy(t))).map((target) => ({ base, target })));
      return top(pairs, 4, (p) => want(p.target) + Math.min(5, unitsOn(state, p.base) - 1 - unitsOn(state, p.target)));
    }
    case 'resupply': return top(spacesOf(state, f).filter((z) => B.isSea(z)), 3, beyond).map((to) => ({ to }));
    case 'surface': return top(seas.filter(empty), 4, beyond).map((to) => ({ to }));
    case 'rocketFire': return top(lands.filter((id) => unitsOn(state, id) === 1 && enemy(id) && nextTo(id)), 4, want).map((target) => ({ target }));
    case 'nuclearMissile': {
      const pay = state.cards.hands[player].filter((c) => c.id !== card.id);
      if (pay.length < 3) return [];
      return top([...lands, ...seas].filter((id) => enemy(id) && nextTo(id)), 3, (id) => want(id) + unitsOn(state, id))
        .map((target) => ({ target, discards: pay.slice(0, 3).map((c) => c.id) }));
    }
    case 'icbm': return top(B.CAPITALS.filter((id) => unitsOn(state, id) > 0 && enemy(id)), 3, (id) => want(id) + 2 * Math.min(2, unitsOn(state, id))).map((target) => ({ target }));
    // Never fetch another Revolution: two of them could trade places forever.
    case 'revolution': return oneOfEach(state.cards.discard.filter((c) => c.kind !== 'revolution')).map((c) => ({ pick: c.id }));
    case 'maritimePower': {
      const z = top(seas.filter((id) => empty(id) && nextTo(id)), 3, beyond);
      return [...z.map((x) => ({ to: [x] })), ...(z.length > 1 ? [{ to: [z[0], z[1]] }] : [])];
    }
    case 'conspiracy': return state.factions.map((x) => x.id).filter((x) => state.deck.includes(x)).flatMap((target) => ['top', 'bottom'].map((p) => ({ target, count: 3, place: p })));
    case 'ceaseFire': return top(lands.filter((id) => ownerOf(state, id) !== null && !isBlocked(state, id)), 4, (id) => want(id) + (ownerOf(state, id) === f ? 4 + place(id) * 0.3 : 0)).map((target) => ({ target }));
    case 'armsRace': return state.mobilize.order.flatMap((target) => ['first', 'last'].map((position) => ({ target, position })));
    case 'drone': {
      const { att } = state.battle; const def = unitsOn(state, state.battle.to); const most = Math.min(5, att, def);
      return [...new Set([most, Math.ceil(most / 2)])].map((n) => ({ n }));
    }
    case 'antiAir': case 'subStrike': return [{ n: 2 }];
    default: return [{}]; // Research, Diplomacy and the rest: nothing to choose before playing them
  }
}

/** Every way worth considering to play a card now (kinds: only these). */
export function cardPlays(state, player, kinds = null) {
  const out = []; const seen = new Set();
  for (const { card } of cardOptions(state, player, kinds)) {
    if (seen.has(card.kind)) continue; // two of the same card: one will do
    seen.add(card.kind);
    for (const faction of cardFactions(state, player, card.id)) {
      for (const params of targets(state, player, card, faction)) {
        if (checkCard(state, player, card.id, faction, params)) continue;
        out.push({ type: 'card', player, card: card.id, faction, ...params });
      }
      if (['intercept', 'diplomacy', 'revolution', 'conspiracy', 'armsRace', 'sparkUnrest', 'subStrike'].includes(card.kind)) break; // same for any of their factions
    }
  }
  return out;
}

/** One discard per kind of card in hand (for a unit, or an extra die in a battle). */
const discards = (state, player, type) => oneOfEach(state.cards.hands[player]).map((c) => ({ type, player, card: c.id }));

/** The state right after an option, with nobody answering a card. Null if the rules refuse it. */
export function after(state, action) {
  const s = cloneState({ ...state, log: [] });
  try {
    if (action) applyAction(s, action);
    if (s.stack.length) resolveStack(s);
    return s;
  } catch { return null; }
}

// Cards that act on the dice just rolled are only worth trying if they change this round for the better.
function helpsRound(state, action, side) {
  const gain = (b) => { const r = roundResult(b); return side === 'att' ? r.defLoss - r.attLoss : r.attLoss - r.defLoss; };
  const s = after(state, action);
  return Boolean(s?.battle?.pending) && gain(s.battle) > gain(state.battle);
}

// Cards and discards in a rolled round of one's own battle.
function roundPlays(state, player) {
  const side = battleSide(state, player);
  const cards = cardPlays(state, player, ['sniper', 'heavyArmor', 'eliteUnit', 'combatCopter', 'specialForces'])
    .filter((a) => state.cards.hands[player].find((c) => c.id === a.card).kind === 'specialForces' || helpsRound(state, a, side));
  const r = roundResult(state.battle);
  // An extra die can only help if there is a loss to block or one more unit to hit.
  const room = side === 'att' ? r.attLoss > 0 || r.defLoss < state.battle.pending.j : r.defLoss > 0 || r.attLoss < state.battle.pending.k;
  return { cards, discards: room && discardOptions(state, player) === 'desperate' ? discards(state, player, 'desperate') : [] };
}

/**
 * Moments when a neural player who isn't the one to move may step in with a card:
 * [{ player, cards, discards, otherwise }]. otherwise: what happens if they don't.
 */
export function stepIns(state, isNeural) {
  const out = [];
  const add = (player, cards, otherwise = null, extra = []) => { if (cards.length || extra.length) out.push({ player, cards, discards: extra, otherwise }); };
  const players = Array.from({ length: state.players }, (_, p) => p).filter(isNeural);
  if (!players.length || state.phase === 'over' || state.cards.deal) return out;
  if (state.stack.length) {
    const played = state.stack.at(-1);
    for (const p of players) if (p !== played.player) add(p, cardPlays(state, p, ['intercept', 'antiAir']), { type: 'resolveCard' });
    return out;
  }
  if (state.phase === 'battle') {
    const b = state.battle; const defP = playerOf(state, b.defender);
    if (b.won) return out;
    if (b.pending) {
      if (isNeural(defP)) { const r = roundPlays(state, defP); add(defP, r.cards, { type: 'resolve' }, r.discards); }
      return out;
    }
    if (isNeural(defP)) add(defP, cardPlays(state, defP, b.rounds ? ['specialForces'] : ['antiAir', 'subStrike', 'sparkUnrest', 'specialForces']), { type: 'roll' });
    if (!b.rounds) for (const p of players) if (p !== defP && p !== playerOf(state, b.attacker)) add(p, cardPlays(state, p, ['sparkUnrest']), { type: 'roll' });
    return out;
  }
  if (state.phase === 'actions' && state.turn) {
    for (const p of players) if (p !== playerOf(state, state.turn.faction)) add(p, cardPlays(state, p, ['sparkUnrest', 'subStrike']));
    return out;
  }
  if (state.phase === 'mobilize') {
    // Cards for "any time during mobilization": asked before the first and the last faction places.
    const m = state.mobilize; const now = playerOf(state, mobilizingFaction(state));
    if (m.placedAny && m.index < m.order.length - 1) return out;
    for (const p of players) if (p !== now) add(p, cardPlays(state, p));
  }
  return out;
}

/** The card plays and other choices of the neural player whose move it is, besides moves and placing units. */
export function ownChoices(state, player) {
  if (state.phase === 'battle') {
    const b = state.battle;
    if (b.won) {
      const n = [b.maxMoveIn, b.minMoveIn, Math.ceil((b.minMoveIn + b.maxMoveIn) / 2)];
      return { moves: [...new Set(n)].map((units) => ({ type: 'moveIn', units })), cards: [], discards: [] };
    }
    if (b.pending) return { moves: [{ type: 'resolve' }], ...roundPlays(state, player) };
    // The attack itself was just weighed up, so calling it off only comes up once something has happened.
    const changed = b.rounds > 0 || b.att < b.startAtt || b.specialForces.def > 0;
    return { moves: [{ type: 'roll' }, ...(changed ? [{ type: 'stop' }] : [])], discards: [], cards: cardPlays(state, player, b.rounds ? ['specialForces'] : ['bombard', 'carrierSupport', 'drone', 'specialForces']) };
  }
  if (state.phase === 'mobilize') return { moves: [], cards: cardPlays(state, player), discards: discards(state, player, 'discardForUnit') };
  // On one's own turn. Infrastructure on the table: passing also places a unit.
  const f = state.turn.faction; const moves = [];
  if (state.turn.used < state.turn.actions && state.cards.table.some((x) => x.card.kind === 'infrastructure' && x.faction === f)) {
    for (const place of top(territoriesOf(state, f), 2, (id) => placementScore(state, f, id))) moves.push({ type: 'pass', place });
  }
  return { moves, cards: cardPlays(state, player), discards: [] };
}

/**
 * Some cards are played first and decided after seeing what they show (or what is to be paid).
 * Returns the ways to finish this card play, and how many cards on top of the deck are now known.
 */
export function finishCard(state, action) {
  const kind = action?.type === 'card' && state.cards.hands[action.player].find((c) => c.id === action.card)?.kind;
  if (kind === 'research') {
    const shown = state.cards.deck.slice(0, 3);
    return { known: shown.length, ways: oneOfEach(shown).map((c) => ({ ...action, pick: c.id })) };
  }
  if (kind === 'diplomacy') {
    const n = state.players + 1;
    if (state.cards.deck.length < n) return null; // the discard pile gets reshuffled: take what comes
    const drawn = state.cards.deck.slice(0, n); const ways = new Map();
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) ways.set([drawn[i].kind, drawn[j].kind].sort().join(), { ...action, keep: [drawn[i].id, drawn[j].id] });
    return { known: n, ways: [...ways.values()] };
  }
  if (kind === 'nuclearMissile') {
    const pay = state.cards.hands[action.player].filter((c) => c.id !== action.card); const ways = new Map();
    for (let i = 0; i < pay.length; i++) for (let j = i + 1; j < pay.length; j++) for (let k = j + 1; k < pay.length; k++) {
      const d = [pay[i], pay[j], pay[k]]; ways.set(d.map((c) => c.kind).sort().join(), { ...action, discards: d.map((c) => c.id) });
    }
    return { known: 0, ways: [...ways.values()] };
  }
  return null;
}
