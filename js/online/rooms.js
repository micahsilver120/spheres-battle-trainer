// Online rooms: one shared record per game, found by a short code. Every device shows the
// same game; a device only makes moves for its own seat; AI seats are played by the host.
//
// A room: { code, host, status: 'lobby' | 'playing', created, seats, v, game }
//   seats[p] = { type: 'human', id, name } (id null while open) or { type: 'ai', level, name }
//   v counts changes, so a device never overwrites a newer game with an older one.
//   game: the shared part of the Game tab's state (draft, game, move record), as JSON text.
//
// The transport is Firebase (cloud.js) or, for testing on one computer, localTransport().

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I
export const newCode = () => Array.from({ length: 5 }, () => CODE_LETTERS[Math.floor(Math.random() * CODE_LETTERS.length)]).join('');
export const cleanCode = (s) => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

/** Make a room. seatTypes[p] = { type: 'human' } or { type: 'ai', level }. The host takes seat 0. */
export async function createRoom(t, seatTypes, names, setup = {}) {
  const me = t.me();
  if (!me) throw new Error('Sign in first.');
  for (let tries = 0; tries < 5; tries++) {
    const code = newCode();
    const seats = seatTypes.map((s, p) => (s.type === 'ai'
      ? { type: 'ai', level: s.level, name: names[p] || `AI ${p + 1}` }
      : { type: 'human', id: p === 0 ? me.id : null, name: p === 0 ? me.name : '' }));
    const room = { code, host: me.id, status: 'lobby', created: Date.now(), seats, setup, v: 0, game: null };
    if (await t.create(code, room)) return room;
  }
  throw new Error('Could not make a room code; try again.');
}

/** Join: take back your own seat, or the first open one. Returns { room, seat }. */
export async function joinRoom(t, code) {
  const me = t.me();
  if (!me) throw new Error('Sign in first.');
  let seat = -1;
  const room = await t.update(code, (r) => {
    if (!r) throw new Error(`No game with code ${code}.`);
    seat = r.seats.findIndex((s) => s.type === 'human' && s.id === me.id);
    if (seat >= 0) return { ...r, seats: r.seats.map((s, p) => (p === seat ? { ...s, name: me.name } : s)) };
    if (r.status !== 'lobby') throw new Error('That game has already started.');
    seat = r.seats.findIndex((s) => s.type === 'human' && !s.id);
    if (seat < 0) throw new Error('That game is full.');
    return { ...r, seats: r.seats.map((s, p) => (p === seat ? { type: 'human', id: me.id, name: me.name } : s)) };
  });
  return { room, seat };
}

/** Which seat is mine in this room (or -1). */
export const mySeat = (room, me) => (room && me ? room.seats.findIndex((s) => s.type === 'human' && s.id === me.id) : -1);
export const isHost = (room, me) => Boolean(room && me && room.host === me.id);
export const roomFull = (room) => room.seats.every((s) => s.type === 'ai' || s.id);

/**
 * Save a new version of the shared game. Fails (returns null) if someone else saved first
 * since `baseV`: the caller then takes the newer version instead.
 */
export function pushGame(t, code, game, baseV, status) {
  return t.update(code, (r) => {
    if (!r || r.v !== baseV) return null;
    return { ...r, v: r.v + 1, game: JSON.stringify(game), status: status || r.status };
  });
}

export const leaveRoom = (t, code) => t.update(code, (r) => {
  const me = t.me();
  if (!r || r.status !== 'lobby') return null;
  return { ...r, seats: r.seats.map((s) => (s.type === 'human' && s.id === me.id && r.host !== me.id ? { ...s, id: null, name: '' } : s)) };
});

// ----- local test transport: rooms shared between tabs of one browser -----------------------
// For trying online play without Firebase: open the game in two tabs, add ?local-rooms to the
// address. Each tab is its own player.
export function localTransport() {
  const key = (code) => `soi-room-${code}`;
  let id = sessionStorage.getItem('soi-local-id');
  if (!id) { id = `local-${Math.random().toString(36).slice(2, 8)}`; sessionStorage.setItem('soi-local-id', id); }
  const channel = new BroadcastChannel('soi-rooms');
  const read = (code) => { try { return JSON.parse(localStorage.getItem(key(code))); } catch { return null; } };
  const write = (code, data) => { localStorage.setItem(key(code), JSON.stringify(data)); channel.postMessage(code); };
  const watchers = new Map();
  channel.onmessage = (e) => { for (const [code, cbs] of watchers) if (code === e.data) for (const cb of cbs) cb(read(code)); };
  return {
    kind: 'local',
    me: () => ({ id, name: sessionStorage.getItem('soi-local-name') || `Tab ${id.slice(-3)}` }),
    setName: (n) => sessionStorage.setItem('soi-local-name', n),
    async create(code, data) { if (read(code)) return false; write(code, data); return true; },
    async get(code) { return read(code); },
    watch(code, cb) {
      if (!watchers.has(code)) watchers.set(code, new Set());
      watchers.get(code).add(cb);
      setTimeout(() => cb(read(code)), 0);
      // Tab messages can be missed (e.g. while a tab reloads): also check every 2 seconds.
      let lastV = -1;
      const poll = setInterval(() => { const r = read(code); if (r && r.v !== lastV) { lastV = r.v; cb(r); } }, 2000);
      return () => { watchers.get(code).delete(cb); clearInterval(poll); };
    },
    async update(code, fn) {
      const next = fn(read(code));
      if (!next) return null;
      write(code, next);
      for (const cb of watchers.get(code) || []) cb(next);
      return next;
    },
  };
}
