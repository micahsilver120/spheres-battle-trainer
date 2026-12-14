// A small neural network that looks at a position and says how well a player is likely to finish.
// Plain JavaScript, no libraries: it runs in Node (training, tournaments) and in the browser.
//
// Value scale: the same as search.js outcome(): 0 (last) to 1 (first place), plus 1 for finishing
// first, so 0 to 2. Features are always from one player's point of view ("mine" vs "theirs"),
// so one saved position gives one training sample per player, and colours/seats don't matter.
import { getBoard } from '../board.js';
import { CARD_KINDS } from './card-types.js';

// Version 1: all of a player's factions together, against all opponents together.
// Version 2: the same inputs first, then every side apart (see sidesOf). Both can be used.
export const FEATURE_VERSION = 2;
export const VALUE_MAX = 2;

const layouts = new Map();
function layout(board) {
  if (!layouts.has(board)) {
    const B = getBoard(board);
    const ids = [...B.SPACES.keys()];
    const index = new Map(ids.map((id, i) => [id, i]));
    const spheres = B.spheres.map((s) => B.SPHERE_TERRITORIES[s.id]);
    const sphereOf = new Map();
    spheres.forEach((list, k) => list.forEach((id) => sphereOf.set(id, k)));
    const space = ids.map((id) => B.SPACES.get(id));
    const near = ids.map((id) => B.neighbors(id).map((n) => index.get(n)).filter((n) => n !== undefined));
    layouts.set(board, { ids, index, spheres, sphereOf, space, near });
  }
  return layouts.get(board);
}

const GLOBALS = 35;
const SIDES = 6; // my lead faction, my others, top rival's lead, top rival's others, second rival, other rivals
const PER_SIDE = 15; const EXTRA = 5;
export function featureCount(board = 'original', version = FEATURE_VERSION) {
  const L = layout(board);
  const v1 = L.ids.length * 2 + L.spheres.length * 2 + GLOBALS;
  return version === 1 ? v1 : v1 + SIDES * (L.ids.length + L.spheres.length + PER_SIDE) + EXTRA + 1 + CARD_KINDS.length;
}

/** The parts of a game the network looks at, small enough to save thousands of them. */
export function snapshot(state) {
  const spaces = {};
  for (const id of Object.keys(state.spaces)) {
    const s = state.spaces[id];
    if (s && s.owner !== null && s.owner !== undefined) spaces[id] = [s.owner, s.units];
  }
  const hands = Array.from({ length: state.players }, (_, p) => state.cards?.hands?.[p]?.length ?? 0);
  return {
    b: state.board, r: state.round, R: state.rounds, x: state.bonusRound || 0, ph: state.phase,
    n: state.players, f: state.factions.map((q) => q.player), s: spaces, c: { ...state.cardHolder },
    h: hands, hk: hands.map((_, p) => (state.cards?.hands?.[p] || []).map((c) => c.kind)), d: Array.isArray(state.deck) ? state.deck.slice() : null, t: state.turn?.faction ?? null,
  };
}

// A snapshot or a live game state, seen the same way.
function view(v) {
  if (v.f && v.s) {
    return { board: v.b, round: v.r, rounds: v.R, bonus: v.x, phase: v.ph, players: v.n, owners: v.f,
      spaces: v.s, compact: true, holder: v.c, hands: v.h, kinds: v.hk || null, deck: v.d, turn: v.t };
  }
  return {
    board: v.board, round: v.round, rounds: v.rounds, bonus: v.bonusRound || 0, phase: v.phase,
    players: v.players, owners: v.factions.map((q) => q.player), spaces: v.spaces, compact: false,
    holder: v.cardHolder, hands: Array.from({ length: v.players }, (_, p) => v.cards?.hands?.[p]?.length ?? 0),
    kinds: Array.from({ length: v.players }, (_, p) => (v.cards?.hands?.[p] || []).map((c) => c.kind)),
    deck: Array.isArray(v.deck) ? v.deck : null, turn: v.turn?.faction ?? null,
  };
}

