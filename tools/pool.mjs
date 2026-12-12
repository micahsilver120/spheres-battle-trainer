// Plays many games at once, one per CPU core (all but one by default).
import { Worker } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const SETUPS = {
  '1v1-3': { players: 2, factions: 6, weight: 1 },
  '1v1-4': { players: 2, factions: 8, weight: 1 },
  '3p': { players: 3, factions: 6, weight: 1 },
  '4p': { players: 4, factions: 8, weight: 1 },
  '5p': { players: 5, factions: 5, weight: 0.5 }, // rare for this group: counts half
};

export function argsOf(defaults) {
  const a = process.argv.slice(2); const out = { ...defaults };
  for (let i = 0; i < a.length; i++) {
    if (!a[i].startsWith('--')) throw new Error(`unexpected "${a[i]}"`);
    const k = a[i].slice(2);
    if (!(k in defaults)) throw new Error(`unknown option --${k} (options: ${Object.keys(defaults).map((x) => `--${x}`).join(' ')})`);
    const v = a[i + 1];
    if (v === undefined || v.startsWith('--')) { out[k] = true; continue; }
    out[k] = typeof defaults[k] === 'number' ? Number(v) : v; i++;
    if (typeof defaults[k] === 'number' && !Number.isFinite(out[k])) throw new Error(`--${k} needs a number`);
  }
  return out;
}

/** Saved lines of a .jsonl file; a line cut off by a sudden stop is skipped. */
export function readLines(file) {
  if (!existsSync(file)) return [];
  const out = [];
  for (const l of readFileSync(file, 'utf8').split('\n')) { if (l) { try { out.push(JSON.parse(l)); } catch { /* cut off */ } } }
  return out;
}
export function appendLine(file, obj) {
  mkdirSync(dirname(file), { recursive: true });
  // If the last run was cut off mid-line, start on a fresh line.
  appendFileSync(file, `${JSON.stringify(obj)}\n`);
}

export const defaultWorkers = () => Math.max(1, availableParallelism() - 1);

/**
 * Give plans from next() to workers until it returns null or onResult returns 'stop'.
 * The worker script answers each plan with one message (or { error }).
 */
export function runPool({ script, workerData, workers, next, onResult }) {
  return new Promise((resolve, reject) => {
    let busy = 0; let stopped = false; const all = [];
    const finish = () => { stopped = true; for (const w of all) w.terminate(); resolve(); };
    const feed = (w) => {
      const plan = stopped ? null : next();
      if (!plan) { if (busy === 0 && !stopped) finish(); return; }
      busy++; w.postMessage(plan);
    };
    for (let i = 0; i < workers; i++) {
      const w = new Worker(script, { workerData });
      all.push(w);
      w.on('message', (r) => {
        if (stopped) return;
        busy--;
        let verdict;
        try { verdict = onResult(r); } catch (e) { stopped = true; for (const x of all) x.terminate(); reject(e); return; }
        if (verdict === 'stop') finish(); else feed(w);
      });
      w.on('error', (e) => { if (!stopped) { stopped = true; for (const x of all) x.terminate(); reject(e); } });
      feed(w);
    }
  });
}
