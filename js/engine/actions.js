// Turns, actions and battles. Every change goes through applyAction() so a game can be
// replayed from its seed and action list, and an AI can list legal actions.
//
// Action shapes (the active faction's):
//   { type: 'pass', place? }                 place: territory, when Infrastructure is on the table
//   { type: 'move',   from, to, units }
//   { type: 'annex',  from, to, units }      into a space of a faction run by the same player
//   { type: 'attack', from, to }             declares an attack (phase 'battle')
//   { type: 'endTurn' }                      after the action(s); cards may be played before it
//   { type: 'roll', attDice?, defDice? }     roll a combat round; cards may then be played
//   { type: 'resolve' }                      apply the rolled round's losses
//   { type: 'round', attDice?, defDice? }    roll and resolve in one step
//   { type: 'stop' }                         attacker ends the battle (between rounds)
//   { type: 'moveIn', units }                after winning, move into the taken space
//   { type: 'place',  to, units }            mobilization
// Card actions (any player, see cards.js):
//   { type: 'card', player, card, faction?, ...params }
//   { type: 'resolveCard' }                  nobody responds to the card on the stack
//   { type: 'discardForUnit', player, card } mobilization: +1 unit for the placing faction
//   { type: 'desperate', player, card }      combat: discard for 1 extra special die this round
//   { type: 'diplomacyDeal', player, keep, give }  after Diplomacy played with deal: 'choose'
//   { type: 'forcesSplit', player, kills }   Special Forces: flexible dice counted as kills
import { bestGrouping, SPECIAL_FACES, DEFAULT_RULES } from '../combat.js';
import { getBoard } from '../board.js';
import { nextRandom } from './rng.js';
import {
  log, ownerOf, unitsOn, spacesOf, startRound, placeUnits, mobilizingFaction, factionName, playerName,
  playerOf, drawCard, MAX_BONUS_ROUNDS, BONUS_ROUND_UNITS,
} from './game.js';
import { finalStandings } from './score.js';
import { CARD_HANDLERS } from './cards.js';

const board = (state) => getBoard(state.board);
const name = (state, id) => board(state).SPACES.get(id).name;
const fname = (state, f) => factionName(state, f);
const MAX_DICE = DEFAULT_RULES.maxDice;

// Units that may leave a space: a territory keeps 1 behind.
export const movable = (state, id) => Math.max(0, unitsOn(state, id) - (board(state).isSea(id) ? 0 : 1));
export const sameOwnerPlayer = (state, a, b) => a !== b && state.factions[a].player === state.factions[b].player;

export const rollSpecial = (state) => SPECIAL_FACES[Math.floor(nextRandom(state) * 3)];
export const rollDie = (state) => 1 + Math.floor(nextRandom(state) * 6);

// ----- whose turn ------------------------------------------------------------
export function newTurn(faction) {
  return {
    faction, actions: 1, used: 0, bonusFrom: null, redeploys: 0, paradrop: null,
    movedInto: [], lastMove: null,
  };
}

// Flip turn cards until a living faction is up. Ends the round when the deck runs out.
export function activeFaction(state) {
  if (state.phase === 'mobilize') return mobilizingFaction(state);
  if (state.phase === 'battle') return state.battle.attacker;
  if (state.phase !== 'actions') return null;
  while (!state.turn) {
    if (!state.deck.length) { endRound(state); if (state.phase !== 'actions') return activeFaction(state); continue; }
    const f = state.deck.shift();
    state.drawn = (state.drawn || 0) + 1;
    if (spacesOf(state, f).length) state.turn = newTurn(f);
  }
  return state.turn.faction;
}

/** Can the turn still take an action (regular, sea bonus or Convoy redeploy)? */
export const canAct = (t) => Boolean(t) && (t.used < t.actions || t.bonusFrom !== null || t.redeploys > 0);

export function endTurn(state) {
  state.turn = null;
}

