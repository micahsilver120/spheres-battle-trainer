// Search AI: before a move, it plays each promising option out to the end of the game many
// times (every side played by the rule AI) and picks the option that wins most often.
// Hidden information is guessed, never peeked at: in each simulated game the opponents' hands
// and both decks are reshuffled from the cards this player hasn't seen.
//
// searchAction(state, isAI, { playouts } | { ms }) returns an action like aiAction does.
import { getBoard } from '../board.js';
import { createSolver, DEFAULT_RULES } from '../combat.js';
import { ownerOf, unitsOn, playerOf, mobilizingFaction, territoriesOf } from './game.js';
import { legalActions, applyAction, activeFaction, movable, canAct } from './actions.js';
import { aiAction, spaceValue, placementScore } from './ai.js';

export const LEVELS = {
  // Strength = simulated games per decision (same on every device). 'rules' is the plain
  // rule AI, kept as the baseline in strength tests and as the player inside simulations.
  rules: { label: 'Rules', playouts: 0, ms: 0 },
  low: { label: 'Easy', playouts: 40, ms: 300 },
  medium: { label: 'Medium', playouts: 160, ms: 1200 },
  high: { label: 'Hard', playouts: 640, ms: 4000 },
};

const solvers = new Map();
const odds = (specialDice, a, d) => {
  if (!solvers.has(specialDice)) solvers.set(specialDice, createSolver({ ...DEFAULT_RULES, specialDice }));
  return solvers.get(specialDice).odds(a, d);
};

