// Hotseat play: several people share one device and take turns. The engine in js/engine/
// enforces the rules; this view draws the board, highlights legal moves and runs battles.
import { createSolver, DEFAULT_RULES } from '../combat.js';
import { getBoard } from '../board.js';
import { BOARD_LIST, DEFAULT_BOARD } from '../boards/index.js';
import { FACTIONS } from '../factions.js';
import {
  newGame, cloneState, activeFaction, legalActions, applyAction, movable, unitsOn, ownerOf,
  standings, summary, mobilizationCount, factionsPerPlayer, roundsFor, FACTION_NAMES,
} from '../engine/index.js';
import { boardSvg } from './board-svg.js';
import { icon } from './map-symbols.js';
import { state, save } from '../store.js';
import { esc, pct, num1, clamp } from '../ui.js';

const ZOOMS = [1, 1.5, 2, 3];
const GAME_VERSION = 1;
const MAX_UNDO = 30;

const shuffled = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export function createGameView(root) {
  if (!state.game || state.game.v !== GAME_VERSION) {
    state.game = {
      v: GAME_VERSION, zoom: 0, g: null, draft: null,
      setup: { board: DEFAULT_BOARD, players: 4, perPlayer: 2 },
    };
  }
  const G = state.game;
  let undo = []; // earlier states this session; dice rolls clear it
  let from = null; // selected source space
  let target = null; // selected target space
  let amount = null; // unit count for a move, annex or move-in
  let placeStep = 1; // units placed per tap during mobilization
  let attDice = null; // chosen dice for the next battle round (null = most)
  let defDice = null;
  let error = '';

  const B = () => getBoard(G.g ? G.g.board : (G.draft ? G.draft.board : G.setup.board));
  const fColor = (f) => FACTIONS[f];
  const chip = (f) => `<span class="fchip" style="--c:${fColor(f).color}"></span>`;
  const playerLabel = (g, f) => `Player ${g.factions[f].player + 1}`;
  const facName = (g, f) => `${chip(f)}<b>${FACTION_NAMES[f]}</b>`;

  function persist() { save(); }
  function resetSelection() { from = null; target = null; amount = null; attDice = null; defDice = null; }

  // Apply an engine action, keeping an undo step unless dice were rolled.
  function act(action) {
    const g = G.g;
    const before = cloneState(g);
    try {
      applyAction(g, action);
    } catch (e) {
      error = e.message;
      render();
      return;
    }
    error = '';
    if (action.type === 'round') undo = [];
    else { undo.push(before); if (undo.length > MAX_UNDO) undo.shift(); }
    persist();
  }

  // ----- setup -----------------------------------------------------------------
  function perPlayerOptions(players) {
    const [lo, hi] = factionsPerPlayer(players);
    return lo === hi ? [lo] : [lo, hi];
  }

  function setupPanel() {
    const s = G.setup;
    const opts = perPlayerOptions(s.players);
    if (!opts.includes(s.perPlayer)) s.perPlayer = opts[0];
    const factions = s.players * s.perPlayer;
    return `
      <div class="panel">
        <div class="mp-title">New hotseat game</div>
        <p class="fine">Everyone plays on this device and passes it on when the turn card shows their faction.</p>
        <div class="row"><span>Board</span>
          <select data-act="setup-board">${BOARD_LIST.map((b) => `<option value="${b.id}"${b.id === s.board ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
        <div class="row"><span>Players</span>
          <div class="seg seg-small">${[2, 3, 4, 5, 6, 7, 8].map((n) => `<button role="radio" aria-checked="${n === s.players}" data-act="setup-players" data-n="${n}">${n}</button>`).join('')}</div></div>
        <div class="row"><span>Factions each</span>
          <div class="seg seg-small">${opts.map((n) => `<button role="radio" aria-checked="${n === s.perPlayer}" data-act="setup-per" data-n="${n}">${n}</button>`).join('')}</div></div>
        <p class="fine">${factions} factions, ${roundsFor(factions)} rounds. Factions alternate between players:
          ${Array.from({ length: factions }, (_, f) => `${chip(f)}${FACTION_NAMES[f]} → P${(f % s.players) + 1}`).join(' · ')}</p>
        <div class="actions"><button class="btn btn-primary" data-act="deal">Deal start cards</button></div>
      </div>`;
  }

  function deal() {
    const s = G.setup;
    const n = s.players * s.perPlayer;
    G.draft = {
      board: s.board,
      players: Array.from({ length: n }, (_, f) => f % s.players),
      pile: shuffled(getBoard(s.board).CAPITALS),
      picks: [],
    };
    persist();
  }

  function draftPanel() {
    const d = G.draft;
    const f = d.picks.length;
    const cards = d.pile.slice(0, 2);
    const b = B();
    const card = (id) => {
      const sp = b.SPACES.get(id);
      const sph = b.SPHERE_BY_ID[sp.sphere];
      return `<button class="startcard" data-act="pick" data-id="${id}" style="--c:${sph.color}">
        <span class="sc-cap">★ ${esc(sp.capital)}</span><span class="sc-sph">${esc(sph.name)}</span>
        <span class="fine">${esc(sp.name)} · production ${sp.value}${sp.oil ? ' · oil' : ''}</span></button>`;
    };
    return `
      <div class="panel">
        <div class="mp-title">Start locations</div>
        <p>${facName({ factions: d.players.map((p) => ({ player: p })) }, f)} (Player ${d.players[f] + 1}): keep one card. The other goes to the bottom of the pile.</p>
        <div class="startcards">${cards.map(card).join('')}</div>
        ${d.picks.length ? `<p class="fine">Chosen: ${d.picks.map((id, i) => `${chip(i)}${esc(b.SPACES.get(id).capital)}`).join(' · ')}</p>` : ''}
        <div class="actions"><button class="btn" data-act="abandon">Cancel</button></div>
      </div>`;
  }

  function pick(id) {
    const d = G.draft;
    const cards = d.pile.slice(0, 2);
    if (!cards.includes(id)) return;
    d.pile = [...d.pile.slice(2), cards.find((c) => c !== id)];
    d.picks.push(id);
    if (d.picks.length === d.players.length) {
      G.g = newGame({ players: d.players, starts: d.picks, board: d.board, seed: (Math.random() * 2 ** 32) >>> 0 });
      G.draft = null;
      undo = [];
      resetSelection();
    }
    persist();
  }

  // ----- play: what is legal right now ------------------------------------------
  function legal() {
    return G.g ? legalActions(G.g) : [];
  }
  function actionsFrom(id) {
    return legal().filter((a) => a.from === id);
  }
  function actionTo(id) {
    return legal().find((a) => a.from === from && a.to === id);
  }

  function spaceClasses(id) {
    const g = G.g;
    if (!g) {
      if (G.draft && G.draft.pile.slice(0, 2).includes(id)) return ['reach'];
      return [];
    }
    const cls = [];
    const f = activeFaction(g);
    if (g.phase === 'battle') {
      if (id === g.battle.from) cls.push('from');
      if (id === g.battle.to) cls.push('target');
      return cls;
    }
    if (g.phase === 'mobilize') {
      if (ownerOf(g, id) === f && B().SPACES.get(id).kind === 'land') cls.push('reach');
      return cls;
    }
    if (g.phase !== 'actions') return cls;
    if (id === from) cls.push('from');
    if (id === target) cls.push('target');
    if (from) {
      const a = actionTo(id);
      if (a) cls.push('reach', `reach-${a.type}`);
    } else if (ownerOf(g, id) === f && actionsFrom(id).length) cls.push('mine');
    return cls;
  }

  function tap(id) {
    const g = G.g;
    if (!g) return;
    error = '';
    const f = activeFaction(g);
    if (g.phase === 'mobilize') {
      if (ownerOf(g, id) !== f || B().SPACES.get(id).kind !== 'land') return;
      const n = Math.min(placeStep === 'all' ? Infinity : placeStep, g.mobilize.remaining);
      act({ type: 'place', to: id, units: n });
      render();
      return;
    }
    if (g.phase !== 'actions') return;
    const bonus = g.turn?.bonusFrom;
    if (from && id !== from && actionTo(id)) {
      target = id;
      const a = actionTo(id);
      amount = a.type === 'annex' ? a.min : a.max;
    } else if (id === from && !bonus) {
      resetSelection();
    } else if (!bonus && ownerOf(g, id) === f && actionsFrom(id).length) {
      from = id; target = null; amount = null;
    }
    render();
  }

  // ----- panels ------------------------------------------------------------------
  function header() {
    const g = G.g;
    const f = activeFaction(g);
    const phase = { mobilize: 'Mobilization', actions: 'Actions', battle: 'Battle', over: 'Game over' }[g.phase];
    const who = f === null || f === undefined ? '' : `
      <div class="turnbar" style="--c:${fColor(f).color}">
        <span class="tb-name">${facName(g, f)}</span><span class="tb-player">${playerLabel(g, f)}</span>
      </div>`;
    const cards = g.phase === 'actions' ? ` · ${g.deck.length} turn card${g.deck.length === 1 ? '' : 's'} left after this one` : '';
    return `<div class="gamebar"><div class="fine">Round ${g.round} of ${g.rounds} · ${phase}${cards}</div>${who}</div>`;
  }

  function oddsBar(att, def, specialDice) {
    const o = createSolver({ ...DEFAULT_RULES, specialDice }).odds(att, def);
    return `<div class="bar"><div class="bar-att" style="width:${Math.round(o.attWin * 1000) / 10}%"></div>
        <span class="bar-l">Att ${pct(o.attWin)}</span><span class="bar-r">Def ${pct(o.defWin)}</span></div>
      <div class="survivors">
        <div><span class="dot att"></span>If attacker wins: keeps <b>${num1(o.attIfWin)}</b> of ${att}</div>
        <div><span class="dot def"></span>If defender wins: keeps <b>${num1(o.defIfWin)}</b> of ${def}</div>
      </div>`;
  }

  function stepper(min, max, value) {
    return `<div class="stepper">
      <button data-act="amt-dec" aria-label="One fewer">−</button>
      <input type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" data-act="amt-set" aria-label="Units">
      <button data-act="amt-inc" aria-label="One more">+</button></div>
      <button class="link" data-act="amt-max">max ${max}</button>`;
  }

  function actionsPanel() {
    const g = G.g;
    const b = B();
    const f = activeFaction(g);
    const bonus = g.turn?.bonusFrom;
    if (bonus && !from) from = bonus;
    const passBtn = `<button class="btn" data-act="pass">${bonus ? 'Skip sea bonus' : 'Pass'}</button>`;
    if (!from) {
      return `<div class="panel"><p>Tap one of your highlighted spaces to move, attack or annex from it, or pass.</p>
        <div class="actions">${passBtn}</div></div>`;
    }
    const src = b.SPACES.get(from);
    const bonusNote = bonus ? `<p class="fine">Sea bonus: the units on ${esc(src.name)} may make one more move or attack that ends on a sea zone.</p>` : '';
    if (!target) {
      return `<div class="panel"><div class="mp-title">From ${esc(src.name)}</div>${bonusNote}
        <p class="fine">${movable(g, from)} unit${movable(g, from) === 1 ? '' : 's'} can leave${src.kind === 'land' ? ' (1 stays)' : ''}.
        Tap a highlighted space: <span class="k-move">move</span>, <span class="k-attack">attack</span> or <span class="k-annex">annex</span>.</p>
        <div class="actions">${passBtn}${bonus ? '' : '<button class="btn" data-act="cancel">Cancel</button>'}</div></div>`;
    }
    const dst = b.SPACES.get(target);
    const a = actionTo(target);
    const cancel = '<button class="btn" data-act="cancel-target">Back</button>';
    if (a.type === 'attack') {
      const sit = b.combatSituation(from, target);
      const def = unitsOn(g, target);
      const att = movable(g, from);
      return `<div class="panel"><div class="mp-title">Attack ${esc(dst.name)}</div>${bonusNote}
        <p class="fine">${esc(src.name)} → ${esc(dst.name)} · ${facName(g, ownerOf(g, target))} defends with ${def} ·
          ${sit.name}: ${sit.specialDice} special ${sit.specialDice === 1 ? 'die' : 'dice'}</p>
        ${oddsBar(att, def, sit.specialDice)}
        <p class="fine">Odds assume all ${att} eligible units fight to the end. You can stop after any round.</p>
        <div class="actions"><button class="btn btn-primary" data-act="attack">Attack</button>${cancel}</div></div>`;
    }
    const verb = a.type === 'annex' ? 'Annex' : 'Move';
    const note = a.type === 'annex'
      ? `<p class="fine">${esc(dst.name)} belongs to ${facName(g, ownerOf(g, target))}, also yours. Bring more than its ${unitsOn(g, target)} units; theirs are removed.</p>`
      : '';
    amount = clamp(amount ?? a.max, a.min, a.max);
    return `<div class="panel"><div class="mp-title">${verb}: ${esc(src.name)} → ${esc(dst.name)}</div>${bonusNote}${note}
      <div class="row"><span>Units</span><span class="row-r">${stepper(a.min, a.max, amount)}</span></div>
      <div class="actions"><button class="btn btn-primary" data-act="do-move" data-type="${a.type}">${verb} ${amount}</button>${cancel}</div></div>`;
  }

  function diceRow(label, side, max, chosen) {
    const v = chosen ?? max;
    return `<div class="row"><span>${label}</span><div class="seg seg-small">${Array.from({ length: max }, (_, i) => i + 1)
      .map((n) => `<button role="radio" aria-checked="${n === v}" data-act="dice" data-side="${side}" data-n="${n}">${n}</button>`).join('')}</div></div>`;
  }

  function lastRound(r) {
    if (!r) return '';
    const dice = (arr) => arr.map((d) => `<span class="die">${d}</span>`).join('');
    const spec = r.special.map((s) => `<span class="die die-s">${s === 'cancel' ? '⛨' : s === 'kill' ? '✕' : '·'}</span>`).join('');
    return `<div class="lastround">
      <div><span class="dot att"></span>${dice(r.attRoll)} → defender loses ${r.defLoss}</div>
      <div><span class="dot def"></span>${dice(r.defRoll)} ${spec} → attacker loses ${r.attLoss}</div>
      <p class="fine">Special dice: ⛨ cancels an attacker kill, ✕ adds a defender kill.</p></div>`;
  }

  function battlePanel() {
    const g = G.g;
    const b = g.battle;
    const B0 = B();
    const src = B0.SPACES.get(b.from);
    const dst = B0.SPACES.get(b.to);
    const def = unitsOn(g, b.to);
    const head = `<div class="mp-title">Battle for ${esc(dst.name)}</div>
      <p class="fine">${facName(g, b.attacker)} from ${esc(src.name)} vs ${facName(g, b.defender)} · ${b.situation}: ${b.specialDice} special · round ${b.rounds}</p>`;
    if (b.won) {
      const a = legal()[0];
      amount = clamp(amount ?? a.max, a.min, a.max);
      return `<div class="panel">${head}${lastRound(b.last)}
        <p><b>${esc(dst.name)} is taken.</b> Move in at least the ${a.min} survivor${a.min === 1 ? '' : 's'} of the last round.</p>
        <div class="row"><span>Units</span><span class="row-r">${stepper(a.min, a.max, amount)}</span></div>
        <div class="actions"><button class="btn btn-primary" data-act="move-in">Move in ${amount}</button></div></div>`;
    }
    const r = legal().find((x) => x.type === 'round');
    return `<div class="panel">${head}
      <div class="counts"><span><span class="dot att"></span>Attackers <b>${b.att}</b></span><span><span class="dot def"></span>Defenders <b>${def}</b></span></div>
      ${oddsBar(b.att, def, b.specialDice)}
      ${lastRound(b.last)}
      ${diceRow('Attacker dice', 'att', r.maxAttDice, attDice && Math.min(attDice, r.maxAttDice))}
      ${diceRow('Defender dice', 'def', r.maxDefDice, defDice && Math.min(defDice, r.maxDefDice))}
      <div class="actions">
        <button class="btn btn-primary" data-act="roll">Roll</button>
        <button class="btn" data-act="roll-all">Roll to the end</button>
        <button class="btn" data-act="stop">Stop attack</button>
      </div></div>`;
  }

  function mobilizePanel() {
    const g = G.g;
    const f = activeFaction(g);
    const m = g.mobilize;
    const s = summary(g, f);
    const order = m.order.map((x, i) => `<span class="${i < m.index ? 'done' : i === m.index ? 'now' : ''}">${chip(x)}${FACTION_NAMES[x]}</span>`).join(' › ');
    return `<div class="panel"><div class="mp-title">Place ${m.remaining} unit${m.remaining === 1 ? '' : 's'}</div>
      <p class="fine">${facName(g, f)} gets ${mobilizationCount(g, f)}: production ${s.production} → ${Math.floor(Math.min(s.production, 49) / 3) + 1},
        + ${s.startCards} start card${s.startCards === 1 ? '' : 's'}, + ${s.spheres} sphere${s.spheres === 1 ? '' : 's'}. Tap your highlighted territories.</p>
      <div class="row"><span>Each tap places</span><div class="seg seg-small">${[1, 3, 'all'].map((n) => `<button role="radio" aria-checked="${n === placeStep}" data-act="step" data-n="${n}">${n === 'all' ? 'All' : n}</button>`).join('')}</div></div>
      <p class="fine">Order: ${order}</p></div>`;
  }

  function overPanel() {
    const g = G.g;
    const w = g.winner;
    return `<div class="panel"><div class="mp-title">Game over</div><p><b>${esc(w.summary)}</b></p>
      <div class="actions"><button class="btn btn-primary" data-act="new">New game</button></div></div>`;
  }

  function scorePanel() {
    const g = G.g;
    const rows = standings(g);
    const active = activeFaction(g);
    return `<details class="panel score" open><summary>Scores</summary>
      <table class="scoretable"><thead><tr><th></th><th title="Spheres">Sph</th><th title="Capitals">Cap</th><th title="Start-location cards">Cards</th>
        <th title="Production">Prod</th><th title="Oil">Oil</th><th title="Units">Units</th><th title="Special cards">Spec</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.faction === active ? 'now' : ''}${summary(g, r.faction).territories || summary(g, r.faction).units ? '' : ' out'}">
        <th>${chip(r.faction)}${FACTION_NAMES[r.faction]} <span class="fine">P${r.player + 1}</span></th>
        <td><b>${r.spheres}</b></td><td>${r.capitals}</td><td>${r.startCards}</td><td>${r.production}</td><td>${r.oil}</td>
        <td>${summary(g, r.faction).units}</td><td>${g.factions[r.faction].specialCards}</td></tr>`).join('')}</tbody></table>
      <p class="fine">Most spheres wins; ties go to capitals, then start cards.</p></details>`;
  }

  function logPanel() {
    const g = G.g;
    const lines = g.log.slice(-40).reverse();
    return `<details class="panel"><summary>Game log</summary><ul class="log">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>`;
  }

  // ----- render --------------------------------------------------------------------
  function render() {
    const g = G.g;
    const zoom = ZOOMS[G.zoom || 0];
    let top = '';
    let panel;
    if (g) {
      activeFaction(g); // flips the next turn card if needed
      top = header();
      panel = { actions: actionsPanel, battle: battlePanel, mobilize: mobilizePanel, over: overPanel }[g.phase]();
    } else if (G.draft) panel = draftPanel();
    else panel = setupPanel();

    const sp = (id) => (g ? g.spaces[id] : null);
    const arrow = g?.phase === 'battle' ? { from: g.battle.from, to: g.battle.to } : (from && target ? { from, to: target } : null);
    root.innerHTML = `
      ${top}
      <div class="map-toolbar">
        ${g ? `<button class="btn btn-small" data-act="undo" ${undo.length ? '' : 'disabled'}>Undo</button>` : ''}
        <span class="fine">Zoom</span>
        <div class="seg seg-small">${ZOOMS.map((z, i) => `<button role="radio" aria-checked="${i === (G.zoom || 0)}" data-act="zoom" data-z="${i}">${z}×</button>`).join('')}</div>
      </div>
      <div class="map-wrap">
        ${boardSvg(B(), {
          units: (id) => sp(id)?.units || 0,
          owner: (id) => sp(id)?.owner,
          classes: spaceClasses,
          ownerTint: true,
          zoom,
          arrow,
          hotLink: (a, b) => Boolean(from && ((a === from && actionTo(b)) || (b === from && actionTo(a)))),
        })}
      </div>
      ${error ? `<div class="panel error">${esc(error)}</div>` : ''}
      ${panel}
      ${g ? scorePanel() + logPanel() : ''}
      ${g ? `<div class="map-tools"><button class="link" data-act="new">Abandon this game and start a new one</button></div>` : ''}
      <p class="fine legend-line">${icon('oil')} oil (extra turn card) · ${icon('poi')} point of interest (special card) · ★ capital (start-location card). Coloured outlines show who holds a territory. A is one sea zone, drawn as a half circle on each edge; B and C tabs are sea lanes joining the matching letter on the other edge.</p>`;
  }

  // ----- events ------------------------------------------------------------------
  root.addEventListener('click', (e) => {
    const sp = e.target.closest('[data-id]');
    if (sp && sp.closest('svg')) { tap(sp.dataset.id); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const g = G.g;
    const a = el.dataset.act;
    switch (a) {
      case 'zoom': G.zoom = Number(el.dataset.z); persist(); break;
      case 'setup-players': G.setup.players = Number(el.dataset.n); persist(); break;
      case 'setup-per': G.setup.perPlayer = Number(el.dataset.n); persist(); break;
      case 'deal': deal(); break;
      case 'pick': pick(el.dataset.id); break;
      case 'abandon': G.draft = null; persist(); break;
      case 'new':
        if (g && g.phase !== 'over' && !confirm('Abandon this game?')) return;
        G.g = null; G.draft = null; undo = []; resetSelection(); persist();
        break;
      case 'undo':
        if (undo.length) { G.g = undo.pop(); resetSelection(); error = ''; persist(); }
        break;
      case 'pass': act({ type: 'pass' }); resetSelection(); break;
      case 'cancel': resetSelection(); break;
      case 'cancel-target': target = null; amount = null; break;
      case 'amt-inc': amount = (amount ?? 0) + 1; break;
      case 'amt-dec': amount = (amount ?? 0) - 1; break;
      case 'amt-max': amount = Infinity; break;
      case 'do-move': {
        const t = actionTo(target);
        act({ type: el.dataset.type, from, to: target, units: clamp(amount, t.min, t.max) });
        resetSelection();
        break;
      }
      case 'attack': act({ type: 'attack', from, to: target }); resetSelection(); break;
      case 'dice': if (el.dataset.side === 'att') attDice = Number(el.dataset.n); else defDice = Number(el.dataset.n); break;
      case 'roll': {
        const r = legal().find((x) => x.type === 'round');
        act({ type: 'round', attDice: Math.min(attDice ?? 5, r.maxAttDice), defDice: Math.min(defDice ?? 5, r.maxDefDice) });
        amount = null;
        break;
      }
      case 'roll-all':
        while (g.phase === 'battle' && !g.battle.won) act({ type: 'round' });
        amount = null;
        break;
      case 'stop': act({ type: 'stop' }); resetSelection(); break;
      case 'move-in': {
        const t = legal()[0];
        act({ type: 'moveIn', units: clamp(amount, t.min, t.max) });
        resetSelection();
        break;
      }
      case 'step': placeStep = el.dataset.n === 'all' ? 'all' : Number(el.dataset.n); break;
      default: return;
    }
    render();
  });

  root.addEventListener('change', (e) => {
    const a = e.target.dataset.act;
    if (a === 'setup-board') { G.setup.board = e.target.value; persist(); render(); }
    if (a === 'amt-set') { amount = parseInt(e.target.value, 10) || 0; render(); }
  });

  render();
  return { render };
}
