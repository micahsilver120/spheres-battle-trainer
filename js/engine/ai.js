// A rule-based AI. It plays any faction, uses the exact combat odds to pick attacks, and
// plays special cards when they help. No DOM: the Game tab and the simulator both use it.
//
// aiAction(state, isAI) returns the next action an AI should take, or null when the game is
// waiting for a human (or for the next turn card to be drawn: the caller flips it).
import { createSolver, DEFAULT_RULES } from '../combat.js';
import { getBoard } from '../board.js';
import {
  ownerOf, unitsOn, spacesOf, territoriesOf, playerOf, mobilizingFaction, cloneState,
} from './game.js';
import {
  legalActions, applyAction, canAct, movable, sameOwnerPlayer, roundResult,
} from './actions.js';
import { cardOptions, defaultParams, battleSide, discardOptions } from './cards.js';

const solvers = new Map();
const solver = (specialDice) => {
  if (!solvers.has(specialDice)) solvers.set(specialDice, createSolver({ ...DEFAULT_RULES, specialDice }));
  return solvers.get(specialDice);
};

// Teamwork: a player wins with their best faction, so their factions pool each sphere into
// one of them (the "holder": the teammate owning most of it) by annexing. Off only for tests.
let teamwork = true;
const teammate = (state, f, g) => g !== null && g !== f && playerOf(state, g) === playerOf(state, f);

/** The faction of f's player that should end up holding this sphere: the one owning most of it. */
export function sphereHolder(state, f, sphere) {
  const B = getBoard(state.board);
  const members = B.SPHERE_TERRITORIES[sphere];
  let best = f;
  let bestN = -1;
  for (const x of state.factions) {
    if (x.player !== playerOf(state, f)) continue;
    const n = members.filter((m) => ownerOf(state, m) === x.id).length;
    if (n > bestN || (n === bestN && x.id === f)) { best = x.id; bestN = n; }
  }
  return best;
}

/** How much faction f wants space id (production, capitals, oil, cards, sphere completion). */
export function spaceValue(state, f, id) {
  const B = getBoard(state.board);
  const sp = B.SPACES.get(id);
  if (sp.kind !== 'land') return 0.8;
  let v = sp.value + (sp.capital ? 3 : 0) + (sp.oil ? 2 : 0) + (sp.poi ? 1 : 0);
  const members = B.SPHERE_TERRITORIES[sp.sphere];
  const mine = members.filter((m) => m !== id && ownerOf(state, m) === f).length;
  const team = teamwork ? members.filter((m) => m !== id && teammate(state, f, ownerOf(state, m))).length : 0;
  if (mine === members.length - 1) v += 10; // completes a sphere
  else if (team && mine + team === members.length - 1) v += 6; // completes it for the team (annex the rest)
  else v += (6 * (mine + 0.6 * team)) / members.length;
  const owner = ownerOf(state, id);
  if (owner !== null && owner !== f && members.every((m) => ownerOf(state, m) === owner)) v += 5; // breaks one
  return v;
}

const isOpponent = (state, f, g) => g !== null && g !== f && !sameOwnerPlayer(state, f, g);

/** Pressure on one of f's spaces: enemy units next to it. */
function threat(state, f, id) {
  return getBoard(state.board).neighbors(id).reduce((s, n) => s + (isOpponent(state, f, ownerOf(state, n)) ? unitsOn(state, n) : 0), 0);
}

/** Where new units help most: next to things worth taking, and under threat. */
export function placementScore(state, f, id) {
  const B = getBoard(state.board);
  let s = 0;
  for (const n of B.neighbors(id)) {
    const o = ownerOf(state, n);
    if (o === null) s += spaceValue(state, f, n) * 0.6;
    else if (isOpponent(state, f, o)) s += spaceValue(state, f, n) * 0.5 + unitsOn(state, n) * 0.4;
  }
  s += threat(state, f, id) * 0.3;
  if (teamwork) {
    const sphere = B.SPACES.get(id).sphere;
    // Don't build up a territory that a teammate should take over.
    if (sphere && sphereHolder(state, f, sphere) !== f) s -= 4;
    // Units next to a teammate's territory in a sphere f holds let f annex it.
    for (const n of B.neighbors(id)) {
      const o = ownerOf(state, n);
      const sp = B.SPACES.get(n);
      if (teammate(state, f, o) && sp.sphere && sphereHolder(state, f, sp.sphere) === f) s += 3 + unitsOn(state, n);
    }
  }
  return s;
}

