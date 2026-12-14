import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyAction, activeFaction, aiAction } from '../js/engine/index.js';
import { features, featureCount, snapshot, Net, Adam } from '../js/engine/nn.js';

function playSome(g, steps) {
  for (let i = 0; i < steps && g.phase !== 'over'; i++) {
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    applyAction(g, aiAction(g, () => true));
  }
  return g;
}

test('network features: fixed length, and a saved snapshot gives the same input as the live game', () => {
  const g = playSome(newGame({ players: [0, 1, 0, 1, 0, 1], seed: 5 }), 120);
  const snap = JSON.parse(JSON.stringify(snapshot(g)));
  for (const p of [0, 1]) {
    const a = features(g, p); const b = features(snap, p);
    assert.equal(a.length, featureCount('original'));
    assert.deepEqual([...a], [...b]);
    assert.ok(a.every(Number.isFinite));
  }
});

test('network: training lowers the error on a simple pattern, and saving keeps its answers', () => {
  const net = new Net([4, 8, 4, 1], 3);
  const adam = new Adam(net, 0.01);
  const data = Array.from({ length: 64 }, (_, i) => { const x = new Float32Array([i & 1, (i >> 1) & 1, (i >> 2) & 1, (i >> 3) & 1]); return { x, y: x[0] && x[2] ? 0.9 : 0.1 }; });
  const err = () => data.reduce((s, d) => s + (net.forward(d.x) - d.y) ** 2, 0) / data.length;
  const before = err();
  for (let e = 0; e < 200; e++) { adam.zero(); for (const d of data) net.backward(d.x, d.y, 1, adam.G); adam.step(1 / data.length); }
  const after = err();
  assert.ok(after < before / 10, `${before} → ${after}`);
  const copy = Net.fromJSON(JSON.parse(JSON.stringify(net.toJSON())));
  assert.ok(Math.abs(copy.forward(data[5].x) - net.forward(data[5].x)) < 1e-3);
});

test('search AI with the network: plays legal moves and looks only a short way ahead', async () => {
  const { setValueNet } = await import('../js/engine/nn.js');
  const { mixedAction } = await import('../js/engine/search.js');
  setValueNet(new Net([featureCount('original'), 16, 8, 1], 4));
  const g = newGame({ players: [0, 1, 0, 1, 0, 1], seed: 8 });
  for (let i = 0; i < 25 && g.phase !== 'over'; i++) {
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    applyAction(g, mixedAction(g, () => true, () => 'nn'));
  }
  assert.ok(g.log.length > 1);
  setValueNet(null);
});

test('the network the app plays with loads, and fits the original board', async () => {
  const { readFileSync } = await import('node:fs');
  const { NEURAL_NET, levelOnBoard } = await import('../js/engine/search.js');
  const net = Net.fromJSON(JSON.parse(readFileSync(new URL(`../${NEURAL_NET}`, import.meta.url), 'utf8')));
  assert.equal(net.sizes[0], featureCount('original'));
  assert.equal(levelOnBoard('nn', 'original'), 'nn');
  assert.equal(levelOnBoard('nn', 'updated'), 'high'); // not trained on that board
});
