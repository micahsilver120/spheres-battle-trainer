// Runs the search AI off the page's main thread, so the board stays responsive while it thinks.
// Message in: { id, state, aiPlayers, level }. Message out: { id, action }.
import { searchAction, LEVELS } from './search.js';

self.onmessage = (e) => {
  const { id, state, aiPlayers, level } = e.data;
  const ai = new Set(aiPlayers);
  let action = null;
  try {
    action = searchAction(state, (p) => ai.has(p), { playouts: (LEVELS[level] || LEVELS.medium).playouts || LEVELS.medium.playouts }, (Math.random() * 4294967296) >>> 0);
  } catch (err) {
    self.postMessage({ id, error: String(err) });
    return;
  }
  self.postMessage({ id, action });
};
