// Board map: place troops and owners on territories, pick an attacker and a target,
// see the exact odds, and send the fight to the battle simulator.
import { createSolver } from '../combat.js';
import { SPHERES, TERRITORIES, FACTIONS, BOARD_VIEWBOX as VB } from '../map-data.js';
import { state, save, on, emit } from '../store.js';
import { esc, pct, num1, clamp } from '../ui.js';

const sphereById = Object.fromEntries(SPHERES.map((s) => [s.id, s]));
const terrById = Object.fromEntries(TERRITORIES.map((t) => [t.id, t]));
const MAX_TROOPS = 99;

// Convex hull (monotone chain) for the soft sphere backgrounds.
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper = [];
  for (const q of p.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

const SPHERE_SHAPES = SPHERES.map((s) => {
  const pts = hull(TERRITORIES.filter((t) => t.sphere === s.id).map((t) => [t.x, t.y]));
  return { ...s, d: `M${pts.map((q) => q.join(',')).join('L')}Z` };
}).map((s) => `<path class="sphere" d="${s.d}" fill="${s.color}" stroke="${s.color}"/>`).join('');

export function createMapView(root) {
  if (!state.map) state.map = { troops: {}, owner: {} };
  const m = state.map;
  let selected = null;   // territory id
  let attackFrom = null; // territory id waiting for a target
  let target = null;     // territory id under attack

  const troops = (id) => m.troops[id] || 0;
  const setTroops = (id, n) => {
    const v = clamp(n, 0, MAX_TROOPS);
    if (v) m.troops[id] = v;
    else delete m.troops[id];
    save();
  };

  function nodes() {
    return TERRITORIES.map((t) => {
      const s = sphereById[t.sphere];
      const n = troops(t.id);
      const owner = m.owner[t.id];
      const cls = ['terr'];
      if (t.id === selected) cls.push('sel');
      if (t.id === attackFrom) cls.push('from');
      if (t.id === target) cls.push('target');
      const ring = owner !== undefined ? `<circle r="19" class="owner-ring" stroke="${FACTIONS[owner].color}"/>` : '';
      const cap = t.capital ? '<rect class="cap" x="-17" y="-17" width="34" height="34" rx="6"/>' : '';
      const icon = t.icon === 'oil' ? '<text class="ico" x="0" y="27">⛽</text>' : t.icon === 'mark' ? '<text class="ico" x="0" y="27">⊛</text>' : '';
      return `<g class="${cls.join(' ')}" data-id="${t.id}" transform="translate(${t.x},${t.y})" tabindex="0" role="button"
                aria-label="${esc(t.name)}, ${n} troops">
        <circle r="24" class="hit"/>
        ${cap}${ring}
        <circle r="14" class="body" fill="${s.color}"/>
        <text class="n${n ? '' : ' empty'}" y="5">${n || t.value}</text>
        ${icon}
      </g>`;
    }).join('');
  }

  function arrow() {
    if (!attackFrom || !target) return '';
    const a = terrById[attackFrom];
    const b = terrById[target];
    return `<line class="arrow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" marker-end="url(#arrowhead)"/>`;
  }

  function matchupPanel() {
    const from = terrById[attackFrom];
    const to = terrById[target];
    const att = troops(from.id) - 1; // one troop stays behind
    const def = troops(to.id);
    const head = `<div class="mp-title">${esc(from.name)} → ${esc(to.name)}</div>`;
    if (att < 1) return `<div class="panel">${head}<p>${esc(from.name)} needs at least 2 troops to attack (1 stays behind).</p>${cancelBtn()}</div>`;
    if (def < 1) return `<div class="panel">${head}<p>${esc(to.name)} has no defenders. Set its troops to see odds.</p>${cancelBtn()}</div>`;
    const o = createSolver(state.rules).odds(att, def);
    return `
      <div class="panel">
        ${head}
        <p class="fine">${att} attacking (${att + 1} on the territory, 1 stays) vs ${def} defending</p>
        <div class="bar"><div class="bar-att" style="width:${Math.round(o.attWin * 1000) / 10}%"></div>
          <span class="bar-l">Att ${pct(o.attWin)}</span><span class="bar-r">Def ${pct(o.defWin)}</span></div>
        <div class="survivors">
          <div><span class="dot att"></span>If attacker wins: keeps <b>${num1(o.attIfWin)}</b> of ${att}</div>
          <div><span class="dot def"></span>If defender wins: keeps <b>${num1(o.defIfWin)}</b> of ${def}</div>
        </div>
        <div class="actions">
          <button class="btn btn-primary" data-act="simulate">Simulate in Battle</button>
          ${cancelBtn()}
        </div>
      </div>`;
  }

  const cancelBtn = () => '<button class="btn" data-act="cancel-attack">Cancel</button>';

  function territoryPanel() {
    if (attackFrom && target) return matchupPanel();
    if (attackFrom) {
      return `<div class="panel"><div class="mp-title">Attacking from ${esc(terrById[attackFrom].name)}</div>
        <p>Tap the territory to attack.</p>${cancelBtn()}</div>`;
    }
    if (!selected) {
      return `<div class="panel"><p>Tap a territory to set its troops and owner, then attack from it.</p>
        <p class="fine">The number shows troops; with no troops it shows the board's value, dimmed.
        Square outline = capital. ⛽ = oil. ⊛ = the circled board marker.</p></div>`;
    }
    const t = terrById[selected];
    const s = sphereById[t.sphere];
    const n = troops(t.id);
    const owner = m.owner[t.id];
    const chips = FACTIONS.map((f, i) => `<button class="chip${owner === i ? ' on' : ''}" data-act="owner" data-owner="${i}"
        style="--c:${f.color}" aria-label="${f.name}" title="${f.name}"></button>`).join('');
    return `
      <div class="panel">
        <div class="mp-title"><span class="dot" style="background:${s.color}"></span>${esc(t.name)}</div>
        <p class="fine">${esc(s.name)} · value ${t.value}${t.icon === 'oil' ? ' · oil' : ''}${t.icon === 'mark' ? ' · ⊛' : ''}${t.capital ? ` · capital ${esc(t.capital)}` : ''}</p>
        <div class="row">
          <span>Troops</span>
          <div class="stepper">
            <button data-act="t-dec" aria-label="One fewer troop">−</button>
            <input type="number" inputmode="numeric" min="0" max="${MAX_TROOPS}" value="${n}" data-act="t-set" aria-label="Troops">
            <button data-act="t-inc" aria-label="One more troop">+</button>
          </div>
        </div>
        <div class="row"><span>Owner</span><div class="chips">
          <button class="chip chip-none${owner === undefined ? ' on' : ''}" data-act="owner" data-owner="" aria-label="No owner" title="No owner">×</button>
          ${chips}</div></div>
        <div class="actions">
          <button class="btn btn-primary" data-act="attack-from" ${n >= 2 ? '' : 'disabled'}>Attack from here</button>
        </div>
      </div>`;
  }

  function render() {
    root.innerHTML = `
      <div class="map-wrap">
        <svg class="board" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" role="group" aria-label="Board map">
          <defs><marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>
          <g class="spheres">${SPHERE_SHAPES}</g>
          ${arrow()}
          ${nodes()}
        </svg>
      </div>
      <p class="fine map-note">Draft board read from a photo: names, values and markers are guesses, and any territory can attack any other until the rules add borders. Scroll sideways on a phone.</p>
      ${territoryPanel()}
      <div class="map-tools"><button class="link" data-act="clear">Clear all troops and owners</button></div>`;
  }

  function tapTerritory(id) {
    if (attackFrom && id !== attackFrom) {
      target = id;
    } else if (attackFrom && id === attackFrom) {
      attackFrom = null;
      target = null;
      selected = id;
    } else {
      selected = selected === id ? null : id;
    }
    render();
  }

  root.addEventListener('click', (e) => {
    const g = e.target.closest('.terr');
    if (g) { tapTerritory(g.dataset.id); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 't-inc') setTroops(selected, troops(selected) + 1);
    if (act === 't-dec') setTroops(selected, troops(selected) - 1);
    if (act === 'owner') {
      if (el.dataset.owner === '') delete m.owner[selected];
      else m.owner[selected] = Number(el.dataset.owner);
      save();
    }
    if (act === 'attack-from') { attackFrom = selected; target = null; }
    if (act === 'cancel-attack') { selected = attackFrom || selected; attackFrom = null; target = null; }
    if (act === 'simulate') {
      const from = terrById[attackFrom];
      const to = terrById[target];
      const total = troops(from.id);
      emit('load-battle', {
        a: Math.min(40, total - 1),
        d: Math.min(40, troops(to.id)),
        context: { from: from.id, to: to.id, fromTotal: total, label: `${from.name} → ${to.name}` },
      });
      return;
    }
    if (act === 'clear') {
      if (!confirm('Clear all troops and owners from the map?')) return;
      m.troops = {};
      m.owner = {};
      save();
      selected = attackFrom = target = null;
    }
    render();
  });

  root.addEventListener('keydown', (e) => {
    const g = e.target.closest?.('.terr');
    if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapTerritory(g.dataset.id); }
  });

  root.addEventListener('change', (e) => {
    if (e.target.dataset.act === 't-set') {
      setTroops(selected, parseInt(e.target.value, 10) || 0);
      render();
    }
  });

  // Result of a battle that started on the map. Assumed (until the rules say):
  // a winning attacker moves its survivors in and the territory changes owner.
  on('apply-battle', ({ context, result, a, d }) => {
    const left = Math.max(1, context.fromTotal - (context.startA ?? context.fromTotal - 1));
    if (result === 'attacker') {
      setTroops(context.from, left);
      setTroops(context.to, a);
      if (m.owner[context.from] !== undefined) m.owner[context.to] = m.owner[context.from];
      else delete m.owner[context.to];
    } else if (result === 'defender') {
      setTroops(context.from, left);
      setTroops(context.to, d);
    } else {
      setTroops(context.from, left + a);
      setTroops(context.to, d);
    }
    save();
    attackFrom = null;
    target = null;
    selected = context.to;
    render();
  });

  on('rules', render);
  render();
}
