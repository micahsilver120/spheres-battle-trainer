// Draws a board as one SVG string. Shared by the Map sandbox and the Game tab.
import { FACTIONS } from '../factions.js';
import { SYMBOL_DEFS, territoryLabel, unitBadge } from './map-symbols.js';
import { LINK_BENDS } from '../boards/link-bends.js';

// Board territories are drawn 20% less saturated and player tokens 10% more, so the
// tokens stand out against the map.
const LAND_SATURATION = 0.8;
const TOKEN_SATURATION = 1.1;

/** Scale a #rrggbb colour's HSL saturation by `k` (capped at 100%). */
export function saturate(hex, k) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex || '');
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => v / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return hex;
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  const sat = Math.min(1, (d / (1 - Math.abs(2 * l - 1))) * k);
  const c = (1 - Math.abs(2 * l - 1)) * sat;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const [r1, g1, b1] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  const to = (v) => Math.round((v + l - c / 2) * 255).toString(16).padStart(2, '0');
  return `#${to(r1)}${to(g1)}${to(b1)}`;
}
const landCache = new Map();
const landColor = (hex) => { if (!landCache.has(hex)) landCache.set(hex, saturate(hex, LAND_SATURATION)); return landCache.get(hex); };
const tokenPalette = (palette) => palette.map((p) => p && { ...p, color: saturate(p.color, TOKEN_SATURATION), outline: p.outline && saturate(p.outline, TOKEN_SATURATION) });

// Control points that curve lines round land, by board (tools/check-links.mjs makes them).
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
 * @param {Array}   [o.palette]    faction id → { color, text }, for custom colours (default FACTIONS)
 * @param {boolean} [o.fit]        fill the width and fit the window height (zoom > 1 makes it wider)
 */
