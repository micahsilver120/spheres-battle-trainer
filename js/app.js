// Wires the tabs, rule settings and views together.
import { state, on, setRule } from './store.js';
import { createBattleView } from './views/battle.js';
import { createHeatmapView } from './views/heatmap.js';
import { createTableView } from './views/table.js';
import { createMapView } from './views/map.js';
import { createGameView } from './views/game.js';

const $ = (sel) => document.querySelector(sel);

// ----- tabs ----------------------------------------------------------------
const views = {
  battle: $('#view-battle'),
  game: $('#view-game'),
  map: $('#view-map'),
  heat: $('#view-heat'),
  table: $('#view-table'),
};

let gameView = null;

function showTab(name) {
  if (!views[name]) name = 'battle';
  for (const [k, el] of Object.entries(views)) el.hidden = k !== name;
  for (const b of document.querySelectorAll('.tabs button')) {
    if (b.dataset.tab === name) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  if (location.hash !== `#${name}`) history.replaceState(null, '', `#${name}`);
  window.scrollTo(0, 0);
  if (name === 'game') gameView?.render(); // the AI picks up where it paused
}

document.querySelector('.tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) showTab(b.dataset.tab);
});

// ----- rule settings ---------------------------------------------------------
const settingsBtn = $('#settings-btn');
const settings = $('#settings');
settingsBtn.addEventListener('click', () => {
  settings.hidden = !settings.hidden;
  settingsBtn.setAttribute('aria-expanded', String(!settings.hidden));
});

function syncSettings() {
  for (const group of settings.querySelectorAll('[data-setting]')) {
    const current = String(state.rules[group.dataset.setting]);
    for (const b of group.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.value === current));
  }
  const r = state.rules;
  settingsBtn.textContent = `Rules: ${r.specialDice} special ${r.specialDice === 1 ? 'die' : 'dice'}`;
}

settings.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-value]');
  if (!b) return;
  const name = b.closest('[data-setting]').dataset.setting;
  setRule(name, name === 'specialDice' ? Number(b.dataset.value) : b.dataset.value);
});
on('rules', syncSettings);
syncSettings();

// ----- views -----------------------------------------------------------------
const battle = createBattleView(views.battle);
createMapView(views.map);
gameView = createGameView(views.game);
createHeatmapView(views.heat);
createTableView(views.table);

on('load-battle', ({ a, d, context }) => {
  battle.load(a, d, context);
  showTab('battle');
});
on('apply-battle', () => showTab('map'));

showTab(location.hash.slice(1));
