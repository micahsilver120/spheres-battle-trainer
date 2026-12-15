// How much good would one special card do a player in a real game position? Used by cards.mjs.
//
// A "ghost" is the real game with that card swapped into the player's hand. The game itself goes
// on without it. Every chance to play the ghost card is compared with the same position where the
// player simply doesn't have it, so the answer is what the card is worth, not whether to play it
// now or later. Hidden cards are guessed, as always, and both sides of a comparison get the same
// guesses and the same dice.
import { cloneState, applyAction, aiAction, playerOf, mobilizingFaction, unitsOn, ownerOf, spaceValue, legalActions, canAct } from '../js/engine/index.js';
import { guessWorld, playout, mixedAction } from '../js/engine/search.js';
import { cardPlays, stepIns, ownChoices, finishCard } from '../js/engine/choices.js';

const all = () => true;
const DEPTH = 40;
const copy = (g) => cloneState({ ...g, log: [] });

export function rng(seed) {
  let x = seed >>> 0;
  return () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Whose move it is, or null. */
export const mover = (g) => (g.phase === 'actions' && g.turn ? playerOf(g, g.turn.faction)
  : g.phase === 'mobilize' ? playerOf(g, mobilizingFaction(g))
    : g.phase === 'battle' ? playerOf(g, g.battle.attacker) : null);

/** The game with a card of this kind in the player's hand: { state, card }, or null if every copy is on the table. */
export function withCard(g, player, kind) {
  const s = copy(g); const { hands, deck, discard } = s.cards;
  const is = (c) => c.kind === kind;
  const own = hands[player].find(is);
  if (own) return { state: s, card: own.id };
  let card = null;
  const take = (pile) => { const i = pile.findIndex(is); if (i >= 0) [card] = pile.splice(i, 1); return i >= 0; };
  if (!take(deck)) {
    const holder = Object.keys(hands).map(Number).find((p) => p !== player && hands[p].some(is));
    if (holder !== undefined) { take(hands[holder]); if (deck.length) hands[holder].push(deck.pop()); } else if (!take(discard)) return null;
  }
  hands[player].push(card);
  return { state: s, card: card.id };
}

/** The same position without that card (it goes to the discard pile). */
export function withoutCard(g, player, id) {
  const s = copy(g); const hand = s.cards.hands[player]; const i = hand.findIndex((c) => c.id === id);
  if (i >= 0) s.cards.discard.push(...hand.splice(i, 1));
  return s;
}

// What one way of playing on leads to in guessed world number i. The first action must be legal; a
// later one that no longer is (say the card was intercepted) is skipped.
function look(state, actions, player, seed, known = 0) {
  const s = guessWorld(state, player, rng(seed), known);
  actions.forEach((a, n) => {
    for (let k = 0; k < 20 && n && s.stack.length; k++) applyAction(s, aiAction(s, all));
    if (n === 0) applyAction(s, a); else try { applyAction(s, a); } catch { /* not possible any more */ }
  });
  return playout(s, player, DEPTH) * 50; // 0 = last, 100 = first
}

/** Average gain of line x over line y in the same n guessed worlds, with its standard error. */
export function compare(x, y, player, n, seed) {
  let sum = 0; let sq = 0;
  for (let i = 0; i < n; i++) {
    const d = look(x.state, x.actions, player, seed + i * 7919, x.known) - look(y.state, y.actions, player, seed + i * 7919);
    sum += d; sq += d * d;
  }
  const mean = sum / n;
  return { gain: mean, se: Math.sqrt(Math.max(0, sq / n - mean * mean) / Math.max(1, n - 1)) };
}

const DECLARED = ['bombard', 'carrierSupport', 'drone'];

/**
 * Every way to use a card of this kind at this moment of the game, next to not having it:
 * [{ player, play: { state, actions }, none: { state, actions } }]. next: what the game does now.
 */
export function chances(g, player, kind, next) {
  const ghost = withCard(g, player, kind);
  if (!ghost) return [];
  const { state, card } = ghost; const out = []; const mine = mover(g) === player && !g.stack.length;
  const byMe = next && (next.player ?? mover(g)) === player && next.card !== card;
  const none = { state: withoutCard(state, player, card), actions: byMe ? [next] : [] };
  const add = (actions, from = { state, none }) => out.push({ player, play: { state: from.state, actions }, none: from.none });
  const ours = (list) => list.filter((a) => a.type === 'card' && a.card === card);
  // Answering a card someone else is about to play: they play it, and the ghost hand may respond.
  if (next?.type === 'card' && next.player !== player && ['intercept', 'antiAir'].includes(kind)) {
    const s = copy(state);
    try { applyAction(s, next); } catch { return out; }
    if (!s.stack.length) return out;
    const from = { state: s, none: { state: withoutCard(s, player, card), actions: [{ type: 'resolveCard' }] } };
    for (const a of ours(cardPlays(s, player, [kind]))) add([a], from);
    return out;
  }
  if (!mine) {
    for (const w of stepIns(state, (p) => p === player)) for (const a of ours(w.cards)) add([a]);
    return out;
  }
  for (const a of ours(ownChoices(state, player).cards)) {
    if (kind === 'paradrop') {
      // Paradrop is only worth something with the attack or move it opens up.
      const s = copy(state); applyAction(s, a);
      if (!s.stack.length) {
        const go = legalActions(s).find((x) => x.from === a.base && x.to === a.target && ['attack', 'move'].includes(x.type));
        if (go) { add([a, go.type === 'attack' ? { type: 'attack', from: go.from, to: go.to } : { type: 'move', from: go.from, to: go.to, units: go.max }]); continue; }
      }
    }
    add(byMe && g.phase !== 'battle' ? [a, next] : [a]);
  }
  // Cards for a declared attack can make an attack worthwhile that nobody would start without them.
  if (DECLARED.includes(kind) && g.phase === 'actions' && canAct(g.turn)) {
    const f = g.turn.faction;
    const attacks = legalActions(state).filter((x) => x.type === 'attack' && unitsOn(state, x.from) > 1 && ownerOf(state, x.to) !== null)
      .sort((x, y) => spaceValue(state, f, y.to) - spaceValue(state, f, x.to));
    let found = 0;
    for (const x of attacks) {
      const attack = { type: 'attack', from: x.from, to: x.to }; const s = copy(state);
      try { applyAction(s, attack); } catch { continue; }
      const plays = ours(cardPlays(s, player, [kind]));
      for (const a of plays) add([attack, a]);
      if (plays.length && ++found >= 4) break;
    }
  }
  return out;
}

const LOOKS = { first: 16, second: 64, last: 300, next: 120 };

// The same play, finished as well as the network can: the pick or payment, then the move after it.
function polish(c, seed, looks) {
  const [card] = c.play.actions; const { player } = c; let { state } = c.play; let first = card; let known = 0;
  const fin = card.type === 'card' ? finishCard(state, card) : null;
  if (fin?.ways.length) {
    let top = -Infinity; known = fin.known;
    for (const w of fin.ways.slice(0, 12)) {
      let v = 0; for (let i = 0; i < 12; i++) v += look(state, [w], player, seed + i * 104729, known);
      if (v > top) { top = v; first = w; }
    }
  }
  const play = { state, actions: [first, ...c.play.actions.slice(1)], known }; let { none } = c;
  const paired = state.cards.hands[player].find((x) => x.id === card.card)?.kind === 'paradrop' && c.play.actions.length > 1;
  if (mover(state) === player && !state.stack.length && state.phase !== 'battle') {
    // Both sides get a freshly searched next move, thought about equally long. Otherwise the
    // moments that look best would be those where the game itself had just made a poor move.
    const move = bestMove(none.state, player, looks.next);
    if (move) none = { ...none, actions: [move] };
    if (card.type === 'card' && !paired) {
      const s = copy(state); applyAction(s, first);
      for (let k = 0; k < 20 && s.stack.length; k++) applyAction(s, { type: 'resolveCard' });
      const follow = mover(s) === player && s.phase === state.phase ? bestMove(s, player, looks.next) : null;
      play.actions = follow ? [first, follow] : [first];
    }
  }
  return { player, play, none };
}
function bestMove(s, player, playouts) {
  const a = mixedAction(s, all, () => 'nn', false, { playouts, ownCards: () => false });
  return a && a.type !== 'card' ? a : null;
}

/** Collects one card's chances through a round, then measures the best of them. */
export function cardTrial(player, kind, seed, looks = LOOKS) {
  let best = []; let moments = 0;
  return {
    player, kind,
    see(g, next) {
      const list = chances(g, player, kind, next).slice(0, 8);
      if (list.length) moments++;
      for (const c of list) {
        try { best.push({ c, v: compare(c.play, c.none, player, looks.first, seed + 1).gain }); } catch { /* not legal after all */ }
      }
      best.sort((x, y) => y.v - x.v); best = best.slice(0, 3);
    },
    /** { moments, gain, se }: the best use, judged on looks that had no part in choosing it. */
    done() {
      if (!best.length) return { moments, gain: null, se: null };
      const round2 = best.map(({ c }) => { const p = polish(c, seed + 2, looks); return { p, v: compare(p.play, p.none, player, looks.second, seed + 3).gain }; }).sort((x, y) => y.v - x.v);
      const { p } = round2[0];
      return { moments, ...compare(p.play, p.none, player, looks.last, seed + 4) };
    },
  };
}
