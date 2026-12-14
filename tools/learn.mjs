// The whole neural network job in one command.
//
// The basics: the network learns from very many quick rule AI games.
// Then rounds of improving: the best network so far plays itself, a new network learns from
// those games, and the two play each other. Only a new network that wins becomes the best.
// It ends after --rounds rounds, or when two rounds in a row bring nothing better. Last, the
// best network plays Hard, to see how far it has come.
//
//   node tools/learn.mjs
//
// Stop any time with Ctrl+C and run the same command again: it carries on where it was.
import { spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { argsOf, defaultWorkers } from './pool.mjs';

const o = argsOf({ 'quick-games': 60000, games: 1000, rounds: 6, duel: 200, gate: 100, start: 'models/neural-v1.json', workers: defaultWorkers(), prefix: '' });
const at = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const run = (script, args, allowed = [0]) => new Promise((resolve) => {
  const child = spawn(process.execPath, [at(`tools/${script}`), ...args.map(String)], { stdio: 'inherit' });
  child.on('exit', (code) => {
    if (allowed.includes(code)) resolve(code);
    else { console.error(`\nStopped during ${script}. Run the same command again to carry on.`); process.exit(code ?? 1); }
  });
});

// Train to a temporary name, so a stop halfway is never mistaken for a finished network.
const train = async (model, args) => {
  const part = model.replace('.json', '.part.json');
  await run('train.mjs', [...args, '--out', part]);
  renameSync(at(part), at(model));
};

const basics = `models/${o.prefix}r0.json`;
console.log('===== The basics =====');
if (existsSync(at(basics))) console.log(`Already trained: ${basics}`);
else {
  await run('selfplay.mjs', ['--games', o['quick-games'], '--level', 'rules', '--tag', `${o.prefix}rules`, '--workers', o.workers]);
  await train(basics, ['--data', `${o.prefix}rules`]);
}

// Network against network, at fewer looks than in the app: twice as quick, and equal for both.
const beats = async (model, rival) => {
  console.log(`\n--- Is ${model} better than ${rival}?`);
  return (await run('gate.mjs', ['--model', model, '--against', rival, '--max', o.duel, '--playouts', 320, '--workers', o.workers], [0, 3])) === 0;
};

// The best so far: the network the app uses, unless the new basics already beat it.
let best = o.start;
if (await beats(basics, best)) best = basics;
const history = [`Basics: ${best === basics ? 'better than' : 'not better than'} ${o.start}`];

const sets = [];
let misses = 0;
for (let r = 1; r <= o.rounds && misses < 2; r++) {
  const name = `${o.prefix}r${r}`; const model = `models/${name}.json`; const tag = `${name}-games`;
  sets.push(tag);
  console.log(`\n===== Round ${r} of up to ${o.rounds} (best so far: ${best}) =====`);
  if (existsSync(at(model))) console.log(`Already trained: ${model}`);
  else {
    console.log('--- Training games: the best network against itself');
    await run('selfplay.mjs', ['--games', o.games, '--tag', tag, '--workers', o.workers, '--level', 'nn', '--model', at(best)]);
    console.log('\n--- Training');
    await train(model, ['--data', sets.join(','), '--init', best, '--lr', 0.0003]);
  }
  const better = await beats(model, best);
  history.push(`Round ${r}: ${better ? 'better than' : 'not better than'} ${best}`);
  if (better) { best = model; misses = 0; } else misses++;
}

console.log('\n===== Final test: the best network against Hard =====');
await run('gate.mjs', ['--model', best, '--max', o.gate, '--workers', o.workers], [0, 3]);
console.log(`\n${history.join('\n')}\n\nFINISHED. Best network: ${best}. Tell Claude, so it can go into the app and be rated.`);
