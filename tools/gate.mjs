// Quick test: does the neural AI beat Hard 2 games in 3 (1 vs 1), or is a new network better than
// an old one (every game size)? It stops as soon as the answer is clear (a sequential test), at
// most --max games.
//
//   node tools/gate.mjs --model models/r1.json
//   node tools/gate.mjs --model models/r2.json --against models/r1.json   network against network
//   node tools/gate.mjs --model models/r1.json --playouts 1280 --depth 60
//
// Games come in pairs with the same map and dice seed and the seats swapped, so a lucky start
// helps both sides equally. With 3 or more players the two networks share out the seats, and the
// score is how often the new one's players finish above the old one's. Saved as it goes: stop any time, run it again to carry on.
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SETUPS, argsOf, readLines, appendLine, runPool, defaultWorkers } from './pool.mjs';

// Passing means "wins about 67%", failing means "wins about 50%". With 5% / 10% error chances.
export const HIGH = 0.67; export const LOW = 0.5;
const PASS_AT = Math.log((1 - 0.1) / 0.05); const FAIL_AT = Math.log(0.1 / (1 - 0.05));
/** Evidence so far: 'pass', 'fail' or null (keep playing). score is wins, a tie counts half. */
export function verdict(score, n, high = HIGH) {
  const llr = score * Math.log(high / LOW) + (n - score) * Math.log((1 - high) / (1 - LOW));
  return llr >= PASS_AT ? 'pass' : llr <= FAIL_AT ? 'fail' : null;
}

/**
 * Game k of a match between two networks: a fair mix of game sizes (5 players half as often).
 * seats: the players the new network plays. The second game of a pair gives it the other seats.
 */
const MIX = ['1v1-3', '3p', '1v1-4', '4p', '1v1-3', '3p', '1v1-4', '4p', '5p'];
export function duelGame(k) {
  const pair = k >> 1; const setup = MIX[pair % MIX.length]; const P = SETUPS[setup].players;
  const turn = Math.floor(pair / MIX.length); const first = [];
  // Every other seat, starting one further each time round: 1 vs 1, 2 of 3, 2 of 4, 3 of 5.
  for (let i = 0; i < P; i += 2) first.push((i + turn) % P);
  const other = Array.from({ length: P }, (_, p) => p).filter((p) => !first.includes(p));
  return { i: k, setup, seed: 700001 + pair, seats: k % 2 ? other : first };
}
/** Share of the pairings (one of ours, one of theirs) where ours finished higher; a tie is half. */
export function duelScore(place, seats) {
  let s = 0; let n = 0;
  for (const p of seats) for (let q = 0; q < place.length; q++) if (!seats.includes(q)) { s += place[p] < place[q] ? 1 : place[p] > place[q] ? 0 : 0.5; n++; }
  return s / n;
}

async function workerMain() {
  const { newGame, applyAction, activeFaction, aiAction, playerPlaces } = await import('../js/engine/index.js');
  const { mixedAction, LEVELS } = await import('../js/engine/search.js');
  const { Net, setValueNet } = await import('../js/engine/nn.js');
  const load = (f) => Net.fromJSON(JSON.parse(readFileSync(f, 'utf8')));
  const mine = load(workerData.model); const rival = workerData.rival ? load(workerData.rival) : null;
  LEVELS.nn.playouts = workerData.playouts; LEVELS.nn.depth = workerData.depth;
  parentPort.on('message', (plan) => {
    const t0 = Date.now();
    try {
      const { players: P, factions: F } = SETUPS[plan.setup];
      const g = newGame({ players: Array.from({ length: F }, (_, f) => f % P), seed: plan.seed });
      const think = [0, 0]; const turns = [0, 0];
      for (let n = 0; n < 200000 && g.phase !== 'over'; n++) {
        if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
        let who = null; const t1 = performance.now();
        const a = mixedAction(g, () => true, (p) => {
          who = p;
          if (!plan.seats.includes(p) && !rival) return workerData.against;
          setValueNet(plan.seats.includes(p) ? mine : rival); // each side thinks with its own network
          return 'nn';
        });
        if (who !== null) { const k = plan.seats.includes(who) ? 0 : 1; think[k] += performance.now() - t1; turns[k]++; }
        applyAction(g, a || aiAction(g, () => true));
      }
      const { place } = playerPlaces(g);
      parentPort.postMessage({ ...plan, score: Math.round(duelScore(place, plan.seats) * 1000) / 1000,
        ms: think.map((x, k) => Math.round(x / Math.max(1, turns[k]))), secs: Math.round((Date.now() - t0) / 1000) });
    } catch (e) { parentPort.postMessage({ ...plan, error: String(e?.stack || e) }); }
  });
}

