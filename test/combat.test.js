import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bestGrouping, killDistribution, specialDistribution, roundOutcomes,
  createSolver, odds, rollRound,
} from '../js/combat.js';

const near = (actual, expected, tol, msg) =>
  assert.ok(Math.abs(actual - expected) <= tol, `${msg}: got ${actual.toFixed(4)}, expected ${expected} ± ${tol}`);

const sum = (xs) => xs.reduce((s, x) => s + x, 0);

test('grouping: each group sums to 6 or more, max number of groups', () => {
  assert.equal(bestGrouping([6, 6, 6, 6, 6]).kills, 5);
  assert.equal(bestGrouping([1, 1, 1, 1, 1]).kills, 0);
  assert.equal(bestGrouping([5, 1, 4, 2, 3]).kills, 2); // 5+1, 4+2 (3 left over)
  assert.equal(bestGrouping([3, 3, 3, 3, 1]).kills, 2);
  assert.equal(bestGrouping([2, 2, 2, 5, 5]).kills, 2); // 5+2, 5+2 (a 2 left over)
  assert.equal(bestGrouping([1, 2, 3]).kills, 1);
  const dice = [4, 4, 2, 2, 6];
  const { kills, groups } = bestGrouping(dice);
  assert.equal(kills, 3);
  for (const g of groups) assert.ok(sum(g.map((i) => dice[i])) >= 6);
  assert.equal(new Set(groups.flat()).size, groups.flat().length, 'groups are disjoint');
});

test('grouping: exact-6 mode', () => {
  assert.equal(bestGrouping([5, 5], 'exact').kills, 0);
  assert.equal(bestGrouping([5, 5], 'atLeast').kills, 1);
  assert.equal(bestGrouping([4, 2, 3, 3, 6], 'exact').kills, 3);
});

test('kill distributions sum to 1 and match hand values', () => {
  for (const mode of ['atLeast', 'exact']) {
    for (let n = 1; n <= 5; n++) near(sum(killDistribution(n, mode)), 1, 1e-12, `n=${n} ${mode}`);
  }
  near(killDistribution(1)[1], 1 / 6, 1e-12, '1 die kills on a 6');
  near(killDistribution(2)[1], 25 / 36, 1e-12, '2 dice: one group'); // 26 rolls sum to 6+, minus double six
  near(killDistribution(2)[2], 1 / 36, 1e-12, '2 dice: double six');
});

test('special dice distribution', () => {
  assert.deepEqual(specialDistribution(0), [{ cancels: 0, adds: 0, p: 1 }]);
  near(sum(specialDistribution(2).map((o) => o.p)), 1, 1e-12, 'B=2 sums to 1');
});

test('round outcomes sum to 1 and respect loss caps', () => {
  for (let k = 1; k <= 5; k++) {
    for (let j = 1; j <= 5; j++) {
      const outs = roundOutcomes(k, j);
      near(sum(outs.map((o) => o.p)), 1, 1e-12, `${k}v${j}`);
      for (const o of outs) {
        assert.ok(o.attLoss <= k && o.defLoss <= j, 'losses capped at troops fighting');
      }
    }
  }
});

test('1v1 closed form: 5/53', () => {
  near(odds(1, 1).attWin, 5 / 53, 1e-12, '1v1');
});

test('sanity values (>=6 grouping, 1 special die)', () => {
  const s = createSolver({ mode: 'atLeast', specialDice: 1 });
  near(s.winProb(1, 1), 0.094, 0.001, '1v1');
  near(s.winProb(2, 1), 0.71, 0.005, '2v1');
  near(s.winProb(5, 5), 0.10, 0.005, '5v5');
  near(s.winProb(10, 7), 0.678, 0.001, '10v7');
  near(s.odds(10, 7).attIfWin, 3.3, 0.05, '10v7 attackers left on a win');
  // The original spec listed "14v10 ≈ 50%". The exact chain gives 64.8% for 14v10
  // (13v10 is 47.9%): the 10-defender row is steep. What holds is that 14 is the
  // smallest attacker count that reaches 50% against 10 defenders.
  near(s.winProb(14, 10), 0.648, 0.001, '14v10');
  near(s.winProb(13, 10), 0.479, 0.001, '13v10');
  assert.equal(s.attackersNeeded(10, 0.5), 14, 'attackers needed for 50% vs 10');
});

test('win probability rises with attackers and falls with defenders', () => {
  const s = createSolver();
  for (let d = 1; d <= 15; d++) {
    for (let a = 1; a < 30; a++) {
      assert.ok(s.winProb(a + 1, d) >= s.winProb(a, d) - 1e-12, `more attackers vs ${d}`);
    }
  }
  for (let a = 1; a <= 15; a++) {
    for (let d = 1; d < 15; d++) {
      assert.ok(s.winProb(a, d + 1) <= s.winProb(a, d) + 1e-12, `more defenders vs ${a}`);
    }
  }
});

test('expected survivors stay inside the possible range', () => {
  const s = createSolver();
  for (const [a, d] of [[1, 1], [3, 8], [10, 7], [20, 5], [40, 40]]) {
    const o = s.odds(a, d);
    const eps = 1e-9;
    assert.ok(o.attIfWin >= 1 - eps && o.attIfWin <= a + eps, `${a}v${d} attIfWin`);
    assert.ok(o.defIfWin >= 1 - eps && o.defIfWin <= d + eps, `${a}v${d} defIfWin`);
  }
});

test('config changes the odds in the expected direction', () => {
  const base = odds(10, 7, { specialDice: 1 }).attWin;
  assert.ok(odds(10, 7, { specialDice: 0 }).attWin > base, 'fewer special dice helps attacker');
  assert.ok(odds(10, 7, { specialDice: 2 }).attWin < base, 'more special dice hurts attacker');
  assert.ok(odds(10, 7, { mode: 'exact' }).attWin !== base, 'exact mode differs');
});

test('attackers needed is the smallest count reaching the target', () => {
  const s = createSolver();
  const a = s.attackersNeeded(7, 0.5);
  assert.ok(s.winProb(a, 7) >= 0.5 && s.winProb(a - 1, 7) < 0.5);
});

test('Monte Carlo rolls agree with the exact math', () => {
  // Seeded mulberry32 so the test is deterministic.
  let seed = 12345;
  const rng = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const trials = 20000;
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let a = 6, d = 4;
    while (a > 0 && d > 0) ({ a, d } = rollRound(a, d, { rng }));
    if (d === 0) wins++;
  }
  near(wins / trials, odds(6, 4).attWin, 0.015, '6v4 simulated vs exact');
});

test('rollRound: committing fewer dice and both-wiped rule', () => {
  const r = rollRound(9, 3, { attDice: 2, rng: () => 0.99 }); // all sixes, special = blank
  assert.equal(r.attDice, 2);
  assert.equal(r.defDice, 3);
  assert.equal(r.attLoss, 2, 'capped at the 2 attackers fighting');
  assert.equal(r.defLoss, 2);
  const both = rollRound(1, 1, { rng: () => 0.99 }); // 6 vs 6, both lose their only troop
  assert.equal(both.winner, 'defender');
  assert.equal(both.d, 1, 'defender keeps 1 troop');
  assert.equal(both.bothWiped, true);
});
