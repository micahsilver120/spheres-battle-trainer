// Strength tournament: AI levels play each other in every setup, and the results say how
// strong each level is. Runs on all but one CPU core; stop it any time (Ctrl+C) and run it
// again to carry on: every finished game is saved to reports/strength-games.jsonl.
//
//   node tools/tournament.mjs                  run until stopped
//   node tools/tournament.mjs --games 300      stop after 300 more games
//   node tools/tournament.mjs --report         just rewrite the report from saved games
//
// Report: reports/strength.md (rewritten every few games).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { newRating, rateGame, toElo } from '../js/engine/ratings.js';

const ROOT = new URL('../', import.meta.url);
import { NEURAL_NET, LEVELS } from '../js/engine/search.js';
const GAMES_FILE = new URL('reports/strength-games.jsonl', ROOT);
const REPORT_FILE = new URL('reports/strength.md', ROOT);

export const LEVEL_IDS = ['rules', 'low', 'medium', 'high', 'nn-low', 'nn-medium', 'nn-high', 'nn'];
// New games (from 2026-12-18) are between the network levels people pick on the original board,
// plus plain Hard as the bridge to the older games. Rules, Easy and Medium are measured enough.
const PLAYING = ['high', 'nn-low', 'nn-medium', 'nn-high', 'nn'];
const LEVEL_NAMES = { rules: 'Rules (baseline)', low: 'Easy (plain search)', medium: 'Medium (plain search)', high: 'Hard (plain search)', 'nn-low': 'Easy (network)', 'nn-medium': 'Medium (network)', 'nn-high': 'Hard (network)', nn: 'Expert (network)' };
const NET_LEVELS = LEVEL_IDS.filter((l) => l.startsWith('nn'));
// Shown in the app until a level has played 20 tournament seats.
const ESTIMATE = { 'nn-low': 1139, 'nn-medium': 1250, 'nn-high': 1416, nn: 1450 };
// Every setup the user plays. weight: how much it counts in the combined numbers
// (5-player games are rare for this group, so they count half).
export const SETUPS = [
  { id: '1v1-3', name: '1 vs 1, 3 factions each', players: 2, factions: 6, weight: 1 },
  { id: '1v1-4', name: '1 vs 1, 4 factions each', players: 2, factions: 8, weight: 1 },
  { id: '3p', name: '3 players, 2 factions each', players: 3, factions: 6, weight: 1 },
  { id: '4p', name: '4 players, 2 factions each', players: 4, factions: 8, weight: 1 },
  { id: '5p', name: '5 players, 1 faction each', players: 5, factions: 5, weight: 0.5 },
];

// The plan for game number i: which setup, and which level each player is. Deterministic, so a
// rerun continues the same schedule. Levels are drawn so every mix turns up evenly.
function planGame(i) {
  const setup = SETUPS[i % SETUPS.length];
  let x = (i * 2654435761 + 12345) >>> 0;
  const rand = () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let levels;
  do levels = Array.from({ length: setup.players }, () => PLAYING[Math.floor(rand() * PLAYING.length)]);
  while (new Set(levels).size === 1); // a game where everyone is the same level teaches nothing here
  return { i, setup: setup.id, board: 'original', seed: 100000 + i, levels };
}

// ----- worker: plays one game at a time ----------------------------------------------------
async function workerMain() {
  const { newGame, applyAction, activeFaction, playerPlaces } = await import('../js/engine/index.js');
  const { mixedAction, NEURAL_NET, LEVELS } = await import('../js/engine/search.js');
  const { Net, setValueNet } = await import('../js/engine/nn.js');
  setValueNet(Net.fromJSON(JSON.parse(readFileSync(new URL(NEURAL_NET, ROOT), 'utf8'))));
  parentPort.on('message', (plan) => {
    const t0 = Date.now();
    const setup = SETUPS.find((s) => s.id === plan.setup);
    const players = Array.from({ length: setup.factions }, (_, f) => f % setup.players);
    const g = newGame({ players, seed: plan.seed, board: plan.board });
    // Thinking time on each player's turns (from its turn card until the next one), and how many turns.
    const think = new Array(setup.players).fill(0); const turns = new Array(setup.players).fill(0); let turnOf = null;
    for (let n = 0; n < 200000 && g.phase !== 'over'; n++) {
      if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
      const mover = g.turn ? players[g.turn.faction] : null;
      if (g.turn && turnOf !== g.drawn) { turnOf = g.drawn; turns[mover]++; }
      const t = performance.now();
      const a = mixedAction(g, () => true, (p) => plan.levels[p]);
      if (mover !== null) think[mover] += performance.now() - t;
      applyAction(g, a);
    }
    const w = g.winner;
    const winners = w?.winnerPlayer != null ? [w.winnerPlayer]
      : [...new Set((w?.tied || []).map((f) => players[f]))];
    const { place } = playerPlaces(g);
    parentPort.postMessage({ ...plan, net: NEURAL_NET, looks: Object.fromEntries(NET_LEVELS.map((l) => [l, LEVELS[l].playouts])), depths: Object.fromEntries(NET_LEVELS.map((l) => [l, LEVELS[l].depth])), winners, places: place, think: think.map((x) => Math.round(x / 100) / 10), turns, bonusRounds: g.bonusRound, secs: Math.round((Date.now() - t0) / 100) / 10 });
  });
}

