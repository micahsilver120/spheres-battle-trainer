// Small DOM and formatting helpers shared by the views.

export const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// 0.6775 -> "67.8%". Very small or very large values keep a decimal instead of showing 0% / 100%.
export function pct(p, digits = 1) {
  if (p >= 1) return '100%';
  if (p <= 0) return '0%';
  const v = p * 100;
  const floor = 10 ** -digits; // smallest value this many digits can show
  if (v < floor / 2) return `<${floor}%`;
  if (v > 100 - floor / 2) return `>${100 - floor}%`;
  return `${v.toFixed(digits)}%`;
}

export const pctInt = (p) => {
  const v = Math.round(p * 100);
  if (v === 0 && p > 0) return '<1';
  if (v === 100) return '>99'; // a live battle is never certain
  return String(v);
};

export const num1 = (x) => x.toFixed(1);

// Red (0%) -> yellow (50%) -> green (100%).
export function heatColor(p) {
  const hue = Math.round(p * 120);
  const light = 42 + Math.round(8 * (1 - Math.abs(p - 0.5) * 2)); // yellow a bit brighter
  return `hsl(${hue} 72% ${light}%)`;
}

export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// Defender special dice, for trying out scenarios (Battle and Heat map tabs). In a game the
// number comes from the situation: 1 when a territory is attacked from land (Fortified) or a
// sea zone from land (Blockade), 2 when storming a beach from the sea, 0 in naval combat.
export const SPECIAL_DICE_CHOICES = [
  [0, '0', 'Naval combat'],
  [1, '1', 'Fortified or blockade'],
  [2, '2', 'Storming the beach'],
];
export function specialDiceControl(current, note = '') {
  const label = SPECIAL_DICE_CHOICES.find(([n]) => n === current)?.[2] || '';
  return `<div class="sd-control"><span class="setting-label">Defender special dice</span>
    <div class="seg" role="radiogroup" aria-label="Defender special dice">${SPECIAL_DICE_CHOICES.map(([n, t, why]) =>
      `<button role="radio" aria-checked="${n === current}" data-act="special-dice" data-value="${n}" title="${why}">${t}</button>`).join('')}</div>
    <span class="fine">${label}${note ? ` · ${note}` : ''}</span></div>`;
}
