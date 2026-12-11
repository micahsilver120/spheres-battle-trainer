// AI vs AI games for playtesting and balance. No browser needed.
//   node tools/simulate.mjs --games 200 --board original --factions 4
// Writes reports/simulation-<board>-<factions>f.md with win rates by start location, by AI
// style (how eager to attack), card impact, attack results by situation, and space value.
import { mkdirSync, writeFileSync } from 'node:fs';
import { newGame, applyAction, activeFaction, aiAction, ownerOf, playerOf } from '../js/engine/index.js';
import { getBoard } from '../js/board.js';
import { CARD_TYPES } from '../js/engine/card-types.js';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((a) => a.trim().split(/\s+/)));
const GAMES = Number(args.games || 200);
const BOARD = args.board || 'original';
const FACTIONS = Number(args.factions || 4);
const SEED = Number(args.seed || 1);

// AI styles: the lowest win chance at which each will attack.
const STYLES = { cautious: 0.75, steady: 0.6, bold: 0.45 };
const STYLE_NAMES = Object.keys(STYLES);

const B = getBoard(BOARD);
const stats = {
  games: 0, ties: 0, rounds: 0, steps: 0,
  start: {}, // capital -> { games, wins }
  style: Object.fromEntries(STYLE_NAMES.map((s) => [s, { games: 0, wins: 0 }])),
  cards: {}, // kind -> { plays, byWinner }
  attacks: {}, // situation -> { n, won, attLost, defLost }
  spaces: {}, // territory -> { winnerHeld, held }
  winnerSpheres: 0,
};
const bump = (o, k, init) => (o[k] ??= structuredClone(init));

function play(seed) {
  const players = Array.from({ length: FACTIONS }, (_, i) => i);
  const g = newGame({ players, seed, board: BOARD });
  const starts = Object.keys(g.cardHolder).sort((a, b) => g.cardHolder[a] - g.cardHolder[b]);
  const style = players.map((f) => STYLE_NAMES[(seed + f) % STYLE_NAMES.length]);
  const all = () => true;
  const plays = [];
  let battle = null;
  for (let i = 0; i < 100000; i++) {
    if (g.phase === 'over') break;
    if (g.phase === 'actions' && !g.turn && !g.stack.length) { activeFaction(g); continue; }
    const f = g.phase === 'actions' ? g.turn?.faction : g.phase === 'battle' ? g.battle.attacker : null;
    const a = aiAction(g, all, { minOdds: STYLES[style[f ?? 0]] });
    if (!a) throw new Error(`stuck in ${g.phase}`);
    if (a.type === 'card') plays.push({ kind: g.cards.hands[a.player].find((c) => c.id === a.card).kind, player: a.player });
    applyAction(g, a);
    stats.steps++;
    if (a.type === 'attack' && g.battle) {
      battle = { sit: g.battle.situation, to: g.battle.to, attacker: g.battle.attacker, att0: g.battle.att, def0: g.battle.startDef, from: g.battle.from };
    }
    if (battle && g.phase !== 'battle') {
      const s = bump(stats.attacks, battle.sit, { n: 0, won: 0, attUnits: 0, defUnits: 0 });
      s.n++; s.attUnits += battle.att0; s.defUnits += battle.def0;
      if (ownerOf(g, battle.to) === battle.attacker) s.won++;
      battle = null;
    }
  }
  if (g.phase !== 'over') throw new Error('game did not finish');
  const w = g.winner;
  stats.games++; stats.rounds += g.round;
  if (w.winnerFaction === null) { stats.ties++; }
  players.forEach((f) => {
    const won = w.winnerFaction === f;
    const st = bump(stats.start, starts[f], { games: 0, wins: 0 }); st.games++; if (won) st.wins++;
    stats.style[style[f]].games++; if (won) stats.style[style[f]].wins++;
  });
  for (const p of plays) {
    const c = bump(stats.cards, p.kind, { plays: 0, byWinner: 0 });
    c.plays++;
    if (w.winnerFaction !== null && playerOf(g, w.winnerFaction) === p.player) c.byWinner++;
  }
  for (const t of B.territories) {
    const s = bump(stats.spaces, t.id, { held: 0, winnerHeld: 0 });
    const o = ownerOf(g, t.id);
    if (o !== null) s.held++;
    if (o !== null && o === w.winnerFaction) s.winnerHeld++;
  }
  if (w.winnerFaction !== null) stats.winnerSpheres += w.standings.find((r) => r.faction === w.winnerFaction).spheres;
}

