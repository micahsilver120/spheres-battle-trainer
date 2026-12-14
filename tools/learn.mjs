// The whole neural network job in one command.
//
// Warm-up: a new network starts from the app's and learns from every game already saved.
// Then rounds of improving: the best network so far plays itself, a new network learns from all
// the games up to now, and the two play each other in every game size. Only a new network that
// comes out ahead becomes the best. It ends after --rounds rounds, or when --misses rounds in a
// row bring nothing better. The full tournament then gives the best one its rating.
//
//   node tools/learn.mjs
//
// Stop any time with Ctrl+C and run the same command again: it carries on where it was.
import { spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { argsOf, defaultWorkers } from './pool.mjs';

const o = argsOf({ 'quick-games': 20000, games: 3000, rounds: 6, misses: 3, duel: 400, looks: 320, start: 'models/neural-v1.json', workers: defaultWorkers(), prefix: 'b' });
const at = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const run = (script, args, allowed = [0]) => new Promise((resolve) => {
  const child = spawn(process.execPath, ['--max-old-space-size=12000', at(`tools/${script}`), ...args.map(String)], { stdio: 'inherit' });
  child.on('exit', (code) => {
    if (allowed.includes(code)) resolve(code);
    else { console.error(`\nStopped during ${script}. Run the same command again to carry on.`); process.exit(code ?? 1); }
  });
});
const games = (tag) => existsSync(at(`data/selfplay/${tag}.jsonl`));

// Quick rule AI games: weaker play, but very many of them and very varied. Each counts for a
// tenth of a game by the neural AI, which keeps the network sensible in positions that strong
// players rarely reach.
if (!games('rules')) await run('selfplay.mjs', ['--games', o['quick-games'], '--level', 'rules', '--tag', 'rules', '--workers', o.workers]);
const sets = [`rules:${o['quick-games']}:0.1`, ...['r1-games', 'r2-games'].filter(games)];

// Train to a temporary name, so a stop halfway is never mistaken for a finished network.
const train = async (model, from) => {
  if (existsSync(at(model))) { console.log(`Already trained: ${model}`); return; }
  console.log(`\n--- Training ${model}`);
  const part = model.replace('.json', '.part.json');
  await run('train.mjs', ['--data', sets.join(','), '--init', from, '--lr', 0.0001, '--patience', 3, '--out', part]);
  renameSync(at(part), at(model));
};

// Network against network, at fewer looks than in the app: twice as quick, and equal for both.
const beats = async (model, rival) => {
  console.log(`\n--- Is ${model} better than ${rival}?`);
  return (await run('gate.mjs', ['--model', model, '--against', rival, '--max', o.duel, '--playouts', o.looks, '--workers', o.workers], [0, 3])) === 0;
};

let best = o.start; let misses = 0; const history = [];
const tryOut = async (label, model) => {
  const better = await beats(model, best);
  history.push(`${label}: ${better ? 'better than' : 'not better than'} ${best}`);
  if (better) { best = model; misses = 0; } else misses++;
};

console.log('===== Warm-up: learn from the games already saved =====');
await train(`models/${o.prefix}0.json`, best);
await tryOut('Warm-up', `models/${o.prefix}0.json`);
misses = 0;

for (let r = 1; r <= o.rounds && misses < o.misses; r++) {
  const name = `${o.prefix}${r}`; const tag = `${name}-games`;
  console.log(`\n===== Round ${r} of up to ${o.rounds} (best so far: ${best}) =====`);
  if (!existsSync(at(`models/${name}.json`))) {
    console.log('--- Training games: the best network against itself');
    await run('selfplay.mjs', ['--games', o.games, '--tag', tag, '--workers', o.workers, '--level', 'nn', '--model', at(best)]);
  }
  sets.push(tag);
  await train(`models/${name}.json`, best);
  await tryOut(`Round ${r}`, `models/${name}.json`);
}
console.log(`\n${history.join('\n')}\n\nFINISHED. Best network: ${best}. Tell Claude, so it can go into the app and be rated.`);