function endRound(state) {
  log(state, 'Round over');
  if (state.round >= state.rounds) {
    // Rulebook: a tie for first between different players' factions goes to bonus rounds,
    // where each tied faction places 3 extra units, until one faction ends a round first.
    const capped = state.bonusRound >= MAX_BONUS_ROUNDS;
    const result = finalStandings(state, { optionalTiebreak: state.optionalTiebreak || capped });
    if (result.bonusRounds && !capped) {
      state.bonusRound = (state.bonusRound || 0) + 1;
      state.bonusFactions = result.tied;
      log(state, `Tie for first: bonus round ${state.bonusRound} (${result.tied.map((f) => fname(state, f)).join(', ')} place ${BONUS_ROUND_UNITS} bonus units)`);
      state.round++;
      startRound(state);
      return;
    }
    if (capped) state.optionalTiebreakUsed = true; // the rules have no limit; see MAX_BONUS_ROUNDS
    state.phase = 'over';
    state.bonusFactions = [];
    state.winner = result;
    log(state, `Game over: ${state.winner.summary}`);
    return;
  }
  state.round++;
  startRound(state);
}

/**
 * A player gives up (not a rulebook rule: a way to stop a game in the app). They finish last.
 * end: the game stops here and the others are placed by the board as it is. Without it the game
 * goes on and someone else (an AI) plays their factions, which can no longer win.
 */
function forfeit(state, { player, end = false }) {
  if (state.phase === 'over') throw new Error('the game is over');
  if (!(player >= 0 && player < state.players)) throw new Error('no such player');
  if (state.forfeits?.includes(player)) throw new Error(`${playerName(state, player)} has already forfeited`);
  const stop = end || state.players - (state.forfeits?.length || 0) <= 2;
  if (!stop && state.cards.deal?.player === player) throw new Error('deal the Diplomacy cards first');
  state.forfeits = [...(state.forfeits || []), player];
  log(state, `${playerName(state, player)} forfeits`);
  if (!stop) return;
  const result = finalStandings(state, { optionalTiebreak: true });
  state.optionalTiebreakUsed = true; // no bonus rounds after a forfeit
  if (result.bonusRounds) { result.bonusRounds = false; result.summary = result.summary.replace(/: bonus rounds$/, ''); }
  if (state.players - state.forfeits.length === 1) result.summary = `${playerName(state, result.winnerPlayer)} wins`;
  result.summary = `${playerName(state, player)} forfeited: ${result.summary}`;
  state.turn = null; state.battle = null; state.stack = []; state.cards.deal = null; state.bonusFactions = [];
  state.phase = 'over';
  state.winner = result;
  log(state, `Game over: ${result.summary}`);
}

// ----- control changes -------------------------------------------------------
/** Faction f takes (or reinforces) a space. Draws a card at a point of interest. */
export function takeControl(state, f, id, units, { annex = false } = {}) {
  const prev = ownerOf(state, id);
  if (prev === f) { state.spaces[id].units += units; return; }
  state.spaces[id] = { owner: f, units };
  const sp = board(state).SPACES.get(id);
  // Only start-location cards that were dealt are in play; the rest were removed from the game.
  // Conquering another faction's original start territory takes its card.
  if (sp.capital && id in state.cardHolder) state.cardHolder[id] = f;
  if (sp.poi && !annex) {
    const card = drawCard(state, playerOf(state, f));
    log(state, `${fname(state, f)} reaches ${sp.name}: ${playerName(state, playerOf(state, f))} draws a special card${card ? '' : ' (deck empty)'}`);
  }
}

/** Remove units from a space. A capital emptied by a card has its start card set aside. */
export function removeUnits(state, id, n, { byCard = false } = {}) {
  const s = state.spaces[id];
  if (!s) return;
  s.units -= n;
  if (s.units <= 0) {
    delete state.spaces[id];
    if (byCard && board(state).SPACES.get(id).capital) delete state.cardHolder[id];
  }
}