export function boardSvg(B, { units, owner, classes = () => [], hotLink = () => false, arrow = null, zoom = 1, ownerTint = false, palette: basePalette = FACTIONS, fit = false }) {
  const palette = tokenPalette(basePalette);
  // Label sizes are tuned for the original board's 950-unit-wide drawing.
  const k = B.viewBox.w / 950;

  const vbx = B.viewBox;
  // Sea zone A (the North Pacific) is one space shown as a half circle on each edge of the
  // board. Every other sea zone is one circle.
  function circlesOf(sp) {
    if (!sp.alt) return [sp];
    const r = Math.max(sp.r, sp.alt.r) * 1.25;
    return [
      { x: vbx.x, y: sp.y, r, edge: 'left' },
      { x: vbx.x + vbx.w, y: sp.alt.y, r, edge: 'right' },
    ];
  }
  // Use whichever of a space's circles is nearer the other end of a link.
  function pos(id, toward) {
    const cs = circlesOf(B.SPACES.get(id));
    if (cs.length === 1) return cs[0];
    return cs.reduce((best, c) => (((c.x - toward.x) ** 2 + (c.y - toward.y) ** 2) < ((best.x - toward.x) ** 2 + (best.y - toward.y) ** 2) ? c : best));
  }
  function edgeTrim(p, q, r) {
    const dx = q.x - p.x; const dy = q.y - p.y; const L = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / L) * r, y: p.y + (dy / L) * r };
  }

  // Some lanes would run under land; they bend round it through a control point.
  const bends = LINK_BENDS[B.id] || {};
  let links = '';
  for (const [a, b, type] of B.links) {
    if (type === 'land' || type === 'wrap') continue;
    const A = pos(a, B.SPACES.get(b)); const Q = pos(b, A);
    const bend = bends[`${a}|${b}`] || bends[`${b}|${a}`];
    const cls = `lk lk-${type}${hotLink(a, b) ? ' hot' : ''}`;
    if (bend?.via) {
      // Routed through open water in straight legs (the Suez link, for one).
      const pts = [A, ...bend.via, Q];
      const p = edgeTrim(A, pts[1], A.r || 0);
      const q = edgeTrim(Q, pts[pts.length - 2], Q.r || 0);
      links += `<polyline class="${cls}" points="${[p, ...bend.via, q].map((v) => `${v.x.toFixed(1)},${v.y.toFixed(1)}`).join(' ')}" stroke-linejoin="round"/>`;
      continue;
    }
    if (bend?.end) {
      // A coast line that ends at the shore instead of the territory's label.
      const shore = { x: bend.x, y: bend.y };
      const sea = bend.end === a ? Q : A;
      const p = edgeTrim(sea, shore, sea.r || 0);
      links += `<line class="${cls}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${shore.x}" y2="${shore.y}"/>`;
      continue;
    }
    if (bend && bend.x !== undefined) {
      const p = edgeTrim(A, bend, A.r || 0);
      const q = edgeTrim(Q, bend, Q.r || 0);
      links += `<path class="${cls}" d="M${p.x.toFixed(1)},${p.y.toFixed(1)} Q${bend.x},${bend.y} ${q.x.toFixed(1)},${q.y.toFixed(1)}"/>`;
      continue;
    }
    const p = edgeTrim(A, Q, A.r || 0);
    const q = edgeTrim(Q, A, Q.r || 0);
    links += `<line class="${cls}" x1="${p.x.toFixed(1)}" y1="${p.y.toFixed(1)}" x2="${q.x.toFixed(1)}" y2="${q.y.toFixed(1)}"/>`;
  }

  // Edge connectors. A is one sea zone drawn at both edges; B and C are sea lanes that leave
  // one edge and come back in at the other, joining two different zones.
  let wrapLines = '';
  let wrapTabs = '';
  const partner = {};
  for (const [a, b, type] of B.links) if (type === 'wrap') { partner[a] = b; partner[b] = a; }
  for (const s of B.seas) {
    if (!s.wrap || s.alt) continue; // A is drawn as the edge half circles themselves
    const same = false;
    for (const c of [s]) {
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
    return `<path class="${cls.join(' ')}" data-id="${t.id}" d="${t.d}" fill="${landColor(B.SPHERE_BY_ID[t.sphere].color)}"/>`;
  }).join('');

  // Owner outlines drawn on top of the land so neighbours don't cover them.
  let tints = '';
  if (ownerTint) {
    for (const t of B.territories) {
      const f = owner(t.id);
      if (f === undefined || f === null) continue;
      // A thin black edge on each side keeps the outline visible on land of the same colour.
      tints += `<path class="owner-edge" d="${t.d}"/><path class="owner-tint" d="${t.d}" style="stroke:${palette[f].outline || palette[f].color}"/>`;
    }
  }

  const seas = B.seas.map((s) => {
    const cls = ['seazone', ...classes(s.id)];
    return `<g class="${cls.join(' ')}" data-id="${s.id}">
      ${circlesOf(s).map((c) => {
        if (c.edge) {
          const inX = c.x + (c.edge === 'left' ? c.r * 0.55 : -c.r * 0.55);
          return `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" class="sea-ring sea-edge"/>
            <text class="wrap wrap-a" x="${inX}" y="${c.y - c.r * 0.45}" style="font-size:${(14 * k).toFixed(1)}px">${s.wrap}</text>`;
        }
        return `<circle cx="${c.x}" cy="${c.y}" r="${c.r}" class="sea-ring"/>
          ${s.wrap ? `<text class="wrap" x="${c.x}" y="${c.y - c.r - 3 * k}" style="font-size:${(9 * k).toFixed(1)}px">${s.wrap}</text>` : ''}`;
      }).join('')}
    </g>`;
  }).join('');

  let labels = '';
  for (const t of B.territories) {
    const n = units(t.id);
    const badge = n ? unitBadge(n, palette[owner(t.id)]) : '';
    labels += `<g class="tlabel" transform="translate(${t.x},${t.y}) scale(${k})">${territoryLabel(t, badge)}</g>`;
  }
  for (const s of B.seas) {
    const n = units(s.id);
    if (!n) continue;
    for (const c of circlesOf(s)) {
      const bx = c.edge ? c.x + (c.edge === 'left' ? c.r * 0.5 : -c.r * 0.5) : c.x;
      labels += `<g transform="translate(${bx},${c.y}) scale(${k})">${unitBadge(n, palette[owner(s.id)])}</g>`;
    }
  }

  let arrowSvg = '';
  if (arrow && arrow.from && arrow.to) {
    const a = pos(arrow.from, B.SPACES.get(arrow.to));
    const b = pos(arrow.to, a);
    arrowSvg = `<line class="arrow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" marker-end="url(#arrowhead)"/>`;
  }

  const vb = B.viewBox;
  return `<svg class="board${fit ? ' board-fit' : ''}" style="${fit ? (zoom > 1 ? `width:${zoom * 100}%;max-height:none` : 'width:100%') : `width:max(100%, ${Math.round(900 * zoom)}px)`}" viewBox="${vb.x} ${vb.y} ${vb.w} ${vb.h}" role="group" aria-label="Board map">
    <defs>${SYMBOL_DEFS}<marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
      <path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>
    <rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" class="ocean"/>
    <g class="links">${links}${wrapLines}</g>
    <path class="neutral" d="${B.neutralPath}"/>
    <g class="lands">${lands}</g>
    <g class="tints">${tints}</g>
    ${B.lakesPath ? `<path class="lake" d="${B.lakesPath}"/>` : ''}
    ${seas}
    ${arrowSvg}
    <g class="labels">${labels}</g>
    <g class="wrap-tabs">${wrapTabs}</g>
  </svg>`;
}