// A small fast RNG for the search itself (which options to try, shuffles), separate from
// the game's dice so a search never changes the real game.
function mulberry(seed) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let x = Math.imul(t ^ (t >>> 15), t | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffleWith(rand, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// A copy of the game as `player` might believe it is: their own hand is real; everyone
// else's hand, the card deck and the order of the turn deck are reshuffled.
function guessWorld(state, player, rand) {
  const s = structuredClone({ ...state, log: [] });
  const c = s.cards;
  const others = Object.keys(c.hands).map(Number).filter((p) => p !== player);
  const pool = shuffleWith(rand, [...c.deck, ...others.flatMap((p) => c.hands[p])]);
  for (const p of others) c.hands[p] = pool.splice(0, c.hands[p].length);
  c.deck = pool;
  if (Array.isArray(s.deck)) shuffleWith(rand, s.deck);
  s.rng = Math.floor(rand() * 4294967296) >>> 0;
  return s;
}

const everyone = () => true;

/** Play to the end with the rule AI on every side. Returns `player`'s result, 0 to ~1.2. */
export function playout(s, player) {
  // Nobody reads the errors of a simulated game, and stack traces are costly.
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  try {
    for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
      if (s.phase === 'actions' && !s.turn && !s.stack.length) { activeFaction(s); continue; }
      const a = aiAction(s, everyone);
      if (!a) break;
      try { applyAction(s, a); } catch { break; }
    }
  } finally {
    Error.stackTraceLimit = limit;
  }
  return outcome(s, player);
}

// A win counts 1, a shared tie its share; a little credit for spheres and capitals held
// steadies the averages without outweighing a win.
function outcome(s, player) {
  const w = s.winner;
  let v = 0;
  if (w) {
    if (w.winnerPlayer === player) v = 1;
    else if (w.bonusRounds) {
      const tiedPlayers = new Set(w.tied.map((f) => playerOf(s, f)));
      if (tiedPlayers.has(player)) v = 1 / tiedPlayers.size;
    }
  }
  const mine = (w?.standings || []).filter((r) => r.player === player);
  const spheres = Math.max(0, ...mine.map((r) => r.spheres));
  const capitals = mine.reduce((t, r) => t + r.capitals, 0);
  return v + 0.04 * spheres + 0.01 * capitals;
}

// ----- which options to try -----------------------------------------------------------
const key = (a) => JSON.stringify(a);

function turnCandidates(state, rule) {
  const t = state.turn;
  const f = t.faction;
  const B = getBoard(state.board);
  const legal = legalActions(state);
  const out = [rule];
  // Attacks with a fair chance, best first by prize and odds.
  const attacks = legal.filter((x) => x.type === 'attack').map((a) => {
    const o = odds(B.combatSituation(a.from, a.to).specialDice, movable(state, a.from), unitsOn(state, a.to));
    return { a: { type: 'attack', from: a.from, to: a.to }, w: o.attWin, s: o.attWin * spaceValue(state, f, a.to) };
  }).filter((x) => x.w >= 0.3).sort((x, y) => y.s - x.s).slice(0, 4);
  out.push(...attacks.map((x) => x.a));
  // Moves into empty spaces: a small party and everything that can go.
  const moves = legal.filter((x) => x.type === 'move' && ownerOf(state, x.to) === null)
    .map((a) => ({ a, v: spaceValue(state, f, a.to) })).sort((x, y) => y.v - x.v).slice(0, 3);
  for (const { a } of moves) {
    out.push({ type: 'move', from: a.from, to: a.to, units: Math.max(a.min ?? 1, Math.min(a.max, 2)) });
    out.push({ type: 'move', from: a.from, to: a.to, units: a.max });
  }
  // Reinforcing a threatened space of one's own.
  const own = legal.filter((x) => x.type === 'move' && ownerOf(state, x.to) === f && x.max >= 2)
    .sort((x, y) => y.max - x.max).slice(0, 2);
  for (const a of own) out.push({ type: 'move', from: a.from, to: a.to, units: a.max });
  if (legal.some((x) => x.type === 'pass') && t.used < t.actions) out.push({ type: 'pass' });
  out.push({ type: 'endTurn' });
  return out;
}

function placeCandidates(state, rule) {
  const f = mobilizingFaction(state);
  const n = state.mobilize.remaining;
  const lands = territoriesOf(state, f).sort((a, b) => placementScore(state, f, b) - placementScore(state, f, a));
  const out = [rule];
  for (const id of lands.slice(0, 4)) out.push({ type: 'place', to: id, units: n });
  if (n >= 2 && lands.length >= 2) out.push({ type: 'place', to: lands[0], units: Math.ceil(n / 2) });
  return out;
}

function decision(state, isAI) {
  const rule = aiAction(state, isAI);
  if (!rule || state.stack.length) return { rule };
  if (state.phase === 'actions' && state.turn && canAct(state.turn) && ['attack', 'move', 'pass', 'endTurn', 'annex'].includes(rule.type)) {
    return { rule, player: playerOf(state, state.turn.faction), options: turnCandidates(state, rule) };
  }
  if (state.phase === 'mobilize' && rule.type === 'place' && state.mobilize.remaining > 0) {
    return { rule, player: playerOf(state, mobilizingFaction(state)), options: placeCandidates(state, rule) };
  }
  return { rule }; // battle rolls, card windows and card plays: the rule AI decides
}

/**
 * The search AI's next action. budget: { playouts } (repeatable, for the simulator) or
 * { ms } (think time, for the app). Returns the action and, for reports, what it saw.
 */
export function searchAction(state, isAI, budget = LEVELS.medium, seed = state.rng ^ 0x9e3779b9) {
  const d = decision(state, isAI);
  if (!d.options) return d.rule;
  // Keep only options the rules allow, each once.
  const seen = new Set();
  let arms = [];
  for (const a of d.options) {
    const k = key(a);
    if (seen.has(k)) continue;
    seen.add(k);
    try { applyAction(structuredClone({ ...state, log: [] }), a); arms.push({ a, n: 0, sum: 0 }); } catch { /* not legal */ }
  }
  if (arms.length <= 1) return arms[0]?.a ?? d.rule;
  const rand = mulberry(seed);
  const started = Date.now();
  const one = (arm) => {
    const s = guessWorld(state, d.player, rand);
    applyAction(s, arm.a);
    arm.sum += playout(s, d.player);
    arm.n++;
  };
  // Successive halving: give every option the same games, drop the worse half, repeat.
  let total = budget.playouts || Infinity;
  const stages = Math.ceil(Math.log2(arms.length));
  let used = 0;
  for (let stage = 0; arms.length > 1; stage++) {
    if (budget.ms && stage === 1) {
      // After the first batch we know how long a game takes: turn the time into a game count.
      const per = (Date.now() - started) / Math.max(1, used);
      total = Math.max(used + arms.length, Math.floor(budget.ms / Math.max(0.05, per)));
    }
    const left = Math.max(arms.length, total - used);
    const each = stage === 0 && budget.ms
      ? Math.max(2, Math.min(6, Math.floor(left / (arms.length * stages))))
      : Math.max(1, Math.floor(left / (arms.length * Math.max(1, stages - stage))));
    for (const arm of arms) for (let i = 0; i < each; i++) { one(arm); used++; }
    arms.sort((x, y) => y.sum / y.n - x.sum / x.n);
    if (used >= total) break;
    arms = arms.slice(0, Math.max(1, Math.ceil(arms.length / 2)));
  }
  return arms[0].a;
}

/** One step of play for a mix of AI levels: levelOf(player) → 'rules' | 'low' | 'medium' | 'high'. */
export function mixedAction(state, isAI, levelOf, useTime = false) {
  const p = state.phase === 'actions' && state.turn ? playerOf(state, state.turn.faction)
    : state.phase === 'mobilize' ? playerOf(state, mobilizingFaction(state)) : null;
  const level = p === null ? 'rules' : levelOf(p) || 'rules';
  if (level === 'rules' || !LEVELS[level]?.playouts) return aiAction(state, isAI);
  const L = LEVELS[level];
  return searchAction(state, isAI, useTime ? { ms: L.ms } : { playouts: L.playouts });
}
