// Makes training games for the neural network: an AI level plays itself in every setup, and a
// sample of positions from each game is saved with how each player finished.
//
//   node tools/selfplay.mjs --games 1000                          Medium plays itself
//   node tools/selfplay.mjs --games 20000 --level rules           the rule AI: weaker, 100x faster
//   node tools/selfplay.mjs --games 1000 --level nn --model models/r1.json --tag r2
//
// --games is the total wanted in the file: stop any time (Ctrl+C), run it again to carry on.
// Saved in data/selfplay/<tag>.jsonl (not in git).
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SETUPS, argsOf, readLines, appendLine, runPool, defaultWorkers } from './pool.mjs';

const IDS = Object.keys(SETUPS);
// Share of decisions whose position is saved. Rule AI games are so quick (80 a second or so)
// that it pays to take few positions from each of very many games.
const sampleRate = (level) => (level === 'rules' ? 0.025 : 0.1);
const EXPLORE = 0.08; // share of decisions left to the plain rule AI, for more varied games

async function workerMain() {
  const { newGame, applyAction, activeFaction, aiAction } = await import('../js/engine/index.js');
  const { mixedAction, outcome, LEVELS } = await import('../js/engine/search.js');
  LEVELS.nn.playouts = 160; // fewer looks than in real play: many quick games teach more
  const { snapshot, Net, setValueNet } = await import('../js/engine/nn.js');
  if (workerData.model) setValueNet(Net.fromJSON(JSON.parse(readFileSync(workerData.model, 'utf8'))));
  const all = () => true;
  parentPort.on('message', (plan) => {
    const t0 = Date.now();
    try {
      const { players: P, factions: F } = SETUPS[plan.setup];
      const g = newGame({ players: Array.from({ length: F }, (_, f) => f % P), seed: plan.seed });
      let x = (plan.seed * 2654435761) >>> 0;
      const rand = () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const pos = [];
      for (let n = 0; n < 200000 && g.phase !== 'over'; n++) {
        if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
        const settled = !g.stack.length && g.phase !== 'battle';
        if (settled && rand() < sampleRate(workerData.level)) pos.push(snapshot(g));
        applyAction(g, rand() < EXPLORE ? aiAction(g, all) : mixedAction(g, all, () => workerData.level));
      }
      if (g.phase !== 'over') throw new Error('game did not finish');
      parentPort.postMessage({ i: plan.i, setup: plan.setup, level: workerData.level, secs: Math.round((Date.now() - t0) / 100) / 10,
        out: Array.from({ length: P }, (_, p) => Math.round(outcome(g, p) * 1000) / 1000), pos });
    } catch (e) { parentPort.postMessage({ i: plan.i, error: String(e?.stack || e) }); }
  });
}

async function main() {
  const o = argsOf({ games: 1000, level: 'medium', model: '', tag: '', workers: defaultWorkers() });
  if (o.level === 'nn' && !o.model) throw new Error('--level nn needs --model');
  const tag = o.tag || o.level;
  const file = fileURLToPath(new URL(`../data/selfplay/${tag}.jsonl`, import.meta.url));
  const saved = readLines(file);
  const done = new Set(saved.map((g) => g.i));
  let count = done.size; let errors = 0;
  console.log(`Training games "${tag}": ${count} saved, ${o.games} wanted, ${o.workers} at once. Ctrl+C to stop; run again to carry on.`);
  if (count >= o.games) return;
  const base = [...tag].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7) % 4e4 * 1e5;
  let i = 0; const t0 = Date.now(); const before = count; let told = Date.now();
  await runPool({
    script: fileURLToPath(import.meta.url), workerData: { level: o.level, model: o.model }, workers: Math.min(o.workers, o.games - count),
    next: () => { while (done.has(i)) i++; if (i >= o.games) return null; const k = i++; return { i: k, setup: IDS[k % IDS.length], seed: base + k + 1 }; },
    onResult: (r) => {
      if (r.error) { console.log(`game ${r.i} failed and is skipped: ${r.error.split('\n')[0]}`); if (++errors > 20) throw new Error('too many failed games'); return; }
      appendLine(file, r); count++;
      if (Date.now() - told > 60000 || count >= o.games) {
        told = Date.now();
        const per = (Date.now() - t0) / 1000 / (count - before);
        console.log(`${count} of ${o.games} games · about ${Math.round(3600 / per)} an hour · ${((o.games - count) * per / 3600).toFixed(1)} h left`);
      }
    },
  });
  console.log(`Done: ${count} games in ${file}`);
}
if (isMainThread) main().catch((e) => { console.error(e.message || e); process.exit(1); }); else workerMain();
