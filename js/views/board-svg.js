// Draws a board as one SVG string. Shared by the Map sandbox and the Game tab.
import { FACTIONS } from '../factions.js';
import { SYMBOL_DEFS, territoryLabel, unitBadge } from './map-symbols.js';

/**
 * @param {object} B        board from getBoard()
 * @param {object} o
 * @param {(id:string)=>number} o.units
 * @param {(id:string)=>number|undefined} o.owner     faction index
 * @param {(id:string)=>string[]} [o.classes]         extra classes per space (sel, from, target, reach, ...)
 * @param {(a:string,b:string)=>boolean} [o.hotLink]  highlight this connection
 * @param {{from:string,to:string}|null} [o.arrow]
 * @param {number} [o.zoom]
 * @param {boolean} [o.ownerTint]  outline land in its owner's colour
 */
export function boardSvg(B, { units, owner, classes = () => [], hotLink = () => false, arrow = null, zoom = 1, ownerTint = false }) {
  // Label sizes are tuned for the original board's 950-unit-wide drawing.
  const k = B.viewBox.w / 950;

  // The North Pacific appears on both edges: use whichever circle is nearer.
  function pos(id, toward) {
    const sp = B.SPACES.get(id);
    if (!sp.alt) return sp;
    const d1 = (sp.x - toward.x) ** 2 + (sp.y - toward.y) ** 2;
    const d2 = (sp.alt.x - toward.x) ** 2 + (sp.alt.y - toward.y) ** 2;
    return d2 < d1 ? sp.alt : sp;
  }
  function edgeTrim(p, q, r) {
    const dx = q.x - p.x; const dy = q.y - p.y; const L = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / L) * r, y: p.y + (dy / L) * r };
  }

  let links = '';
  for (const [a, b, type] of B.links) {
    if (type === 'land' || type === 'wrap') continue;
    const A = pos(a, B.SPACES.get(b)); const Q = pos(b, A);
    const p = edgeTrim(A, Q, A.r || 0);
    const q = edgeTrim(Q, A, Q.r || 0);
    links += `<line class="lk lk-${type}${hotLink(a, b) ? ' hot' : ''}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`;
  }

  // Edge connectors. A is one sea zone drawn at both edges; B and C are sea lanes that leave
  // one edge and come back in at the other, joining two different zones.
  const vbx = B.viewBox;
  let wrapLines = '';
  let wrapTabs = '';
  const partner = {};
  for (const [a, b, type] of B.links) if (type === 'wrap') { partner[a] = b; partner[b] = a; }
  for (const s of B.seas) {
    if (!s.wrap) continue;
    const same = Boolean(s.alt);
    for (const c of [s, ...(s.alt ? [s.alt] : [])]) {
      const left = c.x < vbx.x + vbx.w / 2;
      const ex = left ? vbx.x : vbx.x + vbx.w;
      const sx = c.x + (left ? -c.r : c.r);
      const hot = same ? false : hotLink(s.id, partner[s.id]);
      wrapLines += `<line class="lk lk-wrap${same ? ' same' : ''}${hot ? ' hot' : ''}" x1="${sx.toFixed(1)}" y1="${c.y}" x2="${ex}" y2="${c.y}"/>`;
      const R = 15 * k;
      const dir = left ? -1 : 1;
      const tip = same ? '' : `<path d="M${(dir * R * 0.15).toFixed(1)},${(-R * 0.55).toFixed(1)} l${(dir * R * 0.5).toFixed(1)},${(R * 0.55).toFixed(1)} l${(-dir * R * 0.5).toFixed(1)},${(R * 0.55).toFixed(1)}" class="wt-arrow"/>`;
      wrapTabs += `<g class="wrap-tab${same ? ' same' : ''}" transform="translate(${ex},${c.y})">
        <path d="M0,${-R} A${R},${R} 0 0 ${left ? 1 : 0} 0,${R} Z"/>
        <text x="${(-dir * R * 0.45).toFixed(1)}" y="${(R * 0.36).toFixed(1)}" style="font-size:${(R * 1.0).toFixed(1)}px">${s.wrap}</text>${tip}
      </g>`;
    }
  }

  const lands = B.territories.map((t) => {
    const cls = ['land', ...classes(t.id)];
    return `<path class="${cls.join(' ')}" data-id="${t.id}" d="${t.d}" fill="${B.SPHERE_BY_ID[t.sphere].color}"/>`;
  }).join('');

  // Owner outlines drawn on top of the land so neighbours don't cover them.
  let tints = '';
  if (ownerTint) {
    for (const t of B.territories) {
      const f = owner(t.id);
      if (f === undefined || f === null) continue;
      tints += `<path class="owner-tint" d="${t.d}" style="stroke:${FACTIONS[f].color}"/>`;
    }
  }

  const seas = B.seas.map((s) => {
    const cls = ['seazone', ...classes(s.id)];
    const circles = [s, ...(s.alt ? [s.alt] : [])];
    return `<g class="${cls.join(' ')}" data-id="${s.id}">
      ${circles.map((c) => `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" class="sea-ring"/>
      ${s.wrap ? `<text class="wrap" x="${c.x}" y="${c.y - c.r - 3 * k}" style="font-size:${(9 * k).toFixed(1)}px">${s.wrap}</text>` : ''}`).join('')}
    </g>`;
  }).join('');

  let labels = '';
  for (const t of B.territories) {
    const n = units(t.id);
    const badge = n ? unitBadge(n, FACTIONS[owner(t.id)]) : '';
    labels += `<g class="tlabel" transform="translate(${t.x},${t.y}) scale(${k})">${territoryLabel(t, badge)}</g>`;
  }
  for (const s of B.seas) {
    const n = units(s.id);
    if (!n) continue;
    for (const c of [s, ...(s.alt ? [s.alt] : [])]) {
      labels += `<g transform="translate(${c.x},${c.y}) scale(${k})">${unitBadge(n, FACTIONS[owner(s.id)])}</g>`;
    }
  }

  let arrowSvg = '';
  if (arrow && arrow.from && arrow.to) {
    const a = B.SPACES.get(arrow.from);
    const b = pos(arrow.to, a);
    arrowSvg = `<line class="arrow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" marker-end="url(#arrowhead)"/>`;
  }

  const vb = B.viewBox;
  return `<svg class="board" style="width:max(100%, ${Math.round(900 * zoom)}px)" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" role="group" aria-label="Board map">
    <defs>${SYMBOL_DEFS}<marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
      <path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>
    <rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" class="ocean"/>
    <g class="links">${links}${wrapLines}</g>
    <path class="neutral" d="${B.neutralPath}"/>
    <g class="lands">${lands}</g>
    <g class="tints">${tints}</g>
    ${seas}
    ${arrowSvg}
    <g class="labels">${labels}</g>
    <g class="wrap-tabs">${wrapTabs}</g>
  </svg>`;
}