// ----- report --------------------------------------------------------------------------------
function readGames() {
  if (!existsSync(GAMES_FILE)) return [];
  return readFileSync(GAMES_FILE, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const pct = (x) => (Number.isFinite(x) ? `${Math.round(100 * x)}%` : '–');

export function writeReport(allGames) {
  // Neural's network changes as training improves it: only games with today's network count.
  // (Games saved before networks were recorded used models/neural-v1.json.)
  // Likewise each network level's number of looks (games before 2026-12-19 noon: 20/80/240/640).
  const OLD_LOOKS = { 'nn-low': 20, 'nn-medium': 80, 'nn-high': 240, nn: 640 };
  const games = allGames.filter((g) => !g.levels.some((l) => l.startsWith('nn')) || ((g.net ?? 'models/neural-v1.json') === NEURAL_NET
    && g.levels.every((l) => !l.startsWith('nn') || ((g.looks ?? OLD_LOOKS)[l] === LEVELS[l].playouts && (g.depths?.[l] ?? 40) === LEVELS[l].depth))));
  const weightOf = (g) => SETUPS.find((s) => s.id === g.setup).weight;
  // Pairwise results: in each game the winner beats every player of another level. A tie
  // splits the win among the tied. Players who both lost say nothing about each other.
  const pair = {}; // pair[a][b] = { w: weighted wins of a over b, n: weighted games }
  for (const a of LEVEL_IDS) { pair[a] = {}; for (const b of LEVEL_IDS) pair[a][b] = { w: 0, n: 0, raw: 0 }; }
  const oneVsOne = structuredClone(pair);
  for (const g of games) {
    const wt = weightOf(g);
    const share = 1 / Math.max(1, g.winners.length);
    for (let p = 0; p < g.levels.length; p++) {
      for (let q = 0; q < g.levels.length; q++) {
        const a = g.levels[p]; const b = g.levels[q];
        if (p === q || a === b) continue;
        const pw = g.winners.includes(p) ? share : 0;
        const qw = g.winners.includes(q) ? share : 0;
        if (!pw && !qw) continue;
        const dec = pw + qw;
        pair[a][b].w += (wt * pw) / dec; pair[a][b].n += wt; pair[a][b].raw++;
        if (g.levels.length === 2) { oneVsOne[a][b].w += pw / dec; oneVsOne[a][b].n += 1; oneVsOne[a][b].raw++; }
      }
    }
  }
  // Bradley–Terry strengths from all the pairwise results, shown on the Elo scale
  // (Rules = 0; +120 means winning 2 games in 3 against it head to head).
  const s = Object.fromEntries(LEVEL_IDS.map((l) => [l, 1]));
  for (let it = 0; it < 300; it++) {
    for (const a of LEVEL_IDS) {
      let W = 0; let D = 0;
      for (const b of LEVEL_IDS) if (a !== b) { W += pair[a][b].w; D += (pair[a][b].n + 0) / (s[a] + s[b]); }
      if (D > 0 && W > 0) s[a] = W / D;
    }
    const base = s.low; for (const l of LEVEL_IDS) s[l] /= base;
  }
  const elo = Object.fromEntries(LEVEL_IDS.map((l) => [l, 1000 + Math.round(400 * Math.log10(s[l]))]));
  const predicted = (a, b) => 1 / (1 + 10 ** ((elo[b] - elo[a]) / 400));

  // Plackett-Luce ratings from every finishing place (the system player profiles will use).
  // Each seat plays at its level's rating; a level's rating moves by the sum of its seats' changes.
  const pl = Object.fromEntries(LEVEL_IDS.map((l) => [l, newRating()]));
  for (const g of games) {
    if (!g.places) continue;
    const seats = g.levels.map((l) => pl[l]);
    const after = rateGame(seats, g.places, weightOf(g));
    const next = Object.fromEntries(LEVEL_IDS.map((l) => [l, { ...pl[l] }]));
    g.levels.forEach((l, i) => {
      next[l].mu += after[i].mu - seats[i].mu;
      next[l].sigma *= after[i].sigma / seats[i].sigma;
      next[l].games = (next[l].games || 0) + 1;
    });
    Object.assign(pl, next);
  }
  const plElo = Object.fromEntries(LEVEL_IDS.map((l) => [l, toElo(pl[l], pl.low.mu)]));

  const lines = [];
  const totalHours = games.reduce((t, g) => t + g.secs, 0) / 3600;
  lines.push('# AI strength tournament', '');
  lines.push(`${games.length} games so far (${totalHours.toFixed(1)} hours of computer time), original board. Neural is ${NEURAL_NET}; ${allGames.length - games.length} games with an older network are left out. 5-player games count half in the combined numbers.`, '');
  lines.push('Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.', '');
  const TARGET = { rules: '', low: 1000, medium: 1120, high: 1240, 'nn-low': '', 'nn-medium': '', 'nn-high': '', nn: '' };
  lines.push('## Level rating (finishing places, Plackett-Luce): the official yardstick', '', 'The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).', '', '| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |', '|---|---:|---:|---:|---:|---:|');
  for (const a of LEVEL_IDS) lines.push(`| ${LEVEL_NAMES[a]} | ${plElo[a]} | ${TARGET[a]} | ${TARGET[a] === '' || a === 'low' ? '' : (plElo[a] - TARGET[a] > 0 ? '+' : '') + (plElo[a] - TARGET[a])} | ${Math.round(2 * pl[a].sigma * 400 / (Math.LN10 * Math.SQRT2 * (25 / 6)))} | ${pl[a].games || 0} |`);
  // Seconds of thinking per turn, from the games that recorded it (2026-12-19 on), on this computer.
  lines.push('', '## Time per turn', '', 'Average seconds an AI level thinks during one of its turns (turn card to the next), on the computer that ran the tournament: a desktop browser is about as fast, a phone slower.', '', '| Level | Seconds per turn | Turns measured |', '|---|---:|---:|');
  for (const a of LEVEL_IDS) {
    let secs = 0; let n = 0;
    // A game during which the computer slept counts that time as thinking: leave such games out.
    for (const g of games) if (g.think && g.secs < 3600) g.levels.forEach((l, p) => { if (l === a) { secs += g.think[p]; n += g.turns[p]; } });
    if (n) lines.push(`| ${LEVEL_NAMES[a]} | ${(secs / n).toFixed(1)} | ${n} |`);
  }
  lines.push('', '## Head-to-head rating (wins only), tracked for information', '', 'Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.', '', '| Level | Rating | Expected vs Easy | vs Medium | vs Hard |', '|---|---:|---:|---:|---:|');
  for (const a of LEVEL_IDS) lines.push(`| ${LEVEL_NAMES[a]} | ${elo[a]} | ${a === 'low' ? '' : pct(predicted(a, 'low'))} | ${a === 'medium' ? '' : pct(predicted(a, 'medium'))} | ${a === 'high' ? '' : pct(predicted(a, 'high'))} |`);
  lines.push('');
  const table = (title, m, note) => {
    lines.push(`## ${title}`, '', note, '', `| Row beats column | ${LEVEL_IDS.map((l) => LEVEL_NAMES[l]).join(' | ')} |`, `|---|${LEVEL_IDS.map(() => '---:').join('|')}|`);
    for (const a of LEVEL_IDS) lines.push(`| ${LEVEL_NAMES[a]} | ${LEVEL_IDS.map((b) => (a === b ? '' : m[a][b].raw ? `${pct(m[a][b].w / m[a][b].n)} (${m[a][b].raw})` : '–')).join(' | ')} |`);
    lines.push('');
  };
  table('Head to head, 1 vs 1 games', oneVsOne, 'Share of games won (number of games in brackets).');
  table('All setups combined', pair, 'Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).');
  lines.push('## By setup', '', 'Share of games each level won, against a fair share for that setup.', '', `| Setup | Games | Fair share | ${LEVEL_IDS.map((l) => LEVEL_NAMES[l]).join(' | ')} | Avg minutes per game |`, `|---|---:|---:|${LEVEL_IDS.map(() => '---:').join('|')}|---:|`);
  for (const st of SETUPS) {
    const gs = games.filter((g) => g.setup === st.id);
    if (!gs.length) continue;
    const cells = LEVEL_IDS.map((l) => {
      let seats = 0; let won = 0;
      for (const g of gs) g.levels.forEach((x, p) => { if (x === l) { seats++; if (g.winners.includes(p)) won += 1 / g.winners.length; } });
      return seats ? `${pct(won / seats)} (${seats})` : '–';
    });
    lines.push(`| ${st.name}${st.weight !== 1 ? ' (counts half)' : ''} | ${gs.length} | ${pct(1 / st.players)} | ${cells.join(' | ')} | ${(gs.reduce((t, g) => t + g.secs, 0) / gs.length / 60).toFixed(1)} |`);
  }
  lines.push('');
  writeFileSync(REPORT_FILE, `${lines.join('\n')}\n`);
  // Once there are enough games, the app shows these measured ratings.
  if (games.length >= 50) {
    const few = NET_LEVELS.filter((l) => (pl[l].games || 0) < 20);
    writeFileSync(new URL('js/engine/level-ratings.js', ROOT), `// Elo rating of each AI level, Easy = 1000 (the chess scale: +120 wins 2 games in 3).
// Plackett-Luce ratings (every finishing place) measured by tools/tournament.mjs from ${games.length} games; it rewrites this file.
// Levels in "estimated" have played too few tournament games to be rated.
export const LEVEL_RATINGS = ${JSON.stringify({ measured: true, games: games.length, ...plElo, ...Object.fromEntries(few.map((l) => [l, ESTIMATE[l]])), ...(few.length ? { estimated: few } : {}) })};
`);
  }
  return { elo, plElo };
}

// ----- main ----------------------------------------------------------------------------------
async function main() {
  const args = process.argv.slice(2);
  mkdirSync(new URL('reports/', ROOT), { recursive: true });
  const games = readGames();
  if (args.includes('--report')) { console.log(writeReport(games)); return; }
  const limitArg = args.indexOf('--games');
  const limit = limitArg >= 0 ? Number(args[limitArg + 1]) : Infinity;
  const workersArg = args.indexOf('--workers');
  const nWorkers = workersArg >= 0 ? Number(args[workersArg + 1]) : Math.max(1, availableParallelism() - 1);
  const done = new Set(games.map((g) => g.i));
  let next = 0;
  let started = 0;
  const nextPlan = () => {
    while (done.has(next)) next++;
    if (started >= limit) return null;
    started++;
    return planGame(next++);
  };
  console.log(`${games.length} games saved. Running ${limit === Infinity ? 'until stopped' : `${limit} more`} on ${nWorkers} workers. Report: reports/strength.md`);
  let finished = 0;
  await Promise.all(Array.from({ length: nWorkers }, () => new Promise((resolve) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { worker: true } });
    const feed = () => { const p = nextPlan(); if (p) w.postMessage(p); else { w.terminate(); resolve(); } };
    w.on('message', (r) => {
      appendFileSync(GAMES_FILE, `${JSON.stringify(r)}\n`);
      games.push(r);
      finished++;
      const { plElo } = writeReport(games);
      console.log(`game ${r.i} (${r.setup}: ${r.levels.join(' v ')}) won by ${r.winners.map((p) => r.levels[p]).join('+') || '?'} in ${r.secs}s · ratings ${LEVEL_IDS.map((l) => `${l} ${plElo[l]}`).join(', ')}`);
      feed();
    });
    w.on('error', (e) => { console.error('worker error', e); resolve(); });
    feed();
  })));
  console.log(`Done: ${finished} games this run, ${games.length} saved.`);
}

if (isMainThread) main();
else if (workerData?.worker) workerMain();
