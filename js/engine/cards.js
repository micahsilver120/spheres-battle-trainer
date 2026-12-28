// Special cards: when each one can be played, what it does, and Intercept responses.
//
// A card is played by a player on behalf of one of their factions ("you" on the card):
//   { type: 'card', player, card: cardId, faction?, ...params }
// If another player could respond with Intercept (or the defender with Anti-Air against a
// Drone), the card waits on state.stack until someone plays a response or
// { type: 'resolveCard' } lets it go ahead. Otherwise it takes effect at once.
import { getBoard } from '../board.js';
import { shuffle } from './rng.js';
import {
  log, ownerOf, unitsOn, spacesOf, territoriesOf, capitalsOf, oilOf, factionName, playerName, playerOf,
  takeFromHand, cardName, mobilizationCount, drawCard,
} from './game.js';
import {
  takeControl, removeUnits, rollSpecial, isBlocked, winBattle, finishBattle, endTurn, roundResult, movable,
} from './actions.js';
import { CARD_TYPES } from './card-types.js';

const board = (state) => getBoard(state.board);
const fname = (state, f) => factionName(state, f);
const sname = (state, id) => board(state).SPACES.get(id)?.name ?? id;

export const factionsOfPlayer = (state, player) => state.factions.filter((x) => x.player === player).map((x) => x.id);
const isLand = (state, id) => board(state).SPACES.get(id)?.kind === 'land';
const isSea = (state, id) => board(state).isSea(id);
const nextToMine = (state, f, id) => board(state).neighbors(id).some((n) => ownerOf(state, n) === f && isLand(state, n));
const needSpace = (state, id) => { if (!board(state).SPACES.has(id)) throw new Error(`unknown space ${id}`); };

/** Which side of the current battle a player is on, or null. */
export function battleSide(state, player) {
  const b = state.battle;
  if (!b) return null;
  if (playerOf(state, b.attacker) === player) return 'att';
  if (playerOf(state, b.defender) === player) return 'def';
  return null;
}
const sideFaction = (b, side) => (side === 'att' ? b.attacker : b.defender);

const atDeclaration = (state) => state.phase === 'battle' && state.battle.rounds === 0 && !state.battle.pending && !state.battle.won;
const ownTurnOpen = (state, f) => state.phase === 'actions' && state.turn?.faction === f;

// ----- timing: may `player` play `kind` now, and for which faction? ----------------
// Returns the faction the card is played for, or throws with the reason.
function windowFor(state, kind, player, wanted) {
  const mine = factionsOfPlayer(state, player);
  const pick = (allowed) => {
    const ok = allowed.filter((f) => mine.includes(f));
    if (!ok.length) throw new Error(`${CARD_TYPES[kind].name} can't be played now`);
    if (wanted !== undefined && wanted !== null) {
      if (!ok.includes(wanted)) throw new Error(`${CARD_TYPES[kind].name} can't be played for ${fname(state, wanted)} now`);
      return wanted;
    }
    return ok[0];
  };
  const when = CARD_TYPES[kind].when;
  const b = state.battle;
  if (state.stack.length && kind !== 'intercept' && !(kind === 'antiAir' && state.stack.at(-1).kind === 'drone')) {
    throw new Error('respond to the card being played first');
  }
  // Bombard: in round 1 the defender may play no cards except Intercept.
  if (b?.pending?.silenced && battleSide(state, player) === 'def' && kind !== 'intercept') {
    throw new Error('Bombard: no defender cards this round');
  }
  switch (kind) {
    case 'intercept': {
      const top = state.stack.at(-1);
      if (!top) throw new Error('Intercept answers a card being played');
      if (top.player === player) throw new Error('Intercept answers another player\'s card');
      return pick(mine);
    }
    case 'revolution':
      if (state.phase === 'mobilize') return pick(mine);
      if (state.phase === 'actions' && state.turn) return pick([state.turn.faction]);
      throw new Error('Revolution: during mobilization or on your turn, not in a battle');
    case 'sparkUnrest': {
      const t = state.turn;
      const before = (state.phase === 'actions' && t && t.used === 0 && !t.lastMove) || atDeclaration(state);
      if (!before || !t) throw new Error('Spark Unrest: before an opponent carries out an action');
      if (playerOf(state, t.faction) === player) throw new Error('Spark Unrest is played on an opponent\'s turn');
      return pick(mine);
    }
    case 'subStrike': {
      if (atDeclaration(state) && isSea(state, b.to) && battleSide(state, player) === 'def') return pick([b.defender]);
      const lm = state.turn?.lastMove;
      if (state.phase === 'actions' && lm && isSea(state, lm.to) && playerOf(state, lm.faction) !== player && unitsOn(state, lm.to) > 0) return pick(mine);
      throw new Error('Sub Strike: when an opponent moves into a sea zone or attacks your sea zone');
    }
    case 'antiAir':
      if (atDeclaration(state) && isLand(state, b.to) && battleSide(state, player) === 'def') return pick([b.defender]);
      throw new Error('Anti-Air: when an attack is declared on your territory');
    default:
  }
  switch (when) {
    case 'own':
      if (state.phase !== 'actions' || !state.turn) throw new Error(`${CARD_TYPES[kind].name}: on your turn`);
      if (CARD_TYPES[kind].action && state.turn.used >= state.turn.actions) throw new Error('this card uses your action, and none is left');
      return pick([state.turn.faction]);
    case 'place':
      if (state.phase !== 'mobilize') throw new Error(`${CARD_TYPES[kind].name}: when your faction places units`);
      return pick([state.mobilize.order[state.mobilize.index]]);
    case 'mobilize':
      if (state.phase !== 'mobilize') throw new Error(`${CARD_TYPES[kind].name}: during mobilization`);
      return pick(mine);
    case 'mobStart':
      if (state.phase !== 'mobilize' || state.mobilize.placedAny) throw new Error('Arms Race: at the start of mobilization, before anyone places');
      return pick(mine);
    case 'declare':
      if (!atDeclaration(state) || battleSide(state, player) !== 'att') throw new Error(`${CARD_TYPES[kind].name}: when you declare an attack`);
      return pick([b.attacker]);
    case 'combat': {
      const side = battleSide(state, player);
      if (state.phase !== 'battle' || b.won || !side) throw new Error(`${CARD_TYPES[kind].name}: in a battle you are fighting`);
      return pick([sideFaction(b, side)]);
    }
    default:
      throw new Error(`no timing for ${kind}`);
  }
}