/** The network's input for `player` in a position (a game state or a snapshot). */
export function features(position, player, version = FEATURE_VERSION) {
  const v = view(position);
  const L = layout(v.board);
  const nf = v.owners.length;
  const x = new Float32Array(featureCount(v.board, version));
  const units = new Float64Array(nf); const prod = new Float64Array(nf); const oil = new Float64Array(nf);
  const caps = new Float64Array(nf); const terr = new Float64Array(nf); const cards = new Float64Array(nf);
  const inSphere = Array.from({ length: nf }, () => new Uint8Array(L.spheres.length));
  for (const id in v.spaces) {
    const sp = v.spaces[id];
    const owner = v.compact ? sp[0] : sp?.owner; const u = v.compact ? sp[1] : sp?.units;
    if (owner === null || owner === undefined || !(u > 0)) continue;
    const i = L.index.get(id); if (i === undefined) continue;
    const mine = v.owners[owner] === player;
    x[i * 2 + (mine ? 0 : 1)] = Math.min(u, 30) / 10;
    units[owner] += u;
    const info = L.space[i];
    if (info.kind === 'land') {
      terr[owner]++; prod[owner] += info.value || 0;
      if (info.oil) oil[owner]++;
      if (info.capital) caps[owner]++;
      const k = L.sphereOf.get(id); if (k !== undefined) inSphere[owner][k]++;
    }
  }
  for (const c in v.holder) { const f = v.holder[c]; if (f !== null && f !== undefined) cards[f]++; }
  let o = L.ids.length * 2;
  const spheres = new Float64Array(nf);
  for (let k = 0; k < L.spheres.length; k++) {
    const len = L.spheres[k].length; let me = 0; let them = 0;
    for (let f = 0; f < nf; f++) {
      const c = inSphere[f][k];
      if (c === len) spheres[f]++;
      if (v.owners[f] === player) me = Math.max(me, c); else them = Math.max(them, c);
    }
    x[o++] = me / len; x[o++] = them / len;
  }
  // Per player: their best faction decides their place, so use best and total.
  const P = v.players;
  const best = (arr, p) => { let m = 0; for (let f = 0; f < nf; f++) if (v.owners[f] === p) m = Math.max(m, arr[f]); return m; };
  const total = (arr, p) => { let t = 0; for (let f = 0; f < nf; f++) if (v.owners[f] === p) t += arr[f]; return t; };
  const others = Array.from({ length: P }, (_, p) => p).filter((p) => p !== player);
  const mx = (fn) => (others.length ? Math.max(...others.map(fn)) : 0);
  const deckOf = new Float64Array(nf);
  if (v.deck) for (const f of v.deck) if (f >= 0 && f < nf) deckOf[f]++;
  const push = (val) => { x[o++] = val; };
  push((v.round - 1) / Math.max(1, v.rounds)); push(v.bonus ? 1 : 0);
  push(v.phase === 'mobilize' ? 1 : 0); push(v.phase === 'actions' ? 1 : 0); push(v.phase === 'battle' ? 1 : 0);
  for (let n = 2; n <= 5; n++) push(P === n ? 1 : 0);
  push(nf / P / 4);
  const mySph = best(spheres, player); const oppSph = mx((p) => best(spheres, p));
  push(mySph / 4); push(oppSph / 4); push((mySph - oppSph) / 4);
  push(total(spheres, player) / 8); push(mx((p) => total(spheres, p)) / 8);
  const myCap = best(caps, player); const oppCap = mx((p) => best(caps, p));
  push(myCap / 4); push(oppCap / 4); push((myCap - oppCap) / 4);
  push(best(cards, player) / 4); push(mx((p) => best(cards, p)) / 4);
  push(total(prod, player) / 60); push(mx((p) => total(prod, p)) / 60);
  push(best(prod, player) / 49); push(mx((p) => best(prod, p)) / 49);
  push(total(oil, player) / 10); push(mx((p) => total(oil, p)) / 10);
  push(total(units, player) / 60); push(mx((p) => total(units, p)) / 60);
  push(total(terr, player) / 30); push(mx((p) => total(terr, p)) / 30);
  push((v.hands[player] || 0) / 5); push(mx((p) => v.hands[p] || 0) / 5);
  push(total(deckOf, player) / 10); push(mx((p) => total(deckOf, p)) / 10);
  push(v.turn !== null && v.turn !== undefined && v.owners[v.turn] === player ? 1 : 0);
  if (version > 1) o = sidesOf(x, o, { v, L, player, units, prod, oil, caps, terr, cards, spheres, inSphere, deckOf });
  if (o !== x.length) throw new Error(`feature count ${o}, expected ${x.length}`);
  return x;
}