async function main() {
  const o = argsOf({ model: 'models/r1.json', against: 'high', max: 100, playouts: 640, depth: 40, workers: defaultWorkers() });
  const model = fileURLToPath(new URL(`../${o.model}`, import.meta.url));
  const text = readFileSync(model, 'utf8');
  // Results belong to this exact network and settings; a retrained one starts from zero.
  const hash = (t) => createHash('sha256').update(t).digest('hex').slice(0, 8);
  const id = hash(text);
  // Against another network the question is only "is it better?", so a smaller edge is enough.
  const rival = o.against.endsWith('.json') ? fileURLToPath(new URL(`../${o.against}`, import.meta.url)) : null;
  const high = rival ? 0.58 : HIGH;
  const name = `${id}-${rival ? hash(readFileSync(rival, 'utf8')) : o.against}-p${o.playouts}-d${o.depth}${rival ? '-all' : ''}`;
  const file = fileURLToPath(new URL(`../data/gate/${name}.jsonl`, import.meta.url));
  const results = new Map(readLines(file).map((r) => [r.i, r]));
  const opp = rival ? o.against.replace(/^.*\/|\.json$/g, '') : { low: 'Easy', medium: 'Medium', high: 'Hard', rules: 'the rule AI' }[o.against];
  if (!opp) throw new Error('--against must be rules, low, medium, high or a network file');

  // Judge games in schedule order, with no gaps, whole pairs only. Judging in finishing order
  // would favour whoever wins the short games.
  const tally = () => {
    let s = 0; let n = 0;
    while (n < o.max && results.has(n) && results.has(n + 1)) {
      s += results.get(n).score + results.get(n + 1).score; n += 2;
      const v = verdict(s, n, high); if (v) return { s, n, v };
    }
    return { s, n, v: null };
  };
  console.log(`Neural AI (${o.model}, ${o.playouts} looks, ${o.depth} steps) against ${opp}: at most ${o.max} games, ${results.size} saved.`);
  let i = 0; let errors = 0; const t0 = Date.now(); let fresh = 0;
  if (!tally().v) {
    await runPool({
      script: fileURLToPath(import.meta.url), workerData: { model, rival, against: o.against, playouts: o.playouts, depth: o.depth }, workers: Math.min(o.workers, o.max),
      next: () => {
        while (results.has(i)) i++;
        if (i >= o.max) return null;
        const k = i++; const pair = k >> 1;
        if (rival) return duelGame(k);
        return { i: k, setup: pair % 2 ? '1v1-4' : '1v1-3', seed: 900001 + pair, seats: [k % 2] };
      },
      onResult: (r) => {
        if (r.error) { console.log(r.error); if (++errors > 5) throw new Error('too many failed games'); return undefined; }
        results.set(r.i, r); appendLine(file, r); fresh++;
        const all = [...results.values()]; const sc = all.reduce((x, q) => x + q.score, 0);
        console.log(`${all.length} games: neural ${sc.toFixed(1)}, ${opp} ${(all.length - sc).toFixed(1)} (${Math.round((100 * sc) / all.length)}%) · ${Math.round((Date.now() - t0) / 60000)} min`);
        return tally().v ? 'stop' : undefined;
      },
    });
  }
  const { s, n, v } = tally(); const p = n ? s / n : 0;
  const all = [...results.values()]; const avg = (k) => Math.round(all.reduce((x, q) => x + q.ms[k], 0) / Math.max(1, all.length));
  const half = n ? 1.96 * Math.sqrt(Math.max(0.01, p * (1 - p)) / n) : 1;
  console.log(`\nResult after ${n} games: the neural AI scored ${Math.round(100 * p)}% against ${opp} (likely range ${Math.round(100 * Math.max(0, p - half))}–${Math.round(100 * Math.min(1, p + half))}%).`);
  console.log(`Thinking time per decision: neural ${avg(0)} ms, ${opp} ${avg(1)} ms.`);
  if (rival) {
    const by = new Map();
    for (let k = 0; k < n; k++) { const q = results.get(k); const b = by.get(q.setup) || [0, 0]; b[0] += q.score; b[1]++; by.set(q.setup, b); }
    console.log(`By game size: ${[...by].map(([k, [a, b]]) => `${k} ${Math.round((100 * a) / b)}% of ${b}`).join(', ')}.`);
    // Too close to call after every game: take the new one if it is ahead by a little. A small
    // real gain is worth having, and several add up; a lucky equal does no harm.
    const better = v === 'pass' || (!v && p >= 0.53);
    console.log(better ? `BETTER than ${opp}.` : `NOT BETTER than ${opp}.`);
    process.exitCode = better ? 0 : 3;
    return;
  }
  console.log(v === 'pass' ? `PASS: clearly stronger than ${opp}, in line with winning 2 in 3.`
    : v === 'fail' ? `NOT YET: no sign it wins 2 in 3 against ${opp}.`
      : `UNDECIDED at ${n} games: ${p >= HIGH ? 'it reached 67%, but only just' : 'short of 67%, but too few games to rule it out'}.`);
  process.exitCode = v === 'pass' ? 0 : 3; // learn.mjs reads this
}
if (isMainThread) { if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message || e); process.exit(1); }); } else if (workerData) workerMain();
