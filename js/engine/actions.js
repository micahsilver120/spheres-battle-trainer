// Turns, actions and battles. Every change goes through applyAction() so a game can be
// replayed from its seed and action list, and an AI can list legal actions.
//
// Action shapes:
//   { type: 'pass' }
//   { type: 'move',   from, to, units }
//   { type: 'annex',  from, to, units }      into a space of a faction run by the same player
//   { type: 'attack', from, to }             starts a battle (phase 'battle')
//   { type: 'round',  attDice?, defDice? }   roll one battle round
//   { type: 'stop' }                         attacker ends the battle
//   { type: 'moveIn', units }                after winning, move into the taken space
//   { type: 'place',  to, units }            mobilization
import { rollRound } from '../combat.js';
import { getBoard } from '../board.js';
import { stateRng } from './rng.js';
import {
  log, ownerOf, unitsOn, spacesOf, startMobilization, placeUnits, mobilizingFaction, FACTION_NAMES,
} from './game.js';
import { finalStandings } from './score.js';

const board = (state) => getBoard(state.board);
const name = (state, id) => board(state).SPACES.get(id).name;
const fname = (f) => FACTION_NAMES[f];

// Units that may leave a space: a territory keeps 1 behind.
export const movable = (state, id) => Math.max(0, unitsOn(state, id) - (board(state).isSea(id) ? 0 : 1));
const sameOwnerPlayer = (state, a, b) => a !== b && state.factions[a].player === state.factions[b].player;

// ----- whose turn ------------------------------------------------------------
// Flip turn cards until a living faction is up. Ends the round when the deck runs out.
export function activeFaction(state) {
  if (state.phase === 'mobilize') return mobilizingFaction(state);
  if (state.phase === 'battle') return state.battle.attacker;
  if (state.phase !== 'actions') return null;
  while (!state.turn) {
    if (!state.deck.length) { endRound(state); if (state.phase !== 'actions') return activeFaction(state); continue; }
    const f = state.deck.shift();
    if (spacesOf(state, f).length) state.turn = { faction: f, bonusFrom: null };
  }
  return state.turn.faction;
}

function endTurn(state) {
  state.turn = null;
}

function endRound(state) {
  log(state, 'Round over');
  if (state.round >= state.rounds) {
    state.phase = 'over';
    state.winner = finalStandings(state);
    log(state, `Game over: ${state.winner.summary}`);
    return;
  }
  state.round++;
  startMobilization(state);
}

// ----- control changes -------------------------------------------------------
function takeControl(state, f, id, units, { annex = false } = {}) {
  const prev = ownerOf(state, id);
  state.spaces[id] = { owner: f, units };
  if (prev === f) return;
  const sp = board(state).SPACES.get(id);
  if (sp.capital) state.cardHolder[id] = f;
  if (sp.poi && !annex) {
    state.factions[f].specialCards++;
    log(state, `${fname(f)} draws a special card at ${sp.name}`);
  }
}

function removeUnits(state, id, n) {
  const s = state.spaces[id];
  s.units -= n;
  if (s.units <= 0) delete state.spaces[id];
}

// ----- legality --------------------------------------------------------------
function checkFromTo(state, f, from, to) {
  if (ownerOf(state, from) !== f) throw new Error(`${fname(f)} does not hold ${from}`);
  if (!board(state).SPACES.has(to) || !board(state).adjacent(from, to)) throw new Error(`${from} and ${to} are not connected`);
  const b = state.turn.bonusFrom;
  if (b) {
    if (from !== b) throw new Error('the bonus action must use the units that just moved');
    if (!board(state).isSea(to)) throw new Error('the bonus action must end on a sea zone');
  }
}

/**
 * Legal actions for the active player, as templates. Moves and annexes give a unit range
 * (min..max) rather than one entry per count.
 */
export function legalActions(state) {
  const f = activeFaction(state);
  if (f === null) return [];
  if (state.phase === 'mobilize') {
    return spacesOf(state, f).filter((id) => !board(state).isSea(id)).map((to) => ({ type: 'place', to, min: 1, max: state.mobilize.remaining }));
  }
  if (state.phase === 'battle') {
    const b = state.battle;
    if (b.won) return [{ type: 'moveIn', min: b.minMoveIn, max: b.maxMoveIn }];
    return [{ type: 'round', maxAttDice: Math.min(5, b.att), maxDefDice: Math.min(5, unitsOn(state, b.to)) }, { type: 'stop' }];
  }
  const out = [{ type: 'pass' }];
  const froms = state.turn.bonusFrom ? [state.turn.bonusFrom] : spacesOf(state, f);
  for (const from of froms) {
    const max = movable(state, from);
    if (max < 1) continue;
    for (const to of board(state).neighbors(from)) {
      if (state.turn.bonusFrom && !board(state).isSea(to)) continue;
      const owner = ownerOf(state, to);
      if (owner === null || owner === f) out.push({ type: 'move', from, to, min: 1, max });
      else if (sameOwnerPlayer(state, f, owner)) {
        if (max > unitsOn(state, to)) out.push({ type: 'annex', from, to, min: unitsOn(state, to) + 1, max });
      } else out.push({ type: 'attack', from, to });
    }
  }
  return out;
}

// ----- applying actions ------------------------------------------------------
export function applyAction(state, action) {
  const f = activeFaction(state);
  if (f === null) throw new Error('the game is over');
  const handler = HANDLERS[state.phase]?.[action.type];
  if (!handler) throw new Error(`${action.type} is not allowed during ${state.phase}`);
  handler(state, f, action);
  return state;
}

