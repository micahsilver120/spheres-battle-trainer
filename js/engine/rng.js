// Seeded RNG whose whole state is one uint32 kept inside the game state, so a game
// can be cloned, saved and replayed exactly (needed for AI search and self-play).

export function nextRandom(state) {
  let t = (state.rng = (state.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const rollD6 = (state) => 1 + Math.floor(nextRandom(state) * 6);

export function shuffle(state, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(nextRandom(state) * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// An rng() function for combat.js that draws from the game state.
export const stateRng = (state) => () => nextRandom(state);
