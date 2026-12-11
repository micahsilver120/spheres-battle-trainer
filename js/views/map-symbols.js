// Map symbols, drawn as SVG so they stay sharp at any zoom.
// Each symbol is 20 x 20 units, centred on 0,0.

export const SYMBOL_DEFS = `
  <symbol id="sym-oil" viewBox="-10 -10 20 20">
    <circle r="9.3" fill="#111" stroke="#f5b400" stroke-width="1.6"/>
    <path d="M0,-6.2 C2.6,-2.6 4.9,0.2 4.9,2.6 A4.9,4.9 0 0 1 -4.9,2.6 C-4.9,0.2 -2.6,-2.6 0,-6.2Z" fill="#f5b400"/>
  </symbol>
  <symbol id="sym-poi" viewBox="-10 -10 20 20">
    <circle r="9.3" fill="#0a5f8f" stroke="#fff" stroke-width="1.4"/>
    <path d="M0,-7.4 L1.9,-1.9 L7.4,0 L1.9,1.9 L0,7.4 L-1.9,1.9 L-7.4,0 L-1.9,-1.9Z" fill="#fff"/>
    <circle r="1.3" fill="#0a5f8f"/>
  </symbol>
  <symbol id="sym-star" viewBox="-10 -10 20 20">
    <path d="M0,-9 L2.6,-3 L9,-2.8 L4,1.4 L5.6,8 L0,4.4 L-5.6,8 L-4,1.4 L-9,-2.8 L-2.6,-3Z" fill="#fff"/>
  </symbol>`;

// Small inline icon for text (legend, info panel).
export const icon = (name, size = 16) =>
  `<svg class="inline-sym" width="${size}" height="${size}" viewBox="-10 -10 20 20" aria-hidden="true"><use href="#sym-${name}" x="-10" y="-10" width="20" height="20"/></svg>`;

const NUM = 21; // production number size, in original-board units
const SYM = 12; // oil / compass symbol size
const CAP = 7.2; // capital label text size

/**
 * Label for one territory at the origin: big production number, symbols under it,
 * a black capital label, and the unit badge to the upper right when units are present.
 */
export function territoryLabel(t, unitBadge) {
  const syms = [t.oil && 'oil', t.poi && 'poi'].filter(Boolean);
  let y = NUM * 0.36;
  let out = `<text class="val" y="${y.toFixed(1)}" style="font-size:${NUM}px">${t.value}</text>`;
  y += 3;
  if (syms.length) {
    const w = syms.length * SYM + (syms.length - 1) * 2;
    syms.forEach((s, i) => {
      out += `<use href="#sym-${s}" x="${(-w / 2 + i * (SYM + 2)).toFixed(1)}" y="${y.toFixed(1)}" width="${SYM}" height="${SYM}"/>`;
    });
    y += SYM + 2;
  }
  if (t.capital) {
    const name = t.capital.toUpperCase();
    const star = CAP * 1.15;
    const textW = name.length * CAP * 0.72;
    const w = 2.5 + star + 2 + textW + 3;
    const x0 = -w / 2;
    out += `<g class="cap" transform="translate(0,${(y + CAP * 0.85).toFixed(1)})">
      <rect x="${x0.toFixed(1)}" y="${(-CAP * 0.85).toFixed(1)}" width="${w.toFixed(1)}" height="${(CAP * 1.7).toFixed(1)}" rx="2"/>
      <use href="#sym-star" x="${(x0 + 2.5).toFixed(1)}" y="${(-star / 2).toFixed(1)}" width="${star.toFixed(1)}" height="${star.toFixed(1)}"/>
      <text x="${(x0 + 2.5 + star + 2).toFixed(1)}" y="${(CAP * 0.36).toFixed(1)}" textLength="${textW.toFixed(1)}" lengthAdjust="spacingAndGlyphs" style="font-size:${CAP}px">${name}</text>
    </g>`;
  }
  if (unitBadge) out += `<g transform="translate(${(NUM * 0.62).toFixed(1)},${(-NUM * 0.42).toFixed(1)})">${unitBadge}</g>`;
  // Centre the whole block (number, symbols, capital) on the anchor point.
  const bottom = t.capital ? y + CAP * 1.7 : y - (syms.length ? 2 : 3);
  const shift = -(bottom - NUM * 0.36) / 2;
  return `<g transform="translate(0,${shift.toFixed(1)})">${out}</g>`;
}

export function unitBadge(n, faction) {
  const f = faction || { color: '#ddd', text: '#111' };
  return `<g class="badge"><circle r="9.5" fill="${f.color}" stroke="#000" stroke-width="1.2"/>
    <text y="3.8" fill="${f.text}" style="font-size:11px">${n}</text></g>`;
}
