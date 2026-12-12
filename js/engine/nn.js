// A small neural network that looks at a position and says how well a player is likely to finish.
// Plain JavaScript, no libraries: it runs in Node (training, tournaments) and in the browser.
//
// Value scale: the same as search.js outcome(): 0 (last) to 1 (first place), plus 1 for finishing
// first, so 0 to 2. Features are always from one player's point of view ("mine" vs "theirs"),
// so one saved position gives one training sample per player, and colours/seats don't matter.
import { getBoard } from '../board.js';

export const FEATURE_VERSION = 1;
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
    layouts.set(board, { ids, index, spheres, sphereOf, space });
  }
  return layouts.get(board);
}

const GLOBALS = 35;
export function featureCount(board = 'original') {
  const L = layout(board);
  return L.ids.length * 2 + L.spheres.length * 2 + GLOBALS;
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
    h: hands, d: Array.isArray(state.deck) ? state.deck.slice() : null, t: state.turn?.faction ?? null,
  };
}

// A snapshot or a live game state, seen the same way.
function view(v) {
  if (v.f && v.s) {
    return { board: v.b, round: v.r, rounds: v.R, bonus: v.x, phase: v.ph, players: v.n, owners: v.f,
      spaces: v.s, compact: true, holder: v.c, hands: v.h, deck: v.d, turn: v.t };
  }
  return {
    board: v.board, round: v.round, rounds: v.rounds, bonus: v.bonusRound || 0, phase: v.phase,
    players: v.players, owners: v.factions.map((q) => q.player), spaces: v.spaces, compact: false,
    holder: v.cardHolder, hands: Array.from({ length: v.players }, (_, p) => v.cards?.hands?.[p]?.length ?? 0),
    deck: Array.isArray(v.deck) ? v.deck : null, turn: v.turn?.faction ?? null,
  };
}

/** The network's input for `player` in a position (a game state or a snapshot). */
export function features(position, player) {
  const v = view(position);
  const L = layout(v.board);
  const nf = v.owners.length;
  const x = new Float32Array(L.ids.length * 2 + L.spheres.length * 2 + GLOBALS);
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
  if (o !== x.length) throw new Error(`feature count ${o}, expected ${x.length}`);
  return x;
}

// ----- the network: two hidden layers, ReLU, one sigmoid output (0..1 = value / VALUE_MAX) -----
export class Net {
  constructor(sizes, seed = 1) {
    this.sizes = sizes;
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

  /** Output 0..1 for one input. */
  forward(x) {
    const A = this.acts; A[0].set(x);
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

  toJSON(meta = {}) {
    const r = (a) => Array.from(a, (v) => Math.round(v * 1e5) / 1e5);
    return { kind: 'soi-value-net', featureVersion: FEATURE_VERSION, sizes: this.sizes, W: this.W.map(r), B: this.B.map(r), ...meta };
  }

  static fromJSON(o) {
    if (o.kind !== 'soi-value-net') throw new Error('not a value network file');
    if (o.featureVersion !== FEATURE_VERSION) throw new Error(`network made for feature version ${o.featureVersion}, this code uses ${FEATURE_VERSION}: train it again`);
    const n = new Net(o.sizes);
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
  return active.forward(features(state, player)) * VALUE_MAX;
}
