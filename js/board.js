// Board lookups (spaces by id, adjacency, spheres) for any board. No DOM.
import { BOARDS, DEFAULT_BOARD } from './boards/index.js';

const cache = new Map();

export function getBoard(id = DEFAULT_BOARD) {
  if (cache.has(id)) return cache.get(id);
  const data = BOARDS[id];
  if (!data) throw new Error(`unknown board ${id}`);
  const SPACES = new Map();
  for (const t of data.TERRITORIES) SPACES.set(t.id, { ...t, kind: 'land' });
  for (const s of data.SEAS) SPACES.set(s.id, { ...s, kind: 'sea' });
  const NEIGHBORS = new Map([...SPACES.keys()].map((k) => [k, new Map()]));
  for (const [a, b, type] of data.LINKS) {
    NEIGHBORS.get(a).set(b, type);
    NEIGHBORS.get(b).set(a, type);
  }
  const isSea = (s) => SPACES.get(s).kind === 'sea';
  const board = {
    id: data.ID,
    name: data.NAME,
    viewBox: data.BOARD_VIEWBOX,
    spheres: data.SPHERES,
    territories: data.TERRITORIES,
    seas: data.SEAS,
    links: data.LINKS,
    neutralPath: data.NEUTRAL_PATH,
    lakesPath: data.LAKES_PATH || '',
    SPACES,
    SPHERE_BY_ID: Object.fromEntries(data.SPHERES.map((s) => [s.id, s])),
    SPHERE_TERRITORIES: Object.fromEntries(
      data.SPHERES.map((s) => [s.id, data.TERRITORIES.filter((t) => t.sphere === s.id).map((t) => t.id)]),
    ),
    CAPITALS: data.TERRITORIES.filter((t) => t.capital).map((t) => t.id),
    isSea,
    neighbors: (s) => [...NEIGHBORS.get(s).keys()],
    adjacent: (a, b) => NEIGHBORS.get(a).has(b),
    linkType: (a, b) => NEIGHBORS.get(a).get(b) ?? null,
    combatSituation: (from, to) => combatSituation(isSea(from), isSea(to)),
  };
  cache.set(id, board);
  return board;
}

// Special dice the defender rolls, by combat situation.
export function combatSituation(fromSea, toSea) {
  if (!fromSea && !toSea) return { name: 'Fortified', specialDice: 1 };
  if (!fromSea && toSea) return { name: 'Blockade', specialDice: 1 };
  if (fromSea && toSea) return { name: 'Naval combat', specialDice: 0 };
  return { name: 'Storming the beach', specialDice: 2 };
}
