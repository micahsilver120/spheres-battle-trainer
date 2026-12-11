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
  let top = rows.filter((r) => tiedWith(r, rows[0]));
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
  const t = rows[0];
  result.summary = result.winnerFaction !== null
    ? `${factionName(state, result.winnerFaction)} wins with ${t.spheres} sphere${t.spheres === 1 ? '' : 's'}`
    : result.winnerPlayer !== null
      ? `${playerName(state, result.winnerPlayer)} wins (tied factions are all theirs)`
      : `tie between ${top.map((r) => r.name).join(', ')}: bonus rounds`;
  return result;
}
