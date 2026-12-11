// Board map: real territory shapes and sea zones. Place units and owners, pick an
// attacker and a target, see the exact odds for that combat situation, and send the
// fight to the battle simulator.
import { createSolver } from '../combat.js';
import { SPHERES, TERRITORIES, SEAS, NEUTRAL_PATH, BOARD_VIEWBOX as VB } from '../board-data.js';
import { FACTIONS } from '../factions.js';
import { state, save, on, emit } from '../store.js';
import { esc, pct, num1, clamp } from '../ui.js';

const sphereById = Object.fromEntries(SPHERES.map((s) => [s.id, s]));
const spaces = new Map();
for (const t of TERRITORIES) spaces.set(t.id, { ...t, kind: 'land' });
for (const s of SEAS) spaces.set(s.id, { ...s, kind: 'sea' });
const MAX_UNITS = 99;
const ZOOMS = [1, 1.5, 2, 3];
const MAP_VERSION = 2;

// Special dice the defender rolls, by combat situation (rulebook p.10).
export function combatSituation(fromKind, toKind) {
  if (fromKind === 'land' && toKind === 'land') return { name: 'Fortified', specialDice: 1 };
  if (fromKind === 'land' && toKind === 'sea') return { name: 'Blockade', specialDice: 1 };
  if (fromKind === 'sea' && toKind === 'sea') return { name: 'Naval combat', specialDice: 0 };
  return { name: 'Storming the beach', specialDice: 2 };
}

