// Game state, setup and mobilization. Pure: no DOM. Functions that change the game
// mutate the state passed in; use cloneState() first to explore without changing it.
import { getBoard } from '../board.js';
import { DEFAULT_BOARD } from '../boards/index.js';
import { nextRandom, rollD6, shuffle } from './rng.js';
import { CARD_TYPES, CARD_KINDS } from './card-types.js';

export const FACTION_NAMES = ['White', 'Green', 'Purple', 'Black', 'Blue', 'Brown', 'Red', 'Yellow'];
export const START_UNITS = 3;
export const BASE_TURN_CARDS = 2;
export const PRODUCTION_CAP = 49;
// Each faction has 7 bonus turn cards: oil fields beyond 7 add no more (rulebook, progress chart).
export const OIL_CAP = 7;

// Game states are plain objects, arrays and values, so a simple copier does the job several
// times faster than structuredClone (simulations copy the game thousands of times).
export function cloneState(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) {
    const n = v.length; const out = new Array(n);
    for (let i = 0; i < n; i++) { const x = v[i]; out[i] = x === null || typeof x !== 'object' ? x : cloneState(x); }
    return out;
  }
  const proto = Object.getPrototypeOf(v);
  if (proto !== Object.prototype && proto !== null) return structuredClone(v); // a Map or Set, if one ever turns up
  const out = {};
  for (const k in v) { const x = v[k]; out[k] = x === null || typeof x !== 'object' ? x : cloneState(x); }
  return out;
}

export function roundsFor(factionCount, variant4 = false) {
  if (factionCount === 4 && variant4) return 6;
  return factionCount >= 8 ? 5 : 6;
}

// How many factions each player runs, by player count (rulebook setup table).
export function factionsPerPlayer(players) {
  if (players === 2) return [3, 4];
  if (players <= 4) return [2, 2];
  return [1, 1];
}

/**
 * Start a game.
 * @param {object} opts
 * @param {number[]} opts.players   player index for each faction, e.g. [0,1,0,1]
 * @param {number}  [opts.seed]
 * @param {string[]} [opts.starts]  start capital per faction (skips the card draw)
 * @param {(faction:number, cards:string[], state:object) => string} [opts.chooseStart]
 *        picks one of the two drawn start cards; default keeps the first
 * @param {number}  [opts.rounds]   override the game length
 * @param {string}  [opts.board]    'original' (default) or 'updated'
 */
/** A faction's display name (its colour, or a custom name), with its player's name if set. */
export const factionName = (state, f) => state.factions[f]?.name ?? FACTION_NAMES[f];
export const playerName = (state, p) => state.playerNames?.[p] || `Player ${p + 1}`;

export function newGame({ players, seed = 1, starts, chooseStart, rounds, board = DEFAULT_BOARD, factionNames, playerNames, optionalTiebreak = false } = {}) {
  const B = getBoard(board);
  if (!players || players.length < 2 || players.length > 8) throw new Error('2 to 8 factions');
  const n = players.length;
  const state = {
    board: B.id,
    rng: seed >>> 0,
    round: 1,
    rounds: rounds ?? roundsFor(n),
    phase: 'actions', // 'mobilize' | 'actions' | 'battle' | 'over'
    players: Math.max(...players) + 1,
    factions: players.map((player, i) => ({ id: i, name: factionNames?.[i] || FACTION_NAMES[i], player })),
    playerNames: playerNames || null,
    spaces: {}, // id -> { owner, units } for occupied spaces only
    cardHolder: {}, // capital id -> faction holding that start-location card
    deck: [],
    turn: null,
    battle: null,
    mobilize: null,
    winner: null,
    // Ties for first after the last round: bonus rounds, tied factions +3 units each (rulebook).
    optionalTiebreak, // the rulebook's optional tiebreaker: production, then oil fields
    bonusRound: 0, // how many bonus rounds have been played
    bonusFactions: [], // factions tied for first, placing 3 bonus units this round
    log: [],
    // Special cards: a shared deck, one hand per player (players own the cards, not factions).
    cards: { deck: [], discard: [], hands: {}, table: [], nextId: 1 },
    stack: [], // cards played and waiting for responses (Intercept)
    effects: { ceaseFire: [], nuked: [] }, // effects that last until the round ends
  };
  for (let p = 0; p < state.players; p++) state.cards.hands[p] = [];
  for (const kind of CARD_KINDS) {
    for (let i = 0; i < CARD_TYPES[kind].count; i++) state.cards.deck.push({ id: state.cards.nextId++, kind });
  }
  shuffle(state, state.cards.deck);

  // Start locations.
  let chosen = starts;
  if (!chosen) {
    const pile = shuffle(state, [...B.CAPITALS]);
    chosen = [];
    for (let f = 0; f < n; f++) {
      const cards = [pile.shift(), pile.shift()];
      const keep = chooseStart ? chooseStart(f, cards, state) : cards[0];
      if (!cards.includes(keep)) throw new Error(`faction ${f} must keep one of ${cards}`);
      chosen.push(keep);
      pile.push(cards.find((c) => c !== keep));
    }
  }
  if (new Set(chosen).size !== n || chosen.some((c) => !B.CAPITALS.includes(c))) throw new Error('bad start locations');
  chosen.forEach((cap, f) => {
    state.spaces[cap] = { owner: f, units: START_UNITS };
    state.cardHolder[cap] = f;
  });
  log(state, `Start: ${chosen.map((c, f) => `${factionName(state, f)} ${B.SPACES.get(c).name}`).join(', ')}`);

  buildTurnDeck(state);
  state.phase = 'actions';
  return state;
}

