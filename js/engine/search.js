// Search AI: before a move, it plays each promising option out to the end of the game many
// times (every side played by the rule AI) and picks the option that wins most often.
// Hidden information is guessed, never peeked at: in each simulated game the opponents' hands
// and both decks are reshuffled from the cards this player hasn't seen.
//
// searchAction(state, isAI, { playouts } | { ms }) returns an action like aiAction does.
import { getBoard } from '../board.js';
import { createSolver, DEFAULT_RULES } from '../combat.js';
import { ownerOf, unitsOn, playerOf, mobilizingFaction, territoriesOf, cloneState } from './game.js';
import { playerPlaces } from './score.js';
import { legalActions, applyAction, activeFaction, movable, canAct } from './actions.js';
import { aiAction, spaceValue, placementScore } from './ai.js';
import { netValue } from './nn.js';
import { stepIns, ownChoices, finishCard, after } from './choices.js';

export const LEVELS = {
  // Strength = simulated games per decision (same on every device). 'rules' is the plain
  // rule AI, kept as the baseline in strength tests and as the player inside simulations.
  rules: { label: 'Rules', playouts: 0, ms: 0 },
  low: { label: 'Easy', playouts: 20, ms: 300 },
  medium: { label: 'Medium', playouts: 80, ms: 1200 },
  high: { label: 'Hard', playouts: 320, ms: 4000 },
  // Neural: each simulated game is played only `depth` steps ahead, then the value network
  // (nn.js, loaded with setValueNet) says who is winning. Original board only.
  nn: { label: 'Expert', playouts: 1280, depth: 80, ms: 6000 },
  // On the original board Easy, Medium and Hard are the network too, with fewer looks each
  // (2026-12-18: the plain search levels were too easy). Measured by tools/tournament.mjs:
  // 2026-12-19 with 20/80/240/640 looks they rated 1173/1277/1347/1390, so Hard and Expert got more.
  // 2026-12-20 with 20/80/640/2560: 1139/1250/1416/1333 (Expert no better than Hard, 6.1 s a turn),
  // so Expert now looks twice as far ahead (80 steps) with half the looks: about the same time.
  'nn-low': { label: 'Easy', playouts: 20, depth: 40, ms: 300 },
  'nn-medium': { label: 'Medium', playouts: 80, depth: 40, ms: 700 },
  'nn-high': { label: 'Hard', playouts: 640, depth: 40, ms: 2000 },
};
/** Does this level use the value network? */
export const isNetLevel = (level) => typeof level === 'string' && level.startsWith('nn');
// The same strength names on each board: the network only knows the original board.
const ON_ORIGINAL = { low: 'nn-low', medium: 'nn-medium', high: 'nn-high' };
const WITHOUT_NET = { 'nn-low': 'low', 'nn-medium': 'medium', 'nn-high': 'high', nn: 'high' };
/** The plain search level that stands in when the network isn't there. */
export const withoutNet = (level) => WITHOUT_NET[level] ?? level;
/** The network the app and the tournament play with (from the project folder). */
export const NEURAL_NET = 'models/neural-v3.json'; // b3, 2026-12-18: beat b2 59% (see TRAINING.md)
/** The level that can really be played on this board: the network only knows the original one. */
export const levelOnBoard = (level, board) => (board === 'original' ? ON_ORIGINAL[level] ?? level : withoutNet(level));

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
// known: that many cards on top of the deck have been shown, and stay there.
export function guessWorld(state, player, rand, known = 0) {
  const s = cloneState({ ...state, log: [] });
  const c = s.cards;
  const others = Object.keys(c.hands).map(Number).filter((p) => p !== player);
  const shown = c.deck.slice(0, known);
  const pool = shuffleWith(rand, [...c.deck.slice(known), ...others.flatMap((p) => c.hands[p])]);
  for (const p of others) c.hands[p] = pool.splice(0, c.hands[p].length);
  c.deck = [...shown, ...pool];
  if (Array.isArray(s.deck)) shuffleWith(rand, s.deck);
  s.rng = Math.floor(rand() * 4294967296) >>> 0;
  return s;
}

const everyone = () => true;

/**
 * Play on with the rule AI on every side, to the end or for `depth` steps and then ask the
 * value network. Returns `player`'s result (see outcome).
 */
