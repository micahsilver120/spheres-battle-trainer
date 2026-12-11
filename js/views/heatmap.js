// Heat map: attacker win % for 1–15 attackers × 1–15 defenders.
import { createSolver } from '../combat.js';
import { state, on, emit, setRule } from '../store.js';
import { pct, pctInt, num1, heatColor, specialDiceControl } from '../ui.js';

const N = 15;

export function createHeatmapView(root) {
  let selected = null; // [a, d]

  function detail() {
    if (!selected) return '<p class="fine">Tap a cell to see who is favored and how many troops they keep when they win.</p>';
    const [a, d] = selected;
    const o = createSolver(state.rules).odds(a, d);
    const attFav = o.attWin >= 0.5;
    const who = attFav ? 'Attacker' : 'Defender';
    const p = attFav ? o.attWin : o.defWin;
    const keeps = attFav ? o.attIfWin : o.defIfWin;
    const of = attFav ? a : d;
    return `
      <div class="cell-detail">
        <div class="cd-title">${a} attackers vs ${d} defenders</div>
        <div>${who} favored: wins <b>${pct(p)}</b> and keeps <b>${num1(keeps)}</b> of ${of} when it wins.</div>
        <div class="fine">Other side keeps ${num1(attFav ? o.defIfWin : o.attIfWin)} when it wins (${pct(attFav ? o.defWin : o.attWin)}).</div>
        <button class="btn btn-small" data-act="load">Simulate this battle</button>
      </div>`;
  }

  function render() {
    const s = createSolver(state.rules);
    let head = '<tr><th class="corner" scope="col"><span>A \\ D</span></th>';
    for (let d = 1; d <= N; d++) head += `<th scope="col">${d}</th>`;
    head += '</tr>';
    let body = '';
    for (let a = 1; a <= N; a++) {
      body += `<tr><th scope="row">${a}</th>`;
      for (let d = 1; d <= N; d++) {
        const p = s.winProb(a, d);
        const even = p >= 0.45 && p <= 0.55;
        const sel = selected && selected[0] === a && selected[1] === d;
        body += `<td><button class="hc${even ? ' even' : ''}${sel ? ' sel' : ''}" style="background:${heatColor(p)}"
          data-a="${a}" data-d="${d}" aria-label="${a} attackers vs ${d} defenders: ${pct(p)}">${pctInt(p)}</button></td>`;
      }
      body += '</tr>';
    }
    root.innerHTML = `
      ${specialDiceControl(state.rules.specialDice)}
      <h2 class="sub">Attacker win % (fought to the end)</h2>
      <p class="fine">Rows are attackers, columns are defenders. Outlined cells are 45–55%.</p>
      <div class="heat-wrap"><table class="heat">${head}${body}</table></div>
      <div class="legend"><span>0%</span><span class="legend-bar"></span><span>100%</span></div>
      ${detail()}`;
  }

  root.addEventListener('click', (e) => {
    const sd = e.target.closest('[data-act=special-dice]');
    if (sd) { setRule('specialDice', Number(sd.dataset.value)); return; }
    const cell = e.target.closest('.hc');
    if (cell) {
      selected = [Number(cell.dataset.a), Number(cell.dataset.d)];
      render();
      return;
    }
    if (e.target.closest('[data-act=load]') && selected) emit('load-battle', { a: selected[0], d: selected[1] });
  });

  on('rules', render);
  render();
}
