// Battle simulator: roll rounds, live exact odds, battle log, "guess the odds" training.
import { createSolver, rollRound, cryptoRng } from '../combat.js';
import { state, save, on, emit, setRule } from '../store.js';
import { esc, pct, num1, clamp, specialDiceControl } from '../ui.js';

const MIN = 1;
const MAX = 40;
const BUCKETS = ['0–20%', '20–40%', '40–60%', '60–80%', '80–100%'];
const bucketOf = (p) => Math.min(4, Math.floor(p * 5));
const SPECIAL_TEXT = {
  cancel: ['Cancel', 'cancels one attacker kill'],
  kill: ['+1 kill', 'adds one defender kill'],
  blank: ['Blank', 'does nothing'],
};

export function createBattleView(root) {
  const b = {
    startA: 10, startD: 7, a: 10, d: 7,
    round: 0, log: [], result: null, last: null,
    attDice: null, // null = roll the most dice allowed
    guess: null,   // { bucket, truth } once the player guessed this state
    context: null, // set when the battle was started from the map
    applied: false,
  };

  // A battle started from the map carries its own special-dice count (set by the
  // combat situation, e.g. 2 when storming the beach); otherwise use the Rules menu.
  const rules = () => (b.context && b.context.specialDice != null
    ? { ...state.rules, specialDice: b.context.specialDice }
    : state.rules);
  const solver = () => createSolver(rules());
  const training = () => !!state.training.enabled;

  function setup(a, d, context = null) {
    Object.assign(b, {
      startA: clamp(a, MIN, MAX), startD: clamp(d, MIN, MAX), round: 0, log: [], result: null,
      last: null, attDice: null, guess: null, context, applied: false,
    });
    b.a = b.startA;
    b.d = b.startD;
    render();
  }

  function currentOdds() {
    if (b.result === 'attacker') return { attWin: 1, defWin: 0, attIfWin: b.a, defIfWin: 0 };
    if (b.result === 'defender') return { attWin: 0, defWin: 1, attIfWin: 0, defIfWin: b.d };
    return solver().odds(b.a, b.d);
  }

  function rollOne() {
    if (b.result) return;
    const before = solver().winProb(b.a, b.d);
    const r = rollRound(b.a, b.d, { rules: rules(), attDice: b.attDice ?? undefined, rng: cryptoRng });
    b.round++;
    const after = r.winner === 'attacker' ? 1 : r.winner === 'defender' ? 0 : solver().winProb(r.a, r.d);
    b.log.unshift({
      round: b.round, k: r.attDice, j: r.defDice, attLoss: r.attLoss, defLoss: r.defLoss,
      a: r.a, d: r.d, before, after,
    });
    b.a = r.a;
    b.d = r.d;
    b.last = r;
    b.guess = null;
    if (b.attDice !== null && b.attDice > Math.min(5, b.a)) b.attDice = null;
    if (r.winner) b.result = r.winner;
  }

  function guess(bucket) {
    if (b.guess || b.result) return;
    const truth = solver().winProb(b.a, b.d);
    const right = bucketOf(truth);
    const t = state.training;
    t.attempts++;
    if (bucket === right) { t.hits++; t.streak++; t.best = Math.max(t.best, t.streak); } else t.streak = 0;
    if (Math.abs(bucket - right) <= 1) t.close++;
    save();
    b.guess = { bucket, truth, right };
    render();
  }

  // ----- rendering ---------------------------------------------------------
  const counter = (side, value, label) => `
    <div class="side side-${side}">
      <div class="side-label">${label}</div>
      <div class="stepper">
        <button data-act="dec" data-side="${side}" aria-label="One fewer ${label.toLowerCase()}">−</button>
        <input type="number" inputmode="numeric" min="${MIN}" max="${MAX}" value="${value}"
               data-side="${side}" aria-label="${label} troops">
        <button data-act="inc" data-side="${side}" aria-label="One more ${label.toLowerCase()}">+</button>
      </div>
      <div class="side-start">${b.round ? `started with ${side === 'att' ? b.startA : b.startD}` : '&nbsp;'}</div>
    </div>`;

  function oddsPanel() {
    const o = currentOdds();
    const hidden = training() && !b.result && !b.guess;
    if (hidden) {
      return `
        <div class="odds hidden-odds">
          <div class="bar bar-unknown"><span>Attacker win chance?</span></div>
          <p class="guess-prompt">Guess the attacker's chance to win if they fight to the end:</p>
          <div class="guess-btns">
            ${BUCKETS.map((l, i) => `<button data-act="guess" data-bucket="${i}">${l}</button>`).join('')}
          </div>
        </div>`;
    }
    const w = Math.round(o.attWin * 1000) / 10;
    let verdict = '';
    if (b.guess) {
      const off = Math.abs(b.guess.bucket - b.guess.right);
      verdict = `<p class="verdict ${off === 0 ? 'good' : off === 1 ? 'meh' : 'bad'}">
        You said ${BUCKETS[b.guess.bucket]}. Actual ${pct(b.guess.truth)}
        ${off === 0 ? '— right bucket.' : off === 1 ? '— one bucket off.' : `— ${off} buckets off.`}</p>`;
    }
    return `
      <div class="odds">
        <div class="bar" role="img" aria-label="Attacker wins ${pct(o.attWin)}">
          <div class="bar-att" style="width:${w}%"></div>
          <span class="bar-l">Att ${pct(o.attWin)}</span>
          <span class="bar-r">Def ${pct(o.defWin)}</span>
        </div>
        ${b.result ? '' : `
        <div class="survivors">
          <div><span class="dot att"></span>If attacker wins: keeps <b>${num1(o.attIfWin)}</b> of ${b.a}</div>
          <div><span class="dot def"></span>If defender wins: keeps <b>${num1(o.defIfWin)}</b> of ${b.d}</div>
        </div>`}
        ${verdict}
      </div>`;
  }

  function diceGroups(roll, groups, side) {
    const used = new Set(groups.flat());
    const waste = roll.map((_, i) => i).filter((i) => !used.has(i));
    const die = (i) => `<span class="die die-${side}">${roll[i]}</span>`;
    const parts = groups.map((g, gi) => {
      const sumv = g.reduce((s, i) => s + roll[i], 0);
      return `<span class="grp grp-${gi}"><span class="grp-dice">${g.map(die).join('')}</span><em>G${gi + 1} · ${sumv}</em></span>`;
    });
    if (waste.length) parts.push(`<span class="grp grp-waste"><span class="grp-dice">${waste.map(die).join('')}</span><em>no group</em></span>`);
    return parts.join('');
  }

  function lastRollPanel() {
    const r = b.last;
    if (!r) return '';
    const special = r.special.length
      ? r.special.map((s) => `<span class="special special-${s}" title="${SPECIAL_TEXT[s][1]}">${SPECIAL_TEXT[s][0]}</span>`).join('')
      : '<span class="fine">none</span>';
    const attNet = Math.max(0, r.attKills - r.cancels);
    return `
      <div class="roll">
        <div class="roll-head">Round ${b.round}: ${r.attDice} dice vs ${r.defDice} dice</div>
        <div class="roll-side">
          <div class="roll-label att">Attacker · ${r.attKills} kill${r.attKills === 1 ? '' : 's'}</div>
          <div class="dice">${diceGroups(r.attRoll, r.attGroups, 'att')}</div>
        </div>
        <div class="roll-side">
          <div class="roll-label def">Defender · ${r.defKills} kill${r.defKills === 1 ? '' : 's'}</div>
          <div class="dice">${diceGroups(r.defRoll, r.defGroups, 'def')}</div>
        </div>
        <div class="roll-side">
          <div class="roll-label">Special ${r.special.length === 1 ? 'die' : 'dice'}</div>
          <div class="dice">${special}</div>
        </div>
        <div class="roll-sum">
          Attacker ${r.attKills}${r.cancels ? ` − ${r.cancels} cancelled` : ''} → defender loses <b>${r.defLoss}</b>${attNet > r.defLoss ? ' (capped)' : ''}<br>
          Defender ${r.defKills}${r.adds ? ` + ${r.adds} special` : ''} → attacker loses <b>${r.attLoss}</b>${r.defKills + r.adds > r.attLoss ? ' (capped)' : ''}
        </div>
      </div>`;
  }

  function resultBanner() {
    if (!b.result) return '';
    let text;
    if (b.result === 'attacker') text = `Attacker wins with ${b.a} troop${b.a === 1 ? '' : 's'} left.`;
    else if (b.result === 'defender') {
      text = `Defender holds with ${b.d} troop${b.d === 1 ? '' : 's'} left.`;
      if (b.last?.bothWiped) text += ' Both sides were wiped out, so the defender keeps 1.';
    } else text = `Attacker stopped. ${b.a} attacker${b.a === 1 ? '' : 's'} pull back; defender keeps ${b.d}.`;
    const apply = b.context && !b.applied
      ? '<button class="btn btn-small" data-act="apply-map">Apply result to map</button>'
      : b.context && b.applied ? '<span class="fine">Applied to map.</span>' : '';
    return `<div class="banner banner-${b.result}">${text} ${apply}</div>`;
  }

  function logPanel() {
    if (!b.log.length) return '<p class="fine">No rounds yet. Roll a round or auto-finish.</p>';
    const hideLatest = training() && !b.result && !b.guess;
    return `<ol class="log">${b.log.map((e, i) => {
      const after = i === 0 && hideLatest ? '?' : pct(e.after, 0);
      return `<li>R${e.round} ${e.k}v${e.j}: att lost ${e.attLoss}, def lost ${e.defLoss} → ${e.a}v${e.d} (${pct(e.before, 0)} → ${after})</li>`;
    }).join('')}</ol>`;
  }

  function trainingPanel() {
    const t = state.training;
    const acc = t.attempts ? Math.round((100 * t.hits) / t.attempts) : 0;
    const close = t.attempts ? Math.round((100 * t.close) / t.attempts) : 0;
    return `
      <div class="training">
        <label class="switch">
          <input type="checkbox" data-act="training" ${training() ? 'checked' : ''}>
          <span>Guess the odds first</span>
        </label>
        ${training() || t.attempts ? `
          <div class="train-stats">
            ${t.attempts ? `${t.hits}/${t.attempts} right (${acc}%) · within one bucket ${close}% · streak ${t.streak} (best ${t.best})` : 'No guesses yet.'}
            ${t.attempts ? '<button class="link" data-act="reset-stats">reset</button>' : ''}
          </div>` : ''}
      </div>`;
  }

  function diceChooser() {
    if (b.result) return '';
    const kMax = Math.min(5, b.a);
    const chosen = b.attDice ?? kMax;
    let btns = '';
    for (let k = 1; k <= kMax; k++) btns += `<button role="radio" aria-checked="${k === chosen}" data-act="dice" data-k="${k}">${k}</button>`;
    return `<div class="dice-choose"><span>Attacker dice this round</span><div class="seg seg-small">${btns}</div></div>`;
  }

  function render() {
    const over = !!b.result;
    root.innerHTML = `
      <div class="matchup">
        ${counter('att', b.a, 'Attacker')}
        <div class="vs">vs</div>
        ${counter('def', b.d, 'Defender')}
      </div>
      ${b.context ? `<p class="context">From the map: ${esc(b.context.label)}${b.context.situation ? ` · ${esc(b.context.situation)}, defender rolls ${b.context.specialDice} special ${b.context.specialDice === 1 ? 'die' : 'dice'}` : ''}</p>` : ''}
      ${specialDiceControl(rules().specialDice, b.context?.specialDice != null ? 'set by the map; change it to compare' : '')}
      ${oddsPanel()}
      ${diceChooser()}
      <div class="actions">
        <button class="btn btn-primary" data-act="roll" ${over ? 'disabled' : ''}>Roll round</button>
        <button class="btn" data-act="auto" ${over ? 'disabled' : ''}>Auto-finish</button>
        <button class="btn" data-act="stop" ${over || !b.round ? 'disabled' : ''}>Stop attacking</button>
        <button class="btn" data-act="reset" ${b.round ? '' : 'disabled'}>Reset</button>
      </div>
      ${resultBanner()}
      ${lastRollPanel()}
      ${trainingPanel()}
      <h2 class="sub">Battle log</h2>
      ${logPanel()}
      <p class="fine">Numbers are troops in the fight. The troop that stays behind is not counted.</p>`;
  }

  // ----- events ------------------------------------------------------------
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'inc' || act === 'dec') {
      const delta = act === 'inc' ? 1 : -1;
      if (el.dataset.side === 'att') setup(b.a + delta, b.d, b.round ? null : b.context);
      else setup(b.a, b.d + delta, b.round ? null : b.context);
      return;
    }
    if (act === 'special-dice') {
      const n = Number(el.dataset.value);
      if (b.context?.specialDice != null) { b.context = { ...b.context, specialDice: n }; b.guess = null; render(); } else setRule('specialDice', n);
      return;
    }
    if (act === 'roll') { rollOne(); render(); }
    if (act === 'auto') { b.attDice = null; while (!b.result) rollOne(); render(); }
    if (act === 'stop') { b.result = 'stopped'; render(); }
    if (act === 'reset') setup(b.startA, b.startD, b.context);
    if (act === 'guess') guess(Number(el.dataset.bucket));
    if (act === 'dice') { b.attDice = Number(el.dataset.k) === Math.min(5, b.a) ? null : Number(el.dataset.k); render(); }
    if (act === 'reset-stats') {
      Object.assign(state.training, { attempts: 0, hits: 0, close: 0, streak: 0, best: 0 });
      save();
      render();
    }
    if (act === 'apply-map' && b.context) {
      emit('apply-battle', { context: { ...b.context, startA: b.startA }, result: b.result, a: b.a, d: b.d, bothWiped: !!b.last?.bothWiped });
      b.applied = true;
      render();
    }
  });

  root.addEventListener('change', (e) => {
    const el = e.target;
    if (el.dataset.act === 'training') {
      state.training.enabled = el.checked;
      save();
      render();
      return;
    }
    if (el.matches('input[type=number]')) {
      const v = clamp(parseInt(el.value, 10) || MIN, MIN, MAX);
      if (el.dataset.side === 'att') setup(v, b.d);
      else setup(b.a, v);
    }
  });

  on('rules', () => {
    b.guess = null;
    render();
  });

  render();
  return { load: (a, d, context) => setup(a, d, context) };
}
