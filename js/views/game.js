// Hotseat play: several people share one device and take turns. The engine in js/engine/
// enforces the rules; this view draws the board, highlights legal moves, runs battles and
// lets each player play special cards from their own (hidden) hand.
import { createSolver, DEFAULT_RULES } from '../combat.js';
import { getBoard } from '../board.js';
import { BOARD_LIST, DEFAULT_BOARD } from '../boards/index.js';
import { FACTIONS } from '../factions.js';
import {
  newGame, cloneState, activeFaction, legalActions, applyAction, movable, unitsOn, ownerOf,
  standings, summary, mobilizationCount, factionsPerPlayer, roundsFor, canAct, playerOf, handSize,
  factionName, playerName, cardOptions, cardFactions, cardFields, checkCard, discardOptions,
  roundResult, CARD_TYPES, aiAction, spaceValue, mobilizingFaction, spacesOf, playerPlaces, aiPause,
} from '../engine/index.js';
import { LEVEL_RATINGS } from '../engine/level-ratings.js';
import { levelOnBoard, isNetLevel } from '../engine/search.js';
import { stepIns } from '../engine/choices.js';
import { isOwner } from '../online/owner.js';
import { recordGame, recordPastGame, excludeGame, findProfile, eloOf, leaderboard, recordVsAI, exportJson, isPlaceholder, linkUser, profileOfUser, addPerson, setEmail, mergeProfiles, db as profileDb, saveDb } from '../profiles.js';
import { createRoom, joinRoom, pushGame, leaveRoom, roomFull, cleanCode, localTransport } from '../online/rooms.js';
import { cloudConfigured, initCloud, onUser, currentUser, signIn, signOut, syncToCloud, cloudRating, firestoreTransport } from '../online/cloud.js';
import { boardSvg } from './board-svg.js';
import { icon } from './map-symbols.js';
import { state, save } from '../store.js';
import { esc, pct, num1, clamp } from '../ui.js';

const ZOOMS = [1, 1.5, 2, 3];