// ----- effects ----------------------------------------------------------------
// check(state, ctx) throws if the card can't do anything useful with these params;
// apply(state, ctx) carries it out. ctx = { player, faction, kind, params, entry }.
const EFFECTS = {
  airSupremacy: { apply(state) { state.turn.actions++; } },
  convoy: { apply(state) { state.turn.redeploys += 3; } },
  charismaticLeader: {
    check(state, { faction, params }) {
      if (ownerOf(state, params.to) !== faction || !isLand(state, params.to)) throw new Error('choose one of your territories');
    },
    apply(state, { faction, params }) {
      const n = capitalsOf(state, faction).length;
      if (n) state.spaces[params.to].units += n;
      log(state, `  +${n} unit${n === 1 ? '' : 's'} in ${sname(state, params.to)}`);
    },
  },
  conversion: {
    check(state, { faction, params }) {
      checkConversion(state, faction, params.first, 2);
      if (params.second) {
        if (params.second === params.first) throw new Error('choose a different second territory');
        const ok = isLand(state, params.second) && ownerOf(state, params.second) === null && !isBlocked(state, params.second)
          && board(state).SPACES.get(params.second).value <= 1
          && (nextToMine(state, faction, params.second) || board(state).adjacent(params.first, params.second));
        if (!ok) throw new Error('second territory: empty, worth 1 or less, next to one of yours');
      }
    },
    apply(state, { faction, params }) {
      takeControl(state, faction, params.first, 1);
      if (params.second) takeControl(state, faction, params.second, 1);
      log(state, `  places in ${sname(state, params.first)}${params.second ? ` and ${sname(state, params.second)}` : ''}`);
    },
  },
  oilBoom: {
    apply(state, { faction }) {
      const oil = oilOf(state, faction);
      for (const id of oil) state.spaces[id].units += 1;
      log(state, `  +1 unit on ${oil.length} oil territor${oil.length === 1 ? 'y' : 'ies'}`);
    },
  },
  paradrop: {
    check(state, { faction, params }) {
      const { base, target } = params;
      if (ownerOf(state, base) !== faction || !isLand(state, base)) throw new Error('Paradrop starts from one of your territories');
      if (!isLand(state, target)) throw new Error('Paradrop targets a territory');
      if (!paradropTargets(state, base).includes(target)) throw new Error('the target must be exactly 2 spaces away');
    },
    apply(state, { params }) {
      state.turn.paradrop = { base: params.base, target: params.target };
      log(state, `  ${sname(state, params.target)} counts as next to ${sname(state, params.base)} this turn`);
    },
  },
  research: {
    check(state, { params }) {
      const top = state.cards.deck.slice(0, 3);
      if (!top.length) throw new Error('the special card deck is empty');
      if (params.pick !== undefined && !top.some((c) => c.id === params.pick)) throw new Error('pick one of the top 3 cards');
    },
    apply(state, { player, params, entry }) {
      const top = state.cards.deck.splice(0, 3);
      const keep = top.find((c) => c.id === params.pick) || top[0];
      Object.assign(seenRecord(state, entry) || {}, { shown: top.map((c) => c.kind), picked: keep.kind });
      state.cards.hands[player].push(keep);
      state.cards.deck.push(...top.filter((c) => c !== keep));
      log(state, `  reveals ${top.map(cardName).join(', ')}; keeps ${cardName(keep)}`);
    },
  },
  resupply: {
    check(state, { faction, params }) {
      if (!isSea(state, params.to) || ownerOf(state, params.to) !== faction) throw new Error('choose a sea zone you hold');
    },
    apply(state, { params }) { state.spaces[params.to].units += 2; log(state, `  +2 units in ${sname(state, params.to)}`); },
  },
  surface: {
    check(state, { params }) {
      if (!isSea(state, params.to) || ownerOf(state, params.to) !== null || isBlocked(state, params.to)) throw new Error('choose an empty sea zone');
    },
    apply(state, { faction, params }) { takeControl(state, faction, params.to, 1); log(state, `  1 unit surfaces in ${sname(state, params.to)}`); },
  },
  rocketFire: {
    check(state, { faction, params }) {
      const t = params.target;
      if (!isLand(state, t) || unitsOn(state, t) !== 1 || !nextToMine(state, faction, t)) throw new Error('choose a territory with a single unit next to one of yours');
    },
    apply(state, { faction, params }) {
      const prev = ownerOf(state, params.target);
      removeUnits(state, params.target, 1, { byCard: true });
      takeControl(state, faction, params.target, 1);
      log(state, `  replaces ${fname(state, prev)}'s unit in ${sname(state, params.target)}`);
    },
  },
  nuclearMissile: {
    check(state, { faction, params, player, card }) {
      const t = params.target;
      needSpace(state, t);
      if (!nextToMine(state, faction, t)) throw new Error('choose a space next to one of your territories');
      const d = params.discards || [];
      if (new Set(d).size !== 3 || d.includes(card)) throw new Error('discard 3 other cards to launch');
      for (const id of d) if (!state.cards.hands[player].some((c) => c.id === id)) throw new Error('discard cards from your own hand');
    },
    onPlay(state, { player, params, entry }) {
      // The 3 cards are paid when the missile is launched, even if it is intercepted.
      entry.paid = params.discards.map((id) => takeFromHand(state, player, id));
      state.cards.discard.push(...entry.paid);
      state.turn.used++;
    },
    apply(state, { params }) {
      const n = unitsOn(state, params.target);
      if (n) removeUnits(state, params.target, n, { byCard: true });
      state.effects.nuked.push(params.target);
      log(state, `  ${sname(state, params.target)}: ${n} unit${n === 1 ? '' : 's'} removed; nobody may enter it this round`);
    },
    onCancel(state) { endTurn(state); },
  },
  icbm: {
    check(state, { params }) {
      if (state.round === 1) throw new Error('ICBM cannot be played in round 1');
      const sp = board(state).SPACES.get(params.target);
      if (!sp?.capital) throw new Error('choose a territory with a capital');
    },
    onPlay(state) { state.turn.used++; },
    apply(state, { params }) {
      const faces = Array.from({ length: 6 }, () => rollSpecial(state));
      const kills = faces.filter((x) => x === 'kill').length;
      const n = Math.min(kills, unitsOn(state, params.target));
      if (n) removeUnits(state, params.target, n, { byCard: true });
      log(state, `  ICBM on ${sname(state, params.target)}: ${kills} kill${kills === 1 ? '' : 's'}, ${n} removed`);
    },
  },
  revolution: {
    check(state, { params }) {
      if (!state.cards.discard.length) throw new Error('the discard pile is empty');
      if (params.pick !== undefined && !state.cards.discard.some((c) => c.id === params.pick)) throw new Error('pick a card from the discard pile');
    },
    apply(state, { player, params, entry }) {
      const pile = state.cards.discard;
      const i = Math.max(0, pile.findIndex((c) => c.id === params.pick));
      const [c] = pile.splice(i, 1);
      Object.assign(seenRecord(state, entry) || {}, { picked: c.kind, from: 'discard' });
      state.cards.hands[player].push(c);
      log(state, `  takes ${cardName(c)} from the discard pile`);
    },
  },
  diplomacy: {
    check(state) { if (!state.cards.deck.length && !state.cards.discard.length) throw new Error('no special cards left to draw'); },
    // params.keep: 2 card ids to keep; params.give: { player: cardId } for each other player.
    // params.deal === 'choose' (a person playing): the cards are drawn and shown, then the
    // player deals them with a { type: 'diplomacyDeal' } action. Otherwise dealt at once.
    // The drawn cards are the top (players + 1) of the deck, shown to everyone.
    apply(state, { player, params, entry }) {
      const n = state.players + 1;
      const drawn = [];
      for (let i = 0; i < n; i++) { const c = drawCard(state, player); if (c) drawn.push(takeFromHand(state, player, c.id)); }
      const rec = seenRecord(state, entry);
      if (rec) rec.shown = drawn.map((c) => c.kind);
      if (params.deal === 'choose' && drawn.length > 2) {
        state.cards.deal = { player, drawn, seen: entry?.seen };
        log(state, `  draws ${drawn.map(cardName).join(', ')}`);
        return;
      }
      dealDiplomacy(state, player, drawn, params, rec);
    },
  },
  draft: { apply(state) { state.mobilize.remaining += 2; } },
  policeState: {
    check(state, { faction }) {
      if (state.deck.filter((x) => x === faction).length < 3) throw new Error('needs 3 of your turn cards in the turn deck');
    },
    apply(state, { faction }) {
      for (let i = 0; i < 3; i++) state.deck.splice(state.deck.indexOf(faction), 1);
      shuffle(state, state.deck);
      state.mobilize.remaining += 5;
    },
  },
  infrastructure: {
    apply(state, { faction, entry }) {
      state.mobilize.remaining += 1;
      state.cards.table.push({ card: entry.card, faction });
      entry.keep = true; // stays on the table until the round ends
    },
  },
  maritimePower: {
    check(state, { faction, params }) {
      const to = params.to || [];
      if (to.length < 1 || to.length > 2) throw new Error('choose 1 or 2 sea zones');
      for (const z of to) {
        if (!isSea(state, z) || ownerOf(state, z) !== null || isBlocked(state, z) || !nextToMine(state, faction, z)) {
          throw new Error('choose empty sea zones next to your territories');
        }
      }
    },
    apply(state, { faction, params }) {
      const to = params.to.length === 1 ? [params.to[0], params.to[0]] : params.to;
      for (const z of to) takeControl(state, faction, z, 1);
      log(state, `  places 2 units at sea: ${to.map((z) => sname(state, z)).join(', ')}`);
    },
  },
  energySector: {
    apply(state, { faction }) { state.deck.push(faction, faction); shuffle(state, state.deck); },
  },
  conspiracy: {
    check(state, { params }) {
      if (state.factions[params.target] === undefined) throw new Error('choose a faction');
      if (!['top', 'bottom'].includes(params.place)) throw new Error('choose top or bottom');
    },
    apply(state, { params }) {
      const pulled = [];
      const want = Math.min(3, params.count ?? 3);
      while (pulled.length < want && state.deck.includes(params.target)) {
        state.deck.splice(state.deck.indexOf(params.target), 1);
        pulled.push(params.target);
      }
      shuffle(state, state.deck);
      if (params.place === 'top') state.deck.unshift(...pulled); else state.deck.push(...pulled);
      log(state, `  ${pulled.length} of ${fname(state, params.target)}'s turn cards go to the ${params.place} of the turn deck`);
    },
  },
  ceaseFire: {
    check(state, { params }) { if (!isLand(state, params.target)) throw new Error('choose a territory'); },
    apply(state, { params }) {
      state.effects.ceaseFire.push(params.target);
      log(state, `  Cease Fire: nobody may attack or enter ${sname(state, params.target)} until next round`);
    },
  },
  armsRace: {
    check(state, { params }) {
      if (!state.mobilize.order.includes(params.target)) throw new Error('choose a faction that places units this round');
      if (!['first', 'last'].includes(params.position)) throw new Error('choose first or last');
    },
    apply(state, { params }) {
      const m = state.mobilize;
      m.order.splice(m.order.indexOf(params.target), 1);
      if (params.position === 'first') m.order.unshift(params.target); else m.order.push(params.target);
      m.index = 0;
      m.remaining = mobilizationCount(state, m.order[0]);
      log(state, `  ${fname(state, params.target)} places ${params.position}`);
    },
  },
  drone: {
    check(state, { params }) {
      const n = params.n ?? Math.min(5, state.battle.att);
      if (!Number.isInteger(n) || n < 1 || n > Math.min(5, state.battle.att)) throw new Error(`Drone: 1 to ${Math.min(5, state.battle.att)} units`);
    },
    onPlay(state, { params }) { params.n = params.n ?? Math.min(5, state.battle.att); },
    apply(state, { params }) {
      const b = state.battle;
      const n = Math.min(params.n, b.att);
      if (n <= 0) return;
      b.att -= n;
      removeUnits(state, b.from, n);
      const d = Math.min(n, unitsOn(state, b.to));
      removeUnits(state, b.to, d);
      log(state, `  Drone: ${n} attacking and ${d} defending units removed`);
      if (unitsOn(state, b.to) === 0) winBattle(state, 0);
      else if (b.att <= 0) finishBattle(state);
    },
  },
  antiAir: {
    check(state, { params }) {
      const n = params.n ?? 2;
      if (!Number.isInteger(n) || n < 1 || n > 2) throw new Error('Anti-Air removes 1 or 2 units');
    },
    apply(state, ctx) { strikeAttackers(state, ctx, 'Anti-Air'); },
  },
  subStrike: {
    check(state, { params }) {
      const n = params.n ?? 2;
      if (!Number.isInteger(n) || n < 1 || n > 2) throw new Error('Sub Strike removes 1 or 2 units');
    },
    apply(state, ctx) {
      if (state.phase === 'battle') { strikeAttackers(state, ctx, 'Sub Strike'); return; }
      const lm = state.turn.lastMove;
      const n = Math.min(ctx.params.n ?? 2, lm.units, unitsOn(state, lm.to));
      removeUnits(state, lm.to, n, { byCard: true });
      lm.units -= n;
      log(state, `  Sub Strike: ${n} of ${fname(state, lm.faction)}'s units in ${sname(state, lm.to)} removed`);
    },
  },
  bombard: {
    check(state) { if (!isSea(state, state.battle.from) || isSea(state, state.battle.to)) throw new Error('Bombard: attacking from a sea zone onto a territory'); },
    apply(state) { state.battle.bombard = true; },
  },
  carrierSupport: {
    check(state) { if (!isSea(state, state.battle.from) || isSea(state, state.battle.to)) throw new Error('Carrier Support: attacking from a sea zone onto a territory'); },
    apply(state) { state.battle.carrier = true; },
  },
  sparkUnrest: {
    apply(state) {
      if (state.phase === 'battle') { state.battle = null; state.phase = 'actions'; log(state, '  the attack is called off'); }
      endTurn(state);
    },
  },
  sniper: {
    check: needRolled,
    apply(state, { player }) { state.battle.pending.events.push({ type: 'kill', side: battleSide(state, player) }); },
  },
  heavyArmor: {
    check(state, ctx) {
      needRolled(state, ctx);
      if (battleSide(state, ctx.player) !== 'def') throw new Error('Heavy Armor is played by the defender');
    },
    apply(state) { state.battle.pending.events.push({ type: 'cancelOpp', side: 'def' }); },
  },
  eliteUnit: {
    check(state, ctx) {
      needRolled(state, ctx);
      if (battleSide(state, ctx.player) !== 'def' || unitsOn(state, state.battle.to) !== 1) throw new Error('Elite Unit: defending with a single unit');
    },
    apply(state) {
      state.battle.pending.events.push({ type: 'cancelOpp', side: 'def' }, { type: 'kill', side: 'def' });
    },
  },
  combatCopter: {
    check: needRolled,
    apply(state, { player, params }) {
      const side = battleSide(state, player);
      // params.ignore: picks from copterOptions (objects, or their indexes when a person chose).
      const opts = copterOptions(state.battle, side);
      const pick = params.ignore ? params.ignore.map((x) => (typeof x === 'number' ? opts[x] : x)).filter(Boolean) : bestCopterTargets(state.battle, side);
      const p = state.battle.pending;
      for (const { list, index } of pick) {
        if (list === 'event') { const e = p.events[index]; if (e) e.ignored = true; } else if (!p.ignored[list].includes(index)) p.ignored[list].push(index);
      }
      log(state, `  Combat Copter: ${pick.length} of the opponent's dice ignored`);
    },
  },
  specialForces: {
    apply(state, { player }) {
      const side = battleSide(state, player);
      const b = state.battle;
      b.specialForces[side]++;
      if (b.pending) b.pending.events.push({ type: 'special', side, face: rollSpecial(state) });
    },
  },
  intercept: { apply() { /* handled by the stack */ } },
};

