// Scoring: spheres, then capitals, then start-location cards held.
import { factionName, playerName, spheresOf, capitalsOf, startCardsOf, production, oilOf } from './game.js';

export function standings(state) {
  return state.factions.map((fac, f) => ({
    faction: f, player: fac.player, name: factionName(state, f),
    spheres: spheresOf(state, f).length,
    capitals: capitalsOf(state, f).length,
    startCards: startCardsOf(state, f).length,
    production: production(state, f),
    oil: oilOf(state, f).length,
  })).sort((a, b) => b.spheres - a.spheres || b.capitals - a.capitals || b.startCards - a.startCards);
}

const KEYS = ['spheres', 'capitals', 'startCards'];
const tiedWith = (a, b) => KEYS.every((k) => a[k] === b[k]);

/**
 * Final result. If several factions tie on every scoring key they would play bonus rounds
 * (+3 units each); that is reported, not played. If all tied factions share a player,
 * that player wins outright. `optionalTiebreak` applies production, then oil.
 */
export function finalStandings(state, { optionalTiebreak = false } = {}) {
  const rows = standings(state);
  const live = rows.filter((r) => !state.forfeits?.includes(r.player)); // a player who forfeited can't win
  let top = live.filter((r) => tiedWith(r, live[0]));
  if (top.length > 1 && optionalTiebreak) {
    top.sort((a, b) => b.production - a.production || b.oil - a.oil);
    top = top.filter((r) => r.production === top[0].production && r.oil === top[0].oil);
  }
  const players = new Set(top.map((r) => r.player));
  const result = { standings: rows, tied: top.map((r) => r.faction), winnerFaction: null, winnerPlayer: null, bonusRounds: false };
  if (top.length === 1) {
    result.winnerFaction = top[0].faction;
    result.winnerPlayer = top[0].player;
  } else if (players.size === 1) {
    result.winnerPlayer = top[0].player;
  } else {
    result.bonusRounds = true;
  }
  const t = live[0];
  result.summary = result.winnerFaction !== null
    ? `${factionName(state, result.winnerFaction)} wins with ${t.spheres} sphere${t.spheres === 1 ? '' : 's'}`
    : result.winnerPlayer !== null
      ? `${playerName(state, result.winnerPlayer)} wins (tied factions are all theirs)`
      : `tie between ${top.map((r) => r.name).join(', ')}: bonus rounds`;
  return result;
}

/**
 * Finishing places of the players (not factions). A player is ranked by their best faction;
 * if two players' best factions tie on every scoring key, their second-best decide, and so on.
 * Players who forfeited come last, the first to forfeit at the very bottom.
 * Returns place[player] (1 = first; tied players share a place) and the ordered player list.
 */
export function playerPlaces(state) {
  const rows = standings(state);
  // The rulebook's keys; the optional tiebreaker's too when it is in use.
  const keys = state.optionalTiebreak || state.optionalTiebreakUsed ? [...KEYS, 'production', 'oil'] : KEYS;
  const keyOf = (r) => keys.map((k) => r[k]);
  const cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; };
  const byPlayer = Array.from({ length: state.players }, (_, p) => rows.filter((r) => r.player === p).map(keyOf).sort(cmp));
  const outAt = (p) => { const i = (state.forfeits || []).indexOf(p); return i < 0 ? Infinity : i; };
  const cmpPlayers = (p, q) => {
    if (outAt(p) !== outAt(q)) return outAt(p) > outAt(q) ? -1 : 1;
    const a = byPlayer[p]; const b = byPlayer[q];
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (!a[i]) return 1; if (!b[i]) return -1;
      const c = cmp(a[i], b[i]); if (c) return c;
    }
    return 0;
  };
  const order = Array.from({ length: state.players }, (_, p) => p).sort(cmpPlayers);
  const place = [];
  order.forEach((p, i) => { place[p] = i > 0 && cmpPlayers(order[i - 1], p) === 0 ? place[order[i - 1]] : i + 1; });
  return { place, order };
}
