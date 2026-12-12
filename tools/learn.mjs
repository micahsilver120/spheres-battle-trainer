// The whole neural network job in one command. First the network learns the basics from very
// many quick rule AI games, and is tested against Hard. If it doesn't pass, each round: play better training games, train on them, and test
// against Hard. Round 1 uses Medium's games; later rounds use the network's own, which are
// better. Ends when it passes the test.
//
//   node tools/learn.mjs
//
// Stop any time with Ctrl+C and run the same command again: it carries on where it was.
import { spawn } from 'node:child_process';
import { existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { argsOf, defaultWorkers } from './pool.mjs';

const o = argsOf({ 'quick-games': 60000, games: 1000, 'more-games': 600, rounds: 3, gate: 100, workers: defaultWorkers(), prefix: '' });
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

const test = async (model) => {
  console.log(`\n--- Test against Hard: ${model}`);
  const ok = (await run('gate.mjs', ['--model', model, '--max', o.gate, '--workers', o.workers], [0, 3])) === 0;
  if (ok) console.log(`\nFinished: ${model} passed. Tell Claude, and it can be added to the app as a new level.`);
  return ok;
};

const sets = [];
let passed = await test(basics); // if the quick games were enough, the long rounds aren't needed
for (let r = 1; r <= o.rounds && !passed; r++) {
  const name = `${o.prefix}r${r}`; const model = `models/${name}.json`; const prev = `models/${o.prefix}r${r - 1}.json`;
  const tag = r === 1 ? `${o.prefix}medium` : `${name}-games`;
  sets.push(tag);
  console.log(`\n===== Round ${r} of up to ${o.rounds} =====`);
  if (existsSync(at(model))) console.log(`Already trained: ${model}`);
  else {
    console.log('--- Step 1 of 2: training games');
    await run('selfplay.mjs', ['--games', r === 1 ? o.games : o['more-games'], '--tag', tag, '--workers', o.workers, ...(r === 1 ? ['--level', 'medium'] : ['--level', 'nn', '--model', at(prev)])]);
    console.log('\n--- Step 2 of 2: training');
    await train(model, ['--data', sets.join(','), '--init', basics, '--lr', 0.0002]);
  }
  passed = await test(model);
}
if (!passed) console.log('\nAll rounds done without a pass. Show Claude the results above to decide what to change.');