// Diplomacy: the player keeps 2 of the drawn cards and gives one to each other player
// (any left over also go to the player). Missing choices fall back to card order.
function dealDiplomacy(state, player, drawn, params, rec = null) {
  const keep = (params.keep || []).map((id) => drawn.find((c) => c.id === id)).filter(Boolean);
  for (const c of drawn) if (keep.length < 2 && !keep.includes(c)) keep.push(c);
  let rest = drawn.filter((c) => !keep.includes(c));
  const given = {};
  state.cards.hands[player].push(...keep);
  for (let p = 0; p < state.players; p++) {
    if (p === player || !rest.length) continue;
    const want = params.give?.[p];
    const c = rest.find((x) => x.id === want) || rest[0];
    rest = rest.filter((x) => x !== c);
    state.cards.hands[p].push(c);
    given[p] = c.kind;
    log(state, `  gives ${cardName(c)} to ${playerName(state, p)}`);
  }
  state.cards.hands[player].push(...rest);
  if (rec) Object.assign(rec, { kept: [...keep, ...rest].map((c) => c.kind), gave: given });
  log(state, `  ${playerName(state, player)} keeps ${keep.map(cardName).join(' and ')}`);
}

function needRolled(state) {
  if (!state.battle?.pending) throw new Error('play this after the dice of a round are rolled');
}

