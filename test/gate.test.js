import test from 'node:test';
import assert from 'node:assert/strict';
import { verdict, duelGame, duelScore } from '../tools/gate.mjs';

test('quick test against Hard: stops early when clear, rarely passes an equal player', () => {
  assert.equal(verdict(16, 18), 'pass');
  assert.equal(verdict(5, 16), 'fail');
  assert.equal(verdict(3, 4), null);
  let t = 1; const rand = () => { t = (Math.imul(t, 1664525) + 1013904223) >>> 0; return t / 4294967296; };
  const run = (p) => { let pass = 0; let games = 0; for (let k = 0; k < 4000; k++) { let s = 0; let n = 0; let v = null; while (n < 100 && !v) { s += rand() < p ? 1 : 0; n++; v = verdict(s, n); } games += n; if (v === 'pass') pass++; } return { pass: pass / 4000, games: games / 4000 }; };
  const equal = run(0.5); const strong = run(0.67);
  assert.ok(equal.pass < 0.07, `equal players pass ${equal.pass}`);
  assert.ok(strong.pass > 0.75, `a 67% player passes ${strong.pass}`);
  assert.ok(equal.games < 60 && strong.games < 60, `games needed ${equal.games}, ${strong.games}`);
});

test('network against network: every game size, and each pair of games swaps all the seats', () => {
  const count = {};
  for (let k = 0; k < 180; k += 2) {
    const a = duelGame(k); const b = duelGame(k + 1);
    assert.equal(a.setup, b.setup); assert.equal(a.seed, b.seed);
    const all = [...a.seats, ...b.seats].sort();
    assert.deepEqual(all, Array.from({ length: all.length }, (_, p) => p));
    assert.ok(a.seats.length && b.seats.length);
    count[a.setup] = (count[a.setup] || 0) + 1;
  }
  assert.deepEqual(count, { '1v1-3': 20, '3p': 20, '1v1-4': 20, '4p': 20, '5p': 10 });
  assert.equal(duelScore([1, 2], [0]), 1);
  assert.equal(duelScore([2, 1, 3], [0]), 0.5);
  assert.equal(duelScore([1, 1, 3, 4], [0, 3]), (0.5 + 1 + 0 + 0) / 4);
  // The same network on both sides always comes out even over a pair.
  assert.equal(duelScore([3, 1, 2, 4, 5], [0, 2, 4]) + duelScore([3, 1, 2, 4, 5], [1, 3]), 1);
});

test('game pool: with nothing left to play it ends at once and starts no more workers', async () => {
  const { runPool } = await import('../tools/pool.mjs');
  const { writeFileSync, rmSync } = await import('node:fs'); const { join } = await import('node:path'); const { tmpdir } = await import('node:os');
  const script = join(tmpdir(), `pool-test-${process.pid}.mjs`); let made = 0;
  writeFileSync(script, "import { parentPort } from 'node:worker_threads'; parentPort.on('message', () => {});");
  await runPool({ script, workers: 3, next: () => { made++; return null; }, onResult: () => undefined });
  rmSync(script);
  assert.equal(made, 1);
});
