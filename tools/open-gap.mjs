// Pulls one territory's coast back from a neighbour it isn't connected to, so the board
// shows open water between them. Edits the board file in place.
// Run: node tools/open-gap.mjs <board> <territory to move> <other territory> <gap>
import { readFileSync, writeFileSync } from 'node:fs';
const [board, move, other, gapArg] = process.argv.slice(2);
const gap = Number(gapArg || 6);
const file = new URL(`../js/boards/${board}.js`, import.meta.url);
let src = readFileSync(file, 'utf8');
const dOf = (id) => src.match(new RegExp(`"id": "${id}"[^\\n]*?"d": "([^"]+)"`))[1];
const polys = (d) => d.split('Z').filter((s) => s.trim()).map((s) => s.replace(/^M/, '').split('L').map((p) => p.split(',').map(Number)));
const nearest = (p, Q) => {
  let best = { d: Infinity };
  for (const q of Q) for (let i = 0; i < q.length; i++) {
    const a = q[i]; const b = q[(i + 1) % q.length];
    const dx = b[0] - a[0]; const dy = b[1] - a[1];
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
    const x = a[0] + t * dx; const y = a[1] + t * dy; const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < best.d) best = { d, x, y };
  }
  return best;
};
const P = polys(dOf(move)); const Q = polys(dOf(other));
const all = Q.flat(); const cx = all.reduce((s, p) => s + p[0], 0) / all.length; const cy = all.reduce((s, p) => s + p[1], 0) / all.length;
let moved = 0;
const out = P.map((poly) => poly.map(([x, y]) => {
  const n = nearest([x, y], Q);
  if (n.d >= gap) return [x, y];
  let ux = x - n.x; let uy = y - n.y; let L = Math.hypot(ux, uy);
  if (L < 0.5) { ux = x - cx; uy = y - cy; L = Math.hypot(ux, uy); }
  moved++;
  return [n.x + (ux / L) * gap, n.y + (uy / L) * gap];
}));
const d = out.map((poly) => `M${poly.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}Z`).join('');
src = src.replace(dOf(move), d);
writeFileSync(file, src);
console.log(`${board}: moved ${moved} points of ${move} to ${gap} from ${other}`);