function checkConversion(state, f, id, maxValue) {
  const sp = board(state).SPACES.get(id);
  if (!sp || sp.kind !== 'land' || ownerOf(state, id) !== null || isBlocked(state, id) || sp.value > maxValue || !nextToMine(state, f, id)) {
    throw new Error(`first territory: empty, worth ${maxValue} or less, next to one of yours`);
  }
}

/** Territories exactly 2 spaces from `base` (not next to it). */
export function paradropTargets(state, base) {
  const B = board(state);
  const near = new Set(B.neighbors(base));
  const out = new Set();
  for (const n of near) for (const m of B.neighbors(n)) if (m !== base && !near.has(m) && B.SPACES.get(m).kind === 'land') out.add(m);
  return [...out];
}

// Anti-Air / Sub Strike against a declared attack. Against a Drone still waiting on the
// stack, the removed units come out of the Drone's sacrifice (FAQ).
function strikeAttackers(state, { params, entry }, label) {
  const b = state.battle;
  if (!b) return;
  const n = Math.min(params.n ?? 2, b.att);
  b.att -= n;
  removeUnits(state, b.from, n);
  const drone = state.stack.find((e) => e.kind === 'drone' && !e.cancelled);
  if (drone && drone !== entry) drone.params.n = Math.max(0, drone.params.n - n);
  log(state, `  ${label}: ${n} attacking unit${n === 1 ? '' : 's'} removed`);
  if (b.att <= 0) { log(state, '  the attack is over'); finishBattle(state); }
}