export function playout(s, player, depth = Infinity) {
  // Nobody reads the errors of a simulated game, and stack traces are costly.
  const limit = Error.stackTraceLimit;
  Error.stackTraceLimit = 0;
  try {
    for (let i = 0; i < 20000 && s.phase !== 'over'; i++) {
      // Stop between turns or placements, never mid-battle: the network judges settled positions.
      if (i >= depth && !s.stack.length && s.phase !== 'battle') return netValue(s, player);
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

// How a simulated game went for `player`: mostly their finishing place (first 1, last 0, tied
// players share the average), plus a bonus for finishing first. Aiming for a good place, not
// only a win, keeps the AI from long-shot gambles a person wouldn't take.
export const FIRST_PLACE_BONUS = 1;
export function outcome(s, player) {
  const { place } = playerPlaces(s);
  const n = s.players;
  const mine = place[player];
  const tiedWithMe = place.filter((x) => x === mine).length;
  const avgPos = mine + (tiedWithMe - 1) / 2; // tied players share the places they cover
  const placeScore = n > 1 ? (n - avgPos) / (n - 1) : 1;
  const firstBonus = mine === 1 ? FIRST_PLACE_BONUS / tiedWithMe : 0;
  return placeScore + firstBonus;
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
  // Annexes: pooling a sphere into one faction is how a player's factions help each other.
  for (const a of legal.filter((x) => x.type === 'annex').slice(0, 3)) out.push({ type: 'annex', from: a.from, to: a.to, units: a.min });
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
  const best = tryOptions(state, d.player, d.options, budget, seed);
  return best === undefined ? d.rule : best;
}

/**
 * Play every option out many times and return the one that does best for `player` (undefined if
 * none is legal). An option is an action, or null to let the game go on as it is.
 */
function tryOptions(state, player, options, budget, seed, known = 0) {
  // Keep only options the rules allow, each once.
  const seen = new Set();
  let arms = [];
  for (const a of options) {
    const k = key(a);
    if (seen.has(k)) continue;
    seen.add(k);
    try { if (a) applyAction(cloneState({ ...state, log: [] }), a); arms.push({ a, n: 0, sum: 0 }); } catch { /* not legal */ }
  }
  if (arms.length <= 1) return arms[0]?.a;
  const tried = arms;
  const rand = mulberry(seed);
  const started = Date.now();
  const one = (arm) => {
    const s = guessWorld(state, player, rand, known);
    if (arm.a) applyAction(s, arm.a);
    arm.sum += playout(s, player, budget.depth);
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
  // For training: what each option turned out to be worth to this player.
  if (budget.report) Object.assign(budget.report, { player, value: arms[0].sum / arms[0].n, options: tried.map((x) => ({ action: x.a, value: x.sum / x.n, looks: x.n })) });
  return arms[0].a;
}

/**
 * One step of play for a mix of AI levels: levelOf(player) → 'rules' | 'low' | 'medium' | 'high' | 'nn'.
 * extra changes the search budget (training uses { playouts, report }). Comparisons between
 * networks also use extra.before(player), called before that player thinks (what it returns
 * changes that player's budget), and
 * extra.ownCards(player): false leaves that player's cards to the rule AI, as before.
 * Returns null when the game waits for a person (or for the next turn card).
 */
export function mixedAction(state, isAI, levelOf, useTime = false, extra = null) {
  const { before = null, ownCards = null, ...more } = extra || {};
  const neural = (q) => isAI(q) && isNetLevel(levelOf(q)) && (!ownCards || ownCards(q));
  for (let q = 0; q < state.players; q++) if (neural(q)) return neuralStep(state, isAI, neural, levelOf, useTime, more, before);
  const p = state.phase === 'actions' && state.turn ? playerOf(state, state.turn.faction)
    : state.phase === 'mobilize' ? playerOf(state, mobilizingFaction(state)) : null;
  const level = p === null ? 'rules' : levelOf(p) || 'rules';
  if (level === 'rules' || !LEVELS[level]?.playouts) return aiAction(state, isAI);
  return searchAction(state, isAI, budgetOf(level, useTime, { ...more, ...before?.(p) }));
}
const budgetOf = (level, useTime, more) => ({ ...(useTime ? { ms: LEVELS[level].ms } : { playouts: LEVELS[level].playouts }), depth: LEVELS[level].depth, ...more });

// With many cards or targets the network takes a quick look at each first, and only its
// favourites are played out. Positions in the middle of a battle can't be judged that way.
const SHORTLIST = 6;
function shortlist(state, player, cards, n = SHORTLIST) {
  if (cards.length <= n) return cards;
  const judged = cards.map((a) => { const s = after(state, a); return { a, v: s ? netValue(s, player) : -1 }; }).sort((x, y) => y.v - x.v);
  // The best target of each card first, so one card with many targets doesn't crowd out the rest.
  const first = []; const others = []; const seen = new Set();
  for (const x of judged) { const k = `${x.a.type}${x.a.card}`; (seen.has(k) ? others : first).push(x.a); seen.add(k); }
  return [...first, ...others].slice(0, n);
}

/** One step of a game with neural players: they decide everything themselves, cards included. */
function neuralStep(state, isAI, neural, levelOf, useTime, more, before) {
  let own = null; // what before() said about the player now thinking
  const think = (p, options, part = 1) => {
    const seed = (state.rng ^ 0x9e3779b9 ^ Math.imul(p + 1, 0x2545f491)) >>> 0;
    const b = budgetOf(levelOf(p), useTime, { ...more, ...own });
    if (b.playouts) b.playouts = Math.ceil(b.playouts * part); if (b.ms) b.ms *= part;
    const best = tryOptions(state, p, options, b, seed);
    // Research, Diplomacy and Nuclear Missile have a second choice, made once the cards are shown.
    const next = best ? finishCard(state, best) : null;
    if (!next || next.ways.length < 2) return next?.ways[0] ?? best;
    return tryOptions(state, p, next.ways, { ...b, report: null, playouts: b.playouts && Math.ceil(b.playouts / 2) }, seed ^ 0x51f15e, next.known) ?? best;
  };
  // First, anyone who could step in with a card when it isn't their move.
  for (const w of stepIns(state, neural)) {
    own = before?.(w.player);
    const a = think(w.player, [w.otherwise, ...shortlist(state, w.player, w.cards, 4), ...shortlist(state, w.player, w.discards, 2)], 0.5);
    if (a && a.type !== w.otherwise?.type) return a;
  }
  const others = (q) => isAI(q) && !neural(q);
  if (state.stack.length) {
    const a = aiAction(state, others); // rule AI players may answer too
    if (a) return a;
    const top = state.stack.at(-1);
    const human = Object.keys(state.cards.hands).map(Number).some((q) => q !== top.player && !isAI(q)
      && state.cards.hands[q].some((c) => c.kind === 'intercept' || (c.kind === 'antiAir' && top.kind === 'drone')));
    return human ? null : { type: 'resolveCard' };
  }
  const p = state.phase === 'actions' && state.turn ? playerOf(state, state.turn.faction)
    : state.phase === 'mobilize' ? playerOf(state, mobilizingFaction(state))
      : state.phase === 'battle' ? playerOf(state, state.battle.attacker) : null;
  if (p === null) return null;
  if (!neural(p)) {
    const level = isAI(p) && state.phase !== 'battle' ? levelOf(p) : 'rules';
    if (!LEVELS[level]?.playouts) return aiAction(state, others);
    return searchAction(state, others, budgetOf(level, useTime, { ...more, ...before?.(p) }));
  }
  if (state.phase === 'battle') { const a = aiAction(state, others); if (a) return a; } // a rule AI defender's cards
  own = before?.(p);
  const mine = ownChoices(state, p);
  const cards = [...shortlist(state, p, mine.cards), ...shortlist(state, p, mine.discards, 2)];
  if (state.phase === 'battle') return think(p, [...mine.moves, ...cards], 0.5);
  // The rule AI's idea is one of the options, unless it is a card: those are all listed already.
  const idea = aiAction(state, everyone);
  const start = idea && ['attack', 'move', 'annex', 'pass', 'endTurn', 'place'].includes(idea.type) ? [idea] : [];
  const moves = state.phase === 'mobilize' ? placeCandidates(state, start[0] ?? null)
    : canAct(state.turn) ? turnCandidates(state, start[0] ?? { type: 'endTurn' }) : [{ type: 'endTurn' }];
  return think(p, [...moves.filter(Boolean), ...mine.moves, ...cards]);
}
