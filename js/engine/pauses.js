// When the computer has to wait for a person: moments in the computer's play when somebody
// holds a card that can be used right then and might not get another chance.
// Intercept (and Anti-Air against a Drone) wait on the card stack instead, Arms Race has its
// own window at the start of mobilization, and a rolled battle round waits for "Apply losses".
import { playerOf, mobilizingFaction } from './game.js';
import { cardOptions } from './cards.js';

const DECLARED = ['sparkUnrest', 'antiAir', 'subStrike', 'specialForces'];
// Playable at any time in mobilization, and at no other time.
const MOBILIZATION = ['ceaseFire', 'conspiracy', 'diplomacy', 'energySector'];

/**
 * The pause due now, or null: { key, reason, options }.
 * key: this moment, so it is asked once; reason: 'turn' | 'attack' | 'sea' | 'mobilize';
 * options: { player: [{ card, kind, faction }] } for the people who hold a card that fits.
 */
export function aiPause(state, isAI) {
  if (state.phase === 'over' || state.stack.length || state.cards.deal) return null;
  const at = (reason, kinds, id = '') => {
    const options = {};
    for (let p = 0; p < state.players; p++) {
      if (isAI(p)) continue;
      const found = cardOptions(state, p, kinds);
      if (found.length) options[p] = found;
    }
    return Object.keys(options).length ? { key: `${state.round}|${state.drawn}|${reason}|${id}`, reason, options } : null;
  };
  if (state.phase === 'battle') {
    const b = state.battle;
    if (!isAI(playerOf(state, b.attacker)) || b.rounds || b.pending || b.won) return null;
    return at('attack', DECLARED, `${b.from}|${b.to}|${b.startAtt}`);
  }
  if (state.phase === 'actions' && state.turn && isAI(playerOf(state, state.turn.faction))) {
    const t = state.turn;
    if (t.lastMove) return at('sea', ['subStrike'], `${t.lastMove.from}|${t.lastMove.to}|${t.used}`);
    return t.used === 0 ? at('turn', ['sparkUnrest']) : null;
  }
  if (state.phase === 'mobilize') {
    // Once a round: before the last faction places, if that's the computer's. Earlier than that,
    // there is still time, and the last moment is when a person knows the most.
    const m = state.mobilize;
    if (m.index === m.order.length - 1 && isAI(playerOf(state, mobilizingFaction(state)))) return at('mobilize', MOBILIZATION);
  }
  return null;
}