// Combat Copter: try every pair of the opponent's dice and ignore the pair that helps most.
// The opponent's dice that Combat Copter may ignore, each with a label for people.
export function copterOptions(b, side) {
  const p = b?.pending;
  if (!p) return [];
  const opp = side === 'att' ? 'def' : 'att';
  const who = opp === 'att' ? 'Attacker' : 'Defender';
  const face = { kill: 'kill', cancel: 'block', blank: 'blank' };
  const options = [];
  p[`${opp}Roll`].forEach((v, i) => { if (!p.ignored[`${opp}Roll`].includes(i)) options.push({ list: `${opp}Roll`, index: i, label: `${who} die ${v}` }); });
  p[`${opp}Special`].forEach((f, i) => { if (!p.ignored[`${opp}Special`].includes(i)) options.push({ list: `${opp}Special`, index: i, label: `${who} special: ${face[f]}` }); });
  p.events.forEach((e, i) => { if (e.type === 'special' && e.side === opp && !e.ignored) options.push({ list: 'event', index: i, label: `${who} extra special: ${face[e.face]}` }); });
  return options;
}

export function bestCopterTargets(b, side) {
  const options = copterOptions(b, side).map(({ list, index }) => ({ list, index }));
  const score = (pick) => {
    const trial = structuredClone(b);
    for (const { list, index } of pick) {
      if (list === 'event') trial.pending.events[index].ignored = true; else trial.pending.ignored[list].push(index);
    }
    const r = roundResult(trial);
    return side === 'att' ? r.defLoss - r.attLoss : r.attLoss - r.defLoss;
  };
  if (options.length <= 2) return options;
  let best = null; let bestScore = -Infinity;
  for (let i = 0; i < options.length; i++) {
    for (let j = i + 1; j < options.length; j++) {
      const s = score([options[i], options[j]]);
      if (s > bestScore) { bestScore = s; best = [options[i], options[j]]; }
    }
  }
  return best;
}

// ----- playing, responding, resolving ----------------------------------------
/** Could anyone answer this stack entry? Intercept from another player; Anti-Air vs a Drone. */
function someoneCanRespond(state, entry) {
  for (let p = 0; p < state.players; p++) {
    if (p === entry.player) continue;
    const hand = state.cards.hands[p];
    if (hand.some((c) => c.kind === 'intercept')) return true;
    if (entry.kind === 'drone' && battleSide(state, p) === 'def' && isLand(state, state.battle.to) && hand.some((c) => c.kind === 'antiAir')) return true;
  }
  return false;
}

// Every card use this round, for all players to see: { player, faction, kind, use, round, cancelled }.
function noteCard(state, rec) {
  if (state.cardsSeen?.round !== state.round) state.cardsSeen = { round: state.round, list: [] };
  state.cardsSeen.list.push({ ...rec, round: state.round });
  return state.cardsSeen.list.length - 1;
}

// The cardsSeen record of a played card (stack entry), if it is still this round's.
function seenRecord(state, entry) {
  const rec = entry && entry.seen != null ? state.cardsSeen?.list[entry.seen] : null;
  return rec && rec.kind === entry.kind && rec.round === state.round ? rec : null;
}