// Version 2: who holds what, side by side. A player finishes by their best faction, so that one
// is kept apart from their others, and the rivals are kept apart from each other, strongest first.
function sidesOf(x, at, q) {
  const { v, L, player } = q;
  let o = at; const nf = v.owners.length; const P = v.players; const nIds = L.ids.length;
  const key = (f) => q.spheres[f] * 1e4 + q.caps[f] * 100 + q.cards[f]; // the rulebook's scoring order
  const byPlayer = Array.from({ length: P }, () => []);
  for (let f = 0; f < nf; f++) byPlayer[v.owners[f]].push(f);
  for (const list of byPlayer) list.sort((a, b) => key(b) - key(a) || q.prod[b] - q.prod[a] || q.units[b] - q.units[a]);
  // Finishing order if the game ended now: best faction first, then the next best.
  const cmp = (p, r) => { // negative: p is ahead of r
    const a = byPlayer[p]; const b = byPlayer[r];
    for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (b[i] === undefined ? -1 : key(b[i])) - (a[i] === undefined ? -1 : key(a[i])); if (d) return d; }
    return 0;
  };
  const rivals = []; let ahead = 0; let level = 0;
  for (let p = 0; p < P; p++) if (p !== player) { rivals.push(p); const d = cmp(p, player); if (d < 0) ahead++; else if (d === 0) level++; }
  rivals.sort((a, b) => cmp(a, b) || q.prod[byPlayer[b][0]] - q.prod[byPlayer[a][0]] || a - b);
  const side = new Int8Array(nf);
  byPlayer[player].forEach((f, i) => { side[f] = i ? 1 : 0; });
  rivals.forEach((p, k) => byPlayer[p].forEach((f, i) => { side[f] = k === 0 ? (i ? 3 : 2) : k === 1 ? 4 : 5; }));

  const owner = new Int8Array(nIds).fill(-1); const army = new Float64Array(nIds);
  for (const id in v.spaces) {
    const sp = v.spaces[id]; const i = L.index.get(id);
    const f = v.compact ? sp[0] : sp?.owner; const u = v.compact ? sp[1] : sp?.units;
    if (i === undefined || f === null || f === undefined || !(u > 0)) continue;
    owner[i] = f; army[i] = u; x[o + side[f] * nIds + i] = Math.min(u, 30) / 10;
  }
  o += SIDES * nIds;

  const S = L.spheres.length;
  const sums = Array.from({ length: SIDES }, () => new Float64Array(PER_SIDE));
  // In danger: a rival next door could attack with more units than stand here.
  const shaky = Array.from({ length: nf }, () => new Uint8Array(S));
  for (let i = 0; i < nIds; i++) {
    const f = owner[i]; if (f < 0) continue;
    let most = 0; let open = 0;
    for (const n of L.near[i]) {
      const g = owner[n];
      if (g < 0) open++; else if (v.owners[g] !== v.owners[f]) most = Math.max(most, army[n] - 1);
    }
    const t = sums[side[f]]; const info = L.space[i];
    if (open) t[14] += 1 / 10;
    if (most <= army[i]) continue;
    t[9] += 1 / 10;
    if (info.kind !== 'land') continue;
    t[10] += (info.value || 0) / 20; if (info.capital) t[11] += 1 / 3;
    const k = L.sphereOf.get(L.ids[i]); if (k !== undefined) shaky[f][k] = 1;
  }
  for (let f = 0; f < nf; f++) {
    const t = sums[side[f]]; const top = (j, val) => { t[j] = Math.max(t[j], val); };
    top(0, q.spheres[f] / 3); top(1, q.caps[f] / 4); top(2, q.cards[f] / 3);
    t[3] += q.prod[f] / 40; t[4] += q.oil[f] / 7; t[5] += q.units[f] / 40; t[6] += q.terr[f] / 15;
    t[7] += q.deckOf[f] / 4; if (v.turn === f) t[8] = 1;
    for (let k = 0; k < S; k++) {
      const len = L.spheres[k].length; const c = q.inSphere[f][k];
      x[o + side[f] * S + k] = Math.max(x[o + side[f] * S + k], c / len);
      if (c === len && shaky[f][k]) t[12] += 1 / 2;
      if (c === len - 1 && c > 0) t[13] += 1 / 2;
    }
  }
  o += SIDES * S;
  for (const t of sums) for (let j = 0; j < PER_SIDE; j++) x[o++] = t[j];
  // The result if the game ended now, on the network's own scale, and how far the leaders are apart.
  const n = P; const place = ahead + 1 + level / 2;
  x[o++] = n > 1 ? (n - place) / (n - 1) : 1; x[o++] = ahead === 0 ? 1 / (level + 1) : 0;
  const gap = (fn) => fn(byPlayer[player][0]) - fn(byPlayer[rivals[0]]?.[0] ?? byPlayer[player][0]);
  x[o++] = gap((f) => q.spheres[f]) / 3; x[o++] = gap((f) => q.caps[f]) / 4; x[o++] = gap((f) => q.prod[f]) / 30;
  // Which special cards I hold (never anyone else's). Games saved before 2026-12-14 don't say.
  x[o++] = v.kinds ? 1 : 0;
  for (const kind of v.kinds?.[player] || []) x[o + CARD_KINDS.indexOf(kind)] += 1 / 2;
  return o + CARD_KINDS.length;
}

