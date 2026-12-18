// Runs the search AI off the page's main thread, so the board stays responsive while it thinks.
// Message in: { id, state, aiPlayers, levels } (a level per player). Message out: { id, action };
// action is null when no AI wants to do anything and the game waits for a person.
import { mixedAction, LEVELS, NEURAL_NET, levelOnBoard, isNetLevel, withoutNet } from './search.js';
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
  const { id, state, aiPlayers, levels } = e.data;
  const ai = new Set(aiPlayers);
  try {
    let use = Array.from({ length: state.players }, (_, p) => levelOnBoard(levels?.[p], state.board));
    use = use.map((l) => (LEVELS[l]?.playouts ? l : 'medium'));
    if (use.some((l, p) => isNetLevel(l) && ai.has(p))) {
      try { await loadNet(); } catch (err) { console.warn('Network not available, the plain search plays instead:', err); use = use.map(withoutNet); }
    }
    const action = mixedAction(state, (p) => ai.has(p), (p) => use[p]);
    self.postMessage({ id, action });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