/** What a card is aimed at, in words ("on Germany (Blue)"), or '' for cards without a target. */
function targetText(state, { kind, faction, params }) {
  const held = (id) => { const o = ownerOf(state, id); return `${sname(state, id)}${o === null || o === faction ? '' : ` (${fname(state, o)})`}`; };
  const b = state.battle;
  switch (kind) {
    case 'ceaseFire': case 'nuclearMissile': case 'icbm': case 'rocketFire': return `on ${held(params.target)}`;
    case 'charismaticLeader': case 'resupply': case 'surface': return `in ${sname(state, params.to)}`;
    case 'conversion': return `in ${[params.first, params.second].filter(Boolean).map((id) => sname(state, id)).join(' and ')}`;
    case 'maritimePower': return `in ${params.to.map((id) => sname(state, id)).join(' and ')}`;
    case 'oilBoom': { const oil = oilOf(state, faction); return oil.length ? `in ${oil.map((id) => sname(state, id)).join(', ')}` : ''; }
    case 'paradrop': return `from ${sname(state, params.base)} to ${held(params.target)}`;
    case 'conspiracy': return `on ${fname(state, params.target)}'s turn cards (${params.place} of the deck)`;
    case 'armsRace': return `on ${fname(state, params.target)} (places ${params.position})`;
    case 'sparkUnrest': return `on ${fname(state, state.turn.faction)}'s turn${b ? `, stopping the attack on ${held(b.to)}` : ''}`;
    case 'subStrike': if (!b) return `in ${held(state.turn.lastMove.to)}`; // falls through: against an attack
    case 'antiAir': case 'drone': case 'bombard': case 'carrierSupport': case 'sniper': case 'heavyArmor': case 'eliteUnit': case 'combatCopter': case 'specialForces':
      return b ? `in the battle for ${sname(state, b.to)}` : '';
    default: return '';
  }
}

function playCard(state, action) {
  const { player, card: cardId } = action;
  const held = state.cards.hands[player]?.find((c) => c.id === cardId);
  if (!held) throw new Error(`player ${player + 1} does not hold that card`);
  const kind = held.kind;
  const faction = windowFor(state, kind, player, action.faction);
  const params = { ...action };
  delete params.type; delete params.player; delete params.card; delete params.faction;
  const ctx = { player, faction, kind, card: cardId, params };
  EFFECTS[kind].check?.(state, ctx);
  takeFromHand(state, player, cardId);
  const where = targetText(state, ctx);
  const entry = { card: held, kind, player, faction, params, seen: noteCard(state, { player, faction, kind, use: 'play', ...(where && { where }) }) };
  ctx.entry = entry;
  log(state, `${playerName(state, player)} plays ${CARD_TYPES[kind].name} for ${fname(state, faction)}${where && ` ${where}`}`);
  EFFECTS[kind].onPlay?.(state, ctx);
  state.stack.push(entry);
  if (!someoneCanRespond(state, entry)) resolveStack(state);
}

/** Resolve the whole stack, newest first. An Intercept cancels the card below it. */
export function resolveStack(state) {
  while (state.stack.length) {
    const e = state.stack.pop();
    if (e.kind === 'intercept') {
      const target = state.stack.pop();
      state.cards.discard.push(e.card);
      if (target) {
        log(state, `  Intercept cancels ${CARD_TYPES[target.kind].name}`);
        const rec = state.cardsSeen?.list[target.seen];
        if (rec && rec.kind === target.kind) rec.cancelled = true;
        state.cards.discard.push(target.card);
        EFFECTS[target.kind].onCancel?.(state, target);
      }
      continue;
    }
    // Things may have changed while waiting (e.g. Anti-Air ended the attack).
    const stillValid = !['drone', 'bombard', 'carrierSupport'].includes(e.kind) || state.battle;
    if (stillValid) EFFECTS[e.kind].apply(state, { ...e, entry: e });
    if (!e.keep) state.cards.discard.push(e.card);
  }
}

export const CARD_HANDLERS = {
  card: playCard,
  resolveCard(state) {
    if (!state.stack.length) throw new Error('no card is waiting');
    resolveStack(state);
  },
  discardForUnit(state, { player, card }) {
    if (state.phase !== 'mobilize' || state.stack.length) throw new Error('discard for a unit when your faction places units');
    const f = state.mobilize.order[state.mobilize.index];
    if (playerOf(state, f) !== player) throw new Error('only the placing faction\'s player');
    const c = takeFromHand(state, player, card);
    state.cards.discard.push(c);
    state.mobilize.remaining += 1;
    noteCard(state, { player, faction: f, kind: c.kind, use: 'unit' });
    log(state, `${playerName(state, player)} discards a card: +1 unit for ${fname(state, f)}`);
  },
  // Diplomacy played by a person: deal the drawn cards (keep 2, one to each other player).
  diplomacyDeal(state, { player, keep = [], give = {} }) {
    const d = state.cards.deal;
    if (!d) throw new Error('no Diplomacy cards to deal');
    if (d.player !== player) throw new Error(`${playerName(state, d.player)} deals the Diplomacy cards`);
    const ids = new Set(d.drawn.map((c) => c.id));
    if (keep.length !== 2 || new Set(keep).size !== 2 || !keep.every((id) => ids.has(id))) throw new Error('keep 2 of the drawn cards');
    const given = [];
    for (let p = 0; p < state.players; p++) {
      if (p === player) continue;
      const id = give[p];
      if (id === undefined) continue;
      if (!ids.has(id) || keep.includes(id) || given.includes(id)) throw new Error('give each player a different card you are not keeping');
      given.push(id);
    }
    const others = Math.min(state.players - 1, d.drawn.length - 2);
    if (given.length !== others) throw new Error('give a card to each other player');
    state.cards.deal = null;
    const rec = d.seen != null ? state.cardsSeen?.list[d.seen] : null;
    dealDiplomacy(state, player, d.drawn, { keep, give }, rec?.kind === 'diplomacy' ? rec : null);
  },
  // Special Forces: how many of this round's flexible special dice count as kills (the rest block).
  forcesSplit(state, { player, kills }) {
    const b = state.battle;
    const side = battleSide(state, player);
    if (!b?.pending || !side || !b.specialForces[side]) throw new Error('Special Forces: only in a rolled round of your battle');
    if (!Number.isInteger(kills) || kills < 0) throw new Error('choose how many count as kills');
    b.pending.flex = { ...(b.pending.flex || {}), [side]: kills };
  },
  desperate(state, { player, card }) {
    const side = battleSide(state, player);
    const b = state.battle;
    if (!b?.pending || !side) throw new Error('Desperate fighting: after the dice of a round you are fighting are rolled');
    if (b.pending.silenced && side === 'def') throw new Error('Bombard: the defender rolls no dice this round');
    const c = takeFromHand(state, player, card);
    state.cards.discard.push(c);
    const face = rollSpecial(state);
    b.pending.events.push({ type: 'special', side, face });
    noteCard(state, { player, faction: side === 'att' ? b.attacker : b.defender, kind: c.kind, use: 'desperate' });
    log(state, `${playerName(state, player)} fights desperately: extra special die (${face})`);
  },
};