// A card's name that shows the card's text on hover (or a tap: it can take focus).
const cardRef = (kind) => { const c = CARD_TYPES[kind]; return c ? `<span class="card-ref" tabindex="0" data-tip="${esc(c.text)}">${esc(c.name)}</span>` : ''; };
const KIND_BY_NAME = new Map(Object.entries(CARD_TYPES).map(([k, c]) => [esc(c.name), k]));
const CARD_NAMES = new RegExp(`\\b(${[...KIND_BY_NAME.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[-]/g, '\\-')).join('|')})\\b`, 'g');
/** Escaped text with every card name in it made a cardRef. */
const withCardRefs = (html) => html.replace(CARD_NAMES, (n) => cardRef(KIND_BY_NAME.get(n)));
// One floating box for the card text, kept inside the screen.
let tipFor = null; let tipAt = null; let tipWatch = 0;
function showCardTip(el) {
  tipFor = el; tipAt = el.getBoundingClientRect();
  // The page is redrawn as the game goes on: follow the same card name, or close when it's gone.
  clearInterval(tipWatch);
  tipWatch = setInterval(() => {
    if (tipFor.isConnected) { tipAt = tipFor.getBoundingClientRect(); return; }
    const r = tipAt; // where it was: a removed element has no place of its own
    const now = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest?.('.card-ref');
    if (now && now.dataset.tip === tipFor.dataset.tip) tipFor = now; else hideCardTip();
  }, 300);
  let tip = document.getElementById('card-tip');
  if (!tip) { tip = document.createElement('div'); tip.id = 'card-tip'; tip.setAttribute('role', 'tooltip'); document.body.append(tip); }
  tip.textContent = el.dataset.tip; tip.hidden = false;
  const r = el.getBoundingClientRect(); const w = tip.offsetWidth; const h = tip.offsetHeight;
  tip.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
  tip.style.top = `${r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6}px`;
}
const hideCardTip = () => { clearInterval(tipWatch); tipFor = null; const tip = document.getElementById('card-tip'); if (tip) tip.hidden = true; };
if (typeof document !== 'undefined' && !globalThis.__cardTips) {
  globalThis.__cardTips = true;
  document.addEventListener('mouseover', (e) => { const el = e.target.closest?.('.card-ref'); if (el) showCardTip(el); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest?.('.card-ref') && !e.relatedTarget?.closest?.('.card-ref')) hideCardTip(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest?.('.card-ref'); if (el) showCardTip(el); else hideCardTip(); });
  document.addEventListener('focusout', (e) => { if (e.target.closest?.('.card-ref')) hideCardTip(); });
  document.addEventListener('scroll', hideCardTip, true);
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.card-ref')) hideCardTip(); });
}
const GAME_VERSION = 2;
const MAX_UNDO = 30;
// Actions that reveal something random or hidden: they can't be undone.
const NO_UNDO = new Set(['roll', 'round', 'card', 'resolveCard', 'desperate']);
// Original board: the network at four strengths. Updated board: the plain search (no network for it).
const AI_LEVELS = [['nn-low', 'Easy'], ['nn-medium', 'Medium'], ['nn-high', 'Hard'], ['nn', 'Expert'], ['low', 'Easy'], ['medium', 'Medium'], ['high', 'Hard']];
// The neural AI has only learned the original board.
const levelsFor = (board) => AI_LEVELS.filter(([v]) => levelOnBoard(v, board) === v);
const levelElo = (v) => `${LEVEL_RATINGS.measured && !LEVEL_RATINGS.estimated?.includes(v) ? '' : '~'}${LEVEL_RATINGS[v]}`;
// Cards whose effect doesn't depend on which of your factions plays them (the target is chosen instead).
const ANY_FACTION_CARDS = new Set(['armsRace', 'conspiracy', 'diplomacy', 'revolution', 'intercept', 'sparkUnrest']);
const AI_SPEEDS = [{ label: 'Slow', ms: 1100 }, { label: 'Normal', ms: 450 }, { label: 'Fast', ms: 60 }];
const WHEN = {
  own: 'Your turn', place: 'When you place units', mobilize: 'Mobilization', mobStart: 'Start of mobilization',
  declare: 'Declaring an attack', defend: 'Attack on your territory', combat: 'Battle round',
  opponent: 'Opponent\'s turn', response: 'Answer a card', 'mobilize|own': 'Mobilization or your turn',
};
const FACE = { cancel: '⛨', kill: '✕', blank: '·' };
// What players may see during a game, chosen at setup (practice games can show more).
const INFO = [
  { key: 'odds', label: 'Attack odds', def: true },
  { key: 'deckFactions', label: 'Turn cards left for each faction', def: false },
  { key: 'hands', label: 'How many special cards each player holds', def: true },
  { key: 'scores', label: 'Score table and production tracker', def: true },
  { key: 'log', label: 'Game log', def: true },
];
const infoDefaults = () => Object.fromEntries(INFO.map((i) => [i.key, i.def]));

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
      v: GAME_VERSION, zoom: 0, g: null, draft: null, colors: null,
      setup: { board: DEFAULT_BOARD, players: 4, perPlayer: 2, names: [], colors: [] },
    };
  }
  let G = state.game; // while in an online room, G is the room's game instead (see enterRoom)
  let undo = []; // earlier states this session
  let redo = []; // states undone in a game against the AI, newest last
  let aiActing = false;
  // One person against the AI on this device: undo and redo as far as you like (the game is then not rated).
  let from = null; // selected source space
  let target = null; // selected target space
  let amount = null; // unit count for a move, annex or move-in
  let placeStep = 1; // units placed per tap during mobilization
  let attDice = null; // chosen dice for the next battle round (null = most)
  let defDice = null;
  let error = '';
  let forfeit = null; // giving up, being confirmed: { p, step }: 0 = who, 1 and 2 = the two confirmations
  let viewer = null; // player whose hand is shown
  let lastActivePlayer = null;
  let cardPlay = null; // { player, cardId, faction, params, skipped }
  let dealPick = null; // Diplomacy deal being chosen: { keep: [ids], give: { player: id } }
  let passPlace = false; // passing with Infrastructure: choose where its unit goes

  const B = () => getBoard(G.g ? G.g.board : (G.draft ? G.draft.board : G.setup.board));
  const setupFactions = () => G.setup.players * G.setup.perPlayer;
  const colorsNow = () => G.colors || setupColors();
  const pal = () => colorsNow().map((i) => FACTIONS[i]);
  const fColor = (f) => FACTIONS[colorsNow()[f]];
  const chip = (f) => `<span class="fchip" style="--c:${fColor(f).color}"></span>`;
  const facName = (g, f) => `${chip(f)}<b>${esc(factionName(g, f))}</b>`;
  const pName = (g, p) => esc(playerName(g, p));

  function persist() { if (online) pushShared(); else save(); }

  // ----- online rooms -------------------------------------------------------------
  // The parts of G every device shares. View settings (zoom, AI speed) stay per device.
  const SHARED = ['colors', 'info', 'draft', 'g', 'types', 'levels', 'rec', 'humanWindow', 'passes', 'ready', 'goOn'];
  let online = null; // { t, code, room, seat, v, chain, unsub }
  let localG = null; // this device's own game, kept while in a room
  let localT = null;
  let cloudT = null;
  let onlineError = '';
  let past = null; // the "Add a finished game" form: { each, seats: [{ who, name, email }], error, saved, text }
  let editing = null; // whose email is being typed: { id, email, error }
  let setupError = '';
  let ratingsOpen = false;
  let owner = false; // signed in as the site's owner: only they see Ratings and people's emails
  const useLocalRooms = new URLSearchParams(location.search).has('local-rooms');
  const transport = () => (useLocalRooms ? (localT ??= localTransport()) : cloudConfigured() ? (cloudT ??= firestoreTransport()) : null);
  if (useLocalRooms) window.soiOnline = () => ({ online, G }); // test mode only: for checking sync
  const isHostMe = () => Boolean(online && online.room.host === online.t.me()?.id);

  // Online games you're in, kept on this device so you can step out and come back.
  const MY_ROOMS = 'soi-my-rooms';
  const myRooms = () => { try { return JSON.parse(localStorage.getItem(MY_ROOMS)) || []; } catch { return []; } };
  const saveMyRooms = (list) => localStorage.setItem(MY_ROOMS, JSON.stringify(list.slice(0, 12)));
  function rememberRoom(room, extra = {}) {
    const list = myRooms().filter((x) => x.code !== room.code);
    const old = myRooms().find((x) => x.code === room.code) || {};
    saveMyRooms([{ ...old, code: room.code, names: room.seats.map((x) => x.name), at: Date.now(), ...extra }, ...list]);
  }
  const forgetRoom = (code) => saveMyRooms(myRooms().filter((x) => x.code !== code));
  function myRoomsPanel() {
    const list = myRooms().filter((x) => !online || x.code !== online.code);
    if (!list.length || !transport()?.me()) return '';
    const rows = list.map((x) => `<div class="row"><span><b class="room-code">${esc(x.code)}</b> ${esc((x.names || []).join(', '))}${x.over ? ' <span class="fine">(finished)</span>' : ''}</span>
      <span class="row-r"><button class="btn btn-small btn-primary" data-act="online-return" data-code="${esc(x.code)}">${x.over ? 'View' : 'Return'}</button>
      <button class="btn btn-small" data-act="online-forget" data-code="${esc(x.code)}">Remove</button></span></div>`).join('');
    return `<div class="panel"><div class="mp-title">Your online games</div>${rows}
      <p class="fine">They stay saved online while you play something else here. Your game on this device is kept too.</p></div>`;
  }

  function enterRoom(t, room, seat) {
    if (!online) localG = G;
    G = { v: GAME_VERSION, zoom: localG.zoom, aiSpeed: localG.aiSpeed, setup: { ...localG.setup }, g: null, draft: null, colors: null };
    online?.unsub?.();
    online = { t, code: room.code, room, seat, v: -1, chain: Promise.resolve(), unsub: null };
    online.unsub = t.watch(room.code, (r) => applyRoom(r));
    sessionStorage.setItem('soi-online-room', room.code);
    rememberRoom(room);
    viewer = seat; undo = []; redo = []; resetSelection(); cardPlay = null;
    applyRoom(room);
  }

  function leaveOnline() {
    if (!online) return;
    forfeit = null;
    online.unsub?.();
    if (online.room.status === 'lobby') { leaveRoom(online.t, online.code).catch(() => {}); forgetRoom(online.code); }
    online = null;
    G = localG || state.game;
    localG = null;
    sessionStorage.removeItem('soi-online-room');
    viewer = null; undo = []; redo = []; resetSelection(); cardPlay = null;
  }

  // A newer version of the room arrived: take its game.
  function applyRoom(room) {
    if (!online || !room) return;
    online.room = room;
    if (room.v > online.v) {
      online.v = room.v;
      if (room.game && room.game === online.lastPushed) { /* our own change coming back */ } else if (room.game) {
        const gm = JSON.parse(room.game);
        const before = G.g ? `${G.g.log.length}|${G.g.phase}` : '';
        for (const k of SHARED) G[k] = gm[k] ?? null;
        if (G.g?.phase === 'over' && !myRooms().find((x) => x.code === room.code)?.over) rememberRoom(room, { over: true });
        if (!G.g || `${G.g.log.length}|${G.g.phase}` !== before) { resetSelection(); error = ''; if (cardPlay?.player !== online.seat) cardPlay = null; }
        undo = [];
        // My forfeit was overtaken by someone else's move: give up in the newer game.
        if (online.gaveUp && G.g && G.g.phase !== 'over' && !hasForfeited(online.seat)) doForfeit(online.seat);
      }
    }
    if (root.isConnected) render();
  }

  // Send this device's change. Changes go one at a time; if another device saved first,
  // take theirs (our change is dropped, which only happens if two people act at once).
  function pushShared() {
    if (online.queued) return;
    online.queued = true;
    online.chain = online.chain.then(async () => {
      online.queued = false;
      const game = Object.fromEntries(SHARED.map((k) => [k, G[k] ?? null]));
      online.lastPushed = JSON.stringify(game);
      try {
        const r = await pushGame(online.t, online.code, game, online.v, G.g || G.draft ? 'playing' : online.room.status);
        if (r) { online.v = r.v; online.room = r; } else {
          // Someone else saved first: always take theirs, so every device ends up the same.
          console.warn('Online move not saved (another change came first); taking the shared game.');
          online.v = -1;
          online.lastPushed = null;
          applyRoom(await online.t.get(online.code));
        }
      } catch (e) { onlineError = `Couldn't save the move online: ${e.message}`; render(); }
    });
  }

  // Who may act now: a seat number, 'any' (answering a card), 'host' (drawing turn cards).
  function controller() {
    if (G.draft) return G.draft.players[G.draft.picks.length];
    const g = G.g;
    if (!g || g.phase === 'over') return null;
    if (g.cards.deal) return g.cards.deal.player;
    if (g.stack.length) return 'any';
    if (awaitingDraw(g)) return 'host';
    if (g.phase === 'battle') return playerOf(g, g.battle.attacker);
    const f = currentFaction(g);
    return f === null ? null : playerOf(g, f);
  }

  function mayAct(a, el) {
    if (!online || a.startsWith('online-') || ['zoom', 'export-games', 'hide-hand', 'ai-speed', 'save-game', 'new', 'abandon'].includes(a)) return true; // stepping out is always yours
    const me = online.seat;
    const g = G.g;
    if (a.startsWith('forfeit')) return true; // giving up is always yours
    if (hasForfeited(me)) return a === 'draw' && isHostMe(); // an AI plays for you now
    if (a === 'view-hand') return Number(el.dataset.p) === me;
    if (a === 'play-card' || a === 'discard') return true; // from my own hand; the rules check the timing
    if (a.startsWith('cp-') || a === 'cancel-target') return cardPlay?.player === me || controller() === me;
    if (a === 'resolve-card' || a === 'mob-continue' || a === 'go-on') return true;
    if (a === 'sf-split' || a === 'round-ready') return Number(el.dataset.p) === me;
    if (g?.phase === 'battle' && a === 'resolve' && isAI(playerOf(g, g.battle.attacker))) return playerOf(g, g.battle.defender) === me;
    const c = controller();
    return c === me || c === 'any' || (c === 'host' && isHostMe());
  }

  // ----- online: screens ------------------------------------------------------------
  function onlineBar() {
    return online ? `<p class="fine">Online room <b>${online.code}</b> · you are ${esc(online.room.seats[online.seat]?.name || '')}.</p>` : '';
  }

  function lobbyPanel() {
    const r = online.room;
    const host = isHostMe();
    const seatRow = (s, p) => `<li>${chipsFor(p, r)} ${s.type === 'ai' ? `${esc(s.name)} <span class="fine">AI ${AI_LEVELS.find(([v]) => v === s.level)?.[1] || ''}</span>`
      : s.id ? `<b>${esc(s.name)}</b>${p === online.seat ? ' <span class="fine">(you)</span>' : ''}${s.id === r.host ? ' <span class="fine">host</span>' : ''}` : '<span class="fine">open seat: waiting for someone to join</span>'}</li>`;
    return `<div class="panel"><div class="mp-title">Online game</div>
      <p>Room code <b class="room-code">${r.code}</b></p>
      <p class="fine">Others open this site, go to the Game tab, and join with this code${useLocalRooms ? ' (test mode: another tab of this browser, with ?local-rooms in the address)' : ''}.</p>
      <ol class="seat-list">${r.seats.map(seatRow).join('')}</ol>
      ${onlineError ? `<p class="error">${esc(onlineError)}</p>` : ''}
      <div class="actions">${host ? `<button class="btn btn-primary" data-act="online-start" ${roomFull(r) ? '' : 'disabled'}>Start the game</button>` : '<span class="fine">The host starts the game when every seat is taken.</span>'}
        <button class="btn" data-act="online-leave">Leave</button></div></div>`;
  }

  function chipsFor(p, r) {
    const colors = r.setup?.colors || [];
    const n = r.seats.length * (r.setup?.perPlayer || 1);
    return Array.from({ length: n }, (_, f) => f).filter((f) => f % r.seats.length === p)
      .map((f) => `<span class="fchip" style="--c:${FACTIONS[colors[f] ?? f]?.color || '#888'}"></span>`).join('');
  }

  // The "Play online" part of the setup screen.
  function onlineSetup() {
    const t = transport();
    if (!t) {
      return `<details class="infoset"><summary>Play online</summary>
        <p class="fine">Online rooms and account backup need the one-time Firebase setup (see FIREBASE.md in the project). Until then, games and ratings are kept on this device.</p></details>`;
    }
    const me = t.me();
    const account = t.kind === 'local'
      ? `<div class="row"><span class="fine">Test mode: rooms are shared between tabs of this browser. Your name here</span><input class="name-input" type="text" maxlength="16" value="${esc(me.name)}" data-act="online-name" aria-label="Your name"></div>`
      : me ? `<p class="fine">Signed in as <b>${esc(me.name)}</b>. Your games and rating are backed up. <button class="link" data-act="online-signout">Sign out</button></p>`
        : '<div class="actions"><button class="btn btn-primary" data-act="online-signin">Sign in with Google</button></div><p class="fine">Signing in backs up your games and rating, and lets you play online.</p>';
    const rooms = me ? `<div class="actions"><button class="btn" data-act="online-create">Host this setup online</button></div>
      <div class="row"><input class="name-input" type="text" maxlength="6" placeholder="Room code" data-act="online-code" aria-label="Room code" value="${esc(joinCode)}">
        <button class="btn" data-act="online-join">Join</button></div>
      <p class="fine">Hosting uses the players set above: you take seat 1, other Human seats are open for people to join, AI seats are played by your device.</p>` : '';
    return `<details class="infoset" open><summary>Play online</summary>${account}${rooms}${onlineError ? `<p class="error">${esc(onlineError)}</p>` : ''}</details>${myRoomsPanel()}`;
  }
  let joinCode = '';
  let loadError = '';
  let pendingLoad = null; // a saved game read from a file, waiting for the seat choice

  async function hostRoom() {
    const t = transport();
    const s = G.setup;
    const seatTypes = Array.from({ length: s.players }, (_, p) => (p > 0 && isAISetup(p) ? { type: 'ai', level: levelOnBoard(s.levels?.[p] || 'medium', s.board) } : { type: 'human' }));
    const names = Array.from({ length: s.players }, (_, p) => (s.names[p] || '').trim() || `AI ${p + 1}`);
    const room = await createRoom(t, seatTypes, names, { board: s.board, perPlayer: s.perPlayer, colors: setupColors().slice(), info: { ...infoDefaults(), ...(s.info || {}) } });
    enterRoom(t, room, 0);
  }

  async function joinByCode(code) {
    const t = transport();
    const { room, seat } = await joinRoom(t, code);
    enterRoom(t, room, seat);
  }

  // Host: deal start cards to the people and AIs in the room.
  function startRoom() {
    const r = online.room;
    G.setup = {
      ...G.setup, board: r.setup.board, players: r.seats.length, perPlayer: r.setup.perPlayer, colors: r.setup.colors,
      names: r.seats.map((x) => x.name), types: r.seats.map((x) => x.type), levels: r.seats.map((x) => x.level || 'medium'), info: r.setup.info,
    };
    deal();
  }

  // Back up finished games and the signed-in person's rating.
  function backup() {
    const u = currentUser();
    if (!u || !cloudConfigured()) return;
    syncToCloud(profileDb, profileOfUser(u.id)).then(() => saveDb()).catch((e) => console.warn('Backup failed', e));
  }

  // Signing in links this account to its local profile (by account, email or name; made if needed),
  // takes the saved rating if it has more games, and backs up what's here.
  async function linkAccount(u) {
    const prof = linkUser(u);
    if (!prof) return;
    try {
      const saved = await cloudRating();
      if (saved?.rating && (saved.rating.games || 0) > (prof.rating.games || 0)) prof.rating = saved.rating;
    } catch { /* offline: keep the local rating */ }
    saveDb();
    // You sit in seat 1 unless someone known was put there.
    if (!online && !isAISetup(0) && !findProfile(G.setup.names[0])) { G.setup.names[0] = prof.name; persist(); }
    backup();
    if (root.isConnected) render();
  }

  function waitingFor() {
    const c = controller();
    if (c === null || c === 'any' || c === 'host') return '';
    const g = G.g;
    return g ? playerName(g, c) : G.draft.names[c];
  }
  function resetSelection() { from = null; target = null; amount = null; attDice = null; defDice = null; passPlace = false; }

  // ----- giving up ----------------------------------------------------------------
  const hasForfeited = (p) => Boolean(G.g?.forfeits?.includes(p));
  const canForfeit = () => localHumans().filter((p) => !isAI(p) && !hasForfeited(p));
  // With other people still in it the game goes on (an AI takes the seat); otherwise it ends.
  const forfeitEnds = (p) => G.g.players - (G.g.forfeits?.length || 0) <= 2 || !humans().some((q) => q !== p);

  function forfeitPanel() {
    if (!G.g || G.g.phase === 'over') { forfeit = null; return ''; }
    const who = canForfeit();
    if (!who.length) return '';
    if (forfeit && forfeit.step && !who.includes(forfeit.p)) forfeit = null;
    if (!forfeit) return '<div class="forfeit"><button class="btn btn-danger" data-act="forfeit-open">Forfeit</button></div>';
    const stay = '<button class="btn" data-act="forfeit-cancel">Keep playing</button>';
    if (forfeit.step === 0) {
      return `<div class="forfeit panel"><div class="mp-title">Who is forfeiting?</div>
        <div class="choicelist">${who.map((p) => `<button class="btn btn-small" data-act="forfeit-who" data-p="${p}">${pName(G.g, p)}</button>`).join('')}${stay}</div></div>`;
    }
    const { p } = forfeit;
    const name = who.length > 1 ? pName(G.g, p) : 'You';
    const rated = !(G.imported && !online);
    if (forfeit.step === 1) {
      return `<div class="forfeit panel"><div class="mp-title">Forfeit this game?</div>
        <p>${name} will finish ${G.g.forfeits?.length ? 'behind everyone still playing' : 'last'}${rated ? ', and it counts for the ratings like any other game' : ''}. ${forfeitEnds(p) ? 'The game ends now.' : `The others play on, and an AI takes over ${name === 'You' ? 'your' : 'their'} factions.`}</p>
        <div class="actions">${stay}<button class="btn btn-danger" data-act="forfeit-1">Forfeit</button></div></div>`;
    }
    // The buttons swap sides, so tapping twice in the same place doesn't confirm both.
    return `<div class="forfeit panel"><div class="mp-title">Are you sure?</div>
      <p>This can't be undone.</p>
      <div class="actions"><button class="btn btn-danger" data-act="forfeit-2">Yes, forfeit</button>${stay}</div></div>`;
  }

  function doForfeit(p) {
    const end = forfeitEnds(p);
    if (!act({ type: 'forfeit', player: p, end })) return;
    if (!end) {
      G.types = G.types.map((t, q) => (q === p ? 'ai' : t));
      G.levels = Array.from({ length: G.g.players }, (_, q) => (q === p ? levelOnBoard('medium', G.g.board) : G.levels?.[q] || 'medium'));
    }
    if (online && p === online.seat) online.gaveUp = true;
    undo = []; redo = []; resetSelection(); cardPlay = null; dealPick = null; viewer = null;
    persist();
  }

  const practice = () => !online && (G.types || []).includes('ai') && humans().length === 1;

  // Apply an engine action. Returns false (and shows the reason) if it is not allowed.
  function act(action) {
    const g = G.g;
    const before = cloneState(g);
    const recLength = G.rec?.actions.length ?? 0;
    try {
      applyAction(g, action);
    } catch (e) {
      error = e.message;
      return false;
    }
    error = '';
    G.rec?.actions.push(action); // every game is kept, move by move (see profiles.js)
    if (practice()) {
      // Each of your decisions is a step back; the AI's moves in between are rewound with it.
      if (!aiActing) { undo.push({ s: before, n: recLength }); if (undo.length > 5000) undo.shift(); }
      redo = [];
    } else if (NO_UNDO.has(action.type)) undo = [];
    else { undo.push({ s: before, n: recLength }); if (undo.length > MAX_UNDO) undo.shift(); }
    persist();
    return true;
  }

  // ----- setup -----------------------------------------------------------------
  function setupColors() {
    const n = setupFactions();
    const c = (G.setup.colors || []).slice(0, n);
    // Fill gaps with unused colours.
    for (let f = 0; f < n; f++) {
      if (c[f] === undefined || c.indexOf(c[f]) !== f) c[f] = [...FACTIONS.keys()].find((i) => !c.slice(0, f).includes(i) && !c.slice(f + 1).includes(i));
    }
    G.setup.colors = c;
    return c;
  }
  function perPlayerOptions(players) {
    const [lo, hi] = factionsPerPlayer(players);
    return lo === hi ? [lo] : [lo, hi];
  }

  function setupPanel() {
    const s = G.setup;
    const opts = perPlayerOptions(s.players);
    if (!opts.includes(s.perPlayer)) s.perPlayer = opts[0];
    const n = setupFactions();
    const colors = setupColors();
    const playerRows = Array.from({ length: s.players }, (_, p) => {
      const mine = Array.from({ length: n }, (_, f) => f).filter((f) => f % s.players === p);
      return `<div class="player-setup">
        <div class="row">${isAISetup(p) ? `<input class="name-input" type="text" maxlength="16" placeholder="AI ${p + 1}" value="${esc(s.names[p] || '')}" data-act="setup-name" data-p="${p}" aria-label="Player ${p + 1} name">` : personSelect('setup-who', p, seatWho(p), `Player ${p + 1}`, { guest: `Player ${p + 1} (not rated)`, taken: s.names.slice(0, s.players).map((_, q) => (q === p || isAISetup(q) ? null : seatWho(q))) })}
          <div class="seg seg-small"><button role="radio" aria-checked="${!isAISetup(p)}" data-act="setup-type" data-p="${p}" data-v="human">Human</button><button role="radio" aria-checked="${isAISetup(p)}" data-act="setup-type" data-p="${p}" data-v="ai">AI</button></div></div>
        ${!isAISetup(p) && seatWho(p) === 'new' ? newPersonFields('setup-name', 'setup-email', p, s.names[p], s.emails?.[p]) : ''}
        ${!isAISetup(p) ? ratingBadge(s.names[p]) : ''}
        ${isAISetup(p) ? `<div class="row"><span class="fine">Strength</span><select data-act="setup-level" data-p="${p}" aria-label="AI strength">${levelsFor(s.board).map(([v, l]) => `<option value="${v}"${levelOnBoard(s.levels?.[p] || 'medium', s.board) === v ? ' selected' : ''}>${l} · Elo ${levelElo(v)}</option>`).join('')}</select></div>` : ''}
        ${mine.map((f) => `<div class="chips" role="radiogroup" aria-label="Colour">${FACTIONS.map((c, i) => `<button class="chip${colors[f] === i ? ' on' : ''}" style="--c:${c.color}" title="${c.name}" data-act="setup-color" data-f="${f}" data-i="${i}" aria-label="${c.name}"></button>`).join('')}</div>`).join('')}
      </div>`;
    }).join('');
    return `
      <div class="panel">
        <div class="mp-title">New game</div>
        <p class="fine">Make each player a person or the computer. People share this device and pass it on when a turn card shows their colour.</p>
        <div class="row"><span>Board</span>
          <select data-act="setup-board">${BOARD_LIST.map((b) => `<option value="${b.id}"${b.id === s.board ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></div>
        <div class="row"><span>Players</span>
          <div class="seg seg-small">${[2, 3, 4, 5, 6, 7, 8].map((k) => `<button role="radio" aria-checked="${k === s.players}" data-act="setup-players" data-n="${k}">${k}</button>`).join('')}</div></div>
        <div class="row"><span>Factions each</span>
          <div class="seg seg-small">${opts.map((k) => `<button role="radio" aria-checked="${k === s.perPlayer}" data-act="setup-per" data-n="${k}">${k}</button>`).join('')}</div></div>
        <details class="infoset"><summary>What players can see</summary>
          ${INFO.map((i) => {
            const on = (s.info || infoDefaults())[i.key];
            return `<div class="row"><span>${i.label}</span><div class="seg seg-small"><button role="radio" aria-checked="${on}" data-act="setup-info" data-k="${i.key}" data-v="1">On</button><button role="radio" aria-checked="${!on}" data-act="setup-info" data-k="${i.key}" data-v="0">Off</button></div></div>`;
          }).join('')}
        </details>
        <p class="fine">${n} factions, ${roundsFor(n)} rounds. Choose who plays and pick a colour for each of their factions (picking a taken colour swaps it).</p>
        ${playerRows}
        ${myProfile() && !Array.from({ length: s.players }, (_, p) => !isAISetup(p) && seatWho(p)).includes(myProfile().id) ? `<p class="fine">You are signed in as ${esc(myProfile().name)}, but no seat is yours: this game won't count for your rating.</p>` : ''}
        ${setupError ? `<p class="error">${esc(setupError)}</p>` : ''}
        <div class="actions"><button class="btn btn-primary" data-act="deal">Deal start cards</button></div>
        ${ratingsPanel()}
        ${onlineSetup()}
        <details class="infoset"${loadError ? ' open' : ''}><summary>Load a saved game</summary>
          <p class="fine">Pick a file made with "Save this game to a file" (from a local or an online game). It carries on here as a local game on this device, from exactly where it was saved. People stay people (pass the device); AI seats stay AI. Loaded games are not rated.</p>
          <input type="file" accept=".json,application/json" data-act="load-game" aria-label="Saved game file">
          ${loadError ? `<p class="error">${esc(loadError)}</p>` : ''}</details>
      </div>`;
  }

  // ----- choosing people: known players with their email, or someone new ----------------
  const myProfile = () => profileOfUser(currentUser()?.id);
  const seatWho = (p) => findProfile(G.setup.names[p])?.id || (G.setup.names[p] || G.setup.fresh?.[p] ? 'new' : '');
  function personSelect(act, p, value, label, { guest = null, ai = false, taken = [] } = {}) {
    const me = myProfile(); const people = leaderboard().sort((a, b) => (b === me) - (a === me) || a.name.localeCompare(b.name));
    const opt = (v, t, off = false) => `<option value="${v}"${v === value ? ' selected' : ''}${off ? ' disabled' : ''}>${esc(t)}</option>`;
    return `<select class="who" data-act="${act}" data-p="${p}" aria-label="${label}">${guest ? opt('', guest) : ''}
      ${people.map((x) => opt(x.id, `${x.name}${x === me ? ' (you)' : ''}${owner && x.email ? ` · ${x.email}` : ''}`, taken.includes(x.id) && x.id !== value)).join('')}
      ${opt('new', 'New person…')}${ai ? levelsFor('original').map(([v, l]) => opt(`ai:${v}`, `${l} AI`)).join('') : ''}</select>`;
  }
  const newPersonFields = (nameAct, emailAct, p, name, email) => `<div class="row"><input class="name-input" type="text" maxlength="24" placeholder="Name" value="${esc(name || '')}" data-act="${nameAct}" data-p="${p}" aria-label="New person's name">
      <input class="name-input" type="email" maxlength="80" placeholder="Email (optional)" value="${esc(email || '')}" data-act="${emailAct}" data-p="${p}" aria-label="New person's email"></div>`;
  // Before dealing: new people get a profile, and nobody plays two seats.
  function checkSeats() {
    const s = G.setup; const seen = new Set();
    for (let p = 0; p < s.players; p++) {
      if (isAISetup(p)) continue;
      if (seatWho(p) === 'new') { if (!s.names[p]?.trim()) throw new Error('Type a name for every new person.'); if (!isPlaceholder(s.names[p])) addPerson(s.names[p], s.emails?.[p]); }
      const id = findProfile(s.names[p])?.id;
      if (id && seen.has(id)) throw new Error(`${s.names[p]} is in two seats.`);
      seen.add(id);
    }
    s.fresh = []; s.emails = [];
  }

  function isAISetup(p) { return (G.setup.types || [])[p] === 'ai'; }
  const isAI = (p) => (G.draft ? G.draft.types : G.types)?.[p] === 'ai';
  const humans = () => ((G.draft ? G.draft.types : G.types) || []).map((t, p) => (t === 'ai' ? -1 : p)).filter((p) => p >= 0);
  // People at this device: in an online room, only my seat.
  const localHumans = () => (online ? [online.seat] : humans());
  const soloHuman = () => (localHumans().length === 1 ? localHumans()[0] : null);

  function deal() {
    const s = G.setup;
    const n = setupFactions();
    G.imported = false; // a new game, whatever was played here before
    G.humanWindow = null; G.passes = null; G.ready = null; G.goOn = null; // answers given in the last game
    G.colors = setupColors().slice();
    G.info = { ...infoDefaults(), ...(s.info || {}) };
    G.draft = {
      board: s.board,
      players: Array.from({ length: n }, (_, f) => f % s.players),
      names: Array.from({ length: s.players }, (_, p) => (s.names[p] || '').trim() || (isAISetup(p) ? `AI ${p + 1}` : `Player ${p + 1}`)),
      types: Array.from({ length: s.players }, (_, p) => (isAISetup(p) ? 'ai' : 'human')),
      levels: Array.from({ length: s.players }, (_, p) => levelOnBoard(s.levels?.[p] || 'medium', s.board)),
      pile: shuffled(getBoard(s.board).CAPITALS),
      picks: [],
      ready: true, // false while the device is being passed to the next player
    };
    persist();
  }

  function draftLabel(f) {
    const d = G.draft;
    return `${chip(f)}<b>${esc(FACTIONS[G.colors[f]].name)}</b> (${esc(d.names[d.players[f]])})`;
  }

  function draftPanel() {
    const d = G.draft;
    const f = d.picks.length;
    if (isAI(d.players[f])) {
      return `<div class="panel"><div class="mp-title">Start locations</div><p>${draftLabel(f)} is choosing…</p>
        ${d.picks.length ? `<p class="fine">${d.picks.length} of ${d.players.length} chosen (hidden until everyone has picked).</p>` : ''}</div>`;
    }
    if (online && d.players[f] !== online.seat) {
      return `<div class="panel"><div class="mp-title">Start locations</div><p>${draftLabel(f)} is choosing…</p>
        ${d.picks.length ? `<p class="fine">${d.picks.length} of ${d.players.length} chosen (hidden until everyone has picked).</p>` : ''}${onlineBar()}</div>`;
    }
    if (!d.ready && localHumans().length >= 2) {
      return `<div class="panel"><div class="mp-title">Pass the device</div>
        <p>Hand it to <b>${esc(d.names[d.players[f]])}</b>, who picks a start location for ${draftLabel(f)}. Picks stay hidden until everyone has chosen.</p>
        <div class="actions"><button class="btn btn-primary" data-act="draft-ready">I'm ${esc(d.names[d.players[f]])}: show my cards</button>
        <button class="btn" data-act="abandon">${online ? 'Step out' : 'Cancel'}</button></div></div>`;
    }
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
        <p>${draftLabel(f)}: keep one card. The other goes to the bottom of the pile.</p>
        <div class="startcards">${cards.map(card).join('')}</div>
        ${d.picks.length ? `<p class="fine">${d.picks.length} of ${d.players.length} chosen (hidden until everyone has picked).</p>` : ''}
        <div class="actions"><button class="btn" data-act="abandon">${online ? 'Step out' : 'Cancel'}</button></div>
      </div>`;
  }

  function pick(id) {
    const d = G.draft;
    const cards = d.pile.slice(0, 2);
    if (!cards.includes(id)) return;
    d.pile = [...d.pile.slice(2), cards.find((c) => c !== id)];
    d.picks.push(id);
    d.ready = false;
    if (d.picks.length === d.players.length) {
      const opts = {
        players: d.players, starts: d.picks, board: d.board, seed: (Math.random() * 2 ** 32) >>> 0,
        factionNames: G.colors.map((i) => FACTIONS[i].name), playerNames: d.names,
      };
      G.g = newGame(opts);
      G.rec = { opts, actions: [] };
      G.result = null;
      G.types = d.types || d.names.map(() => 'human');
      G.levels = d.levels || d.names.map(() => 'medium');
      G.draft = null;
      G.excluded = false; G.gameId = null;
      undo = []; redo = [];
      resetSelection();
    }
    persist();
  }

  // ----- play: what is legal right now ------------------------------------------
  // A turn card waits to be drawn: nothing is legal until it is.
  const awaitingDraw = (g) => g.phase === 'actions' && !g.turn && !g.stack.length;
  const currentFaction = (g) => (awaitingDraw(g) ? null : activeFaction(g));

  function legal() {
    const g = G.g;
    return g && !awaitingDraw(g) ? legalActions(g) : [];
  }
  function actionsFrom(id) { return legal().filter((a) => a.from === id); }
  function actionTo(id) { return legal().find((a) => a.from === from && a.to === id); }

  // The card field waiting for input, or null when everything is chosen.
  function cardFieldsNow() {
    const g = G.g;
    return cardFields(g, cardPlay.player, cardPlay.cardId, cardPlay.faction, cardPlay.params);
  }
  function currentField() {
    for (const fld of cardFieldsNow()) {
      const v = cardPlay.params[fld.key];
      if (cardPlay.skipped.includes(fld.key)) continue;
      if (fld.type === 'spaces' || fld.type === 'cards') {
        if (!cardPlay.done?.includes(fld.key)) return fld;
      } else if (v === undefined) return fld;
    }
    return null;
  }

  function spaceClasses(id) {
    const g = G.g;
    if (!g) {
      const d = G.draft;
      if (d && !isAI(d.players[d.picks.length]) && (d.ready !== false || humans().length < 2) && d.pile.slice(0, 2).includes(id)) return ['reach'];
      return [];
    }
    const cls = [];
    if (cardPlay) {
      const fld = currentField();
      if (fld && (fld.type === 'space' || fld.type === 'spaces') && fld.options.includes(id)) cls.push('reach', 'reach-card');
      for (const v of Object.values(cardPlay.params)) if (v === id || (Array.isArray(v) && v.includes(id))) cls.push('from');
      return cls;
    }
    const f = currentFaction(g);
    if (g.phase === 'battle') {
      if (id === g.battle.from) cls.push('from');
      if (id === g.battle.to) cls.push('target');
      return cls;
    }
    if (f === null || isAI(playerOf(g, f))) return cls;
    if (g.phase === 'mobilize' || passPlace) {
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
    if (online && cardPlay?.player !== online.seat && controller() !== online.seat) return;
    error = '';
    if (cardPlay) {
      const fld = currentField();
      if (!fld || !fld.options.includes(id)) return;
      if (fld.type === 'space') cardPlay.params[fld.key] = id;
      else {
        const cur = cardPlay.params[fld.key] || [];
        cardPlay.params[fld.key] = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id].slice(-fld.max);
      }
      render();
      return;
    }
    const f = currentFaction(g);
    if (f === null || isAI(playerOf(g, f))) return;
    if (g.phase === 'mobilize') {
      if (ownerOf(g, id) !== f || B().SPACES.get(id).kind !== 'land') return;
      const n = Math.min(placeStep === 'all' ? Infinity : placeStep, g.mobilize.remaining);
      act({ type: 'place', to: id, units: n });
      render();
      return;
    }
    if (g.phase !== 'actions') return;
    if (passPlace) {
      if (ownerOf(g, id) !== f || B().SPACES.get(id).kind !== 'land') return;
      if (act({ type: 'pass', place: id }) && !canAct(g.turn)) act({ type: 'endTurn' });
      resetSelection();
      render();
      return;
    }
    if (from && id !== from && actionTo(id)) {
      target = id;
      const a = actionTo(id);
      amount = a.type === 'annex' ? a.min : a.max;
    } else if (id === from) {
      resetSelection();
    } else if (ownerOf(g, id) === f && actionsFrom(id).length) {
      from = id; target = null; amount = null;
    }
    render();
  }

  // ----- panels ------------------------------------------------------------------
  function deckCounts(g) {
    const counts = new Map();
    for (const f of g.deck) counts.set(f, (counts.get(f) || 0) + 1);
    const line = `${g.deck.length} left · ${g.drawn || 0} drawn`;
    if (!G.info?.deckFactions) return line;
    return `${line} ${[...counts].sort((a, b) => a[0] - b[0]).map(([f, k]) => `<span class="deckcount">${chip(f)}${k}</span>`).join('')}`;
  }

  // Always above the map: which colours belong to which player, with the active one marked.
  function playerLegend(g) {
    const active = g.phase === 'actions' && g.turn ? g.turn.faction : g.phase === 'battle' ? g.battle.attacker : g.phase === 'mobilize' ? mobilizingFaction(g) : null;
    return `<div class="player-legend">${Array.from({ length: g.players }, (_, p) => {
      const fs = g.factions.filter((x) => x.player === p).map((x) => x.id);
      const out = fs.every((f) => !spacesOf(g, f).length);
      return `<span class="pl-item${fs.includes(active) ? ' pl-active' : ''}${out ? ' pl-out' : ''}">${fs.map((f) => `<span class="fchip${spacesOf(g, f).length ? '' : ' fchip-out'}" style="--c:${fColor(f).color}" title="${esc(factionName(g, f))}"></span>`).join('')}<b>${pName(g, p)}</b>${isAI(p) ? ` <span class="fine">AI${G.levels?.[p] ? ` ${AI_LEVELS.find(([v]) => v === G.levels[p])?.[1] || ''}` : ''}</span>` : ''}</span>`;
    }).join('')}</div>`;
  }

  function header() {
    const g = G.g;
    const f = currentFaction(g);
    const phase = { mobilize: 'Mobilization', actions: 'Actions', battle: 'Battle', over: 'Game over' }[g.phase];
    let who = '';
    if (f !== null && f !== undefined) {
      const t = g.turn;
      const left = g.phase === 'actions' && t ? [
        t.actions - t.used > 0 ? `${t.actions - t.used} action${t.actions - t.used === 1 ? '' : 's'}` : '',
        t.bonusFrom ? 'sea bonus' : '',
        t.redeploys ? `${t.redeploys} redeploy${t.redeploys === 1 ? '' : 's'}` : '',
      ].filter(Boolean).join(' · ') || 'action done' : '';
      who = `<div class="turnbar" style="--c:${fColor(f).color}">
        <span class="tb-name">${facName(g, f)}</span><span class="tb-player">${pName(g, playerOf(g, f))}</span>
        ${left ? `<span class="tb-left">${left}</span>` : ''}</div>`;
    }
    const deck = (g.phase === 'actions' && g.turn) || g.phase === 'battle'
      ? `<div class="fine deckline">Turn deck: ${deckCounts(g)}</div>` : '';
    return `<div class="gamebar"><div class="fine">${g.bonusRound && g.round > g.rounds ? `Bonus round ${g.round - g.rounds} (tie for first: tied factions +3 units)` : `Round ${g.round} of ${g.rounds}`} · ${phase}</div>${who}${deck}</div>`;
  }

  function drawPanel() {
    const g = G.g;
    if (!g.deck.length) {
      return `<div class="panel"><div class="mp-title">Turn deck empty</div>
        <p>Every turn card of round ${g.round} has been played.${g.round >= g.rounds ? ' This was the last round.' : ' Next: mobilization for round ' + (g.round + 1) + '.'}</p>
        <div class="actions"><button class="btn btn-primary" data-act="draw">${g.round >= g.rounds ? 'Finish the game' : 'End the round'}</button></div></div>`;
    }
    return `<div class="panel"><div class="mp-title">Draw a turn card</div>
      <p>The turn deck is shuffled. The colour drawn takes the next turn.</p>
      <p class="deckline">${deckCounts(g)}</p>
      <div class="actions"><button class="btn btn-primary" data-act="draw">Draw turn card</button></div>
      ${humans().length < 2 ? '<p class="fine">Drawing automatically…</p>' : ''}</div>`;
  }

  function oddsBar(att, def, specialDice) {
    if (G.info && !G.info.odds) return '';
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
      ${min < max ? `<button class="link" data-act="amt-min">min ${min}</button> ` : ''}<button class="link" data-act="amt-max">max ${max}</button>`;
  }

  function turnButtons() {
    const g = G.g;
    const t = g.turn;
    if (t.used < t.actions) {
      const infra = g.cards.table.some((x) => x.card.kind === 'infrastructure' && x.faction === t.faction);
      return `<button class="btn" data-act="pass">${infra ? 'Pass (+1 unit, Infrastructure)' : 'Pass'}</button>`;
    }
    return `<button class="btn ${canAct(t) ? '' : 'btn-primary'}" data-act="end-turn">End turn</button>`;
  }

  function actionsPanel() {
    const g = G.g;
    const b = B();
    const t = g.turn;
    if (passPlace) {
      return `<div class="panel"><div class="mp-title">Pass with Infrastructure</div>
        <p>Tap one of your territories to place 1 unit.</p>
        <div class="actions"><button class="btn" data-act="cancel">Back</button></div></div>`;
    }
    const bonusNote = t.bonusFrom ? `<p class="fine">Sea bonus: the units on ${esc(b.SPACES.get(t.bonusFrom).name)} may make one more move or attack that ends on a sea zone.</p>` : '';
    if (!canAct(t)) {
      return `<div class="panel"><p>Action done. Play a card from your hand if you want to, then end the turn.</p>
        <div class="actions">${turnButtons()}</div></div>`;
    }
    if (!from) {
      return `<div class="panel">${bonusNote}<p>Tap one of your highlighted spaces to move, attack or annex from it.${t.redeploys ? ` Convoy: ${t.redeploys} free redeploy${t.redeploys === 1 ? '' : 's'} into spaces you hold.` : ''}</p>
        <div class="actions">${turnButtons()}</div></div>`;
    }
    const src = b.SPACES.get(from);
    if (!target) {
      return `<div class="panel"><div class="mp-title">From ${esc(src.name)}</div>${bonusNote}
        <p class="fine">${movable(g, from)} unit${movable(g, from) === 1 ? '' : 's'} can leave${src.kind === 'land' ? ' (1 stays)' : ''}.
        Tap a highlighted space: <span class="k-move">move</span>, <span class="k-attack">attack</span> or <span class="k-annex">annex</span>.</p>
        <div class="actions"><button class="btn" data-act="cancel">Cancel</button></div></div>`;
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
        <p class="fine">${G.info && !G.info.odds ? `${att} units can attack.` : `Odds assume all ${att} eligible units fight to the end, with no cards.`} You can stop after any round.</p>
        <div class="actions"><button class="btn btn-primary" data-act="attack">Attack</button>${cancel}</div></div>`;
    }
    const verb = a.type === 'annex' ? 'Annex' : (ownerOf(g, target) === t.faction ? 'Redeploy' : 'Move');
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

  // Dice of a rolled round: regular dice, special dice, then cards and extra dice in play order.
  function diceView(r) {
    const ig = r.ignored || { attRoll: [], defRoll: [], attSpecial: [], defSpecial: [] };
    const die = (v, off, cls = '') => `<span class="die ${cls}${off ? ' die-off' : ''}">${v}</span>`;
    const side = (s) => {
      const roll = r[`${s}Roll`].map((d, i) => die(d, ig[`${s}Roll`].includes(i))).join('');
      const spec = r[`${s}Special`].map((x, i) => die(FACE[x], ig[`${s}Special`].includes(i), 'die-s')).join('');
      const ev = r.events.filter((e) => e.side === s).map((e) => (e.type === 'special' ? die(FACE[e.face], e.ignored, 'die-s')
        : `<span class="evt">${e.type === 'kill' ? '+1 kill' : 'cancels kills'}</span>`)).join('');
      return roll + spec + ev || '<span class="fine">no dice</span>';
    };
    return `<div class="lastround">
      <div><span class="dot att"></span>${side('att')} → defender loses <b>${r.defLoss}</b></div>
      <div><span class="dot def"></span>${side('def')} → attacker loses <b>${r.attLoss}</b></div>
      <p class="fine">Special dice: ⛨ blocks a kill, ✕ is a kill. Greyed dice are ignored.</p></div>`;
  }

  // Special Forces: a person decides how many of their flexible special dice are kills.
  function forcesChooser(g, r) {
    const b = g.battle;
    return ['att', 'def'].map((side) => {
      const n = r.flexible?.[side] || 0;
      const p = playerOf(g, side === 'att' ? b.attacker : b.defender);
      if (!b.specialForces[side] || !n || isAI(p) || (online && p !== online.seat)) return '';
      const cur = r.flexKills[side];
      return `<div class="row"><span>${pName(g, p)}: Special Forces dice as kills (the rest block)</span>
        <span class="row-r seg seg-small">${Array.from({ length: n + 1 }, (_, k) => `<button data-act="sf-split" data-p="${p}" data-k="${k}" aria-checked="${k === cur}">${k}</button>`).join('')}</span></div>`;
    }).join('');
  }

  // Diplomacy played by a person: keep 2 of the drawn cards, give one to each other player.
  function dealPanel(g) {
    const d = g.cards.deal;
    const mine = !online || online.seat === d.player;
    const label = (id) => esc(CARD_TYPES[d.drawn.find((c) => c.id === id).kind].name);
    if (!mine) return `<div class="panel"><p>${pName(g, d.player)} is dealing the Diplomacy cards: ${d.drawn.map((c) => label(c.id)).join(', ')}.</p>${onlineBar()}</div>`;
    dealPick = dealPick || { keep: [], give: {} };
    const others = Array.from({ length: g.players }, (_, p) => p).filter((p) => p !== d.player);
    const need = Math.min(others.length, d.drawn.length - 2);
    const givenIds = Object.values(dealPick.give);
    const keepRow = `<div class="opt-cards">${d.drawn.map((c) => `<div class="opt-card"><button class="btn btn-small${dealPick.keep.includes(c.id) ? ' on' : ''}" data-act="deal-keep" data-v="${c.id}">${label(c.id)}</button><span class="fine">${esc(CARD_TYPES[c.kind].text)}</span></div>`).join('')}</div>`;
    let giveRows = '';
    if (dealPick.keep.length === 2) {
      const rest = d.drawn.filter((c) => !dealPick.keep.includes(c.id));
      giveRows = others.slice(0, need).map((p) => `<div class="row"><span>Give to ${pName(g, p)}</span><span class="row-r choicelist">${rest.map((c) => {
        const taken = givenIds.includes(c.id) && dealPick.give[p] !== c.id;
        return `<button class="btn btn-small${dealPick.give[p] === c.id ? ' on' : ''}" data-act="deal-give" data-p="${p}" data-v="${c.id}" ${taken ? 'disabled' : ''}>${label(c.id)}</button>`;
      }).join('')}</span></div>`).join('');
    }
    const ready = dealPick.keep.length === 2 && others.slice(0, need).every((p) => dealPick.give[p] !== undefined);
    return `<div class="panel panel-card"><div class="mp-title">Diplomacy</div>
      <p>${pName(g, d.player)} drew these cards (shown to everyone).</p>
      <p class="fine">Keep 2 (${dealPick.keep.length} of 2 chosen):</p>${keepRow}${giveRows}
      ${d.drawn.length - 2 > need ? '<p class="fine">Cards nobody else gets go to your hand too.</p>' : ''}
      <div class="actions"><button class="btn btn-primary" data-act="deal-done" ${ready ? '' : 'disabled'}>Deal the cards</button></div></div>`;
  }

  // A rolled round waits until each person in the battle says they're done playing cards.
  // A card played changes the key, so everyone gets to answer it.
  const roundKey = (g) => `${battleKey(g)}|${g.battle.rounds}|${JSON.stringify(g.battle.pending).length}`;
  function confirmers(g) {
    const b = g.battle;
    return [...new Set([playerOf(g, b.attacker), playerOf(g, b.defender)])].filter((p) => !isAI(p));
  }
  const readyList = (g) => (G.ready?.key === roundKey(g) ? G.ready.players : []);
  function readyRow(g) {
    const who = confirmers(g);
    const done = readyList(g);
    if (!who.length) return '';
    const items = who.map((p) => {
      if (done.includes(p)) return `<span class="fine">✓ ${pName(g, p)} is done</span>`;
      if (online && p !== online.seat) return `<span class="fine">Waiting for ${pName(g, p)}…</span>`;
      return `<button class="btn btn-primary" data-act="round-ready" data-p="${p}">${who.length > 1 ? `${pName(g, p)}: done, apply losses` : 'Apply losses'}</button>`;
    }).join(' ');
    return `${who.length > 1 ? '<p class="fine">Both sides confirm before the losses are applied.</p>' : ''}<div class="actions">${items}</div>`;
  }

  // A battle someone else is fighting (online): where, how many, and every roll.
  function watchBattlePanel(g) {
    const b = g.battle;
    const S = B().SPACES;
    const def = unitsOn(g, b.to);
    const mine = [playerOf(g, b.attacker), playerOf(g, b.defender)].includes(online?.seat);
    const dice = b.pending ? diceView({ ...b.pending, ...roundResult(b) }) : b.last ? diceView(b.last) : '<p class="fine">Waiting for the first roll…</p>';
    return `<div class="panel"><div class="mp-title">Battle for ${esc(S.get(b.to).name)}</div>
      <p>${facName(g, b.attacker)} attacks from <b>${esc(S.get(b.from).name)}</b> into <b>${esc(S.get(b.to).name)}</b> (${facName(g, b.defender)})${playerOf(g, b.defender) === online?.seat ? ', yours' : ''}.</p>
      <p class="fine">${b.situation} · round ${b.rounds + (b.pending ? 1 : 0)}${b.pending ? ' · rolled, losses not applied yet' : ''}</p>
      <div class="counts"><span><span class="dot att"></span>Attackers <b>${b.att}</b></span><span><span class="dot def"></span>Defenders <b>${def}</b></span></div>
      ${dice}${b.pending ? forcesChooser(g, { ...b.pending, ...roundResult(b) }) + (confirmers(g).includes(online?.seat) ? readyRow(g) : '') : ''}
      ${mine || g.cards.hands[online?.seat]?.length ? '<p class="fine">You can play battle cards from your hand below when they apply.</p>' : ''}${onlineBar()}</div>`;
  }

  // Every card played this round (and cards discarded for a unit or an extra die), newest first.
  function cardsSeenPanel(g) {
    const cs = g.cardsSeen;
    if (!cs || cs.round !== g.round || !cs.list.length) return '';
    const items = cs.list.slice(-8).reverse().map((r) => {
      const card = cardRef(r.kind);
      const what = r.use === 'unit' ? `discarded ${card} for +1 unit` : r.use === 'desperate' ? `discarded ${card} for an extra special die`
        : `played <b>${card}</b>${r.cancelled ? ' <span class="fine">(cancelled by Intercept)</span>' : ''}`;
      const nm = (k) => cardRef(k);
      const extra = [];
      if (r.shown) extra.push(`Shown to everyone: ${r.shown.map(nm).join(', ')}`);
      if (r.kind === 'research' && r.picked) extra.push(`Kept <b>${nm(r.picked)}</b>; the others went to the bottom of the deck`);
      if (r.kind === 'revolution' && r.picked) extra.push(`Took <b>${nm(r.picked)}</b> from the discard pile`);
      if (r.kind === 'diplomacy' && r.kept) {
        extra.push(`Kept <b>${r.kept.map(nm).join('</b> and <b>')}</b>`);
        for (const [p, k] of Object.entries(r.gave || {})) extra.push(`Gave <b>${nm(k)}</b> to ${pName(g, Number(p))}`);
      }
      if (r.kind === 'diplomacy' && r.shown && !r.kept && g.cards.deal) extra.push('Dealing now…');
      return `<li>${pName(g, r.player)} ${what}${r.faction != null ? ` <span class="fine">for</span> ${facName(g, r.faction)}` : ''}${r.where ? `<div>${esc(r.where[0].toUpperCase() + r.where.slice(1))}</div>` : ''}${extra.length ? `<div class="fine">${extra.join('<br>')}</div>` : ''}</li>`;
    }).join('');
    return `<div class="panel"><div class="mp-title">Cards played this round</div><ul class="seen-cards">${items}</ul></div>`;
  }

  // The battle that just ended this turn, for everyone to see.
  function lastBattlePanel(g) {
    const lb = g.lastBattle;
    if (!lb || g.phase === 'battle' || lb.round !== g.round || lb.drawn !== g.drawn) return '';
    const S = B().SPACES;
    const result = lb.taken ? `<b>${esc(S.get(lb.to).name)} taken</b>` : `<b>${esc(S.get(lb.to).name)} held</b>`;
    return `<div class="panel"><div class="mp-title">Last battle</div>
      <p>${facName(g, lb.attacker)} from ${esc(S.get(lb.from).name)} into ${esc(S.get(lb.to).name)} (${facName(g, lb.defender)}): ${result}.</p>
      <p class="fine">${lb.rounds} round${lb.rounds === 1 ? '' : 's'} · attackers ${lb.startAtt} → ${lb.attLeft} · defenders ${lb.startDef} → ${lb.taken ? 0 : lb.defLeft}</p>
      ${lb.last ? diceView(lb.last) : ''}</div>`;
  }

  function battlePanel() {
    const g = G.g;
    const b = g.battle;
    const B0 = B();
    const src = B0.SPACES.get(b.from);
    const dst = B0.SPACES.get(b.to);
    const def = unitsOn(g, b.to);
    const specials = b.carrier ? 0 : b.specialDice;
    const extras = [b.bombard && 'Bombard', b.carrier && 'Carrier Support', b.oneRound && 'Paradrop: one round',
      b.specialForces.att && 'attacker Special Forces', b.specialForces.def && 'defender Special Forces'].filter(Boolean);
    const head = `<div class="mp-title">Battle for ${esc(dst.name)}</div>
      <p class="fine">${facName(g, b.attacker)} from ${esc(src.name)} vs ${facName(g, b.defender)} · ${b.situation}: ${specials} special · round ${b.rounds + (b.pending ? 1 : 0)}${extras.length ? ` · ${extras.join(', ')}` : ''}</p>`;
    const attAI = isAI(playerOf(g, b.attacker));
    const defHuman = !isAI(playerOf(g, b.defender));
    if (b.won && attAI) return `<div class="panel">${head}${b.last ? diceView(b.last) : ''}<p><b>${esc(dst.name)} is taken.</b> Moving in…</p></div>`;
    if (b.won) {
      const a = legal()[0];
      amount = clamp(amount ?? a.max, a.min, a.max);
      return `<div class="panel">${head}${b.last ? diceView(b.last) : ''}
        <p><b>${esc(dst.name)} is taken.</b> Move in at least the ${a.min} survivor${a.min === 1 ? '' : 's'} of the last round${b.oneRound ? ' (Paradrop: only them)' : ''}.</p>
        <div class="row"><span>Units</span><span class="row-r">${stepper(a.min, a.max, amount)}</span></div>
        <div class="actions"><button class="btn btn-primary" data-act="move-in">Move in ${amount}</button></div></div>`;
    }
    if (b.pending) {
      const r = { ...b.pending, ...roundResult(b) };
      return `<div class="panel">${head}
        <div class="counts"><span><span class="dot att"></span>Attackers <b>${b.att}</b></span><span><span class="dot def"></span>Defenders <b>${def}</b></span></div>
        ${diceView(r)}
        ${forcesChooser(g, r)}
        <p class="fine">Both sides may now play battle cards (Sniper, Heavy Armor, Elite Unit, Combat Copter, Special Forces) or discard any card for an extra special die, from their hand below.</p>
        ${attAI && !defHuman ? '<p class="fine">AI battle…</p>' : readyRow(g)}</div>`;
    }
    if (attAI) {
      return `<div class="panel">${head}
        <div class="counts"><span><span class="dot att"></span>Attackers <b>${b.att}</b></span><span><span class="dot def"></span>Defenders <b>${def}</b></span></div>
        ${oddsBar(b.att, def, specials)}${b.last ? diceView(b.last) : ''}
        <p class="fine">The AI is attacking…</p></div>`;
    }
    const r = legal().find((x) => x.type === 'roll');
    const declare = b.rounds === 0
      ? '<p class="fine">Attack declared. The attacker may play Drone, Bombard or Carrier Support; the defender Anti-Air or Sub Strike; any opponent Spark Unrest, from their hands below.</p>' : '';
    return `<div class="panel">${head}
      <div class="counts"><span><span class="dot att"></span>Attackers <b>${b.att}</b></span><span><span class="dot def"></span>Defenders <b>${def}</b></span></div>
      ${oddsBar(b.att, def, specials)}
      ${b.last ? diceView(b.last) : ''}
      ${declare}
      ${diceRow('Attacker dice', 'att', r.maxAttDice, attDice && Math.min(attDice, r.maxAttDice))}
      ${defHuman && !online ? diceRow('Defender dice', 'def', r.maxDefDice, defDice && Math.min(defDice, r.maxDefDice)) : ''}
      <div class="actions">
        <button class="btn btn-primary" data-act="roll">Roll</button>
        ${defHuman ? '' : '<button class="btn" data-act="roll-all">Roll to the end</button>'}
        <button class="btn" data-act="stop">Stop attack</button>
      </div>
      ${defHuman ? '' : '<p class="fine">Roll to the end skips the card windows between rounds.</p>'}</div>`;
  }

  // Start of mobilization: Arms Race can only be played before anyone places, so wait for the people.
  const mobKey = (g) => `${g.round}|mob`;
  function needMobWindow(g) {
    if (g.phase !== 'mobilize' || g.mobilize.placedAny || g.stack.length || cardPlay || G.humanWindow === mobKey(g)) return false;
    const hs = humans();
    if (!hs.length) return false;
    if (hs.length === 1) return cardOptions(g, hs[0]).some((o) => CARD_TYPES[o.card.kind].when === 'mobStart');
    return hs.some((p) => g.cards.hands[p].length); // several people: don't give away who holds what
  }
  function mobWindowPanel(g) {
    return `<div class="panel"><div class="mp-title">Mobilization is starting</div>
      <p>Before anyone places units, any player may play <b>Arms Race</b> from their hand below (choose any faction to place first or last).</p>
      <div class="actions"><button class="btn btn-primary" data-act="mob-continue">Continue: start placing</button></div></div>`;
  }

  // The computer waits while a person holds a card that fits this moment (see engine/pauses.js),
  // until each of them plays it or lets the computer go on. Nobody is asked without such a card.
  function pauseNow(g) {
    const w = aiPause(g, isAI);
    if (!w) return null;
    const done = G.goOn?.key === w.key ? G.goOn.players : [];
    const waiting = Object.keys(w.options).map(Number).filter((p) => !done.includes(p));
    return waiting.length ? { ...w, waiting } : null;
  }
  function pausePanel(g) {
    const w = pauseNow(g);
    if (!w || (online && !w.waiting.includes(online.seat))) return ''; // online, others aren't told who could play
    const S = B().SPACES;
    const f = w.reason === 'attack' ? g.battle.attacker : currentFaction(g);
    const who = `${facName(g, f)} (${pName(g, playerOf(g, f))})`;
    const lm = g.turn?.lastMove;
    const [title, what, go] = {
      turn: ['An AI turn is starting', `${who} is about to take its turn.`, 'Let them play'],
      attack: ['An AI attack is declared', `${who} attacks ${w.reason === 'attack' ? `<b>${esc(S.get(g.battle.to).name)}</b> (${facName(g, g.battle.defender)}) from ${esc(S.get(g.battle.from).name)}` : ''}. Nothing is rolled yet.`, 'Let them roll'],
      sea: ['An AI moved to sea', `${who} moved ${lm?.units} unit${lm?.units === 1 ? '' : 's'} into <b>${esc(S.get(lm?.to)?.name || '')}</b>.`, 'Let them go on'],
      mobilize: ['Mobilization is nearly over', `${who} places last. After that, mobilization cards can't be played this round.`, 'Let them place'],
    }[w.reason];
    // At a shared device, don't say who holds what.
    const me = soloHuman();
    const kinds = new Set();
    const cards = me === null ? [] : w.options[me].filter((o) => !kinds.has(o.kind) && kinds.add(o.kind));
    const play = cards.map((o) => `<button class="btn" data-act="play-card" data-card="${o.card.id}" data-f="${o.faction}">Play ${esc(CARD_TYPES[o.kind].name)}</button>`).join('');
    return `<div class="panel panel-alert"><div class="mp-title">${title}</div><p>${what}</p>
      ${cards.length ? cards.map((o) => `<p class="fine"><b>${esc(CARD_TYPES[o.kind].name)}:</b> ${esc(CARD_TYPES[o.kind].text)}</p>`).join('')
    : '<p>Someone here can play a card now. If it\'s you, open your hand below.</p>'}
      <div class="actions"><button class="btn btn-primary" data-act="go-on">${go}</button>${play}</div></div>`;
  }

  function mobilizePanel() {
    const g = G.g;
    const f = currentFaction(g);
    const m = g.mobilize;
    const s = summary(g, f);
    const order = m.order.map((x, i) => `<span class="${i < m.index ? 'done' : i === m.index ? 'now' : ''}">${chip(x)}${esc(factionName(g, x))}</span>`).join(' › ');
    return `<div class="panel"><div class="mp-title">Place ${m.remaining} unit${m.remaining === 1 ? '' : 's'}</div>
      <p class="fine">${facName(g, f)} gets ${mobilizationCount(g, f)}: production ${s.production} → ${Math.floor(Math.min(s.production, 49) / 3) + 1},
        + ${s.startCards} start card${s.startCards === 1 ? '' : 's'}, + ${s.spheres} sphere${s.spheres === 1 ? '' : 's'}. Tap your highlighted territories.</p>
      <p class="fine">${pName(g, playerOf(g, f))} may discard any card for +1 unit or play placement cards from their hand below.</p>
      <div class="row"><span>Each tap places</span><div class="seg seg-small">${[1, 3, 'all'].map((n) => `<button role="radio" aria-checked="${n === placeStep}" data-act="step" data-n="${n}">${n === 'all' ? 'All' : n}</button>`).join('')}</div></div>
      <p class="fine">Order: ${order}</p></div>`;
  }

  function stackPanel() {
    const g = G.g;
    const top = g.stack.at(-1);
    const drone = top.kind === 'drone';
    const seen = g.cardsSeen?.list[top.seen];
    const where = seen?.kind === top.kind ? seen.where : '';
    return `<div class="panel panel-alert"><div class="mp-title">${esc(CARD_TYPES[top.kind].name)} played</div>
      <p>${pName(g, top.player)} played <b>${esc(CARD_TYPES[top.kind].name)}</b> for ${facName(g, top.faction)}${where ? `, ${esc(where)}` : ''}.</p>
      <p class="fine">${esc(CARD_TYPES[top.kind].text)}</p>
      <p>Anyone who wants to answer with Intercept${drone ? ' (or the defender with Anti-Air)' : ''} opens their hand below and plays it now.</p>
      ${online ? stackOnline(g, top) : '<div class="actions"><button class="btn btn-primary" data-act="resolve-card">No answer: go ahead</button></div>'}</div>`;
  }

  // Online: the card resolves once every other person has said they won't answer it.
  function stackOnline(g, top) {
    const key = `${top.card?.id ?? top.kind}|${g.stack.length}`;
    const passed = G.passes?.key === key ? G.passes.players : [];
    const waiting = humans().filter((p) => p !== top.player && !passed.includes(p));
    if (online.seat === top.player || passed.includes(online.seat)) {
      return `<p class="fine">${waiting.length ? `Waiting for ${waiting.map((p) => pName(g, p)).join(', ')} to answer.` : 'Going ahead…'}</p>`;
    }
    return '<div class="actions"><button class="btn btn-primary" data-act="resolve-card">No answer: go ahead</button></div>';
  }

  function ratingBadge(name) {
    if (!name || isPlaceholder(name)) return '<p class="fine">Pick who this is to track their rating.</p>';
    const pr = findProfile(name);
    return pr ? `<p class="fine">Rating ${eloOf(pr)} · ${pr.rating.games || 0} game${pr.rating.games === 1 ? '' : 's'}</p>` : '<p class="fine">New player: a rating starts after the first game.</p>';
  }

  function ratingsPanel() {
    if (!owner) return '';
    const people = leaderboard(); const me = myProfile();
    const levels = levelsFor('original').map(([v, l]) => `${l} ${levelElo(v)}`).join(' · ');
    const rows = people.map((pr) => {
      const vs = recordVsAI(pr.id);
      const vsText = AI_LEVELS.filter(([v]) => vs[v]).map(([v, l]) => `${l} ${vs[v].beat}–${vs[v].lostTo}`).join(', ');
      const extra = editing?.id === pr.id
        ? `<div class="row"><input class="name-input" type="email" maxlength="80" placeholder="Email" value="${esc(editing.email)}" data-act="person-email" aria-label="Email of ${esc(pr.name)}"></div>${editing.error ? `<p class="error">${esc(editing.error)}</p>` : ''}<button class="link" data-act="person-save">Save</button> <button class="link" data-act="person-cancel">Cancel</button>`
        : pr === me ? '' : `${pr.uid ? '' : `<button class="link" data-act="person-edit" data-id="${pr.id}">${pr.email ? 'Change email' : 'Add email'}</button>`}${me && !pr.uid ? ` <button class="link" data-act="person-me" data-id="${pr.id}">This is me</button>` : ''}`;
      return `<tr><td>${esc(pr.name)}${pr === me ? ' <span class="fine">(you)</span>' : ''}${pr.email ? `<br><span class="fine email">${esc(pr.email)}</span>` : ''}${vsText ? `<br><span class="fine">Ahead–behind vs AI: ${vsText}</span>` : ''}${extra ? `<div>${extra}</div>` : ''}</td><td class="num">${eloOf(pr)}</td><td class="num">${pr.rating.games || 0}</td></tr>`;
    }).join('');
    return `<details class="infoset"${ratingsOpen ? ' open' : ''}><summary data-act="ratings-toggle">Ratings</summary>
      <p class="fine">Every finishing place counts (Plackett-Luce); 5-player games count half. AI levels: ${levels}${LEVEL_RATINGS.measured ? '' : ' (targets until measured)'}.</p>
      ${rows ? `<table class="result-table"><tr><th>Player</th><th class="num">Rating</th><th class="num">Games</th></tr>${rows}</table>` : '<p class="fine">No rated games yet.</p>'}
      ${pastGameForm()}
      <div class="actions"><button class="btn btn-small" data-act="export-games">Download all games and ratings</button></div>
    </details>`;
  }

  // A game played somewhere else: who played, in finishing order.
  function pastGameForm() {
    if (!past) return '<div class="actions"><button class="btn btn-small" data-act="past-open">Add a finished game</button></div>';
    const n = past.seats.length; const [lo, hi] = factionsPerPlayer(n); const ord = (i) => ['1st', '2nd', '3rd'][i] || `${i + 1}th`;
    const pick = (act, opts, v, label) => `<select data-act="${act}" aria-label="${label}">${opts.map(([x, t]) => `<option value="${x}"${String(x) === String(v) ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const rows = past.seats.map((s, i) => `<div class="row"><span>${ord(i)}</span>${personSelect('past-who', i, s.who, `${ord(i)} place`, { ai: true, taken: past.seats.map((x) => x.who) })}</div>
      ${s.who === 'new' ? newPersonFields('past-name', 'past-email', i, s.name, s.email) : ''}`).join('');
    return `<div class="panel panel-card"><div class="mp-title">Add a finished game</div>
      <p class="fine">For a game played at the table or on another device. Enter everyone in finishing order, winner first.</p>
      <div class="row"><span>Players</span>${pick('past-players', [2, 3, 4, 5, 6, 7, 8].map((x) => [x, x]), n, 'Players')}</div>
      ${hi > lo ? `<div class="row"><span>Factions each</span>${pick('past-each', [[lo, lo], [hi, hi]], past.each, 'Factions each')}</div>` : ''}
      ${rows}
      ${past.error ? `<p class="error">${esc(past.error)}</p>` : ''}${past.text ? `<p class="fine" role="status">${esc(past.text)}</p>` : ''}
      <div class="actions"><button class="btn btn-primary" data-act="past-add">Add to ratings</button>
        ${past.saved ? '<button class="btn" data-act="past-undo">Undo last</button>' : ''}<button class="btn" data-act="past-close">Close</button></div></div>`;
  }
  const emptySeats = (n, old = []) => Array.from({ length: n }, (_, i) => old[i] || { who: i === 0 && myProfile() ? myProfile().id : 'new', name: '', email: '' });
  function addPastGame() {
    past.error = ''; past.text = '';
    const [lo, hi] = factionsPerPlayer(past.seats.length);
    try {
      // Names are checked first, so a mistake in one row doesn't leave half the people added.
      if (past.seats.some((s) => s.who === 'new' && !s.name.trim())) throw new Error('Type a name for every new person.');
      if (past.seats.every((s) => s.who.startsWith('ai:'))) throw new Error('Add at least one person: AI ratings don\'t change.');
      const seats = past.seats.map((s) => {
        if (s.who.startsWith('ai:')) { const v = s.who.slice(3); return { name: `${AI_LEVELS.find(([x]) => x === v)[1]} AI`, type: 'ai', level: v }; }
        const pr = s.who === 'new' ? addPerson(s.name, s.email) : profileDb.profiles[s.who];
        return { name: pr.name, type: 'human', level: null, profileId: pr.id };
      });
      past.saved = recordPastGame(seats, seats.map((_, i) => i + 1), hi > lo ? past.each : lo);
    } catch (e) { past.error = e.message; return; }
    const done = profileDb.games.find((x) => x.id === past.saved);
    past.text = `Added. ${done.seats.filter((x) => x.after != null).map((x) => `${x.name}: ${x.before} → ${x.after}`).join(', ')}.`;
    past.seats = emptySeats(past.seats.length);
    backup();
  }

  // Save the finished game once (ratings, full move list).
  // ----- game files: save the game in progress, load it later as a local game ----------
  const GAME_FILE = 'spheres-game';
  function saveGameFile() {
    const data = {
      format: GAME_FILE, version: 1, saved: new Date().toISOString(), from: online ? `online room ${online.code}` : 'this device',
      game: { colors: G.colors, info: G.info, draft: G.draft, g: G.g, types: G.types, levels: G.levels, names: G.draft?.names || null },
    };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
    const g = G.g;
    a.download = `spheres-game-${online ? online.code : 'local'}-${g ? `round${g.round}` : 'draft'}-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  // Read a saved game; the player then picks who is a person and who is the AI (seatsPanel).
  function readGameFile(text) {
    let data;
    try { data = JSON.parse(text); } catch { throw new Error('That file is not a saved game.'); }
    const gm = data?.game;
    if (data?.format !== GAME_FILE || !gm || !(gm.g || gm.draft)) throw new Error('That file is not a saved game from this site.');
    if (gm.g && (!gm.g.factions || !gm.g.board)) throw new Error('The saved game is incomplete.');
    const names = gm.g?.playerNames || gm.draft?.names || [];
    const n = gm.g?.players || gm.draft?.names?.length || (gm.types || []).length;
    pendingLoad = {
      gm, from: data.from || '', round: gm.g?.round ?? null,
      names: Array.from({ length: n }, (_, p) => names[p] || `Player ${p + 1}`),
      types: Array.from({ length: n }, (_, p) => (gm.types?.[p] === 'ai' ? 'ai' : 'human')),
      levels: Array.from({ length: n }, (_, p) => gm.levels?.[p] || 'medium'),
    };
  }
  function seatsPanel() {
    const L = pendingLoad;
    const rows = L.names.map((nm, p) => `<div class="row"><span><b>${esc(nm)}</b></span><span class="row-r">
      <span class="seg seg-small">${[['human', 'Person'], ['ai', 'AI']].map(([v, t]) => `<button role="radio" aria-checked="${L.types[p] === v}" data-act="load-type" data-p="${p}" data-v="${v}">${t}</button>`).join('')}</span>
      ${L.types[p] === 'ai' ? `<select data-act="load-level" data-p="${p}" aria-label="AI strength">${levelsFor(L.gm.g?.board || L.gm.draft?.board).map(([v, t]) => `<option value="${v}"${L.levels[p] === v ? ' selected' : ''}>${t}</option>`).join('')}</select>` : ''}</span></div>`).join('');
    return `<div class="panel panel-card"><div class="mp-title">Load saved game</div>
      <p class="fine">Saved from ${esc(L.from || 'a game')}${L.round ? `, round ${L.round}` : ', start-location draft'}. Choose who plays each seat on this device.</p>
      ${rows}
      ${L.types.every((t) => t === 'ai') ? '<p class="fine">Every seat is AI: you will watch the game.</p>' : ''}
      <div class="actions"><button class="btn btn-primary" data-act="load-start">Carry on with this game</button><button class="btn" data-act="load-cancel">Cancel</button></div></div>`;
  }
  function loadGameFile() {
    const { gm, types, levels } = pendingLoad;
    pendingLoad = null;
    if (gm.draft) { gm.draft.types = types.slice(); gm.draft.levels = levels.slice(); }
    gm.types = types; gm.levels = levels;
    clearTimeout(aiTimer); aiTimer = null;
    Object.assign(G, {
      g: gm.g || null, draft: gm.draft || null, colors: gm.colors, info: gm.info || infoDefaults(), types: gm.types, levels: gm.levels,
      rec: null, result: null, imported: true, excluded: false, gameId: null, humanWindow: null, passes: null, ready: null, goOn: null,
    });
    G.setup = { ...G.setup, board: (gm.g || gm.draft).board, players: (gm.types || []).length || G.setup.players };
    thinking = null; undo = []; redo = []; resetSelection(); cardPlay = null; dealPick = null; viewer = null; error = '';
    persist();
  }

  function finishGame() {
    const g = G.g;
    if (!g || g.phase !== 'over' || G.result) return;
    const aiSeat = (p) => isAI(p) && !hasForfeited(p); // a person who gave up is still the one who is rated
    if (G.imported && !online) {
      // A game loaded from a file isn't rated (it may also finish online and be rated there).
      const { place } = playerPlaces(g);
      G.result = Array.from({ length: g.players }, (_, p) => ({ player: p, name: playerName(g, p), type: aiSeat(p) ? 'ai' : 'human', level: aiSeat(p) ? levelOnBoard(G.levels?.[p] || 'medium', g.board) : null, place: place[p], before: null, after: null }));
      persist();
      return;
    }
    const seats = Array.from({ length: g.players }, (_, p) => ({
      name: playerName(g, p), type: aiSeat(p) ? 'ai' : 'human', level: aiSeat(p) ? levelOnBoard(G.levels?.[p] || 'medium', g.board) : null,
      ...(online && !useLocalRooms && online.room.seats[p]?.id ? { uid: online.room.seats[p].id } : {}), // online: the account, whatever the name
    }));
    const id = online ? `room-${online.code}-${online.room.created}` : `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    G.result = recordGame(g, seats, G.rec || null, id);
    G.gameId = id;
    if (!online) persist();
    backup();
  }

  function overPanel() {
    const g = G.g;
    const ord = (n) => ['1st', '2nd', '3rd'][n - 1] || `${n}th`;
    const rows = (G.result || []).slice().sort((a, b) => a.place - b.place).map((r) => `<tr><td>${ord(r.place)}</td><td>${esc(r.name)}${g.forfeits?.includes(r.player) ? ' <span class="fine">(forfeited)</span>' : ''}${r.type === 'ai' ? ` <span class="fine">(AI ${AI_LEVELS.find(([v]) => v === r.level)?.[1] || ''})</span>` : ''}</td>
      <td class="num">${r.after != null && G.excluded ? `${r.before} <span class="fine">(not counted)</span>` : r.after != null ? `${r.after} <span class="fine">(${r.after - r.before >= 0 ? '+' : ''}${r.after - r.before})</span>` : r.type === 'ai' ? `<span class="fine">${LEVEL_RATINGS[r.level] ?? ''}</span>` : '<span class="fine">not tracked</span>'}</td></tr>`).join('');
    const untracked = (G.result || []).some((r) => r.type === 'human' && r.after == null);
    return `<div class="panel"><div class="mp-title">Game over</div><p><b>${esc(g.winner.summary)}</b>${g.bonusRound ? ` after ${g.bonusRound} bonus round${g.bonusRound === 1 ? '' : 's'}` : ''}</p>
      ${rows ? `<table class="result-table"><tr><th>Place</th><th>Player</th><th class="num">Rating</th></tr>${rows}</table>` : ''}
      ${G.imported && !online ? `<p class="fine">This game was loaded from a file, so it is not rated.${G.rec ? ' Every move was played here, so you can still count it.' : ''}</p>` : G.excluded ? '<p class="fine">Left out of the ratings: everyone\'s rating is back to what it was before this game.</p>' : untracked ? '<p class="fine">Pick who plays at setup (not "Player 1") to track their rating.</p>' : ''}
      <p class="fine">This game is saved on this device${G.result ? '' : ' (saving…)'}${currentUser() ? ' and backed up to your account' : ''}.</p>
      <div class="actions">${online ? '<button class="btn btn-primary" data-act="online-leave">Leave the room</button>' : '<button class="btn btn-primary" data-act="new">New game</button>'}
        ${G.imported && !online && G.rec ? '<button class="btn" data-act="count-game">Count for ratings</button>' : ''}
        ${G.gameId && !G.excluded && (G.result || []).some((r) => r.after != null) ? '<button class="btn" data-act="exclude-game">Exclude from ratings</button>' : ''}</div></div>`;
  }

  // ----- special cards ------------------------------------------------------------
  function cardPlayPanel() {
    const g = G.g;
    const c = g.cards.hands[cardPlay.player].find((x) => x.id === cardPlay.cardId);
    if (!c) { cardPlay = null; return ''; }
    const type = CARD_TYPES[c.kind];
    const fields = cardFieldsNow();
    const cur = currentField();
    const name = (id) => esc(B().SPACES.get(id)?.name ?? id);
    const shown = fields.map((fld) => {
      const v = cardPlay.params[fld.key];
      let val = '—';
      if (cardPlay.skipped.includes(fld.key)) val = 'skipped';
      else if (v !== undefined) {
        if (fld.type === 'space') val = name(v);
        else if (fld.type === 'spaces') val = v.map(name).join(', ') || '—';
        else if (fld.type === 'cards') val = v.map((id) => esc(fld.options.find((o) => o.value === id)?.label)).join(', ') || '—';
        else val = esc(String(fld.options?.find((o) => o.value === v)?.label ?? v));
      }
      const desc = fld.type === 'choice' && v !== undefined ? fld.options?.find((o) => o.value === v)?.desc : null;
      return `<div class="row"><span>${esc(fld.label)}</span><b>${val}</b></div>${desc ? `<p class="fine">${esc(desc)}</p>` : ''}`;
    }).join('');
    let input = '';
    if (cur) {
      const none = (cur.type !== 'number') && !cur.options.length;
      if (none) input = `<p class="error-text">No legal choice for this.</p>`;
      else if (cur.type === 'space') input = `<p>Tap a highlighted space: ${esc(cur.label.toLowerCase())}.</p>`;
      else if (cur.type === 'spaces') {
        const n = (cardPlay.params[cur.key] || []).length;
        input = `<p>Tap ${cur.min}–${cur.max} highlighted spaces.</p>${n >= cur.min ? `<button class="btn" data-act="cp-done" data-key="${cur.key}">Done</button>` : ''}`;
      } else if (cur.type === 'choice' && cur.options.some((o) => o.desc)) {
        input = `<div class="opt-cards">${cur.options.map((o) => `<div class="opt-card"><button class="btn btn-small" data-act="cp-choose" data-key="${cur.key}" data-v="${esc(String(o.value))}">${esc(o.label)}</button><span class="fine">${esc(o.desc)}</span></div>`).join('')}</div>`;
      } else if (cur.type === 'choice') {
        input = `<div class="choicelist">${cur.options.map((o) => `<button class="btn btn-small" data-act="cp-choose" data-key="${cur.key}" data-v="${esc(String(o.value))}">${esc(o.label)}</button>`).join('')}</div>`;
      } else if (cur.type === 'cards') {
        const sel = cardPlay.params[cur.key] || [];
        input = `<div class="${cur.options.some((o) => o.desc) ? 'opt-cards' : 'choicelist'}">${cur.options.map((o) => {
          const btn = `<button class="btn btn-small${sel.includes(o.value) ? ' on' : ''}" data-act="cp-card" data-key="${cur.key}" data-v="${o.value}">${esc(o.label)}</button>`;
          return o.desc ? `<div class="opt-card">${btn}<span class="fine">${esc(o.desc)}</span></div>` : btn;
        }).join('')}</div>
          ${sel.length === cur.count ? `<button class="btn" data-act="cp-done" data-key="${cur.key}">Done</button>` : `<p class="fine">${sel.length} of ${cur.count} chosen</p>`}`;
      } else if (cur.type === 'number') {
        input = `<div class="seg seg-small">${Array.from({ length: cur.max - cur.min + 1 }, (_, i) => cur.min + i).map((n) => `<button data-act="cp-choose" data-key="${cur.key}" data-v="${n}" data-num="1">${n}</button>`).join('')}</div>`;
      }
      if (cur.optional) input += `<button class="btn btn-small" data-act="cp-skip" data-key="${cur.key}">Skip</button>`;
    }
    const problem = cur ? null : checkCard(g, cardPlay.player, cardPlay.cardId, cardPlay.faction, cardPlay.params);
    return `<div class="panel panel-card"><div class="mp-title">${esc(type.name)}${ANY_FACTION_CARDS.has(c.kind) ? '' : ` <span class="fine">&nbsp;for ${facName(g, cardPlay.faction)}</span>`}</div>
      <p class="fine">${esc(type.text)}</p>
      ${c.kind === 'diplomacy' ? '<p class="fine">The cards drawn are shown to everyone; then you choose the 2 you keep and who gets each of the others.</p>' : ''}
      ${shown}${input}
      ${problem ? `<p class="error-text">${esc(problem)}</p>` : ''}
      <div class="actions">${cur ? '' : `<button class="btn btn-primary" data-act="cp-play" ${problem ? 'disabled' : ''}>Play ${esc(type.name)}</button>`}
        <button class="btn" data-act="cp-cancel">Cancel</button></div></div>`;
  }

  function handsPanel() {
    const g = G.g;
    const count = (p) => (G.info?.hands === false ? '' : ` · ${handSize(g, p)}`);
    const buttons = Array.from({ length: g.players }, (_, p) => (isAI(p) || (online && p !== online.seat)
      ? `<span class="btn btn-small" aria-disabled="true">${pName(g, p)}${isAI(p) ? ' (AI)' : ''}${count(p)}</span>`
      : `<button class="btn btn-small${viewer === p ? ' on' : ''}" data-act="view-hand" data-p="${p}">${pName(g, p)}${count(p)}</button>`)).join('');
    let body = '<p class="fine">Hands are secret: tap your name only when the others can\'t see the screen.</p>';
    if (viewer !== null) {
      const hand = g.cards.hands[viewer];
      const playable = new Map(cardOptions(g, viewer).map((o) => [o.card.id, true]));
      const discard = discardOptions(g, viewer);
      body = hand.length ? `<ul class="hand">${hand.map((c) => {
        const t = CARD_TYPES[c.kind];
        const all = playable.has(c.id) ? cardFactions(g, viewer, c.id) : [];
        const facs = ANY_FACTION_CARDS.has(c.kind) ? all.slice(0, 1) : all;
        const play = facs.map((f) => `<button class="btn btn-small btn-primary" data-act="play-card" data-card="${c.id}" data-f="${f}">Play${facs.length > 1 ? ` for ${esc(factionName(g, f))}` : ''}</button>`).join('');
        const disc = discard ? `<button class="btn btn-small" data-act="discard" data-card="${c.id}">${discard === 'unit' ? 'Discard: +1 unit' : 'Discard: extra special die'}</button>` : '';
        return `<li class="hcard${facs.length ? ' can' : ''}"><div class="hc-top"><b>${esc(t.name)}</b><span class="fine">${WHEN[t.when] || ''}</span></div>
          <div class="fine">${esc(t.text)}</div>${play || disc ? `<div class="hc-btns">${play}${disc}</div>` : ''}</li>`;
      }).join('')}</ul>` : '<p class="fine">No cards.</p>';
      body += `<div class="actions"><button class="btn btn-small" data-act="hide-hand">Hide hand</button></div>`;
    }
    const table = g.cards.table.length ? `<p class="fine">On the table: ${g.cards.table.map((x) => `${esc(CARD_TYPES[x.card.kind].name)} (${esc(factionName(g, x.faction))})`).join(', ')}</p>` : '';
    const fx = [...g.effects.ceaseFire.map((id) => `Cease Fire: ${esc(B().SPACES.get(id).name)}`), ...g.effects.nuked.map((id) => `Nuked: ${esc(B().SPACES.get(id).name)}`)];
    return `<div class="panel"><div class="mp-title">Special cards <span class="fine">&nbsp;· deck ${g.cards.deck.length} · discards ${g.cards.discard.length}</span></div>
      <div class="choicelist">${buttons}</div>${body}${table}${fx.length ? `<p class="fine">${fx.join(' · ')}</p>` : ''}</div>`;
  }

  function scorePanel() {
    const g = G.g;
    const rows = standings(g);
    const active = currentFaction(g);
    return `<details class="panel score"><summary>Scores</summary>
      <table class="scoretable"><thead><tr><th></th><th title="Spheres">Sph</th><th title="Capitals">Cap</th><th title="Start-location cards">Cards</th>
        <th title="Production">Prod</th><th title="Oil">Oil</th><th title="Units">Units</th></tr></thead>
      <tbody>${rows.map((r) => `<tr class="${r.faction === active ? 'now' : ''}${summary(g, r.faction).territories || summary(g, r.faction).units ? '' : ' out'}">
        <th>${chip(r.faction)}${esc(r.name)} <span class="fine">${pName(g, r.player)}</span></th>
        <td><b>${r.spheres}</b></td><td>${r.capitals}</td><td>${r.startCards}</td><td>${r.production}</td><td>${r.oil}</td>
        <td>${summary(g, r.faction).units}</td></tr>`).join('')}</tbody></table>
      <p class="fine">Most spheres wins; ties go to capitals, then start cards.</p></details>`;
  }

  // The printed production tracker: regional production → units, spheres × capitals, oil → turn cards.
  function trackerPanel() {
    const g = G.g;
    const rows = standings(g);
    const at = (pred) => rows.filter(pred).map((r) => chip(r.faction)).join('');
    const units = (p) => Math.floor(Math.min(p, 49) / 3) + 1;
    let prod = `<div class="tk-cell tk-label"><b>Prod.</b><span>units</span><span class="tk-m">${at((r) => r.production <= 0)}</span></div>`;
    for (let p = 1; p <= 49; p++) {
      prod += `<div class="tk-cell"><span class="tk-n">${p}</span><span class="tk-u">${units(p)}</span><span class="tk-m">${at((r) => Math.min(r.production, 49) === p)}</span></div>`;
    }
    let sph = '';
    for (let k = 1; k <= 5; k++) {
      sph += `<div class="tk-sph">${k}</div>`;
      for (let c = 1; c <= 6; c++) {
        sph += `<div class="tk-cap"><span>${c} cap.</span><span class="tk-m">${at((r) => Math.min(r.spheres, 5) === k && Math.min(Math.max(r.capitals, 1), 6) === c)}</span></div>`;
      }
    }
    const noSphere = at((r) => r.spheres === 0);
    let oil = '';
    for (let o = 0; o <= 7; o++) {
      oil += `<div class="tk-oil"><b>${o} oil</b><span>${o + 2} turns</span><span class="tk-m">${at((r) => Math.min(r.oil, 7) === o)}</span></div>`;
    }
    return `<details class="panel tracker" open><summary>Production tracker</summary>
      <div class="tk-prod">${prod}</div>
      <div class="tk-title tk-green">Spheres + capital cities</div>
      <div class="tk-sphgrid">${sph}</div>
      ${noSphere ? `<p class="fine">No sphere yet: ${noSphere}</p>` : ''}
      <div class="tk-title tk-blue">Oil production</div>
      <div class="tk-oilrow">${oil}</div>
      <p class="fine">Units each mobilization = production units + start cards + spheres. Turn cards each round = 2 + oil fields (up to 7). Production counts up to 49 (17 units); spheres and capitals have no limit, for units or for winning.</p>
    </details>`;
  }

  function logPanel() {
    const g = G.g;
    const lines = g.log.slice(-60).reverse();
    return `<details class="panel"><summary>Game log</summary><ul class="log">${lines.map((l) => `<li>${withCardRefs(esc(l))}</li>`).join('')}</ul></details>`;
  }

  function aiPanel(g, f) {
    return `<div class="panel"><p>${facName(g, f)} (${pName(g, playerOf(g, f))}) is playing…</p>
      <p class="fine">Watch the map and the game log. AI speed is set above the map.</p></div>`;
  }

  function mainPanel(g) {
    if (g.cards.deal) return dealPanel(g);
    if (g.stack.length) return stackPanel();
    if (needMobWindow(g)) return mobWindowPanel(g) + lastBattlePanel(g);
    if (g.phase === 'over') { finishGame(); return overPanel(); }
    if (awaitingDraw(g)) return drawPanel();
    const f = currentFaction(g);
    const paused = cardPlay ? '' : pausePanel(g);
    if (paused) return paused + (g.phase === 'battle' ? battlePanel() : lastBattlePanel(g));
    if (g.phase !== 'battle' && f !== null && isAI(playerOf(g, f))) return aiPanel(g, f) + lastBattlePanel(g);
    if (online && g.phase !== 'battle' && f !== null && playerOf(g, f) !== online.seat) {
      return `<div class="panel"><p>Waiting for <b>${pName(g, playerOf(g, f))}</b> (${facName(g, f)})…</p>${onlineBar()}</div>${lastBattlePanel(g)}`;
    }
    if (online && g.phase === 'battle' && playerOf(g, g.battle.attacker) !== online.seat && !isAI(playerOf(g, g.battle.attacker))) return watchBattlePanel(g);
    return { actions: actionsPanel, battle: battlePanel, mobilize: mobilizePanel }[g.phase]() + lastBattlePanel(g);
  }

  // ----- render --------------------------------------------------------------------
  function render() {
    const g = G.g;
    const zoom = ZOOMS[G.zoom || 0];
    let side;
    if (g) {
      // Hide the open hand when the device passes to another player.
      const f = currentFaction(g);
      const ap = f === null ? null : playerOf(g, f);
      if (soloHuman() !== null) viewer = isAI(soloHuman()) ? null : soloHuman();
      else if (ap !== lastActivePlayer) { if (lastActivePlayer !== null && !isAI(ap)) viewer = null; lastActivePlayer = ap; }
      side = `${header()}
        ${error ? `<div class="panel error">${esc(error)}</div>` : ''}${onlineError ? `<div class="panel error">${esc(onlineError)}</div>` : ''}
        ${cardPlay ? cardPlayPanel() : ''}
        ${mainPanel(g)}
        ${cardsSeenPanel(g)}
        ${handsPanel()}${G.info?.scores === false ? '' : trackerPanel() + scorePanel()}${G.info?.log === false ? '' : logPanel()}
        ${online ? '' : myRoomsPanel()}
        <div class="map-tools"><button class="link" data-act="save-game">Save this game to a file</button><span class="fine"> (load it later as a local game from the New game screen)</span></div>
        <div class="map-tools"><button class="link" data-act="new">${online ? `Step out of this online game (it stays saved; come back with code ${online.code})` : 'Abandon this game and start a new one'}</button></div>
        ${forfeitPanel()}`;
    } else if (pendingLoad && !online) side = seatsPanel();
    else side = G.draft ? draftPanel() + (online ? '' : myRoomsPanel()) + '<div class="map-tools"><button class="link" data-act="save-game">Save this game to a file</button></div>' : online ? lobbyPanel() : setupPanel();

    const sp = (id) => (g ? g.spaces[id] : null);
    const arrow = g?.phase === 'battle' ? { from: g.battle.from, to: g.battle.to } : (from && target ? { from, to: target } : null);
    const sideScroll = g ? root.querySelector('.game-side')?.scrollTop : 0;
    root.innerHTML = `
      <div class="game-layout">
        <div class="game-board">
          <div class="map-toolbar">
            ${g ? `<button class="btn btn-small" data-act="undo" ${undo.length && g.phase !== 'over' ? '' : 'disabled'}>Undo${practice() && undo.length ? ` (${undo.length})` : ''}</button>` : ''}
            ${g && practice() ? `<button class="btn btn-small" data-act="redo" ${redo.length && g.phase !== 'over' ? '' : 'disabled'}>Redo${redo.length ? ` (${redo.length})` : ''}</button>` : ''}
            ${(G.types || G.draft?.types || []).includes('ai') ? `<span class="fine">AI speed</span><div class="seg seg-small">${AI_SPEEDS.map((x, i) => `<button role="radio" aria-checked="${i === (G.aiSpeed ?? 1)}" data-act="ai-speed" data-i="${i}">${x.label}</button>`).join('')}</div>` : ''}
            <span class="fine">Zoom</span>
            <div class="seg seg-small">${ZOOMS.map((z, i) => `<button role="radio" aria-checked="${i === (G.zoom || 0)}" data-act="zoom" data-z="${i}">${z}×</button>`).join('')}</div>
          </div>
          ${g ? playerLegend(g) : ''}
          <div class="map-wrap">
            ${boardSvg(B(), {
              units: (id) => sp(id)?.units || 0,
              owner: (id) => sp(id)?.owner,
              classes: spaceClasses,
              ownerTint: true,
              palette: pal(),
              fit: true,
              zoom,
              arrow,
              hotLink: (a, b) => Boolean(!cardPlay && from && ((a === from && actionTo(b)) || (b === from && actionTo(a)))),
            })}
          </div>
          <p class="fine legend-line">${icon('oil')} oil (extra turn card) · ${icon('poi')} point of interest (special card) · ★ capital (start-location card). Coloured outlines show who holds a territory. A is one sea zone, drawn as a half circle on each edge; B and C tabs are sea lanes joining the matching letter on the other edge.</p>
        </div>
        <aside class="game-side">${side}</aside>
      </div>`;
    if (sideScroll) root.querySelector('.game-side').scrollTop = sideScroll; // on wide screens it scrolls by itself
    scheduleAI();
  }

  // ----- the computer's moves ---------------------------------------------------------
  let aiTimer = null;
  const battleKey = (g) => `${g.round}|${g.drawn}|${g.battle.from}|${g.battle.to}|${g.battle.startAtt}`;

  function aiDraftPick(d) {
    const b = B();
    const score = (id) => { const sp = b.SPACES.get(id); return sp.value + (sp.oil ? 2 : 0) + (sp.poi ? 0.5 : 0) + b.neighbors(id).length * 0.2; };
    const [x, y] = d.pile.slice(0, 2);
    return score(x) >= score(y) ? x : y;
  }

  // The next thing the computer does, as a function, or null when a person is up.
  function nextAutomatic() {
    if (online && !isHostMe()) return null; // the host's device plays the AI seats and draws turn cards
    if (G.draft) {
      const d = G.draft;
      return isAI(d.players[d.picks.length]) ? () => pick(aiDraftPick(d)) : null;
    }
    const g = G.g;
    if (!g || g.phase === 'over' || cardPlay || g.cards.deal || needMobWindow(g) || pauseNow(g)) return null;
    if (awaitingDraw(g)) {
      if (!online && (!(G.types || []).includes('ai') || humans().length >= 2)) return null;
      return () => { activeFaction(g); G.rec?.actions.push({ type: 'draw' }); if (!practice()) undo = []; persist(); };
    }
    if (g.phase === 'battle' && !g.stack.length) {
      const b = g.battle;
      const defP = playerOf(g, b.defender);
      if (isAI(playerOf(g, b.attacker)) && !isAI(defP) && (g.cards.hands[defP].length || b.specialForces.def)) {
        // Give the human defender a chance to play cards before the AI applies losses.
        if (b.pending) {
          if (neuralMayAct(g) && searchWorker()) return () => think();
          const a = aiAction(g, ruleAI(g));
          return a && a.type !== 'resolve' ? () => aiAct(a) : null;
        }
      }
    }
    const p = decidingPlayer(g);
    if (p !== null && isAI(p) && searchWorker()) return () => think();
    if (neuralMayAct(g) && searchWorker()) return () => think();
    const a = aiAction(g, ruleAI(g));
    return a ? () => aiAct(a) : null;
  }

  // Search AIs think in a background worker; the answer is used only if the game hasn't moved on.
  let worker = null;
  let thinking = null;
  function searchWorker() {
    if (worker === null) {
      try { worker = new Worker(new URL('../engine/search-worker.js', import.meta.url), { type: 'module' }); } catch { worker = false; }
      if (worker) {
        worker.onmessage = (e) => {
          const t = thinking;
          if (!t || e.data.id !== t.id) return;
          thinking = null;
          if (G.g === t.g && momentOf(G.g) === t.stamp) {
            const a = e.data.action;
            // Nothing to do, or only "apply the losses" while a person may still play a card: the person goes on.
            if (!e.data.error && (!a || (a.type === 'resolve' && humanMayAnswer(G.g)))) keptStill = { g: t.g, stamp: t.stamp };
            else if (a) aiAct(a);
            else if (e.data.error) { console.warn('Search AI failed:', e.data.error); const a = aiAction(G.g, isAI); if (a) aiAct(a); }
          }
          render();
        };
      }
    }
    return worker;
  }
  function decidingPlayer(g) {
    if (g.stack.length) return null;
    if (g.phase === 'actions' && g.turn) return playerOf(g, g.turn.faction);
    if (g.phase === 'mobilize') return playerOf(g, mobilizingFaction(g));
    return null;
  }
  // Neural players decide about their cards themselves, also when it isn't their move.
  // keptStill: the moment they were last asked and did nothing, so they aren't asked twice.
  // It holds the game too: after an undo or in a new game, the same counts can be another moment.
  let keptStill = null;
  const isNeural = (g) => (p) => isAI(p) && isNetLevel(levelOnBoard(G.levels?.[p], g.board));
  const ruleAI = (g) => { const n = isNeural(g); return searchWorker() ? (p) => isAI(p) && !n(p) : isAI; };
  const momentOf = (g) => [g.round, g.drawn, g.log.length, g.phase, g.stack.length, g.turn?.used, g.battle?.rounds, g.battle?.pending ? g.battle.pending.events.length : -1].join('|');
  function neuralMayAct(g) {
    if (keptStill?.g === g && keptStill.stamp === momentOf(g)) return false;
    const n = isNeural(g);
    return (g.phase === 'battle' && !g.stack.length && n(playerOf(g, g.battle.attacker))) || stepIns(g, n).length > 0;
  }
  function humanMayAnswer(g) {
    const b = g.battle; if (!b?.pending) return false;
    const defP = playerOf(g, b.defender);
    return !isAI(defP) && (g.cards.hands[defP].length > 0 || b.specialForces.def > 0);
  }
  function think() {
    const g = G.g;
    const id = (thinking?.id || 0) + 1;
    thinking = { id, g, stamp: momentOf(g) };
    const aiPlayers = Array.from({ length: g.players }, (_, q) => q).filter((q) => isAI(q));
    worker.postMessage({ id, state: g, aiPlayers, levels: [...(G.levels || [])] });
  }

  function aiAct(action) {
    const g = G.g;
    aiActing = true;
    try { if (act(action)) { if (!practice()) undo = []; return; } } finally { aiActing = false; }
    // Should not happen; keep the game moving and say why in the console.
    console.warn('AI action refused:', action, error);
    error = '';
    for (const fallback of [{ type: 'resolveCard' }, { type: 'resolve' }, { type: 'endTurn' }, { type: 'pass' }, { type: 'stop' }]) {
      if (act(fallback)) { if (!practice()) undo = []; return; }
    }
    error = 'The AI got stuck; use Undo or play on for it.';
    void g;
  }

  function scheduleAI() {
    if (aiTimer || thinking) return;
    const next = nextAutomatic();
    if (!next) return;
    aiTimer = setTimeout(() => {
      aiTimer = null;
      if (!root.isConnected || root.hidden) return; // resumes when the Game tab is shown again
      // Decide again now: the game may have changed (an online update) since this was scheduled.
      const now = nextAutomatic();
      if (now) now();
      render();
    }, AI_SPEEDS[G.aiSpeed ?? 1].ms);
  }

  // ----- events ------------------------------------------------------------------
  function startCardPlay(player, cardId, faction) {
    resetSelection();
    cardPlay = { player, cardId, faction, params: {}, skipped: [], done: [] };
    const fields = cardFields(G.g, player, cardId, faction, {});
    if (!fields.length) playCardNow();
  }
  function playCardNow() {
    const { player, cardId, faction, params } = cardPlay;
    const kind = G.g.cards.hands[player].find((c) => c.id === cardId)?.kind;
    cardPlay = null;
    dealPick = null;
    act({ type: 'card', player, card: cardId, faction, ...params, ...(kind === 'diplomacy' ? { deal: 'choose' } : {}) });
  }

  root.addEventListener('click', (e) => {
    const spEl = e.target.closest('[data-id]');
    if (spEl && spEl.closest('svg')) { tap(spEl.dataset.id); return; }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const g = G.g;
    const a = el.dataset.act;
    if (!mayAct(a, el)) { error = waitingFor() ? `Waiting for ${waitingFor()}.` : 'Not your move.'; render(); return; }
    switch (a) {
      case 'forfeit-open': { const who = canForfeit(); forfeit = { p: who[0], step: who.length > 1 ? 0 : 1 }; break; }
      case 'forfeit-who': forfeit = { p: Number(el.dataset.p), step: 1 }; break;
      case 'forfeit-1': if (forfeit) forfeit.step = 2; break;
      case 'forfeit-2': { const p = forfeit?.step === 2 ? forfeit.p : null; forfeit = null; if (p !== null) doForfeit(p); break; }
      case 'forfeit-cancel': forfeit = null; break;
      case 'zoom': G.zoom = Number(el.dataset.z); persist(); break;
      case 'setup-players': G.setup.players = Number(el.dataset.n); persist(); break;
      case 'setup-per': G.setup.perPlayer = Number(el.dataset.n); persist(); break;
      case 'setup-color': {
        const c = setupColors();
        const f = Number(el.dataset.f);
        const i = Number(el.dataset.i);
        const other = c.indexOf(i);
        if (other >= 0) c[other] = c[f];
        c[f] = i;
        persist();
        break;
      }
      case 'setup-name': return;
      case 'past-name': case 'past-email': case 'past-who': case 'past-players': case 'past-each': case 'setup-who': case 'setup-email': case 'person-email': return;
      case 'ratings-toggle': ratingsOpen = !el.parentElement.open; return; // the browser opens or closes it
      case 'person-edit': editing = { id: el.dataset.id, email: profileDb.profiles[el.dataset.id].email || '', error: '' }; break;
      case 'person-cancel': editing = null; break;
      case 'person-save': try { setEmail(editing.id, editing.email); editing = null; } catch (err) { editing.error = err.message; } break;
      case 'person-me': {
        const me = myProfile(); const pr = profileDb.profiles[el.dataset.id];
        if (!me || !pr || !confirm(`Move ${pr.name}'s ${pr.rating.games || 0} game${pr.rating.games === 1 ? '' : 's'} to your account (${me.name}${me.email ? `, ${me.email}` : ''})? This can't be undone.`)) return;
        try { mergeProfiles(pr.id, me.id); } catch (err) { alert(err.message); return; }
        G.setup.names = G.setup.names.map((x) => (findProfile(x) === me ? me.name : x)); editing = null; past = null; persist(); backup();
        break;
      }
      case 'past-open': ratingsOpen = true; past = { each: 3, seats: emptySeats(2), error: '', text: '', saved: null }; break;
      case 'past-close': past = null; break;
      case 'past-add': addPastGame(); break;
      case 'past-undo': if (excludeGame(past.saved)) { past.saved = null; past.error = ''; past.text = 'Taken back out of the ratings.'; backup(); } break;
      case 'setup-level': return;
      case 'online-name': case 'online-code': return;
      case 'online-signin': signIn().catch((err) => { onlineError = err.message; render(); }); return;
      case 'online-signout': signOut(); return;
      case 'online-create': onlineError = ''; hostRoom().catch((err) => { onlineError = err.message; render(); }); return;
      case 'online-join': {
        onlineError = '';
        const code = cleanCode(joinCode);
        if (code.length < 5) { onlineError = 'Type the 5-letter room code.'; break; }
        joinByCode(code).catch((err) => { onlineError = err.message; render(); });
        return;
      }
      case 'online-start': if (isHostMe() && roomFull(online.room)) startRoom(); break;
      case 'online-leave': leaveOnline(); break;
      case 'online-forget': forgetRoom(el.dataset.code); break;
      case 'online-return': {
        const code = el.dataset.code;
        onlineError = '';
        if (online) leaveOnline();
        joinByCode(code).catch((err) => { onlineError = err.message; if (/No game/.test(err.message)) forgetRoom(code); render(); });
        return;
      }
      case 'save-game': saveGameFile(); return;
      case 'count-game':
        if (online || !G.imported || !G.rec || g?.phase !== 'over') return;
        G.imported = false; G.result = null; finishGame();
        break;
      case 'exclude-game':
        if (!confirm('Leave this game out of the ratings? Each person\'s rating goes back to what it was before it.')) return;
        if (excludeGame(G.gameId)) { G.excluded = true; if (!online) persist(); backup(); }
        break;
      case 'load-type': pendingLoad.types[Number(el.dataset.p)] = el.dataset.v; break;
      case 'load-cancel': pendingLoad = null; break;
      case 'load-start':
        if (G.g && G.g.phase !== 'over' && !confirm('Replace the game on this device with the saved one?')) return;
        loadGameFile();
        break;
      case 'export-games': {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([exportJson()], { type: 'application/json' }));
        a.download = `spheres-games-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
        return;
      }
      case 'setup-type': { const t = G.setup.types || []; t[Number(el.dataset.p)] = el.dataset.v; G.setup.types = t; persist(); break; }
      case 'ai-speed': G.aiSpeed = Number(el.dataset.i); persist(); break;
      case 'go-on': {
        const w = pauseNow(g);
        if (!w) break;
        const done = G.goOn?.key === w.key ? G.goOn.players : [];
        G.goOn = { key: w.key, players: [...new Set([...done, ...(online ? [online.seat] : w.waiting)])] };
        persist();
        break;
      }
      case 'setup-info': G.setup.info = { ...infoDefaults(), ...(G.setup.info || {}), [el.dataset.k]: el.dataset.v === '1' }; persist(); break;
      case 'draft-ready': G.draft.ready = true; persist(); break;
      case 'deal':
        setupError = '';
        try { if (!online) checkSeats(); } catch (err) { setupError = err.message; break; }
        deal();
        break;
      case 'pick': pick(el.dataset.id); break;
      case 'abandon':
        if (!online) { G.draft = null; persist(); break; }
        // online: falls through to stepping out; the draft stays for everyone
      case 'new':
        if (online) {
          const msg = online.room.status === 'lobby' ? 'Leave this room?'
            : `Step out of online game ${online.code}? It stays saved: come back any time from "Your online games" on the Game page.${isHostMe() ? ' While you are out, the AI seats and turn-card draws wait for you.' : ''}`;
          if (confirm(msg)) leaveOnline();
          break;
        }
        if (g && g.phase !== 'over' && !confirm('Abandon this game?')) return;
        clearTimeout(aiTimer); aiTimer = null; G.g = null; G.draft = null; G.colors = null; G.types = null; G.levels = null; G.rec = null; G.result = null; G.imported = false; thinking = null; undo = []; redo = []; resetSelection(); cardPlay = null; viewer = null; persist();
        break;
      case 'undo':
        if (undo.length && g?.phase !== 'over') {
          const u = undo.pop();
          if (practice()) {
            redo.push({ s: G.g, actions: G.rec ? G.rec.actions.slice(u.n) : [] });
            clearTimeout(aiTimer); aiTimer = null; thinking = null; // an AI move being worked out is dropped
          }
          G.g = u.s; G.goOn = null; // ask again about the AI turns to come
          if (G.rec) G.rec.actions.length = u.n;
          resetSelection(); cardPlay = null; dealPick = null; error = ''; persist();
        }
        break;
      case 'redo':
        if (redo.length && practice()) {
          const r = redo.pop();
          undo.push({ s: G.g, n: G.rec?.actions.length ?? 0 });
          clearTimeout(aiTimer); aiTimer = null; thinking = null;
          G.g = r.s; G.goOn = null;
          if (G.rec) G.rec.actions.push(...r.actions);
          resetSelection(); cardPlay = null; dealPick = null; error = ''; persist();
        }
        break;
      case 'draw':
        undo = [];
        activeFaction(g); // flips the next turn card, or ends the round when none are left
        G.rec?.actions.push({ type: 'draw' });
        resetSelection();
        persist();
        break;
      case 'pass': {
        const t = g.turn;
        if (g.cards.table.some((x) => x.card.kind === 'infrastructure' && x.faction === t.faction)) { resetSelection(); passPlace = true; break; }
        if (act({ type: 'pass' }) && !canAct(g.turn)) act({ type: 'endTurn' });
        resetSelection();
        break;
      }
      case 'end-turn': act({ type: 'endTurn' }); resetSelection(); break;
      case 'cancel': resetSelection(); break;
      case 'cancel-target': target = null; amount = null; break;
      case 'amt-inc': amount = (amount ?? 0) + 1; break;
      case 'amt-dec': amount = (amount ?? 0) - 1; break;
      case 'amt-max': amount = Infinity; break;
      case 'amt-min': amount = -Infinity; break;
      case 'do-move': {
        const t = actionTo(target);
        act({ type: el.dataset.type, from, to: target, units: clamp(amount, t.min, t.max) });
        resetSelection();
        break;
      }
      case 'attack': act({ type: 'attack', from, to: target }); resetSelection(); break;
      case 'dice': if (el.dataset.side === 'att') attDice = Number(el.dataset.n); else defDice = Number(el.dataset.n); break;
      case 'roll': {
        const r = legal().find((x) => x.type === 'roll');
        act({ type: 'roll', attDice: Math.min(attDice ?? 5, r.maxAttDice), defDice: Math.min(defDice ?? 5, r.maxDefDice) });
        amount = null;
        break;
      }
      case 'resolve': act({ type: 'resolve' }); amount = null; break;
      case 'round-ready': {
        if (!g.battle?.pending) break;
        const players = [...new Set([...readyList(g), Number(el.dataset.p)])];
        if (confirmers(g).every((p) => players.includes(p))) { G.ready = null; act({ type: 'resolve' }); amount = null; } else { G.ready = { key: roundKey(g), players }; persist(); }
        break;
      }
      case 'roll-all':
        while (g.phase === 'battle' && !g.battle.won && !g.stack.length) {
          if (!act({ type: 'round' })) break;
        }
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
      case 'resolve-card': {
        if (!online) { act({ type: 'resolveCard' }); break; }
        const top = g.stack.at(-1);
        const key = `${top.card?.id ?? top.kind}|${g.stack.length}`;
        const passed = G.passes?.key === key ? G.passes.players : [];
        G.passes = { key, players: [...new Set([...passed, online.seat])] };
        const waiting = humans().filter((p) => p !== top.player && !G.passes.players.includes(p));
        if (!waiting.length) act({ type: 'resolveCard' });
        else persist();
        break;
      }
      case 'view-hand': { const p = Number(el.dataset.p); viewer = viewer === p ? null : p; break; }
      case 'hide-hand': viewer = null; break;
      case 'play-card': startCardPlay(viewer ?? soloHuman(), Number(el.dataset.card), Number(el.dataset.f)); break;
      case 'discard': {
        const type = discardOptions(g, viewer) === 'unit' ? 'discardForUnit' : 'desperate';
        act({ type, player: viewer, card: Number(el.dataset.card) });
        break;
      }
      case 'cp-choose': {
        const v = el.dataset.num || /^\d+$/.test(el.dataset.v) ? Number(el.dataset.v) : el.dataset.v;
        cardPlay.params[el.dataset.key] = v;
        break;
      }
      case 'cp-card': {
        const k = el.dataset.key;
        const v = Number(el.dataset.v);
        const cur = cardPlay.params[k] || [];
        cardPlay.params[k] = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
        break;
      }
      case 'cp-done': cardPlay.done.push(el.dataset.key); break;
      case 'mob-continue': G.humanWindow = mobKey(g); persist(); break;
      case 'deal-keep': {
        const id = Number(el.dataset.v);
        const k = dealPick.keep;
        dealPick = { keep: k.includes(id) ? k.filter((x) => x !== id) : k.length < 2 ? [...k, id] : k, give: {} };
        break;
      }
      case 'deal-give': dealPick.give[Number(el.dataset.p)] = Number(el.dataset.v); break;
      case 'deal-done': {
        const pick = dealPick;
        dealPick = null;
        act({ type: 'diplomacyDeal', player: g.cards.deal.player, keep: pick.keep, give: pick.give });
        break;
      }
      case 'sf-split': act({ type: 'forcesSplit', player: Number(el.dataset.p), kills: Number(el.dataset.k) }); break;
      case 'cp-skip': cardPlay.skipped.push(el.dataset.key); break;
      case 'cp-cancel': cardPlay = null; break;
      case 'cp-play': playCardNow(); break;
      default: return;
    }
    render();
    if (a.startsWith('forfeit')) root.querySelector('.forfeit, .result-table')?.scrollIntoView({ block: 'center' });
  });

  root.addEventListener('change', (e) => {
    const a = e.target.dataset.act;
    if (a === 'past-players') { past.seats = emptySeats(Number(e.target.value), past.seats); render(); }
    if (a === 'past-each') past.each = Number(e.target.value);
    if (a === 'past-who') { past.seats[Number(e.target.dataset.p)].who = e.target.value; render(); }
    if (a === 'setup-who') {
      const p = Number(e.target.dataset.p); const v = e.target.value; setupError = '';
      G.setup.names[p] = profileDb.profiles[v]?.name || ''; (G.setup.fresh ||= [])[p] = v === 'new'; (G.setup.emails ||= [])[p] = '';
      persist(); render();
    }
    if (a === 'setup-board') { G.setup.board = e.target.value; persist(); render(); }
    if (a === 'setup-level') { const l = G.setup.levels || []; l[Number(e.target.dataset.p)] = e.target.value; G.setup.levels = l; persist(); }
    if (a === 'amt-set') { amount = parseInt(e.target.value, 10) || 0; render(); }
  });
  root.addEventListener('change', (e) => {
    if (e.target.dataset?.act === 'load-level') { pendingLoad.levels[Number(e.target.dataset.p)] = e.target.value; return; }
    if (e.target.dataset?.act !== 'load-game') return;
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((text) => { readGameFile(text); loadError = ''; }).catch((err) => { loadError = err.message; }).finally(() => render());
  });
  root.addEventListener('input', (e) => {
    if (e.target.dataset.act === 'online-code') joinCode = cleanCode(e.target.value);
    if (e.target.dataset.act === 'online-name') transport()?.setName?.(e.target.value.trim() || 'Player');
    if (e.target.dataset.act === 'past-email') past.seats[Number(e.target.dataset.p)].email = e.target.value;
    if (e.target.dataset.act === 'person-email') editing.email = e.target.value;
    if (e.target.dataset.act === 'setup-email') { (G.setup.emails ||= [])[Number(e.target.dataset.p)] = e.target.value; persist(); }
    if (e.target.dataset.act === 'past-name') past.seats[Number(e.target.dataset.p)].name = e.target.value;
    if (e.target.dataset.act === 'setup-name') { G.setup.names[Number(e.target.dataset.p)] = e.target.value; persist(); }
  });

  // Firebase (if set up): restore sign-in, link the account, rejoin a room after a reload.
  const rejoin = () => {
    const code = sessionStorage.getItem('soi-online-room');
    if (code && !online && transport()?.me()) joinByCode(code).catch(() => sessionStorage.removeItem('soi-online-room'));
  };
  if (cloudConfigured()) {
    initCloud();
    onUser((u) => {
      owner = false; past = null; editing = null;
      isOwner(u).then((yes) => { if (yes && currentUser()?.id === u.id) { owner = true; if (root.isConnected) render(); } });
    });
    onUser((u) => { if (u) { linkAccount(u); rejoin(); } else if (root.isConnected) render(); });
  } else if (useLocalRooms) rejoin();

  render();
  return { render };
}
