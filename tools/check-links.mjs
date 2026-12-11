// Finds sea, coast and strait connection lines that are drawn across a country they don't
// belong to, and works out a curve for each that goes round the land instead.
// Writes js/boards/link-bends.js. Run: node tools/check-links.mjs
import { writeFileSync } from 'node:fs';
import { getBoard } from '../js/board.js';
import { BOARD_LIST } from '../js/boards/index.js';

// Same circle logic as board-svg.js: A is drawn as a half circle on each edge.
function geometry(B) {
  const vbx = B.viewBox;
  const circlesOf = (sp) => (sp.alt
    ? [{ x: vbx.x, y: sp.y, r: Math.max(sp.r, sp.alt.r) * 1.25 }, { x: vbx.x + vbx.w, y: sp.alt.y, r: Math.max(sp.r, sp.alt.r) * 1.25 }]
    : [sp]);
  const pos = (id, toward) => circlesOf(B.SPACES.get(id)).reduce((best, c) => (((c.x - toward.x) ** 2 + (c.y - toward.y) ** 2) < ((best.x - toward.x) ** 2 + (best.y - toward.y) ** 2) ? c : best));
  return { pos };
}

function polygons(d) {
  return d.split('Z').filter((s) => s.trim()).map((s) => s.replace(/^M/, '').split('L').map((p) => p.split(',').map(Number)));
}
function inside([x, y], poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]; const [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

// Links allowed to cross extra land (none now: Suez runs through the strait by Egypt).
const CANAL = {};

// Hand-placed routes win over computed ones, and are checked the same way.
// Original board: the lane round Japan to the A circle; Suez through the Red Sea; the
// Mediterranean to Egypt's coast; the Philippine Sea to Korea between Korea and the islands.
const MANUAL = {
  original: {
    'npac|phil': { x: 1062, y: 238 },
    // The Suez canal: through the gap between Libya and the Levant, past Egypt's north-east
    // corner, down the Red Sea. Drawn in its own style so it reads as a canal.
    'emed|arab': { canal: true, via: [{ x: 622, y: 250 }, { x: 632, y: 266 }, { x: 645, y: 285 }, { x: 656, y: 318 }, { x: 700, y: 328 }] },
    'phil|kor': { via: [{ x: 976, y: 224 }, { x: 968, y: 206 }] },
  },
  updated: { 'npac|phil': { x: 1990, y: 560 } },
};

function check(B) {
  const { pos } = geometry(B);
  const land = B.territories.map((t) => ({ id: t.id, polys: polygons(t.d) }));
  const landAt = (pt, skip) => land.find((t) => !skip.includes(t.id) && t.polys.some((p) => inside(pt, p)));
  const step = B.viewBox.w / 950; // about one unit on the original board
  // Length of the curve p → c → q that runs over other countries.
  const overLand = (p, c, q, skip) => {
    const L = Math.hypot(q.x - p.x, q.y - p.y) + Math.hypot(c.x - p.x, c.y - p.y);
    const n = Math.max(20, Math.ceil(L / step));
    let hit = 0; const who = new Set();
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = (1 - t) ** 2 * p.x + 2 * (1 - t) * t * c.x + t ** 2 * q.x;
      const y = (1 - t) ** 2 * p.y + 2 * (1 - t) * t * c.y + t ** 2 * q.y;
      // The parts inside a sea circle aren't drawn.
      if (p.r && Math.hypot(x - p.x, y - p.y) < p.r) continue;
      if (q.r && Math.hypot(x - q.x, y - q.y) < q.r) continue;
      const l = landAt([x, y], skip);
      if (l) { hit += L / n; who.add(l.id); }
    }
    return { hit, who: [...who] };
  };
  const clear = (p, q, skip) => overLand(p, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, q, skip).hit < 1.5 * step;
  // Last resort: a path through open water on a grid, pulled tight into a few straight legs.
  const waterRoute = (A, Q, skip) => {
    const cs = 1.5 * step; const vb = B.viewBox;
    const W = Math.ceil(vb.w / cs); const H = Math.ceil(vb.h / cs);
    const cell = (pt) => [Math.floor((pt.x - vb.x) / cs), Math.floor((pt.y - vb.y) / cs)];
    const ctr = (i, j) => ({ x: vb.x + (i + 0.5) * cs, y: vb.y + (j + 0.5) * cs });
    const free = (i, j) => i >= 0 && j >= 0 && i < W && j < H && !landAt([ctr(i, j).x, ctr(i, j).y], skip);
    const [si, sj] = cell(A); const [ti, tj] = cell(Q);
    const prev = new Map(); const key = (i, j) => j * W + i;
    const queue = [[si, sj]]; prev.set(key(si, sj), null);
    while (queue.length) {
      const [i, j] = queue.shift();
      if (i === ti && j === tj) break;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di; const nj = j + dj;
        if (prev.has(key(ni, nj)) || !(free(ni, nj) || (ni === ti && nj === tj))) continue;
        prev.set(key(ni, nj), [i, j]); queue.push([ni, nj]);
      }
    }
    if (!prev.has(key(ti, tj))) return null;
    const path = []; let c = [ti, tj];
    while (c) { path.unshift(ctr(c[0], c[1])); c = prev.get(key(c[0], c[1])); }
    path[0] = A; path[path.length - 1] = Q;
    const via = []; let at = 0;
    while (at < path.length - 1) {
      let nxt = path.length - 1;
      while (nxt > at + 1 && !clear(path[at], path[nxt], skip)) nxt--;
      if (nxt < path.length - 1) via.push({ x: Math.round(path[nxt].x), y: Math.round(path[nxt].y) });
      at = nxt;
    }
    return via;
  };
  const bends = {};
  const report = [];
  for (const [a, b, type] of B.links) {
    if (type === 'land' || type === 'wrap') continue;
    const A = pos(a, B.SPACES.get(b)); const Q = pos(b, A);
    const skip = [a, b, ...(CANAL[`${a}|${b}`] || CANAL[`${b}|${a}`] || [])];
    const mid = { x: (A.x + Q.x) / 2, y: (A.y + Q.y) / 2 };
    const man = MANUAL[B.id]?.[`${a}|${b}`] || MANUAL[B.id]?.[`${b}|${a}`];
    if (man) {
      const routeHit = (via) => { const pts = [A, ...via, Q]; return pts.slice(1).reduce((h, q, i) => h + overLand(pts[i], { x: (pts[i].x + q.x) / 2, y: (pts[i].y + q.y) / 2 }, q, skip).hit, 0); };
      let hit;
      if (man.via) {
        // Nudge the hand-placed points a little until the route is clear.
        let via = man.via.map((v) => ({ ...v })); hit = routeHit(via);
        for (let round = 0; round < 6 && hit >= 1.5 * step; round++) {
          for (let i = 0; i < via.length; i++) {
            for (let dx = -6; dx <= 6; dx += 1) for (let dy = -6; dy <= 6; dy += 1) {
              const trial = via.map((v, j) => (j === i ? { x: v.x + dx * step, y: v.y + dy * step } : v));
              const h = routeHit(trial);
              if (h < hit) { hit = h; via = trial; }
            }
          }
        }
        man.via = via.map((v) => ({ x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10 }));
      } else hit = overLand(A, man, Q, skip).hit;
      report.push(`${B.id} ${a}–${b} (${type}) hand-placed: ${hit < 1.5 * step ? 'clear' : `still crosses land (${hit.toFixed(1)})`}`);
      bends[`${a}|${b}`] = man;
      continue;
    }
    const base = overLand(A, mid, Q, skip);
    if (base.hit < 1.5 * step) continue;
    // Try control points further and further to each side of the line.
    const dx = Q.x - A.x; const dy = Q.y - A.y; const L = Math.hypot(dx, dy);
    const nx = -dy / L; const ny = dx / L;
    let best = null;
    for (let k = 0.05; k <= 1.2 && !best; k += 0.05) {
      for (const s of [1, -1]) {
        const c = { x: mid.x + nx * L * k * s, y: mid.y + ny * L * k * s };
        const r = overLand(A, c, Q, skip);
        if (r.hit < 1.5 * step) { best = { x: Math.round(c.x), y: Math.round(c.y) }; break; }
      }
    }
    // A coast line can end at the nearest clear point of the coast instead of the label.
    if (!best && type === 'coast') {
      const landId = B.SPACES.get(a).kind === 'land' ? a : b;
      const sea = landId === a ? Q : A;
      const verts = land.find((t) => t.id === landId).polys.flat().map(([x, y]) => ({ x, y }))
        .sort((u, v) => Math.hypot(u.x - sea.x, u.y - sea.y) - Math.hypot(v.x - sea.x, v.y - sea.y));
      for (const v of verts.slice(0, 200)) {
        const m = { x: (sea.x + v.x) / 2, y: (sea.y + v.y) / 2 };
        if (overLand(sea, m, v, skip).hit < 1.5 * step) { best = { end: landId, x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10 }; break; }
      }
    }
    if (!best) {
      const via = waterRoute(A, Q, skip);
      if (via) best = { via };
    }
    report.push(`${B.id} ${a}–${b} (${type}) crosses ${base.who.join(', ')}: ${best ? (best.end ? `ends at the coast ${best.x},${best.y}` : best.via ? `routed by water via ${best.via.map((v) => `${v.x},${v.y}`).join(' ')}` : `curved via ${best.x},${best.y}`) : 'NO CLEAR CURVE'}`);
    if (best) bends[`${a}|${b}`] = best;
  }
  return { bends, report };
}

const out = {};
for (const { id } of BOARD_LIST) {
  const { bends, report } = check(getBoard(id));
  // Suez is drawn as a canal on every board.
  const suez = Object.keys(bends).find((k) => k === 'emed|arab' || k === 'arab|emed') || 'emed|arab';
  bends[suez] = { ...(bends[suez] || {}), canal: true };
  out[id] = bends;
  console.log(report.join('\n') || `${id}: no line crosses land`);
}
writeFileSync(new URL('../js/boards/link-bends.js', import.meta.url),
  `// Generated by tools/check-links.mjs: control points that curve connection lines round land.\nexport const LINK_BENDS = ${JSON.stringify(out, null, 2)};\n`);