// ----- special cards ------------------------------------------------------------
export const playerOf = (state, f) => state.factions[f].player;
export const handOf = (state, player) => state.cards.hands[player];
export const handSize = (state, player) => state.cards.hands[player].length;

/** Draw the top special card into a player's hand. An empty deck reshuffles the discard pile. */
export function drawCard(state, player) {
  const c = state.cards;
  if (!c.deck.length) {
    if (!c.discard.length) return null;
    c.deck = shuffle(state, c.discard);
    c.discard = [];
    log(state, 'Special card deck reshuffled from the discard pile');
  }
  const card = c.deck.shift();
  c.hands[player].push(card);
  return card;
}

/** Take a card out of a player's hand (throws if they do not hold it). */
export function takeFromHand(state, player, cardId) {
  const hand = state.cards.hands[player];
  const i = hand.findIndex((x) => x.id === cardId);
  if (i < 0) throw new Error(`player ${player + 1} does not hold card ${cardId}`);
  return hand.splice(i, 1)[0];
}

export const cardName = (card) => CARD_TYPES[card.kind].name;

export function log(state, text) {
  state.log.push(`R${state.round} ${text}`);
}

// ----- queries ---------------------------------------------------------------
export const ownerOf = (state, id) => state.spaces[id]?.owner ?? null;
export const unitsOn = (state, id) => state.spaces[id]?.units ?? 0;

export function spacesOf(state, f) {
  const out = []; // a plain loop: this runs thousands of times per simulated game
  for (const id in state.spaces) if (state.spaces[id].owner === f) out.push(id);
  return out;
}
export const territoriesOf = (state, f) => spacesOf(state, f).filter((id) => getBoard(state.board).SPACES.get(id).kind === 'land');

export function production(state, f) {
  return territoriesOf(state, f).reduce((sum, id) => sum + getBoard(state.board).SPACES.get(id).value, 0);
}
export const productionUnits = (p) => Math.floor(Math.min(p, PRODUCTION_CAP) / 3) + 1;

export function spheresOf(state, f) {
  const B = getBoard(state.board);
  return B.spheres.filter((s) => B.SPHERE_TERRITORIES[s.id].every((id) => ownerOf(state, id) === f)).map((s) => s.id);
}
export const capitalsOf = (state, f) => territoriesOf(state, f).filter((id) => getBoard(state.board).SPACES.get(id).capital);
export const oilOf = (state, f) => territoriesOf(state, f).filter((id) => getBoard(state.board).SPACES.get(id).oil);
export const startCardsOf = (state, f) => Object.keys(state.cardHolder).filter((c) => state.cardHolder[c] === f);
export const totalUnits = (state, f) => spacesOf(state, f).reduce((s, id) => s + state.spaces[id].units, 0);
export const isAlive = (state, f) => spacesOf(state, f).length > 0;