/**
 * Cards a player could play right now, with the faction each would be played for.
 * Only timing is checked; targets are chosen when playing. kinds: only look at these cards.
 */
export function cardOptions(state, player, kinds = null) {
  const out = [];
  // Most cards can't be played at any given moment; their refusals are thrown errors, and
  // recording a stack trace for each one made simulations several times slower.
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  try {
    for (const card of state.cards.hands[player] || []) {
      if (kinds && !kinds.includes(card.kind)) continue;
      try {
        const faction = windowFor(state, card.kind, player);
        out.push({ card, kind: card.kind, faction });
      } catch { /* not now */ }
    }
  } finally {
    Error.stackTraceLimit = limit;
  }
  return out;
}

/** Can this player discard cards right now (for a unit, or desperate fighting)? */
export function discardOptions(state, player) {
  const hand = state.cards.hands[player] || [];
  if (!hand.length || state.stack.length) return null;
  if (state.phase === 'mobilize' && playerOf(state, state.mobilize.order[state.mobilize.index]) === player) return 'unit';
  const side = battleSide(state, player);
  if (state.battle?.pending && side && !(state.battle.pending.silenced && side === 'def')) return 'desperate';
  return null;
}

export { territoriesOf, spacesOf, movable };

// ----- target suggestions ----------------------------------------------------------
/**
 * A valid set of parameters for playing a card now, or null if it has no legal target.
 * `choose(n)` picks an index below n (default: the first). Used by tests, AIs and as UI defaults.
 */
export function defaultParams(state, player, cardId, faction, choose = () => 0) {
  const card = state.cards.hands[player]?.find((c) => c.id === cardId);
  if (!card) return null;
  const B = board(state);
  const one = (list) => (list.length ? list[choose(list.length)] : undefined);
  const mineLand = territoriesOf(state, faction);
  const emptySeaNextToMine = B.seas.map((s) => s.id).filter((z) => ownerOf(state, z) === null && !isBlocked(state, z) && nextToMine(state, faction, z));
  const others = state.factions.map((x) => x.id);
  let params;
  switch (card.kind) {
    case 'charismaticLeader': params = { to: one(mineLand) }; break;
    case 'conversion': {
      const ok = (id, v) => isLand(state, id) && ownerOf(state, id) === null && !isBlocked(state, id) && B.SPACES.get(id).value <= v;
      const first = one(B.territories.map((t) => t.id).filter((id) => ok(id, 2) && nextToMine(state, faction, id)));
      if (!first) return null;
      const second = one(B.territories.map((t) => t.id).filter((id) => id !== first && ok(id, 1) && (nextToMine(state, faction, id) || B.adjacent(first, id))));
      params = { first, second };
      break;
    }
    case 'paradrop': {
      const pairs = mineLand.flatMap((base) => paradropTargets(state, base).map((target) => ({ base, target })));
      params = one(pairs);
      break;
    }
    case 'research': params = { pick: one(state.cards.deck.slice(0, 3))?.id }; break;
    case 'resupply': params = { to: one(spacesOf(state, faction).filter((z) => isSea(state, z))) }; break;
    case 'surface': params = { to: one(B.seas.map((s) => s.id).filter((z) => ownerOf(state, z) === null && !isBlocked(state, z))) }; break;
    case 'rocketFire': params = { target: one(B.territories.map((t) => t.id).filter((id) => unitsOn(state, id) === 1 && ownerOf(state, id) !== faction && nextToMine(state, faction, id))) }; break;
    case 'nuclearMissile': {
      const rest = state.cards.hands[player].filter((c) => c.id !== cardId);
      if (rest.length < 3) return null;
      const targets = [...new Set(mineLand.flatMap((id) => B.neighbors(id)))].filter((id) => ownerOf(state, id) !== faction && unitsOn(state, id) > 0);
      params = { target: one(targets), discards: rest.slice(0, 3).map((c) => c.id) };
      break;
    }
    case 'icbm': params = { target: one(B.CAPITALS.filter((id) => unitsOn(state, id) > 0 && ownerOf(state, id) !== faction)) }; break;
    // Never fetch another Revolution: two of them could trade places forever.
    case 'revolution': params = { pick: one(state.cards.discard.filter((c) => c.kind !== 'revolution'))?.id }; break;
    case 'diplomacy': params = {}; break;
    case 'maritimePower': {
      const z = one(emptySeaNextToMine);
      params = z ? { to: [z] } : {};
      break;
    }
    case 'conspiracy': params = { target: one(others), count: 3, place: one(['top', 'bottom']) }; break;
    case 'ceaseFire': params = { target: one(mineLand) }; break;
    case 'armsRace': params = { target: one(state.mobilize?.order || []), position: one(['first', 'last']) }; break;
    case 'drone': params = { n: 1 + choose(Math.min(5, state.battle?.att || 1)) }; break;
    case 'antiAir': case 'subStrike': params = { n: 1 + choose(2) }; break;
    default: params = {};
  }
  if (!params || Object.values(params).some((v) => v === undefined)) return null;
  try {
    EFFECTS[card.kind].check?.(state, { player, faction, kind: card.kind, card: cardId, params });
  } catch { return null; }
  return params;
}

