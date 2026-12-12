// Trains the value network on saved self-play games.
//
//   node tools/train.mjs --data medium --out models/r1.json
//   node tools/train.mjs --data medium,r2 --out models/r2.json     (several sets together)
//   node tools/train.mjs --data medium --init models/r0.json --lr 0.0003 --out models/r1.json
//                                                  (start from an earlier network)
//
// Whole games (not positions) are held back for checking, so the score it prints is honest.
// The weights from the best check are the ones saved.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { features, featureCount, Net, Adam, VALUE_MAX } from '../js/engine/nn.js';
import { SETUPS, argsOf, eachLine } from './pool.mjs';

const o = argsOf({ data: 'medium', out: 'models/r1.json', init: '', epochs: 60, patience: 6, hidden: '64,32', lr: 0.001, batch: 64, decay: 0.0005, dropout: 0, seed: 1 });
const file = (tag) => fileURLToPath(new URL(`../data/selfplay/${tag}.jsonl`, import.meta.url));

let t = (o.seed * 7919) >>> 0;
const rand = () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Each position gives one sample per player. A game's samples share its weight, so a long game
// or one with more players doesn't count for more. Games are read one at a time and the inputs
// kept in big shared blocks, so even very many games fit in memory.
const WIDTH = featureCount('original');
const BLOCK = 8192; let block = null; let used = BLOCK;
const keep = (x) => {
  if (used === BLOCK) { block = new Float32Array(BLOCK * WIDTH); used = 0; }
  const at = block.subarray(used * WIDTH, ++used * WIDTH); at.set(x); return at;
};
const check = []; const train = [];
let nGames = 0; let nCheck = 0;
for (const tag of String(o.data).split(',')) {
  let k = 0;
  for (const g of eachLine(file(tag))) {
    // Held back by a scrambled game number: a fair mix of setups, and the same games every round,
    // so a network that starts from an earlier one is never checked on games it has learned.
    const out = (Math.imul(g.i + 1, 2654435761) >>> 16) % 10 === 0 ? check : train; nGames++; k++;
    if (out === check) nCheck++;
    const w = SETUPS[g.setup].weight / Math.max(1, g.pos.length * g.out.length);
    for (const pos of g.pos) {
      for (let p = 0; p < g.out.length; p++) out.push({ x: keep(features(pos, p)), y: g.out[p] / VALUE_MAX, w, phase: (pos.r - 1) / pos.R });
    }
  }
  console.log(`${tag}: ${k} games`);
}
if (!check.length || !train.length) { console.error('Not enough games to train on: make some with tools/selfplay.mjs first.'); process.exit(1); }
for (const set of [check, train]) { const mean = set.reduce((s, d) => s + d.w, 0) / set.length; for (const d of set) d.w /= mean; }
const sizes = [WIDTH, ...String(o.hidden).split(',').map(Number), 1];
console.log(`${nGames - nCheck} games to learn from (${train.length} samples), ${nCheck} to check on. Network ${sizes.join(' → ')}.`);

const sumW = (d) => d.reduce((s, q) => s + q.w, 0);
const meanY = train.reduce((s, q) => s + q.w * q.y, 0) / sumW(train);
const error = (net, d) => d.reduce((s, q) => s + q.w * (net.forward(q.x) - q.y) ** 2, 0) / sumW(d);
// What a network that knows nothing would score: always the average.
const baseline = check.reduce((s, q) => s + q.w * (meanY - q.y) ** 2, 0) / sumW(check);

const net = o.init ? Net.fromJSON(JSON.parse(readFileSync(fileURLToPath(new URL(`../${o.init}`, import.meta.url)), 'utf8'))) : new Net(sizes, o.seed);
const adam = new Adam(net, o.lr);
let best = { err: Infinity, json: null, epoch: 0 };
if (o.init) {
  best = { err: error(net, check), json: net.toJSON(), epoch: 0 };
  console.log(`Starting from ${o.init}: check error ${best.err.toFixed(4)} before any training here.`);
}
const order = train.map((_, i) => i);
const noisy = new Float32Array(sizes[0]);
const t0 = Date.now();
for (let epoch = 1; epoch <= o.epochs; epoch++) {
  shuffle(order);
  let loss = 0;
  for (let i = 0; i < order.length; i += o.batch) {
    adam.zero();
    const end = Math.min(order.length, i + o.batch);
    for (let k = i; k < end; k++) {
      const q = train[order[k]];
      // Blank out a few inputs at random so it can't memorise single games.
      for (let j = 0; j < noisy.length; j++) noisy[j] = o.dropout && rand() < o.dropout ? 0 : q.x[j] / (1 - o.dropout);
      loss += net.backward(noisy, q.y, q.w, adam.G);
    }
    adam.step(1 / (end - i), o.decay);
  }
  const err = error(net, check);
  const better = err < best.err;
  if (better) best = { err, json: net.toJSON(), epoch };
  console.log(`pass ${epoch}: learning error ${(loss / sumW(train)).toFixed(4)}, check error ${err.toFixed(4)}${better ? '  (best so far)' : ''}`);
  // Stuck: take smaller steps, which usually finds a little more.
  if (!better && (epoch - best.epoch) % 2 === 0) { adam.lr /= 3; console.log(`  smaller steps (${adam.lr.toPrecision(2)})`); }
  if (epoch - best.epoch >= o.patience) { console.log('No longer improving: stopping.'); break; }
}

const explained = 1 - best.err / baseline;
const good = Net.fromJSON(best.json);
console.log(`\nBest check error ${best.err.toFixed(4)}; always guessing the average gives ${baseline.toFixed(4)}.`);
console.log(`The network explains ${Math.round(100 * explained)}% of who finishes where, by stage of the game:`);
for (const [name, lo, hi] of [['early', 0, 1 / 3], ['middle', 1 / 3, 2 / 3], ['late', 2 / 3, 9]]) {
  const part = check.filter((q) => q.phase >= lo - 1e-9 && q.phase < hi - 1e-9);
  if (!part.length) continue;
  const b = part.reduce((s, q) => s + q.w * (meanY - q.y) ** 2, 0) / sumW(part);
  console.log(`  ${name}: ${Math.round(100 * (1 - error(good, part) / b))}%`);
}
const out = fileURLToPath(new URL(`../${o.out}`, import.meta.url));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify({ ...best.json, trainedOn: String(o.data), games: nGames, checkError: best.err, baseline }));
console.log(`Saved ${o.out} (${Math.round((Date.now() - t0) / 1000)} s).`);
if (explained < 0.05) console.log('Warning: it has learned very little. More games are needed.');
