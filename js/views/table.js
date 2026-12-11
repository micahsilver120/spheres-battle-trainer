// Reference table: attackers needed for 50 / 75 / 90% against 1–15 defenders.
import { createSolver } from '../combat.js';
import { state, on, emit } from '../store.js';
import { pct } from '../ui.js';

const TARGETS = [0.5, 0.75, 0.9];

export function createTableView(root) {
  function render() {
    const s = createSolver(state.rules);
    let rows = '';
    for (let d = 1; d <= 15; d++) {
      rows += `<tr><th scope="row">${d}</th>`;
      for (const t of TARGETS) {
        const a = s.attackersNeeded(d, t, 150);
        rows += a
          ? `<td><button class="tc" data-a="${a}" data-d="${d}" title="${a} vs ${d}: ${pct(s.winProb(a, d))}">${a}<small>${pct(s.winProb(a, d), 0)}</small></button></td>`
          : '<td>—</td>';
      }
      rows += '</tr>';
    }
    root.innerHTML = `
      <h2 class="sub">Attackers needed</h2>
      <p class="fine">Fewest attacking troops (not counting the one left behind) to reach each win chance. Small number = actual chance. Tap to simulate.</p>
      <table class="ref">
        <thead><tr><th scope="col">Defenders</th>${TARGETS.map((t) => `<th scope="col">${t * 100}%</th>`).join('')}</tr></thead>
        <tbody>${rows}</tbody>
      </table>`;
  }

  root.addEventListener('click', (e) => {
    const c = e.target.closest('.tc');
    if (c) emit('load-battle', { a: Math.min(40, Number(c.dataset.a)), d: Number(c.dataset.d) });
  });

  on('rules', render);
  render();
}