// Play a card if a quick look ahead says it helps (or the card is always useful).
function tryCards(state, player, kinds, judge = () => true) {
  for (const o of cardOptions(state, player)) {
    if (!kinds.includes(o.kind)) continue;
    const params = defaultParams(state, player, o.card.id, o.faction);
    if (!params) continue;
    const action = { type: 'card', player, card: o.card.id, faction: o.faction, ...params };
    if (judge(action, o)) return action;
  }
  return null;
}

/** Would this action make the pending battle round better for `side`? */
function helpsRound(state, action, side) {
  const before = roundResult(state.battle);
  const trial = cloneState({ ...state, log: [] }); // the log isn't needed for a look-ahead
  try { applyAction(trial, action); } catch { return false; }
  if (!trial.battle?.pending) return false;
  const after = roundResult(trial.battle);
  const gain = (r) => (side === 'att' ? r.defLoss - r.attLoss : r.attLoss - r.defLoss);
  return gain(after) > gain(before);
}

function stackResponse(state, isAI) {
  const top = state.stack.at(-1);
  // Intercept a card that hurts this AI: a big card played by an opponent.
  const BIG = ['nuclearMissile', 'icbm', 'drone', 'sparkUnrest', 'rocketFire', 'conspiracy', 'armsRace', 'bombard', 'policeState'];
  for (let p = 0; p < state.players; p++) {
    if (p === top.player || !isAI(p)) continue;
    const hand = state.cards.hands[p];
    const opp = state.factions.filter((x) => x.player === p).every((x) => isOpponent(state, x.id, top.faction));
    if (!opp) continue;
    if (top.kind === 'drone' && battleSide(state, p) === 'def') {
      const aa = hand.find((c) => c.kind === 'antiAir');
      if (aa) return { type: 'card', player: p, card: aa.id, n: 2 };
    }
    const ic = hand.find((c) => c.kind === 'intercept');
    if (ic && BIG.includes(top.kind) && top.kind !== 'intercept') return { type: 'card', player: p, card: ic.id };
  }
  // Nobody human could answer: carry on.
  const humanCould = Array.from({ length: state.players }, (_, p) => p).some((p) => p !== top.player && !isAI(p)
    && state.cards.hands[p].some((c) => c.kind === 'intercept' || (c.kind === 'antiAir' && top.kind === 'drone')));
  return humanCould ? null : { type: 'resolveCard' };
}

function battleAction(state, isAI) {
  const b = state.battle;
  const attP = playerOf(state, b.attacker);
  const defP = playerOf(state, b.defender);
  if (b.won) return isAI(attP) ? { type: 'moveIn', units: b.maxMoveIn } : null;
  if (b.pending) {
    const COMBAT = ['sniper', 'heavyArmor', 'eliteUnit', 'combatCopter'];
    for (const [p, side] of [[defP, 'def'], [attP, 'att']]) {
      if (!isAI(p)) continue;
      const a = tryCards(state, p, COMBAT, (act) => helpsRound(state, act, side));
      if (a) return a;
      // Desperate fighting with a big hand, when the round is going badly.
      const r = roundResult(b);
      const losing = side === 'att' ? r.attLoss > r.defLoss : r.defLoss > r.attLoss;
      if (losing && state.cards.hands[p].length >= 5 && discardOptions(state, p) === 'desperate') {
        return { type: 'desperate', player: p, card: state.cards.hands[p][0].id };
      }
    }
    return isAI(attP) ? { type: 'resolve' } : null;
  }
  const def = unitsOn(state, b.to);
  if (b.rounds === 0) {
    if (isAI(defP)) {
      const a = tryCards(state, defP, ['antiAir', 'subStrike']);
      if (a) return a;
    }
    if (isAI(attP)) {
      const a = tryCards(state, attP, ['bombard', 'carrierSupport', 'specialForces']);
      if (a) return a;
      if (b.att >= def + 3) {
        const d = tryCards(state, attP, ['drone']);
        if (d) return { ...d, n: Math.min(5, def, b.att - 1) || 1 };
      }
    }
  }
  if (!isAI(attP)) return null;
  const specials = b.carrier ? 0 : b.specialDice;
  const o = solver(specials).odds(b.att, def);
  if (b.rounds > 0 && o.attWin < 0.25) return { type: 'stop' };
  return { type: 'roll' };
}