// ----- legality --------------------------------------------------------------
export const isBlocked = (state, id) => state.effects.nuked.includes(id) || state.effects.ceaseFire.includes(id);

/** Connected for this faction: board adjacency, plus a Paradrop link this turn. */
export function connected(state, f, from, to) {
  if (board(state).adjacent(from, to)) return true;
  const p = state.turn?.paradrop;
  return Boolean(p && state.turn.faction === f && p.base === from && p.target === to);
}

// Which allowance an action would use: a Convoy redeploy, the sea bonus, or a regular action.
function allowance(state, { from, to, redeploy }) {
  const t = state.turn;
  if (redeploy && t.redeploys > 0) return 'redeploy';
  if (t.bonusFrom && from === t.bonusFrom && board(state).isSea(to)) return 'bonus';
  if (t.used < t.actions) return 'action';
  return null;
}

function spend(state, kind) {
  const t = state.turn;
  if (kind === 'redeploy') t.redeploys--;
  else if (kind === 'bonus') t.bonusFrom = null;
  else t.used++;
}

function checkFromTo(state, f, from, to) {
  if (ownerOf(state, from) !== f) throw new Error(`${fname(state, f)} does not hold ${from}`);
  if (!board(state).SPACES.has(to) || !connected(state, f, from, to)) throw new Error(`${from} and ${to} are not connected`);
  if (isBlocked(state, to)) throw new Error(`${name(state, to)} cannot be entered this round`);
}

/**
 * Legal actions for the active faction, as templates. Moves and annexes give a unit range
 * (min..max) rather than one entry per count. Card plays are listed by cardOptions().
 */
export function legalActions(state) {
  if (state.stack.length) return [{ type: 'resolveCard' }];
  const f = activeFaction(state);
  if (f === null) return [];
  const B = board(state);
  if (state.phase === 'mobilize') {
    return spacesOf(state, f).filter((id) => !B.isSea(id)).map((to) => ({ type: 'place', to, min: 1, max: state.mobilize.remaining }));
  }
  if (state.phase === 'battle') {
    const b = state.battle;
    if (b.won) return [{ type: 'moveIn', min: b.minMoveIn, max: b.maxMoveIn }];
    if (b.pending) return [{ type: 'resolve' }];
    return [
      { type: 'roll', maxAttDice: Math.min(MAX_DICE, b.att), maxDefDice: Math.min(MAX_DICE, unitsOn(state, b.to)) },
      { type: 'stop' },
    ];
  }
  const t = state.turn;
  const out = [];
  if (t.used < t.actions) out.push({ type: 'pass' });
  out.push({ type: 'endTurn' });
  if (!canAct(t)) return out;
  for (const from of spacesOf(state, f)) {
    const max = movable(state, from);
    if (max < 1) continue;
    const targets = new Set(B.neighbors(from));
    if (t.paradrop && t.paradrop.base === from) targets.add(t.paradrop.target);
    for (const to of targets) {
      if (isBlocked(state, to)) continue;
      const owner = ownerOf(state, to);
      if (owner === null || owner === f) {
        if (allowance(state, { from, to, redeploy: owner === f })) out.push({ type: 'move', from, to, min: 1, max });
      } else if (!allowance(state, { from, to })) continue;
      else if (sameOwnerPlayer(state, f, owner)) {
        if (max > unitsOn(state, to)) out.push({ type: 'annex', from, to, min: unitsOn(state, to) + 1, max });
      } else out.push({ type: 'attack', from, to });
    }
  }
  return out;
}

// ----- applying actions ------------------------------------------------------
const CARD_ACTIONS = new Set(['card', 'resolveCard', 'discardForUnit', 'desperate', 'diplomacyDeal', 'forcesSplit']);