const t0 = Date.now();
for (let i = 0; i < GAMES; i++) {
  play(SEED + i);
  if ((i + 1) % 25 === 0) process.stdout.write(`${i + 1}/${GAMES} games\r`);
}
const secs = ((Date.now() - t0) / 1000).toFixed(1);

// ----- report -------------------------------------------------------------------
const pct = (a, b) => (b ? `${((100 * a) / b).toFixed(0)}%` : '–');
const fair = 1 / FACTIONS;
const name = (id) => B.SPACES.get(id)?.capital || B.SPACES.get(id)?.name || id;
const lines = [];
lines.push(`# AI vs AI: ${B.id} board, ${FACTIONS} factions, ${GAMES} games`, '');
lines.push(`Ran in ${secs}s. Average game ${(stats.rounds / stats.games).toFixed(1)} rounds; ${stats.ties} ties (bonus rounds). A winner holds ${(stats.winnerSpheres / Math.max(1, stats.games - stats.ties)).toFixed(1)} spheres on average. A fair share of wins is ${(100 * fair).toFixed(0)}%.`, '');
lines.push('Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.', '');

lines.push('## Start locations', '', '| Start | Games | Wins | Win rate |', '|---|---:|---:|---:|');
for (const [id, s] of Object.entries(stats.start).sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games)) {
  lines.push(`| ${name(id)} | ${s.games} | ${s.wins} | ${pct(s.wins, s.games)} |`);
}
lines.push('', '## Attacking style', '', '| Style | Attacks at odds of | Games | Win rate |', '|---|---:|---:|---:|');
for (const s of STYLE_NAMES) lines.push(`| ${s} | ${(STYLES[s] * 100).toFixed(0)}%+ | ${stats.style[s].games} | ${pct(stats.style[s].wins, stats.style[s].games)} |`);

lines.push('', '## Attacks by situation', '', '| Situation | Attacks | Taken | Avg attackers | Avg defenders |', '|---|---:|---:|---:|---:|');
for (const [sit, s] of Object.entries(stats.attacks)) lines.push(`| ${sit} | ${s.n} | ${pct(s.won, s.n)} | ${(s.attUnits / s.n).toFixed(1)} | ${(s.defUnits / s.n).toFixed(1)} |`);

lines.push('', '## Special cards', '', 'Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.', '', '| Card | Plays | By the winner |', '|---|---:|---:|');
for (const [k, c] of Object.entries(stats.cards).sort((a, b) => b[1].byWinner / b[1].plays - a[1].byWinner / a[1].plays)) {
  lines.push(`| ${CARD_TYPES[k].name} | ${c.plays} | ${pct(c.byWinner, c.plays)} (${(100 * fair).toFixed(0)}%) |`);
}
const never = Object.keys(CARD_TYPES).filter((k) => !stats.cards[k]);
if (never.length) lines.push('', `Never played by the AI: ${never.map((k) => CARD_TYPES[k].name).join(', ')}. (The AI doesn't use every card yet.)`);

lines.push('', '## Space value', '', 'How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.', '', '| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |', '|---|---|---:|:-:|:-:|---:|---:|');
const rows = Object.entries(stats.spaces).sort((a, b) => b[1].winnerHeld - a[1].winnerHeld);
for (const [id, s] of rows) {
  const t = B.SPACES.get(id);
  lines.push(`| ${t.name}${t.capital ? ' ★' : ''} | ${B.SPHERE_BY_ID[t.sphere].name} | ${t.value} | ${t.oil ? '●' : ''} | ${t.poi ? '●' : ''} | ${pct(s.held, stats.games)} | ${pct(s.winnerHeld, stats.games)} |`);
}
mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });
const file = new URL(`../reports/simulation-${B.id}-${FACTIONS}f.md`, import.meta.url);
writeFileSync(file, `${lines.join('\n')}\n`);
console.log(`\n${GAMES} games in ${secs}s → reports/simulation-${B.id}-${FACTIONS}f.md`);