/** Every faction of this player that the card could be played for right now. */
export function cardFactions(state, player, cardId) {
  const card = state.cards.hands[player]?.find((c) => c.id === cardId);
  if (!card) return [];
  return factionsOfPlayer(state, player).filter((f) => {
    try { return windowFor(state, card.kind, player, f) === f; } catch { return false; }
  });
}

/** Check a card's parameters without playing it. Returns an error message or null. */
export function checkCard(state, player, cardId, faction, params) {
  const card = state.cards.hands[player]?.find((c) => c.id === cardId);
  if (!card) return 'not in hand';
  try {
    windowFor(state, card.kind, player, faction);
    EFFECTS[card.kind].check?.(state, { player, faction, kind: card.kind, card: cardId, params });
    return null;
  } catch (e) { return e.message; }
}

/**
 * What a card needs chosen before it is played, given the choices made so far (`p`).
 * Field types: space (tap one), spaces (tap min..max), choice (pick one), cards (pick
 * `count` from the hand), number (min..max). Options already reflect the rules.
 */
export function cardFields(state, player, cardId, faction, p = {}) {
  const card = state.cards.hands[player]?.find((c) => c.id === cardId);
  if (!card) return [];
  const B = board(state);
  const lands = B.territories.map((t) => t.id);
  const seas = B.seas.map((s) => s.id);
  const mine = territoriesOf(state, faction);
  const open = (id) => ownerOf(state, id) === null && !isBlocked(state, id);
  const fac = (ids) => ids.map((f) => ({ value: f, label: fname(state, f) }));
  switch (card.kind) {
    case 'charismaticLeader': return [{ key: 'to', type: 'space', label: 'Territory to reinforce', options: mine }];
    case 'conversion': return [
      { key: 'first', type: 'space', label: 'First territory (empty, worth 2 or less)', options: lands.filter((id) => open(id) && B.SPACES.get(id).value <= 2 && nextToMine(state, faction, id)) },
      { key: 'second', type: 'space', optional: true, label: 'Second territory (empty, worth 1 or less)', options: p.first ? lands.filter((id) => id !== p.first && open(id) && B.SPACES.get(id).value <= 1 && (nextToMine(state, faction, id) || B.adjacent(p.first, id))) : [] },
    ];
    case 'paradrop': return [
      { key: 'base', type: 'space', label: 'Jump from', options: mine.filter((id) => paradropTargets(state, id).length) },
      { key: 'target', type: 'space', label: 'Territory 2 spaces away', options: p.base ? paradropTargets(state, p.base) : [] },
    ];
    case 'research': return [{ key: 'pick', type: 'choice', label: 'Keep one (the others go to the bottom)', reveal: true, options: state.cards.deck.slice(0, 3).map((c) => ({ value: c.id, label: cardName(c), desc: CARD_TYPES[c.kind].text })) }];
    case 'resupply': return [{ key: 'to', type: 'space', label: 'Your sea zone', options: spacesOf(state, faction).filter((id) => isSea(state, id)) }];
    case 'surface': return [{ key: 'to', type: 'space', label: 'Empty sea zone', options: seas.filter(open) }];
    case 'rocketFire': return [{ key: 'target', type: 'space', label: 'Territory with a single unit', options: lands.filter((id) => unitsOn(state, id) === 1 && ownerOf(state, id) !== faction && nextToMine(state, faction, id)) }];
    case 'nuclearMissile': return [
      { key: 'target', type: 'space', label: 'Space next to one of your territories', options: [...lands, ...seas].filter((id) => ownerOf(state, id) !== faction && nextToMine(state, faction, id)) },
      { key: 'discards', type: 'cards', count: 3, label: 'Discard 3 other cards', options: state.cards.hands[player].filter((c) => c.id !== cardId).map((c) => ({ value: c.id, label: cardName(c), desc: CARD_TYPES[c.kind].text })) },
    ];
    case 'icbm': return [{ key: 'target', type: 'space', label: 'Territory with a capital', options: B.CAPITALS.filter((id) => unitsOn(state, id) > 0) }];
    case 'revolution': return [{ key: 'pick', type: 'choice', label: 'Card to take from the discard pile', options: state.cards.discard.map((c) => ({ value: c.id, label: cardName(c), desc: CARD_TYPES[c.kind].text })) }];
    case 'maritimePower': return [{ key: 'to', type: 'spaces', min: 1, max: 2, label: '1 or 2 empty sea zones (1 means both units there)', options: seas.filter((id) => open(id) && nextToMine(state, faction, id)) }];
    case 'conspiracy': return [
      { key: 'target', type: 'choice', label: 'Whose turn cards', options: fac(state.factions.map((x) => x.id).filter((f) => state.deck.includes(f))) },
      { key: 'place', type: 'choice', label: 'Put them on the', options: [{ value: 'top', label: 'Top' }, { value: 'bottom', label: 'Bottom' }] },
    ];
    case 'ceaseFire': return [{ key: 'target', type: 'space', label: 'Territory to protect', options: lands }];
    case 'armsRace': return [
      { key: 'target', type: 'choice', label: 'Faction', options: fac(state.mobilize?.order || []) },
      { key: 'position', type: 'choice', label: 'Places', options: [{ value: 'first', label: 'First' }, { value: 'last', label: 'Last' }] },
    ];
    case 'drone': return [{ key: 'n', type: 'number', min: 1, max: Math.min(5, state.battle?.att || 1), label: 'Attacking units to sacrifice' }];
    case 'antiAir': case 'subStrike': return [{ key: 'n', type: 'number', min: 1, max: 2, label: 'Units to remove' }];
    case 'combatCopter': {
      const opts = copterOptions(state.battle, battleSide(state, player));
      return [{ key: 'ignore', type: 'cards', count: Math.min(2, opts.length), label: "Opponent's dice to ignore", options: opts.map((o, i) => ({ value: i, label: o.label })) }];
    }
    default: return [];
  }
}
