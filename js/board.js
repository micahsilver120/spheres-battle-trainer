// Board lookups built from board-data.js: spaces by id and adjacency. No DOM.
import { SPHERES, TERRITORIES, SEAS, LINKS } from './board-data.js';

export const SPACES = new Map();
for (const t of TERRITORIES) SPACES.set(t.id, { ...t, kind: 'land' });
for (const s of SEAS) SPACES.set(s.id, { ...s, kind: 'sea' });

export const SPHERE_BY_ID = Object.fromEntries(SPHERES.map((s) => [s.id, s]));
export const SPHERE_TERRITORIES = Object.fromEntries(
  SPHERES.map((s) => [s.id, TERRITORIES.filter((t) => t.sphere === s.id).map((t) => t.id)]),
);

const NEIGHBORS = new Map([...SPACES.keys()].map((id) => [id, new Map()]));
for (const [a, b, type] of LINKS) {
  NEIGHBORS.get(a).set(b, type);
  NEIGHBORS.get(b).set(a, type);
}

export const isSea = (id) => SPACES.get(id).kind === 'sea';
export const neighbors = (id) => [...NEIGHBORS.get(id).keys()];
export const adjacent = (a, b) => NEIGHBORS.get(a).has(b);
export const linkType = (a, b) => NEIGHBORS.get(a).get(b) ?? null;

// Special dice the defender rolls, by combat situation.
export function combatSituation(fromId, toId) {
  const from = isSea(fromId) ? 'sea' : 'land';
  const to = isSea(toId) ? 'sea' : 'land';
  if (from === 'land' && to === 'land') return { name: 'Fortified', specialDice: 1 };
  if (from === 'land' && to === 'sea') return { name: 'Blockade', specialDice: 1 };
  if (from === 'sea' && to === 'sea') return { name: 'Naval combat', specialDice: 0 };
  return { name: 'Storming the beach', specialDice: 2 };
}