// ----- the network: two hidden layers, ReLU, one sigmoid output (0..1 = value / VALUE_MAX) -----
export class Net {
  constructor(sizes, seed = 1) {
    this.sizes = sizes; this.version = FEATURE_VERSION;
    let t = seed >>> 0;
    const rand = () => { t = (t + 0x6d2b79f5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());
    this.W = []; this.B = [];
    for (let l = 0; l < sizes.length - 1; l++) {
      const a = sizes[l]; const b = sizes[l + 1];
      const w = new Float32Array(a * b); const k = Math.sqrt(2 / a);
      for (let i = 0; i < w.length; i++) w[i] = gauss() * k * (l === sizes.length - 2 ? 0.5 : 1);
      this.W.push(w); this.B.push(new Float32Array(b));
    }
    this.acts = sizes.map((s) => new Float32Array(s));
    // Which inputs of each layer aren't zero: most spaces are empty, so this skips most of the work.
    this.live = sizes.map((s) => new Int32Array(s)); this.liveN = sizes.map(() => 0);
  }

  /** Output 0..1 for one input: all the numbers, or { idx, val } with only those that aren't zero. */
  forward(x) {
    const A = this.acts;
    if (x.idx) { A[0].fill(0); for (let i = 0; i < x.idx.length; i++) A[0][x.idx[i]] = x.val[i]; } else A[0].set(x);
    const last = this.W.length - 1;
    for (let l = 0; l <= last; l++) {
      const inp = A[l]; const out = A[l + 1]; const w = this.W[l]; const b = this.B[l];
      const n = inp.length; const m = out.length; const live = this.live[l];
      let c = 0; for (let i = 0; i < n; i++) if (inp[i] !== 0) live[c++] = i;
      this.liveN[l] = c;
      for (let j = 0; j < m; j++) {
        let s = b[j]; const row = j * n;
        for (let k = 0; k < c; k++) { const i = live[k]; s += w[row + i] * inp[i]; }
        out[j] = l === last ? 1 / (1 + Math.exp(-s)) : (s > 0 ? s : 0);
      }
    }
    return A[A.length - 1][0];
  }

  /** Adds this sample's gradient (squared error, weighted) to G. Returns the weighted error. */
  backward(x, y, weight, G) {
    const p = this.forward(x);
    const A = this.acts; const last = this.W.length - 1;
    let delta = new Float32Array([2 * (p - y) * p * (1 - p) * weight]);
    for (let l = last; l >= 0; l--) {
      const inp = A[l]; const n = inp.length; const m = A[l + 1].length;
      const gw = G.W[l]; const gb = G.B[l]; const w = this.W[l];
      const prev = l > 0 ? new Float32Array(n) : null; const live = this.live[l]; const c = this.liveN[l];
      for (let j = 0; j < m; j++) {
        const d = delta[j]; if (d === 0) continue;
        gb[j] += d; const row = j * n;
        // A unit that is off (ReLU at zero) neither changes these weights nor passes error back.
        if (prev) for (let k = 0; k < c; k++) { const i = live[k]; gw[row + i] += d * inp[i]; prev[i] += d * w[row + i]; }
        else for (let k = 0; k < c; k++) { const i = live[k]; gw[row + i] += d * inp[i]; }
      }
      delta = prev;
    }
    return weight * (p - y) ** 2;
  }

  /**
   * A bigger network that gives exactly the same answers: new inputs and new units start
   * without influence, and training decides how to use them.
   */
  grow(sizes, seed = 1) {
    const big = new Net(sizes, seed); const last = this.W.length - 1;
    if (sizes.length !== this.sizes.length || sizes.some((s, l) => s < this.sizes[l])) throw new Error(`cannot grow ${this.sizes} to ${sizes}`);
    for (let l = 0; l <= last; l++) {
      const a = this.sizes[l]; const b = this.sizes[l + 1]; const A = sizes[l];
      for (let j = 0; j < b; j++) {
        for (let i = 0; i < A; i++) big.W[l][j * A + i] = i < a ? this.W[l][j * a + i] : 0;
        big.B[l][j] = this.B[l][j];
      }
    }
    return big;
  }

  toJSON(meta = {}) {
    const r = (a) => Array.from(a, (v) => Math.round(v * 1e5) / 1e5);
    return { kind: 'soi-value-net', featureVersion: this.version, sizes: this.sizes, W: this.W.map(r), B: this.B.map(r), ...meta };
  }

  static fromJSON(o) {
    if (o.kind !== 'soi-value-net') throw new Error('not a value network file');
    if (!(o.featureVersion >= 1 && o.featureVersion <= FEATURE_VERSION)) throw new Error(`network made for feature version ${o.featureVersion}, this code knows 1 to ${FEATURE_VERSION}`);
    const n = new Net(o.sizes); n.version = o.featureVersion;
    o.W.forEach((w, l) => n.W[l].set(w)); o.B.forEach((b, l) => n.B[l].set(b));
    return n;
  }
}

/** Adam optimiser over a Net's weights. */
export class Adam {
  constructor(net, lr = 1e-3) {
    this.net = net; this.lr = lr; this.t = 0;
    const like = (arrs) => arrs.map((a) => new Float32Array(a.length));
    this.m = { W: like(net.W), B: like(net.B) }; this.v = { W: like(net.W), B: like(net.B) };
    this.G = { W: like(net.W), B: like(net.B) };
  }