export function applyAction(state, action) {
  if (action.type === 'forfeit') { forfeit(state, action); return state; }
  if (state.cards?.deal && action.type !== 'diplomacyDeal') throw new Error(`waiting for ${playerName(state, state.cards.deal.player)} to deal the Diplomacy cards`);
  if (CARD_ACTIONS.has(action.type)) {
    CARD_HANDLERS[action.type](state, action);
    return state;
  }
  if (state.stack.length) throw new Error('a special card is waiting for responses');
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
    pass(state, f, { place } = {}) {
      const t = state.turn;
      if (t.used >= t.actions) throw new Error('no action left to pass with');
      t.used++;
      t.bonusFrom = null;
      t.lastMove = null;
      log(state, `${fname(state, f)} passes`);
      if (place && state.cards.table.some((x) => x.card.kind === 'infrastructure' && x.faction === f)) {
        if (ownerOf(state, place) !== f || board(state).isSea(place)) throw new Error('Infrastructure places on your own territory');
        state.spaces[place].units += 1;
        log(state, `  Infrastructure: +1 unit in ${name(state, place)}`);
      }
    },
    endTurn(state) {
      endTurn(state);
    },
    move(state, f, { from, to, units }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner !== null && owner !== f) throw new Error(`${to} is held by ${fname(state, owner)}`);
      checkUnits(units, 1, movable(state, from));
      const kind = allowance(state, { from, to, redeploy: owner === f });
      if (!kind) throw new Error(state.turn.bonusFrom ? 'the bonus action must use the units that just moved and end on a sea zone' : 'no action left');
      const t = state.turn;
      // Units that started the turn on a sea zone and move to another sea zone get a bonus action.
      const seaBonus = kind === 'action' && board(state).isSea(from) && board(state).isSea(to) && !t.movedInto.includes(from);
      spend(state, kind);
      removeUnits(state, from, units);
      takeControl(state, f, to, units);
      t.movedInto.push(to);
      t.lastMove = { faction: f, from, to, units };
      log(state, `${fname(state, f)} ${kind === 'redeploy' ? 'redeploys' : 'moves'} ${units} ${name(state, from)} → ${name(state, to)}${kind === 'bonus' ? ' (sea bonus)' : ''}`);
      if (seaBonus) t.bonusFrom = to;
    },
    annex(state, f, { from, to, units }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner === null || !sameOwnerPlayer(state, f, owner)) throw new Error('annex only a faction run by the same player');
      checkUnits(units, unitsOn(state, to) + 1, movable(state, from));
      const kind = allowance(state, { from, to });
      if (!kind) throw new Error('no action left');
      spend(state, kind);
      removeUnits(state, from, units);
      delete state.spaces[to];
      takeControl(state, f, to, units, { annex: true });
      state.turn.lastMove = null;
      log(state, `${fname(state, f)} annexes ${name(state, to)} from ${fname(state, owner)} with ${units}`);
    },
    attack(state, f, { from, to }) {
      checkFromTo(state, f, from, to);
      const owner = ownerOf(state, to);
      if (owner === null || owner === f) throw new Error(`nothing to attack at ${to}`);
      if (sameOwnerPlayer(state, f, owner)) throw new Error('factions run by the same player annex instead of attacking');
      const att = movable(state, from);
      if (att < 1) throw new Error('no eligible units');
      const kind = allowance(state, { from, to });
      if (!kind) throw new Error(state.turn.bonusFrom ? 'the bonus action must use the units that just moved and end on a sea zone' : 'no action left');
      spend(state, kind);
      state.turn.lastMove = null;
      // A Cease Fire ends if the protected territory's units attack.
      const cf = state.effects.ceaseFire.indexOf(from);
      if (cf >= 0) { state.effects.ceaseFire.splice(cf, 1); log(state, `  Cease Fire on ${name(state, from)} ends`); }
      const sit = board(state).combatSituation(from, to);
      const p = state.turn.paradrop;
      state.battle = {
        from, to, attacker: f, defender: owner, situation: sit.name, specialDice: sit.specialDice,
        att, startAtt: att, startDef: unitsOn(state, to), rounds: 0, won: false, last: null, pending: null,
        oneRound: Boolean(p && p.base === from && p.target === to && !board(state).adjacent(from, to)),
        bombard: false, carrier: false, specialForces: { att: 0, def: 0 },
      };
      state.phase = 'battle';
      log(state, `${fname(state, f)} attacks ${name(state, to)} (${fname(state, owner)}, ${unitsOn(state, to)}) from ${name(state, from)} with ${att} [${sit.name}]`);
    },
  },
  battle: {
    roll(state, f, a) { rollBattleRound(state, a); },
    resolve(state) { resolveBattleRound(state); },
    round(state, f, a) {
      rollBattleRound(state, a);
      resolveBattleRound(state);
    },
    stop(state) {
      const b = state.battle;
      if (b.won) throw new Error('battle won: move in');
      if (b.pending) throw new Error('resolve the round first');
      log(state, `  attacker stops after ${b.rounds} round${b.rounds === 1 ? '' : 's'}`);
      finishBattle(state);
    },
    moveIn(state, f, { units }) {
      const b = state.battle;
      if (!b.won) throw new Error('the battle is not won');
      checkUnits(units, b.minMoveIn, b.maxMoveIn);
      removeUnits(state, b.from, units);
      takeControl(state, f, b.to, units);
      log(state, `  ${fname(state, f)} takes ${name(state, b.to)} and moves in ${units}`);
      finishBattle(state);
    },
  },
};