export function createMapView(root) {
  if (!state.map || state.map.v !== MAP_VERSION) state.map = { v: MAP_VERSION, units: {}, owner: {}, zoom: 0 };
  const m = state.map;
  let selected = null;
  let attackFrom = null;
  let target = null;

  const units = (id) => m.units[id] || 0;
  const setUnits = (id, n) => {
    const v = clamp(n, 0, MAX_UNITS);
    if (v) m.units[id] = v;
    else { delete m.units[id]; if (spaces.get(id).kind === 'sea') delete m.owner[id]; }
    save();
  };
  // Units able to fight: a territory must keep 1 behind, a sea zone can be emptied.
  const eligible = (id) => (spaces.get(id).kind === 'land' ? units(id) - 1 : units(id));

  // ----- SVG ---------------------------------------------------------------
  function landSvg() {
    return TERRITORIES.map((t) => {
      const cls = ['land'];
      if (t.id === selected) cls.push('sel');
      if (t.id === attackFrom) cls.push('from');
      if (t.id === target) cls.push('target');
      return `<path class="${cls.join(' ')}" data-id="${t.id}" d="${t.d}" fill="${sphereById[t.sphere].color}"/>`;
    }).join('');
  }

  function seaSvg() {
    return SEAS.map((s) => {
      const cls = ['seazone'];
      if (s.id === selected) cls.push('sel');
      if (s.id === attackFrom) cls.push('from');
      if (s.id === target) cls.push('target');
      return `<g class="${cls.join(' ')}" data-id="${s.id}">
        <circle cx="${s.x}" cy="${s.y}" r="${s.r}" class="sea-ring"/>
        ${s.wrap ? `<text class="wrap" x="${s.x}" y="${s.y - s.r - 3}">${s.wrap}</text>` : ''}
      </g>`;
    }).join('');
  }

  function labelsSvg() {
    let out = '';
    for (const t of TERRITORIES) {
      const n = units(t.id);
      const owner = m.owner[t.id];
      const icons = `${t.oil ? '⛽' : ''}${t.poi ? '✦' : ''}${t.capital ? '★' : ''}`;
      if (n) {
        const f = FACTIONS[owner] || { color: '#ddd', text: '#111' };
        out += `<g class="badge" transform="translate(${t.x},${t.y})">
          <circle r="8.5" fill="${f.color}" stroke="#000" stroke-width="1"/>
          <text y="3.3" fill="${f.text}">${n}</text></g>`;
      } else {
        out += `<text class="val" x="${t.x}" y="${t.y + 4}">${t.value}</text>`;
      }
      if (icons) out += `<text class="ico" x="${t.x}" y="${t.y + (n ? 17 : 14)}">${icons}</text>`;
    }
    for (const s of SEAS) {
      const n = units(s.id);
      if (!n) continue;
      const f = FACTIONS[m.owner[s.id]] || { color: '#ddd', text: '#111' };
      out += `<g class="badge" transform="translate(${s.x},${s.y})">
        <circle r="8.5" fill="${f.color}" stroke="#000" stroke-width="1"/>
        <text y="3.3" fill="${f.text}">${n}</text></g>`;
    }
    return out;
  }

  function arrowSvg() {
    if (!attackFrom || !target) return '';
    const a = spaces.get(attackFrom);
    const b = spaces.get(target);
    return `<line class="arrow" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" marker-end="url(#arrowhead)"/>`;
  }

  // ----- panels --------------------------------------------------------------
  const cancelBtn = () => '<button class="btn" data-act="cancel-attack">Cancel</button>';

  function matchupPanel() {
    const from = spaces.get(attackFrom);
    const to = spaces.get(target);
    const att = eligible(from.id);
    const def = units(to.id);
    const sit = combatSituation(from.kind, to.kind);
    const head = `<div class="mp-title">${esc(from.name)} → ${esc(to.name)}</div>
      <p class="fine">${sit.name}: defender rolls ${sit.specialDice} special ${sit.specialDice === 1 ? 'die' : 'dice'}</p>`;
    const ownerA = m.owner[from.id];
    const ownerD = m.owner[to.id];
    if (att < 1) return `<div class="panel">${head}<p>No eligible units: ${from.kind === 'land' ? 'a territory must keep 1 unit behind' : 'the sea zone is empty'}.</p>${cancelBtn()}</div>`;
    if (def < 1) return `<div class="panel">${head}<p>${esc(to.name)} is empty, so this would be a move, not an attack.</p>${cancelBtn()}</div>`;
    const warn = ownerA !== undefined && ownerA === ownerD ? '<p class="fine">Both spaces have the same owner. Factions can only attack opponents.</p>' : '';
    const o = createSolver({ ...state.rules, specialDice: sit.specialDice }).odds(att, def);
    return `
      <div class="panel">
        ${head}
        <p class="fine">${att} eligible attacker${att === 1 ? '' : 's'}${from.kind === 'land' ? ` (${att + 1} on the territory, 1 stays)` : ''} vs ${def} defending</p>
        ${warn}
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

  function spacePanel() {
    if (attackFrom && target) return matchupPanel();
    if (attackFrom) {
      return `<div class="panel"><div class="mp-title">Attacking from ${esc(spaces.get(attackFrom).name)}</div>
        <p>Tap the space to attack.</p>${cancelBtn()}</div>`;
    }
    if (!selected) {
      return `<div class="panel"><p>Tap a territory or sea zone to set its units and owner, then attack from it.</p>
        <p class="fine">Number = regional production (or units, in a faction-coloured badge).
        ⛽ oil field · ✦ point of interest · ★ capital. Grey land is neutral.</p></div>`;
    }
    const sp = spaces.get(selected);
    const n = units(sp.id);
    const owner = m.owner[sp.id];
    const chips = FACTIONS.map((f, i) => `<button class="chip${owner === i ? ' on' : ''}" data-act="owner" data-owner="${i}"
        style="--c:${f.color}" aria-label="${f.name}" title="${f.name}"></button>`).join('');
    let info;
    if (sp.kind === 'land') {
      const s = sphereById[sp.sphere];
      info = `<div class="mp-title"><span class="dot" style="background:${s.color}"></span>${esc(sp.name)}</div>
        <p class="fine">${esc(s.name)} · production ${sp.value}${sp.oil ? ' · oil field' : ''}${sp.poi ? ' · point of interest' : ''}${sp.capital ? ` · capital (${esc(sp.capital)})` : ''}</p>`;
    } else {
      info = `<div class="mp-title">${esc(sp.name)}</div>
        <p class="fine">Sea zone${sp.wrap ? ` · connector ${sp.wrap} (same zone on both edges)` : ''}</p>`;
    }
    return `
      <div class="panel">
        ${info}
        <div class="row">
          <span>Units</span>
          <div class="stepper">
            <button data-act="u-dec" aria-label="One fewer unit">−</button>
            <input type="number" inputmode="numeric" min="0" max="${MAX_UNITS}" value="${n}" data-act="u-set" aria-label="Units">
            <button data-act="u-inc" aria-label="One more unit">+</button>
          </div>
        </div>
        <div class="row"><span>Owner</span><div class="chips">
          <button class="chip chip-none${owner === undefined ? ' on' : ''}" data-act="owner" data-owner="" aria-label="No owner" title="No owner">×</button>
          ${chips}</div></div>
        <div class="actions">
          <button class="btn btn-primary" data-act="attack-from" ${eligible(sp.id) >= 1 ? '' : 'disabled'}>Attack from here</button>
        </div>
      </div>`;
  }

  function render() {
    const zoom = ZOOMS[m.zoom || 0];
    root.innerHTML = `
      <div class="map-toolbar">
        <span class="fine">Zoom</span>
        <div class="seg seg-small">${ZOOMS.map((z, i) => `<button role="radio" aria-checked="${i === (m.zoom || 0)}" data-act="zoom" data-z="${i}">${z}×</button>`).join('')}</div>
      </div>
      <div class="map-wrap">
        <svg class="board" style="width:max(100%, ${Math.round(900 * zoom)}px)" viewBox="${VB.x} ${VB.y} ${VB.w} ${VB.h}" role="group" aria-label="Board map">
          <defs><marker id="arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
            <path d="M0,0L10,5L0,10z" fill="#fff"/></marker></defs>
          <rect x="${VB.x}" y="${VB.y}" width="${VB.w}" height="${VB.h}" class="ocean"/>
          <g class="links"></g>
          <path class="neutral" d="${NEUTRAL_PATH}"/>
          <g class="lands">${landSvg()}</g>
          ${seaSvg()}
          ${arrowSvg()}
          <g class="labels">${labelsSvg()}</g>
        </svg>
      </div>
      ${spacePanel()}
      <div class="map-tools"><button class="link" data-act="clear">Clear all units and owners</button></div>`;
  }

  function tap(id) {
    if (attackFrom && id !== attackFrom) target = id;
    else if (attackFrom && id === attackFrom) { attackFrom = null; target = null; selected = id; }
    else selected = selected === id ? null : id;
    render();
  }

  root.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-id]');
    if (sp && root.contains(sp) && sp.closest('svg')) { tap(sp.dataset.id); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'zoom') { m.zoom = Number(el.dataset.z); save(); }
    if (act === 'u-inc') setUnits(selected, units(selected) + 1);
    if (act === 'u-dec') setUnits(selected, units(selected) - 1);
    if (act === 'owner') {
      if (el.dataset.owner === '') delete m.owner[selected];
      else m.owner[selected] = Number(el.dataset.owner);
      save();
    }
    if (act === 'attack-from') { attackFrom = selected; target = null; }
    if (act === 'cancel-attack') { selected = attackFrom || selected; attackFrom = null; target = null; }
    if (act === 'simulate') {
      const from = spaces.get(attackFrom);
      const to = spaces.get(target);
      const sit = combatSituation(from.kind, to.kind);
      emit('load-battle', {
        a: Math.min(40, eligible(from.id)),
        d: Math.min(40, units(to.id)),
        context: {
          from: from.id, to: to.id, fromTotal: units(from.id), toSea: to.kind === 'sea',
          label: `${from.name} → ${to.name}`, situation: sit.name, specialDice: sit.specialDice,
        },
      });
      return;
    }
    if (act === 'clear') {
      if (!confirm('Clear all units and owners from the map?')) return;
      m.units = {}; m.owner = {};
      save();
      selected = attackFrom = target = null;
    }
    render();
  });

  root.addEventListener('change', (e) => {
    if (e.target.dataset.act === 'u-set') {
      setUnits(selected, parseInt(e.target.value, 10) || 0);
      render();
    }
  });

  // Result of a battle started on the map. The winner moves all surviving
  // attackers in; units that stayed out of the fight stay home.
  on('apply-battle', ({ context, result, a, d, bothWiped }) => {
    const from = spaces.get(context.from);
    const reserve = Math.max(from.kind === 'land' ? 1 : 0, context.fromTotal - (context.startA ?? context.fromTotal));
    if (result === 'attacker') {
      setUnits(context.from, reserve);
      setUnits(context.to, a);
      if (m.owner[context.from] !== undefined) m.owner[context.to] = m.owner[context.from];
    } else if (result === 'defender') {
      setUnits(context.from, reserve);
      // Local resistance only applies to territories; an emptied sea zone stays empty.
      setUnits(context.to, bothWiped && context.toSea ? 0 : d);
    } else {
      setUnits(context.from, reserve + a);
      setUnits(context.to, d);
    }
    if (!units(context.from) && from.kind === 'sea') delete m.owner[context.from];
    save();
    attackFrom = null;
    target = null;
    selected = context.to;
    render();
  });

  on('rules', render);
  render();
}