function mobilizeAction(state, isAI) {
  const f = mobilizingFaction(state);
  const p = playerOf(state, f);
  if (!isAI(p)) return null;
  const card = tryCards(state, p, ['draft', 'infrastructure', 'energySector', 'maritimePower']);
  if (card) return card;
  const hand = state.cards.hands[p];
  if (hand.length > 4 && discardOptions(state, p) === 'unit') {
    const keep = ['intercept', 'sniper', 'heavyArmor', 'airSupremacy', 'icbm'];
    const c = hand.find((x) => !keep.includes(x.kind)) || hand[0];
    return { type: 'discardForUnit', player: p, card: c.id };
  }
  const lands = territoriesOf(state, f);
  const best = lands.reduce((a, id) => (placementScore(state, f, id) > placementScore(state, f, a) ? id : a), lands[0]);
  return { type: 'place', to: best, units: state.mobilize.remaining };
}

function turnAction(state, isAI, opts) {
  const t = state.turn;
  const f = t.faction;
  const p = playerOf(state, f);
  if (!isAI(p)) return null;
  const B = getBoard(state.board);
  if (!canAct(t)) return { type: 'endTurn' };
  const legal = legalActions(state);
  // Score every attack with the exact odds.
  const minOdds = opts.minOdds ?? 0.6;
  let bestAttack = null;
  for (const a of legal.filter((x) => x.type === 'attack')) {
    const att = movable(state, a.from);
    const def = unitsOn(state, a.to);
    const o = solver(B.combatSituation(a.from, a.to).specialDice).odds(att, def);
    const score = o.attWin * spaceValue(state, f, a.to) - (att - o.attWin * o.attIfWin) * 0.35;
    if (o.attWin >= minOdds && score > 1 && (!bestAttack || score > bestAttack.score)) bestAttack = { a, score };
  }
  // Cards before the action.
  if (t.used === 0 && !t.lastMove) {
    const pre = tryCards(state, p, ['oilBoom', 'charismaticLeader', 'resupply', 'research', 'revolution', 'conversion', 'rocketFire', 'surface']);
    if (pre) return pre;
    if (bestAttack && t.actions === 1) { const air = tryCards(state, p, ['airSupremacy']); if (air) return air; }
    if (state.round > 1) {
      const icbm = tryCards(state, p, ['icbm'], (act) => isOpponent(state, f, ownerOf(state, act.target)) && unitsOn(state, act.target) >= 4);
      if (icbm && !bestAttack) return icbm;
    }
  }
  // Completing a sphere by annexing a teammate's territory comes first.
  const pool = teamwork ? bestAnnex(state, f, legal) : null;
  if (pool && pool.completes) return pool.a;
  if (bestAttack) return { type: 'attack', from: bestAttack.a.from, to: bestAttack.a.to };
  // Make way for a teammate: empty (down to 1) a territory in a sphere the teammate holds.
  const handOff = teamwork ? handOffMove(state, f, legal) : null;
  if (handOff) return handOff;
  // Expand into the most valuable empty space.
  let bestMove = null;
  for (const a of legal.filter((x) => x.type === 'move' && ownerOf(state, x.to) === null)) {
    const v = spaceValue(state, f, a.to) + (B.isSea(a.to) ? onwardValue(state, f, a.to) : 0);
    if (!bestMove || v > bestMove.v) bestMove = { a, v };
  }
  if (bestMove && bestMove.v >= 1) {
    const { a } = bestMove;
    const sea = B.isSea(a.to);
    const units = sea ? a.max : Math.max(1, Math.min(a.max, Math.ceil(a.max / 3)));
    return { type: 'move', from: a.from, to: a.to, units };
  }
  // Annex from a teammate when that pools a sphere into the faction holding most of it.
  const annex = bestAnnex(state, f, legal);
  if (annex && annex.score >= 6) return annex.a;
  // Bring idle units forward.
  const fwd = forwardMove(state, f, legal);
  if (fwd) return fwd;
  return t.used < t.actions ? { type: 'pass' } : { type: 'endTurn' };
}

