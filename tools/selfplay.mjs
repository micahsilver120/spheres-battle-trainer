// Makes training games for the neural network: an AI level plays itself in every setup, and a
// sample of positions from each game is saved with how each player finished. When the neural AI
// plays, its own estimates are saved too: what each side was worth as the game went on (vals), and
// what each option it weighed up would have led to (opts). Those are averages over many simulated
// games, so they say far more than one final result that also depends on the dice.
//
//   node tools/selfplay.mjs --games 1000                          Medium plays itself
//   ... --earlier models/b0.json,models/neural-v1.json            opponents of other strengths, see MIXED
//   node tools/selfplay.mjs --games 1000 --level nn --model models/r1.json --tag r2
//
// --games is the total wanted in the file: stop any time (Ctrl+C), run it again to carry on.
// Saved in data/selfplay/<tag>.jsonl (not in git).
import { isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SETUPS, argsOf, readLines, appendLine, runPool, defaultWorkers } from './pool.mjs';

const IDS = Object.keys(SETUPS);
const SAMPLE = 0.1; // share of decisions whose position is saved
// The neural AI thinks hard about one decision in four, and only those estimates are saved. The
// others are quick, so the games go faster without making what is learned less exact.
const FULL = { share: 0.25, playouts: 240 }; const QUICK = 60;
const OPTIONS_RATE = 0.3; // share of the hard decisions whose options are saved
// For more varied games, one decision in twelve takes any option that looks nearly as good as the best.
const EXPLORE = 0.08; const NEARLY = 0.15; // on the scale of 0 (last) to 2 (first)

// In some games not everyone is the best network: a seat may go to an earlier one, or to one that
// hardly thinks. So it learns to do well against all kinds of players, not only against itself.
// Their results count, but only the best network's own estimates are learned from.
const MIXED = 0.4; const FEW = [8, 25];

async function workerMain() {
  const { newGame, applyAction, activeFaction, cloneState } = await import('../js/engine/index.js');
  const { mixedAction, outcome } = await import('../js/engine/search.js');
  const { snapshot, Net, setValueNet } = await import('../js/engine/nn.js');
  const load = (f) => Net.fromJSON(JSON.parse(readFileSync(f, 'utf8')));
  const best = workerData.model ? load(workerData.model) : null; const earlier = (workerData.earlier || []).map(load);
  const { tracker } = await import('./track.mjs');
  const all = () => true;
  parentPort.on('message', (plan) => {
    const t0 = Date.now();
    try {
      const { players: P, factions: F } = SETUPS[plan.setup];
      const g = newGame({ players: Array.from({ length: F }, (_, f) => f % P), seed: plan.seed });
      let x = (plan.seed * 2654435761) >>> 0;
      const rand = () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), x | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      const neural = workerData.level === 'nn';
      // Who plays: null is the best network, [network number or -1, looks] someone weaker.
      const who = Array.from({ length: P }, () => null);
      if (neural && rand() < MIXED) {
        const strong = Math.floor(rand() * P); // at least one best network at every table
        for (let p = 0; p < P; p++) {
          if (p === strong) continue;
          const r = rand();
          if (r < 0.35 && earlier.length) who[p] = [Math.floor(rand() * earlier.length), QUICK];
          else if (r < 0.7) who[p] = [-1, FEW[Math.floor(rand() * FEW.length)]];
        }
      }
      const track = tracker(g);
      const apply = (a) => { track.before(a); applyAction(g, a); track.after(a); };
      const pos = []; const vals = []; const opts = [];
      const round = (q) => Math.round(q * 1000) / 1000;
      const calm = (s) => !s.stack.length && s.phase !== 'battle'; // the network only judges settled positions
      for (let n = 0; n < 200000 && g.phase !== 'over'; n++) {
        if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
        if (calm(g) && rand() < SAMPLE) pos.push({ ...snapshot(g), k: n });
        if (!neural) { apply(mixedAction(g, all, () => workerData.level)); continue; }
        const vary = rand() < EXPLORE; const full = !vary && rand() < FULL.share; const report = {};
        let a = mixedAction(g, all, () => 'nn', false, { before: (p) => {
          for (const k in report) delete report[k]; // only the last one to think is reported
          setValueNet(who[p] && who[p][0] >= 0 ? earlier[who[p][0]] : best);
          return who[p] ? { playouts: who[p][1] } : { playouts: full ? FULL.playouts : QUICK, report };
        } });
        if (vary && report.options) {
          const good = report.options.filter((q) => q.action && q.value >= report.value - NEARLY);
          if (good.length) a = good[Math.floor(rand() * good.length)].action;
        }
        if (full && report.options) {
          vals.push([n, report.player, round(report.value)]);
          if (rand() < OPTIONS_RATE) {
            const list = [];
            for (const q of report.options) {
              const s = cloneState({ ...g, log: [] }); if (q.action) applyAction(s, q.action);
              if (calm(s) && s.phase !== 'over') list.push([snapshot(s), round(q.value), q.looks]);
            }
            if (list.length > 1) opts.push({ p: report.player, o: list });
          }
        }
        apply(a);
      }
      if (g.phase !== 'over') throw new Error('game did not finish');
      parentPort.postMessage({ i: plan.i, setup: plan.setup, level: workerData.level, secs: Math.round((Date.now() - t0) / 100) / 10,
        out: Array.from({ length: P }, (_, p) => round(outcome(g, p))), track: track.done(), ...(who.some(Boolean) ? { who } : {}), pos, ...(neural ? { vals, opts } : {}) });
    } catch (e) { parentPort.postMessage({ i: plan.i, error: String(e?.stack || e) }); }
  });
}

async function main() {
  const o = argsOf({ games: 1000, level: 'medium', model: '', earlier: '', tag: '', workers: defaultWorkers() });
  if (!['low', 'medium', 'high', 'nn'].includes(o.level)) throw new Error('--level must be low, medium, high or nn (never the rule AI: its games are not used for training)');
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
    script: fileURLToPath(import.meta.url), workerData: { level: o.level, model: o.model, earlier: o.earlier ? o.earlier.split(',') : [] }, workers: Math.min(o.workers, o.games - count),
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