function checkUnits(units, min, max) {
  if (!Number.isInteger(units) || units < min || units > max) throw new Error(`units must be ${min}..${max}`);
}

// ----- battle rounds -----------------------------------------------------------
/** Roll a round. Losses wait in battle.pending until resolve, so cards can be played. */
export function rollBattleRound(state, { attDice, defDice } = {}) {
  const b = state.battle;
  if (b.won) throw new Error('battle won: move in');
  if (b.pending) throw new Error('this round is already rolled');
  const d = unitsOn(state, b.to);
  const k = Math.max(1, Math.min(MAX_DICE, b.att, attDice ?? MAX_DICE));
  const j = Math.max(1, Math.min(MAX_DICE, d, defDice ?? MAX_DICE));
  const silenced = b.bombard && b.rounds === 0; // Bombard: no defender dice in round 1
  const defSpecials = silenced ? 0 : (b.carrier ? 0 : b.specialDice) + b.specialForces.def;
  b.pending = {
    k, j, silenced,
    attRoll: Array.from({ length: k }, () => rollDie(state)),
    defRoll: silenced ? [] : Array.from({ length: j }, () => rollDie(state)),
    attSpecial: Array.from({ length: b.specialForces.att }, () => rollSpecial(state)),
    defSpecial: Array.from({ length: defSpecials }, () => rollSpecial(state)),
    ignored: { attRoll: [], defRoll: [], attSpecial: [], defSpecial: [] },
    events: [], // cards and late special dice, in the order played
  };
}

