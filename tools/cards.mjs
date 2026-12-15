// How useful and how situational is every special card? The neural AI plays games against itself,
// and each round every player is tested with a few cards they might have held: was there a moment
// when playing it would have done real good, and how much? See card-value.mjs.
//
//   node tools/cards.mjs --model models/neural-v1.json --games 300
//   node tools/cards.mjs --report yes                               only show the results so far
//
// Stop any time (Ctrl+C); run it again to carry on. Saved in data/cards/<tag>.jsonl (not in git).
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { SETUPS, argsOf, readLines, appendLine, runPool, defaultWorkers } from './pool.mjs';
import { CARD_KINDS, CARD_TYPES } from '../js/engine/card-types.js';

const IDS = Object.keys(SETUPS);
const GAME_LOOKS = 120; // per decision in the games themselves
/** A card "helps" when its best use gains at least this much (0 = last place, 100 = first). */
export const HELPS = 2;

async function workerMain() {
  const { newGame, applyAction, activeFaction } = await import('../js/engine/index.js');
  const { mixedAction } = await import('../js/engine/search.js');
  const { Net, setValueNet } = await import('../js/engine/nn.js');
  const { cardTrial, rng } = await import('./card-value.mjs');
  setValueNet(Net.fromJSON(JSON.parse(readFileSync(workerData.model, 'utf8'))));
  const all = () => true;
  parentPort.on('message', (plan) => {
    const t0 = Date.now();
    try {
      const { players: P, factions: F } = SETUPS[plan.setup];
      const g = newGame({ players: Array.from({ length: F }, (_, f) => f % P), seed: plan.seed });
      const rand = rng(plan.seed ^ 0x5ca1ab1e); const tests = []; let trials = []; let round = 0; let bag = [];
      // Every kind comes up equally often, in a random order.
      const draw = () => { if (!bag.length) bag = CARD_KINDS.map((k) => [rand(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); return bag.pop(); };
      const close = () => { for (const t of trials) { const r = t.done(); const n = (x) => (x === null ? null : Math.round(x * 100) / 100); tests.push([t.kind, t.player, round, r.moments, n(r.gain), n(r.se)]); } trials = []; };
      for (let n = 0; n < 200000 && g.phase !== 'over'; n++) {
        if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
        if (g.round !== round) {
          close(); round = g.round;
          for (let p = 0; p < P; p++) for (let k = 0; k < workerData.each; k++) trials.push(cardTrial(p, draw(), Math.floor(rand() * 2 ** 31)));
        }
        const a = mixedAction(g, all, () => 'nn', false, { playouts: GAME_LOOKS });
        for (const t of trials) t.see(g, a);
        applyAction(g, a);
      }
      if (g.phase !== 'over') throw new Error('game did not finish');
      close();
      parentPort.postMessage({ i: plan.i, setup: plan.setup, rounds: round, secs: Math.round((Date.now() - t0) / 1000), tests });
    } catch (e) { parentPort.postMessage({ i: plan.i, error: String(e?.stack || e) }); }
  });
}

/** One row per card from saved games: shares and averages, 5-player games counting half. */
export function summarize(games) {
  const rows = new Map(CARD_KINDS.map((k) => [k, { kind: k, n: 0, w: 0, could: 0, helps: 0, when: 0, value: 0, sizes: {}, stages: {} }]));
  for (const g of games) for (const [kind, , round, , gain] of g.tests) {
    const r = rows.get(kind); const w = SETUPS[g.setup].weight; const good = gain !== null && gain >= HELPS;
    r.n++; r.w += w;
    if (gain !== null) { r.could += w; r.value += w * Math.max(0, gain); } // nobody has to play a card that does harm
    if (good) { r.helps += w; r.when += w * gain; }
    const stage = round <= g.rounds / 3 ? 'early' : round <= (2 * g.rounds) / 3 ? 'middle' : 'late';
    for (const [group, key] of [[r.sizes, g.setup], [r.stages, stage]]) { const x = (group[key] ||= [0, 0]); x[0] += good ? 1 : 0; x[1]++; }
  }
  const part = (o) => Object.fromEntries(Object.entries(o).map(([k, [a, b]]) => [k, a / b]));
  return [...rows.values()].filter((r) => r.n).map((r) => ({ kind: r.kind, tests: r.n, could: r.could / r.w, helps: r.helps / r.w,
    margin: 1.96 * Math.sqrt(Math.max(0.01, (r.helps / r.w) * (1 - r.helps / r.w)) / r.n), when: r.helps ? r.when / r.helps : 0, value: r.value / r.w, sizes: part(r.sizes), stages: part(r.stages) }))
    .sort((a, b) => b.helps - a.helps);
}

function report(games) {
  const pc = (x) => (x === undefined ? '-' : `${Math.round(100 * x)}%`).padStart(6);
  console.log(`\n${games.length} games, ${games.reduce((n, g) => n + g.tests.length, 0)} tests. Per round that a player holds the card:`);
  console.log('could = it can be played at all; helps = its best use gains 2 points or more (0 last, 100 first);');
  console.log('gain = average gain when it helps; worth = average gain over all rounds.\n');
  console.log(`${'card'.padEnd(20)} tests  could  helps    ±  gain worth | early middle  late | ${IDS.map((s) => s.padStart(6)).join('')}`);
  for (const r of summarize(games)) {
    console.log(`${CARD_TYPES[r.kind].name.padEnd(20)} ${String(r.tests).padStart(5)} ${pc(r.could)} ${pc(r.helps)} ${String(Math.round(100 * r.margin)).padStart(4)} ${r.when.toFixed(1).padStart(5)} ${r.value.toFixed(1).padStart(5)} |${pc(r.stages.early)}${pc(r.stages.middle)}${pc(r.stages.late)} | ${IDS.map((s) => pc(r.sizes[s])).join('')}`);
  }
}

async function main() {
  const o = argsOf({ model: 'models/neural-v1.json', games: 300, each: 2, tag: '', report: '', workers: defaultWorkers() });
  const tag = o.tag || `cards-${createHash('md5').update(readFileSync(o.model)).digest('hex').slice(0, 8)}`;
  const file = fileURLToPath(new URL(`../data/cards/${tag}.jsonl`, import.meta.url));
  const saved = readLines(file); const done = new Set(saved.map((g) => g.i)); let i = 0; let errors = 0; const t0 = Date.now();
  if (!o.report && done.size < o.games) {
    console.log(`Card tests "${tag}": ${done.size} of ${o.games} games saved, ${o.workers} at once.`);
    await runPool({
      script: fileURLToPath(import.meta.url), workerData: { model: o.model, each: o.each }, workers: Math.min(o.workers, o.games - done.size),
      next: () => { while (done.has(i)) i++; if (i >= o.games) return null; const k = i++; return { i: k, setup: IDS[k % IDS.length], seed: 910000001 + k }; },
      onResult: (r) => {
        if (r.error) { console.log(`game ${r.i} failed and is skipped: ${r.error}`); if (++errors > 10) throw new Error('too many failed games'); return; }
        appendLine(file, r); saved.push(r);
        console.log(`${saved.length} games (${r.setup}, ${r.tests.length} tests, ${r.secs} s) · ${Math.round((Date.now() - t0) / 60000)} min`);
      },
    });
  }
  if (saved.length) report(saved); else console.log('Nothing saved yet.');
}
// Also imported by the tests, which only want summarize().
if (!isMainThread) { if (workerData?.each) workerMain(); } else if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch((e) => { console.error(e.message || e); process.exit(1); });