// Units a faction places in mobilization (special-card discards not modelled).
export function mobilizationCount(state, f) {
  if (!territoriesOf(state, f).length) return 0;
  return productionUnits(production(state, f)) + startCardsOf(state, f).length + spheresOf(state, f).length
    + (state.bonusFactions?.includes(f) ? BONUS_ROUND_UNITS : 0);
}

export const BONUS_ROUND_UNITS = 3;
/** The rules set no limit on bonus rounds; simulations need one. After this many the optional tiebreaker decides. */
export const MAX_BONUS_ROUNDS = 10;

export function summary(state, f) {
  return {
    production: production(state, f),
    spheres: spheresOf(state, f).length,
    capitals: capitalsOf(state, f).length,
    startCards: startCardsOf(state, f).length,
    oil: oilOf(state, f).length,
    units: totalUnits(state, f),
    territories: territoriesOf(state, f).length,
  };
}

// Placement order: production, then spheres, capitals, oil, then a die roll.
export function placementOrder(state) {
  const rows = state.factions.map((_, f) => ({ f, ...summary(state, f), roll: 0 }));
  const key = (r) => [r.production, r.spheres, r.capitals, r.oil];
  const same = (a, b) => key(a).every((v, i) => v === key(b)[i]);
  for (const r of rows) if (rows.some((o) => o !== r && same(o, r))) r.roll = rollD6(state) + nextRandom(state) / 10;
  rows.sort((a, b) => b.production - a.production || b.spheres - a.spheres || b.capitals - a.capitals
    || b.oil - a.oil || b.roll - a.roll);
  return rows.map((r) => r.f);
}

// ----- turn deck -------------------------------------------------------------
export function buildTurnDeck(state) {
  const deck = [];
  state.factions.forEach((_, f) => {
    if (!isAlive(state, f)) return;
    const cards = BASE_TURN_CARDS + (state.round === 1 ? 0 : Math.min(oilOf(state, f).length, OIL_CAP));
    for (let i = 0; i < cards; i++) deck.push(f);
  });
  state.deck = shuffle(state, deck);
  state.drawn = 0; // turn cards drawn this round
  state.turn = null;
  return state.deck;
}

// ----- mobilization ----------------------------------------------------------
/** Start a new round after the first: clear round effects, form the turn deck, mobilize. */
export function startRound(state) {
  state.effects = { ceaseFire: [], nuked: [] };
  for (const t of state.cards.table) state.cards.discard.push(t.card);
  state.cards.table = [];
  buildTurnDeck(state);
  startMobilization(state);
}

export function startMobilization(state) {
  const order = placementOrder(state).filter((f) => mobilizationCount(state, f) > 0);
  state.phase = 'mobilize';
  state.mobilize = { order, index: 0, placedAny: false, remaining: order.length ? mobilizationCount(state, order[0]) : 0 };
  log(state, `Mobilization order: ${order.map((f) => `${factionName(state, f)} (${mobilizationCount(state, f)})`).join(', ')}`);
  if (!order.length) finishMobilization(state);
  return state.mobilize;
}

export const mobilizingFaction = (state) => (state.phase === 'mobilize' ? state.mobilize.order[state.mobilize.index] : null);

export function placeUnits(state, territory, count = 1) {
  if (state.phase !== 'mobilize') throw new Error('not in mobilization');
  const f = mobilizingFaction(state);
  const m = state.mobilize;
  if (getBoard(state.board).SPACES.get(territory)?.kind !== 'land' || ownerOf(state, territory) !== f) throw new Error('place only on your own territories');
  if (!Number.isInteger(count) || count < 1 || count > m.remaining) throw new Error(`can place 1..${m.remaining}`);
  state.spaces[territory].units += count;
  m.remaining -= count;
  m.placedAny = true;
  if (m.remaining === 0) nextPlacer(state);
}

/** Move on to the next faction in placement order (or end mobilization). */
export function nextPlacer(state) {
  const m = state.mobilize;
  m.index++;
  if (m.index >= m.order.length) finishMobilization(state);
  else m.remaining = mobilizationCount(state, m.order[m.index]);
}

function finishMobilization(state) {
  state.mobilize = null;
  state.phase = 'actions';
  state.turn = null;
}
