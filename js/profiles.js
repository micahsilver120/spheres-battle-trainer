// Player profiles and the record of every finished game, kept on this device (and copied to
// the cloud when signed in, see online/sync.js). Ratings use Plackett-Luce over every finishing
// place, on the Elo scale where the Easy AI is about 1000. AI seats count at their level's
// measured rating and are not changed by the game; only people's ratings move.
import { playerPlaces, newRating, rateGame, toElo, conservativeElo, MU, ELO_PER_MU } from './engine/index.js';
import { LEVEL_RATINGS } from './engine/level-ratings.js';

const KEY = 'soi-profiles-v1';

function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && d.profiles && Array.isArray(d.games)) return d;
  } catch { /* fresh start */ }
  return { profiles: {}, games: [] };
}

export const db = load();
const listeners = new Set();
export const onChange = (fn) => listeners.add(fn);

export function saveDb() {
  localStorage.setItem(KEY, JSON.stringify(db));
  for (const fn of listeners) fn(db);
}

const norm = (name) => name.trim().toLowerCase().replace(/\s+/g, ' ');
// Placeholder names given to unnamed seats are not people we can track.
export const isPlaceholder = (name) => /^(player|ai) \d+$/i.test(name.trim());

export function findProfile(name) {
  if (!name || isPlaceholder(name)) return null;
  return Object.values(db.profiles).find((p) => norm(p.name) === norm(name)) || null;
}

export function getOrCreateProfile(name) {
  if (!name || isPlaceholder(name)) return null;
  let p = findProfile(name);
  if (!p) {
    const id = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    p = { id, name: name.trim(), rating: newRating(), created: new Date().toISOString(), uid: null };
    db.profiles[id] = p;
  }
  return p;
}

export const eloOf = (p) => toElo(p.rating);
export const sureEloOf = (p) => conservativeElo(p.rating);

/** An AI level as a fixed opponent: its measured rating, with little uncertainty. */
export function aiRating(level) {
  const elo = LEVEL_RATINGS[level] ?? 1000;
  return { mu: MU + (elo - 1000) / ELO_PER_MU, sigma: 1 };
}

/** How much a game counts: 5-player (and bigger) games count half. */
export const gameWeight = (players) => (players >= 5 ? 0.5 : 1);

/**
 * Save a finished game and update the people's ratings.
 * seats[p] = { name, type: 'human' | 'ai', level }. rec = { opts, actions } (the full move list).
 * Returns per player: place, and for tracked people the rating before and after.
 */
export function recordGame(g, seats, rec, id) {
  const done = id && db.games.find((x) => x.id === id);
  if (done) return done.seats; // an online game seen again (after a reload): rate it once
  return rateAndSave(seats, playerPlaces(g).place, {
    id: id || newId(),
    board: g.board,
    players: g.players,
    factions: g.factions.map((x) => x.player),
    rounds: g.round,
    bonusRounds: g.bonusRound || 0,
    winnerPlayer: g.winner?.winnerPlayer ?? null,
    summary: g.winner?.summary || '',
    rec, // newGame options + every action, so the game can be replayed and learned from
  });
}

/**
 * Add a game that wasn't played in this browser (at the table, say): only who played and where
 * they finished. places[p]: 1 = first. It counts for the ratings like any other game. Returns its id.
 */
export function recordPastGame(seats, places, factionsEach, board = 'original') {
  const names = seats.filter((s) => s.type === 'human').map((s) => norm(s.name || ''));
  if (seats.some((s) => s.type === 'human' && (!s.name?.trim() || isPlaceholder(s.name)))) throw new Error('Type a name for every person.');
  if (!names.length) throw new Error('Add at least one person: AI ratings don\'t change.');
  if (new Set(names).size < names.length) throw new Error('The same person is in the game twice.');
  const n = seats.length; const id = newId(); const first = places.indexOf(1);
  rateAndSave(seats, places, {
    id, board, players: n, factions: Array.from({ length: n * factionsEach }, (_, f) => f % n),
    rounds: null, bonusRounds: 0, winnerPlayer: first, summary: `${seats[first].name} won`, rec: null, manual: true,
  });
  return id;
}

const newId = () => `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function rateAndSave(seats, place, info) {
  const people = seats.map((s) => (s.type === 'human' ? getOrCreateProfile(s.name) : null));
  const before = seats.map((s, p) => (people[p] ? { ...people[p].rating } : aiRating(s.level)));
  const rated = people.some(Boolean);
  const after = rated ? rateGame(before, place, gameWeight(info.players)) : before;
  const result = seats.map((s, p) => ({
    player: p, name: s.name, type: s.type, level: s.level || null, place: place[p],
    profileId: people[p]?.id || null,
    before: people[p] ? toElo(before[p]) : null,
    after: people[p] ? toElo(after[p]) : null,
    ratingBefore: people[p] ? { ...people[p].rating } : null, // to take the game back out (excludeGame)
  }));
  people.forEach((pr, p) => { if (pr) pr.rating = { ...after[p], games: (pr.rating.games || 0) + 1 }; });
  db.games.push({ ...info, date: new Date().toISOString(), weight: gameWeight(info.players), seats: result, synced: false });
  saveDb();
  return result;
}

/** Everything, as a file to keep or move to another device. */
export function exportJson() {
  return JSON.stringify(db, null, 1);
}

/**
 * Leave a finished game out of the ratings: each person's rating goes back to what it was before
 * it (only if it's still their latest game). The record stays, marked excluded, for replays and training.
 */
export function excludeGame(id) {
  const gm = db.games.find((x) => x.id === id);
  if (!gm || gm.excluded) return false;
  for (const s of gm.seats) {
    const pr = s.profileId && db.profiles[s.profileId];
    if (!pr || !s.ratingBefore) continue;
    const later = db.games.some((x) => x !== gm && !x.excluded && x.date > gm.date && x.seats.some((t) => t.profileId === pr.id));
    if (!later) pr.rating = { ...s.ratingBefore };
  }
  gm.excluded = true;
  saveDb();
  return true;
}

/** People's profiles, best first. */
export function leaderboard() {
  return Object.values(db.profiles).sort((a, b) => eloOf(b) - eloOf(a));
}

/** A person's results against each AI level: games, average place, wins. */
export function recordVsAI(profileId) {
  const out = {};
  for (const gm of db.games) {
    if (gm.excluded) continue;
    const me = gm.seats.find((s) => s.profileId === profileId);
    if (!me) continue;
    for (const s of gm.seats) {
      if (s.type !== 'ai') continue;
      const r = (out[s.level] ??= { games: 0, beat: 0, lostTo: 0 });
      r.games++;
      if (me.place < s.place) r.beat++;
      else if (me.place > s.place) r.lostTo++;
    }
  }
  return out;
}
