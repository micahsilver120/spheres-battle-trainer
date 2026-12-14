// Trains the value network on saved self-play games.
//
//   node tools/train.mjs --data b1-games --init models/b0.json --out models/b1.json
//   node tools/train.mjs --data rules:20000:0.5,b1-games --init ...     several sets together, as
//                                              name:most games to use:how much each game counts
//   node tools/train.mjs --data rules --out models/x.json               start from nothing
//
// What it learns from a position is a blend of the final result and the neural AI's own estimates
// later in that game (--blend: 1 is the final result only). It also learns what each option the AI
// weighed up was worth (--options: how much those count). Games without estimates teach results only.
//
// Whole games (not positions) are held back, and checked against real final results only, so the
// score it prints is honest. The weights from the best check are the ones saved.
// --init starts from an earlier network; with a larger --hidden it grows without changing its answers.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { features, featureCount, Net, Adam, VALUE_MAX } from '../js/engine/nn.js';
import { SETUPS, argsOf, eachLine } from './pool.mjs';
import { targets } from './targets.mjs';

const o = argsOf({ data: 'medium', out: 'models/r1.json', init: '', epochs: 60, patience: 6, hidden: '128,32', lr: 0.001, batch: 128, decay: 0.0005, dropout: 0, seed: 1, blend: 0.8, options: 0.5 });
const file = (tag) => fileURLToPath(new URL(`../data/selfplay/${tag}.jsonl`, import.meta.url));

let t = (o.seed * 7919) >>> 0;
const rand = () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Each position gives one sample per player. A game's samples share its weight, so a long game
// or one with more players doesn't count for more. Games are read one at a time and only the
// inputs that aren't zero are kept, so even very many games fit in memory.
const WIDTH = featureCount('original');
const BLOCK = 1 << 22; let vals = null; let idxs = null; let used = BLOCK;
const keep = (x) => {
  if (used + WIDTH > BLOCK) { vals = new Float32Array(BLOCK); idxs = new Uint16Array(BLOCK); used = 0; }
  const from = used;
  for (let i = 0; i < x.length; i++) if (x[i] !== 0) { vals[used] = x[i]; idxs[used++] = i; }
  return { idx: idxs.subarray(from, used), val: vals.subarray(from, used) };
};
const sets = String(o.data).split(',').map((d) => { const [tag, max, times] = d.split(':'); return { tag, max: Number(max || Infinity), times: Number(times || 1) }; });
// Checked on the strongest play there is: quick rule AI games only count when there is nothing else.
const strong = sets.some((d) => d.tag !== 'rules' && !d.tag.endsWith('-rules'));
const check = []; const train = [];
let nGames = 0; let nCheck = 0;
for (const { tag, max, times } of sets) {
  let k = 0; const rules = tag === 'rules' || tag.endsWith('-rules');
  for (const g of eachLine(file(tag))) {
    if (k >= max) break;
    k++; nGames++;
    // Held back by a scrambled game number: a fair mix of setups, and the same games every round,
    // so a network that starts from an earlier one is never checked on games it has learned.
    const held = (Math.imul(g.i + 1, 2654435761) >>> 16) % 10 === 0;
    if (held) { nCheck++; if (strong && rules) continue; }
    const w = times * SETUPS[g.setup].weight / Math.max(1, g.pos.length * g.out.length);
    const goal = held ? null : targets(g, o.blend);
    for (const pos of g.pos) {
      for (let p = 0; p < g.out.length; p++) (held ? check : train).push({ x: keep(features(pos, p)), y: (held ? g.out[p] : goal(pos.k, p)) / VALUE_MAX, w, phase: (pos.r - 1) / pos.R });
    }
    if (held || !o.options || !g.opts?.length) continue;
    const ow = o.options * times * SETUPS[g.setup].weight / g.opts.length;
    for (const { p, o: list } of g.opts) {
      const looks = list.reduce((s, q) => s + q[2], 0); // more looks, more exact, counts for more
      for (const [pos, value, n] of list) train.push({ x: keep(features(pos, p)), y: value / VALUE_MAX, w: ow * n / looks, phase: 0 });
    }
  }
  console.log(`${tag}: ${k} games`);
}
if (!check.length || !train.length) { console.error('Not enough games to train on: make some with tools/selfplay.mjs first.'); process.exit(1); }
for (const set of [check, train]) { const mean = set.reduce((s, d) => s + d.w, 0) / set.length; for (const d of set) d.w /= mean; }
let sizes = [WIDTH, ...String(o.hidden).split(',').map(Number), 1];

const sumW = (d) => d.reduce((s, q) => s + q.w, 0);
const meanY = train.reduce((s, q) => s + q.w * q.y, 0) / sumW(train);
const error = (net, d) => d.reduce((s, q) => s + q.w * (net.forward(q.x) - q.y) ** 2, 0) / sumW(d);
// What a network that knows nothing would score: always the average.
const baseline = check.reduce((s, q) => s + q.w * (meanY - q.y) ** 2, 0) / sumW(check);

let net;
if (o.init) {
  const old = Net.fromJSON(JSON.parse(readFileSync(fileURLToPath(new URL(`../${o.init}`, import.meta.url)), 'utf8')));
  sizes = sizes.map((s, l) => Math.max(s, old.sizes[l]));
  net = old.grow(sizes, o.seed);
} else net = new Net(sizes, o.seed);
console.log(`${nGames - nCheck} games to learn from (${train.length} samples), ${nCheck} held back. Network ${sizes.join(' → ')}.`);
const adam = new Adam(net, o.lr);
// The network that is checked and saved is a running average of the one that learns: steadier,
// and less thrown about by the luck in the last few games it saw.
const avg = Net.fromJSON(net.toJSON()); let steps = 0;
const follow = () => {
  const r = Math.min(0.999, steps / (steps + 10)); steps++;
  for (const k of ['W', 'B']) avg[k].forEach((a, l) => { const b = net[k][l]; for (let i = 0; i < a.length; i++) a[i] = r * a[i] + (1 - r) * b[i]; });
};
let best = { err: Infinity, json: null, epoch: 0 };
if (o.init) {
  best = { err: error(net, check), json: net.toJSON(), epoch: 0 };
  console.log(`Starting from ${o.init}: check error ${best.err.toFixed(4)} before any training here.`);
}
const order = train.map((_, i) => i);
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
      const x = o.dropout ? { idx: q.x.idx, val: q.x.val.map((v) => (rand() < o.dropout ? 0 : v / (1 - o.dropout))) } : q.x;
      loss += net.backward(x, q.y, q.w, adam.G);
    }
    adam.step(1 / (end - i), o.decay);
    follow();
  }
  const err = error(avg, check);
  const better = err < best.err;
  if (better) best = { err, json: avg.toJSON(), epoch };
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