/** Kills and losses of the rolled round, with every card effect applied in play order. */
export function roundResult(b) {
  const p = b.pending;
  const keep = (arr, ig) => arr.filter((_, i) => !ig.includes(i));
  const kills = {
    att: bestGrouping(keep(p.attRoll, p.ignored.attRoll)).kills,
    def: bestGrouping(keep(p.defRoll, p.ignored.defRoll)).kills,
  };
  const blocks = { att: 0, def: 0 };
  const flexible = { att: 0, def: 0 }; // Special Forces: each special die is a block or a kill
  const face = (side, f) => {
    if (f === 'blank') return;
    if (b.specialForces[side]) flexible[side]++;
    else if (f === 'kill') kills[side]++;
    else blocks[side]++;
  };
  keep(p.attSpecial, p.ignored.attSpecial).forEach((f) => face('att', f));
  keep(p.defSpecial, p.ignored.defSpecial).forEach((f) => face('def', f));
  const other = (s) => (s === 'att' ? 'def' : 'att');
  for (const e of p.events) {
    if (e.type === 'kill') kills[e.side]++;
    else if (e.type === 'cancelOpp') kills[other(e.side)] = 0;
    else if (e.type === 'special') {
      if (e.ignored) continue;
      face(e.side, e.face);
    }
  }
  // Flexible dice: kills up to what the opponent can lose, the rest as blocks.
  const cap = { att: p.j, def: p.k };
  const flexKills = { att: 0, def: 0 };
  for (const s of ['att', 'def']) {
    const chosen = p.flex?.[s];
    const asKills = chosen != null ? Math.min(flexible[s], chosen) : Math.min(flexible[s], Math.max(0, cap[s] - kills[s]));
    flexKills[s] = asKills;
    kills[s] += asKills;
    blocks[s] += flexible[s] - asKills;
  }
  const eff = { att: Math.max(0, kills.att - blocks.def), def: Math.max(0, kills.def - blocks.att) };
  return { kills, blocks, flexible, flexKills, attLoss: Math.min(eff.def, p.k), defLoss: Math.min(eff.att, p.j) };
}

export function resolveBattleRound(state) {
  const b = state.battle;
  const p = b.pending;
  if (!p) throw new Error('roll first');
  const r = roundResult(b);
  const d = unitsOn(state, b.to);
  b.rounds++;
  b.att -= r.attLoss;
  removeUnits(state, b.from, r.attLoss);
  b.last = { ...p, attLoss: r.attLoss, defLoss: r.defLoss, kills: r.kills, blocks: r.blocks };
  b.pending = null;
  log(state, `  round ${b.rounds}: ${p.k}v${p.j}, attacker loses ${r.attLoss}, defender loses ${r.defLoss}`);
  if (d - r.defLoss <= 0 && b.att > 0) {
    delete state.spaces[b.to];
    winBattle(state, p.k - r.attLoss);
    return;
  }
  if (d - r.defLoss <= 0) {
    // Both sides wiped out.
    if (board(state).isSea(b.to)) {
      delete state.spaces[b.to];
      log(state, `  both sides wiped out; ${name(state, b.to)} is empty`);
    } else {
      state.spaces[b.to] = { owner: b.defender, units: 1 };
      log(state, `  both sides wiped out; local resistance: ${fname(state, b.defender)} keeps ${name(state, b.to)} with 1`);
    }
    finishBattle(state);
    return;
  }
  removeUnits(state, b.to, r.defLoss);
  if (b.att <= 0) { finishBattle(state); return; }
  if (b.oneRound) { log(state, '  Paradrop: the attack lasts one round'); finishBattle(state); }
}

/** Defenders gone: the attacker may move in (at least the last round's survivors). */
export function winBattle(state, survivors) {
  const b = state.battle;
  const elig = movable(state, b.from);
  if (elig < 1) {
    if (!board(state).isSea(b.to)) {
      state.spaces[b.to] = { owner: b.defender, units: 1 };
      log(state, `  local resistance: ${fname(state, b.defender)} keeps ${name(state, b.to)} with 1`);
    }
    finishBattle(state);
    return;
  }
  b.won = true;
  b.minMoveIn = Math.max(1, Math.min(survivors, elig));
  b.maxMoveIn = b.oneRound ? b.minMoveIn : elig;
}

export function finishBattle(state) {
  const b = state.battle;
  // Kept so every player can see how the battle went after it ends.
  state.lastBattle = {
    from: b.from, to: b.to, attacker: b.attacker, defender: b.defender, situation: b.situation,
    rounds: b.rounds, startAtt: b.startAtt, startDef: b.startDef, attLeft: b.att, defLeft: unitsOn(state, b.to),
    taken: ownerOf(state, b.to) === b.attacker, last: b.last, round: state.round, drawn: state.drawn,
  };
  if (unitsOn(state, b.from) === 0) delete state.spaces[b.from];
  state.battle = null;
  state.phase = 'actions';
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
