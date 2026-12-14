// Runs the search AI off the page's main thread, so the board stays responsive while it thinks.
// Message in: { id, state, aiPlayers, level }. Message out: { id, action }.
import { searchAction, LEVELS, NEURAL_NET, levelOnBoard } from './search.js';
import { Net, setValueNet } from './nn.js';

// The neural level's network, fetched once, the first time that level plays.
let net = null;
function loadNet() {
  net ??= fetch(new URL(`../../${NEURAL_NET}`, import.meta.url))
    .then((r) => { if (!r.ok) throw new Error(`network file: ${r.status}`); return r.json(); })
    .then((o) => setValueNet(Net.fromJSON(o)));
  net.catch(() => { net = null; }); // offline just now: try again next time
  return net;
}

self.onmessage = async (e) => {
  const { id, state, aiPlayers, level } = e.data;
  const ai = new Set(aiPlayers);
  try {
    let use = levelOnBoard(level, state.board);
    if (use === 'nn') {
      try { await loadNet(); } catch (err) { console.warn('Neural AI not available, Hard plays instead:', err); use = 'high'; }
    }
    const L = LEVELS[use]?.playouts ? LEVELS[use] : LEVELS.medium;
    const action = searchAction(state, (p) => ai.has(p), { playouts: L.playouts, depth: L.depth }, (Math.random() * 4294967296) >>> 0);
    self.postMessage({ id, action });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
