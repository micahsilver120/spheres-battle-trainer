import test from 'node:test';
import assert from 'node:assert/strict';
import { verdict } from '../tools/gate.mjs';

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