const HANDLERS = {
  mobilize: {
    place(state, f, { to, units = 1 }) { placeUnits(state, to, units); },
  },
  actions: {
    pass(state, f) {
      log(state, `${fname(f)} ${state.turn.bonusFrom ? 'skips the sea bonus' : 'passes'}`);
      endTurn(state);
    },
    move(state, f, { from, to, units }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner !== null && owner !== f) throw new Error(`${to} is held by ${fname(owner)}`);
      checkUnits(units, 1, movable(state, from));
      removeUnits(state, from, units);
      if (owner === f) state.spaces[to].units += units;
      else takeControl(state, f, to, units);
      log(state, `${fname(f)} moves ${units} ${name(state, from)} → ${name(state, to)}`);
      // Units that started on a sea zone and moved to another sea zone get a bonus action.
      if (!state.turn.bonusFrom && board(state).isSea(from) && board(state).isSea(to)) {
        state.turn.bonusFrom = to;
      } else endTurn(state);
    },
    annex(state, f, { from, to, units }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner === null || !sameOwnerPlayer(state, f, owner)) throw new Error('annex only a faction run by the same player');
      checkUnits(units, unitsOn(state, to) + 1, movable(state, from));
      removeUnits(state, from, units);
      takeControl(state, f, to, units, { annex: true });
      log(state, `${fname(f)} annexes ${name(state, to)} from ${fname(owner)} with ${units}`);
      endTurn(state);
    },
    attack(state, f, { from, to }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner === null || owner === f) throw new Error(`nothing to attack at ${to}`);
      if (sameOwnerPlayer(state, f, owner)) throw new Error('factions run by the same player annex instead of attacking');
      const att = movable(state, from);
      if (att < 1) throw new Error('no eligible units');
      const sit = board(state).combatSituation(from, to);
      state.battle = {
        from, to, attacker: f, defender: owner, situation: sit.name, specialDice: sit.specialDice,
        att, startAtt: att, startDef: unitsOn(state, to), rounds: 0, won: false, last: null,
      };
      state.phase = 'battle';
      log(state, `${fname(f)} attacks ${name(state, to)} (${fname(owner)}, ${unitsOn(state, to)}) from ${name(state, from)} with ${att} [${sit.name}]`);
    },
  },
  battle: {
    round(state, f, { attDice, defDice } = {}) {
      const b = state.battle;
      if (b.won) throw new Error('battle won: move in');
      const d = unitsOn(state, b.to);
      const r = rollRound(b.att, d, {
        rules: { specialDice: b.specialDice }, attDice, defDice, rng: stateRng(state),
      });
      b.rounds++;
      b.last = r;
      b.att = r.a;
      removeUnits(state, b.from, r.attLoss);
      const defLoss = r.bothWiped ? d : r.defLoss;
      log(state, `  round ${b.rounds}: ${r.attDice}v${r.defDice}, attacker loses ${r.attLoss}, defender loses ${defLoss}`);
      if (r.winner === 'attacker') {
        delete state.spaces[b.to];
        b.won = true;
        b.minMoveIn = Math.min(r.attDice - r.attLoss, movable(state, b.from));
        b.maxMoveIn = movable(state, b.from);
        return;
      }
      if (r.winner === 'defender') {
        if (r.bothWiped) {
          if (board(state).isSea(b.to)) {
            delete state.spaces[b.to];
            log(state, `  both sides wiped out; ${name(state, b.to)} is empty`);
          } else {
            state.spaces[b.to] = { owner: b.defender, units: 1 };
            log(state, `  both sides wiped out; local resistance: ${fname(b.defender)} keeps ${name(state, b.to)} with 1`);
          }
        } else removeUnits(state, b.to, r.defLoss);
        finishBattle(state);
        return;
      }
      removeUnits(state, b.to, r.defLoss);
    },
    stop(state) {
      const b = state.battle;
      if (b.won) throw new Error('battle won: move in');
      log(state, `  attacker stops after ${b.rounds} round${b.rounds === 1 ? '' : 's'}`);
      finishBattle(state);
    },
    moveIn(state, f, { units }) {
      const b = state.battle;
      if (!b.won) throw new Error('the battle is not won');
      checkUnits(units, b.minMoveIn, b.maxMoveIn);
      removeUnits(state, b.from, units);
      takeControl(state, f, b.to, units);
      log(state, `  ${fname(f)} takes ${name(state, b.to)} and moves in ${units}`);
      finishBattle(state);
    },
  },
};

function checkUnits(units, min, max) {
  if (!Number.isInteger(units) || units < min || units > max) throw new Error(`units must be ${min}..${max}`);
}

function finishBattle(state) {
  const b = state.battle;
  if (unitsOn(state, b.from) === 0) delete state.spaces[b.from];
  state.battle = null;
  state.phase = 'actions';
  // An attack after a sea move was the bonus action; either way the turn is over.
  endTurn(state);
}

/** Fight a whole battle with a simple policy: attack until won or attackers run out. */
export function autoBattle(state, { stopBelow = 0, moveIn = 'all' } = {}) {
  while (state.phase === 'battle' && !state.battle.won) {
    if (state.battle.att <= stopBelow) { applyAction(state, { type: 'stop' }); return state; }
    applyAction(state, { type: 'round' });
  }
  if (state.phase === 'battle') {
    const b = state.battle;
    applyAction(state, { type: 'moveIn', units: moveIn === 'all' ? b.maxMoveIn : b.minMoveIn });
  }
  return state;
}
