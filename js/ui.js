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