// Units f keeps on a territory its teammate should take over make the annex costly:
// move them out to one of f's own spaces, leaving the 1 that must stay.
function handOffMove(state, f, legal) {
  const B = getBoard(state.board);
  for (const a of legal.filter((x) => x.type === 'move' && ownerOf(state, x.to) === f)) {
    const sphere = B.SPACES.get(a.from).sphere;
    if (!sphere || sphereHolder(state, f, sphere) === f) continue;
    const toSphere = B.SPACES.get(a.to).sphere;
    if (toSphere === sphere) continue;
    const holder = sphereHolder(state, f, sphere);
    if (!B.neighbors(a.from).some((n) => ownerOf(state, n) === holder)) continue; // nobody to hand it to yet
    if (a.max >= 2) return { type: 'move', from: a.from, to: a.to, units: a.max };
  }
  return null;
}

// The most useful annex: into a sphere f holds, best if it completes it.
function bestAnnex(state, f, legal) {
  const B = getBoard(state.board);
  let best = null;
  for (const a of legal.filter((x) => x.type === 'annex')) {
    const sphere = B.SPACES.get(a.to).sphere;
    if (!sphere) continue; // sea zones: nothing to pool
    if (teamwork && sphereHolder(state, f, sphere) !== f) continue; // the sphere is pooling elsewhere
    const members = B.SPHERE_TERRITORIES[sphere];
    const completes = members.every((m) => m === a.to || ownerOf(state, m) === f);
    const score = spaceValue(state, f, a.to) + (completes ? 10 : 0);
    if (!best || score > best.score) best = { a: { type: 'annex', from: a.from, to: a.to, units: a.min }, score, completes };
  }
  return best;
}

// What lies beyond a sea zone: the best empty land next to it.
function onwardValue(state, f, sea) {
  const B = getBoard(state.board);
  return Math.max(0, ...B.neighbors(sea).filter((n) => !B.isSea(n) && ownerOf(state, n) === null).map((n) => spaceValue(state, f, n) * 0.5));
}

// Units deep inside your own land move one step toward the frontier.
function forwardMove(state, f, legal) {
  const B = getBoard(state.board);
  const mine = new Set(spacesOf(state, f));
  const dist = new Map();
  const queue = [];
  for (const id of mine) {
    if (B.neighbors(id).some((n) => !mine.has(n))) { dist.set(id, 0); queue.push(id); }
  }
  while (queue.length) {
    const id = queue.shift();
    for (const n of B.neighbors(id)) if (mine.has(n) && !dist.has(n)) { dist.set(n, dist.get(id) + 1); queue.push(n); }
  }
  let best = null;
  for (const a of legal.filter((x) => x.type === 'move' && mine.has(x.to))) {
    const gain = (dist.get(a.from) ?? 0) - (dist.get(a.to) ?? 0);
    if (gain > 0 && a.max >= 2 && (!best || a.max > best.max)) best = a;
  }
  return best ? { type: 'move', from: best.from, to: best.to, units: best.max } : null;
}

export function aiAction(state, isAI, opts = {}) {
  teamwork = opts.teamwork ?? true;
  if (state.stack.length) return stackResponse(state, isAI);
  if (state.phase === 'over') return null;
  if (state.phase === 'battle') return battleAction(state, isAI);
  if (state.phase === 'mobilize') return mobilizeAction(state, isAI);
  if (state.phase === 'actions' && state.turn) return turnAction(state, isAI, opts);
  return null;
}