  zero() { for (const k of ['W', 'B']) for (const g of this.G[k]) g.fill(0); }

  step(scale, decay = 0) {
    this.t++;
    const b1 = 0.9; const b2 = 0.999; const c1 = 1 - b1 ** this.t; const c2 = 1 - b2 ** this.t;
    for (const k of ['W', 'B']) {
      this.net[k].forEach((w, l) => {
        const g = this.G[k][l]; const m = this.m[k][l]; const v = this.v[k][l];
        for (let i = 0; i < w.length; i++) {
          const gi = g[i] * scale + (k === 'W' ? decay * w[i] : 0);
          m[i] = b1 * m[i] + (1 - b1) * gi; v[i] = b2 * v[i] + (1 - b2) * gi * gi;
          w[i] -= this.lr * (m[i] / c1) / (Math.sqrt(v[i] / c2) + 1e-8);
        }
      });
    }
  }
}

// ----- the network in use by the search AI --------------------------------------------------
let active = null;
export function setValueNet(net) { active = net; }
export const hasValueNet = () => !!active;
/** How well `player` is likely to finish from here (0..2), by the network in use. */
export function netValue(state, player) {
  if (!active) throw new Error('no value network loaded');
  return active.forward(features(state, player, active.version)) * VALUE_MAX;
}
