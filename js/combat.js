// Spheres of Influence combat engine.
// Pure functions, no DOM: runs in the browser (ES module) and in Node (node --test).
// Every number here is "troops in the fight": the one troop that must stay
// behind in the attacking territory is never counted.

export const DEFAULT_RULES = Object.freeze({
  mode: 'atLeast', // 'atLeast' = a group kills if its dice sum to 6 or more; 'exact' = exactly 6
  specialDice: 1,  // defender's special dice per round (0, 1 or 2)
  maxDice: 5,      // most dice either side can roll in one round
});

export function normalizeRules(rules = {}) {
  const r = { ...DEFAULT_RULES, ...rules };
  if (r.mode !== 'atLeast' && r.mode !== 'exact') throw new Error(`unknown mode ${r.mode}`);
  return r;
}

const groupHits = (sum, mode) => (mode === 'exact' ? sum === 6 : sum >= 6);

// ---------------------------------------------------------------------------
// Grouping: split dice into the largest number of disjoint groups that each
// sum to 6 or more (or exactly 6). Dice that are not in any group are wasted.
// Returns { kills, groups } where groups holds arrays of indexes into `dice`.
// ---------------------------------------------------------------------------
export function bestGrouping(dice, mode = DEFAULT_RULES.mode) {
  const n = dice.length;
  if (n > 12) throw new Error('too many dice to group');
  const size = 1 << n;
  const sums = new Int32Array(size);
  for (let m = 1; m < size; m++) {
    const low = m & -m;
    sums[m] = sums[m ^ low] + dice[31 - Math.clz32(low)];
  }
  const best = new Int8Array(size).fill(-1);
  const pick = new Int32Array(size); // group chosen at this mask (0 = lowest die unused)
  best[0] = 0;

  const solve = (mask) => {
    if (best[mask] >= 0) return best[mask];
    const low = mask & -mask;
    const rest = mask ^ low;
    // The lowest die is either left out...
    let top = solve(rest);
    let choice = 0;
    // ...or sits in some group with a subset of the others.
    for (let sub = rest; ; sub = (sub - 1) & rest) {
      const g = sub | low;
      if (groupHits(sums[g], mode)) {
        const v = 1 + solve(mask ^ g);
        // On ties prefer the group with fewer dice (cleaner display).
        if (v > top || (v === top && choice !== 0 && popcount(g) < popcount(choice))) {
          top = v;
          choice = g;
        }
      }
      if (sub === 0) break;
    }
    best[mask] = top;
    pick[mask] = choice;
    return top;
  };

  const full = size - 1;
  const kills = solve(full);
  const groups = [];
  let mask = full;
  while (mask) {
    const g = pick[mask];
    if (g === 0) {
      mask ^= mask & -mask;
    } else {
      const idx = [];
      for (let i = 0; i < n; i++) if (g & (1 << i)) idx.push(i);
      groups.push(idx);
      mask ^= g;
    }
  }
  return { kills, groups };
}

function popcount(x) {
  let c = 0;
  while (x) { x &= x - 1; c++; }
  return c;
}

// ---------------------------------------------------------------------------
// Exact kill distribution for n dice: enumerate all 6^n rolls.
// Returns an array p where p[k] = P(k kills).
// ---------------------------------------------------------------------------
const killCache = new Map();

export function killDistribution(n, mode = DEFAULT_RULES.mode) {
  const key = `${mode}:${n}`;
  if (killCache.has(key)) return killCache.get(key);
  const counts = new Array(n + 1).fill(0);
  const dice = new Array(n).fill(1);
  const total = 6 ** n;
  const groupCache = new Map(); // grouping only depends on the sorted roll
  for (let r = 0; r < total; r++) {
    let x = r;
    for (let i = 0; i < n; i++) { dice[i] = (x % 6) + 1; x = Math.floor(x / 6); }
    const sortedKey = [...dice].sort().join('');
    let k = groupCache.get(sortedKey);
    if (k === undefined) { k = bestGrouping(dice, mode).kills; groupCache.set(sortedKey, k); }
    counts[k]++;
  }
  const dist = counts.map((c) => c / total);
  killCache.set(key, dist);
  return dist;
}

// Distribution of the defender's special dice: each die is 1/3 cancel an
// attacker kill, 1/3 add a defender kill, 1/3 blank.
// Returns [{ cancels, adds, p }].
export function specialDistribution(count) {
  let out = [{ cancels: 0, adds: 0, p: 1 }];
  for (let i = 0; i < count; i++) {
    const next = new Map();
    for (const o of out) {
      for (const [dc, da] of [[1, 0], [0, 1], [0, 0]]) {
        const key = `${o.cancels + dc}:${o.adds + da}`;
        const prev = next.get(key);
        const p = o.p / 3;
        if (prev) prev.p += p;
        else next.set(key, { cancels: o.cancels + dc, adds: o.adds + da, p });
      }
    }
    out = [...next.values()];
  }
  return out;
}

// Apply the round rules to raw kills. Shared by the exact math and the dice roller
// so they can never disagree.
export function applyRound({ attKills, defKills, cancels, adds, attFighting, defFighting }) {
  const attEffective = Math.max(0, attKills - cancels);
  const defEffective = defKills + adds;
  return {
    attLoss: Math.min(defEffective, attFighting), // losses capped at troops fighting this round
    defLoss: Math.min(attEffective, defFighting),
    attEffective,
    defEffective,
  };
}

// Joint distribution of (attacker losses, defender losses) for one round
// with k attacking dice and j defending dice. Returns [{ attLoss, defLoss, p }].
const roundCache = new Map();

export function roundOutcomes(k, j, rules = DEFAULT_RULES) {
  const r = normalizeRules(rules);
  const key = `${r.mode}:${r.specialDice}:${k}:${j}`;
  if (roundCache.has(key)) return roundCache.get(key);
  const ka = killDistribution(k, r.mode);
  const kd = killDistribution(j, r.mode);
  const sp = specialDistribution(r.specialDice);
  const acc = new Map();
  for (let ak = 0; ak <= k; ak++) {
    if (!ka[ak]) continue;
    for (let dk = 0; dk <= j; dk++) {
      if (!kd[dk]) continue;
      for (const s of sp) {
        const p = ka[ak] * kd[dk] * s.p;
        const { attLoss, defLoss } = applyRound({
          attKills: ak, defKills: dk, cancels: s.cancels, adds: s.adds, attFighting: k, defFighting: j,
        });
        const id = attLoss * 64 + defLoss;
        acc.set(id, (acc.get(id) || 0) + p);
      }
    }
  }
  const out = [...acc.entries()].map(([id, p]) => ({ attLoss: Math.floor(id / 64), defLoss: id % 64, p }));
  roundCache.set(key, out);
  return out;
}

// ---------------------------------------------------------------------------
// Markov chain solver. State (a, d) = troops left on each side.
// The attacker always rolls min(maxDice, a) and fights to the end.
// Rounds where nobody loses a troop are a self-loop: divide by (1 - p_self).
// If both sides reach 0 in the same round the defender wins and keeps 1 troop.
// ---------------------------------------------------------------------------
const solverCache = new Map();

export function createSolver(rules = DEFAULT_RULES) {
  const r = normalizeRules(rules);
  const key = `${r.mode}:${r.specialDice}:${r.maxDice}`;
  if (solverCache.has(key)) return solverCache.get(key);

  // memo value: [P(att wins), E[a_end * 1{att wins}], E[d_end * 1{def wins}]]
  const memo = new Map();
  const value = (a, d) => {
    if (a > 0 && d === 0) return [1, a, 0];
    if (a === 0) return [0, 0, d > 0 ? d : 1];
    const id = a * 4096 + d;
    const hit = memo.get(id);
    if (hit) return hit;
    const outs = roundOutcomes(Math.min(r.maxDice, a), Math.min(r.maxDice, d), r);
    let pSelf = 0, w = 0, sa = 0, sd = 0;
    for (const o of outs) {
      if (o.attLoss === 0 && o.defLoss === 0) { pSelf += o.p; continue; }
      const v = value(a - o.attLoss, d - o.defLoss);
      w += o.p * v[0];
      sa += o.p * v[1];
      sd += o.p * v[2];
    }
    const scale = 1 / (1 - pSelf);
    const res = [w * scale, sa * scale, sd * scale];
    memo.set(id, res);
    return res;
  };

  const solver = {
    rules: r,
    winProb: (a, d) => value(a, d)[0],
    // Full summary for a state, fought to the end.
    odds(a, d) {
      const [w, sa, sd] = value(a, d);
      return {
        attWin: w,
        defWin: 1 - w,
        attIfWin: w > 0 ? sa / w : 0, // E[attackers left | attacker wins]
        defIfWin: w < 1 ? sd / (1 - w) : 0, // E[defenders left | defender wins]
      };
    },
    // Smallest attacker count with P(win) >= target, or null if none up to maxA.
    attackersNeeded(d, target, maxA = 120) {
      for (let a = 1; a <= maxA; a++) if (value(a, d)[0] >= target) return a;
      return null;
    },
  };
  solverCache.set(key, solver);
  return solver;
}

export const odds = (a, d, rules) => createSolver(rules).odds(a, d);

// ---------------------------------------------------------------------------
// Rolling a real round (for the simulator). rng() must return a float in [0, 1).
// ---------------------------------------------------------------------------
export const SPECIAL_FACES = ['cancel', 'kill', 'blank'];

export function rollRound(a, d, { rules = DEFAULT_RULES, attDice, defDice, rng = Math.random } = {}) {
  const r = normalizeRules(rules);
  if (a <= 0 || d <= 0) throw new Error('battle is already over');
  const kMax = Math.min(r.maxDice, a);
  const k = Math.max(1, Math.min(kMax, attDice ?? kMax));
  const jMax = Math.min(r.maxDice, d);
  const j = Math.max(1, Math.min(jMax, defDice ?? jMax));
  const die = () => 1 + Math.floor(rng() * 6);
  const attRoll = Array.from({ length: k }, die);
  const defRoll = Array.from({ length: j }, die);
  const special = Array.from({ length: r.specialDice }, () => SPECIAL_FACES[Math.floor(rng() * 3)]);
  const att = bestGrouping(attRoll, r.mode);
  const def = bestGrouping(defRoll, r.mode);
  const cancels = special.filter((s) => s === 'cancel').length;
  const adds = special.filter((s) => s === 'kill').length;
  const res = applyRound({
    attKills: att.kills, defKills: def.kills, cancels, adds, attFighting: k, defFighting: j,
  });
  let a2 = a - res.attLoss;
  let d2 = d - res.defLoss;
  let winner = null;
  let bothWiped = false;
  if (d2 === 0 && a2 > 0) winner = 'attacker';
  else if (a2 === 0) {
    winner = 'defender';
    if (d2 === 0) { d2 = 1; bothWiped = true; } // both wiped out: defender wins and keeps 1 troop
  }
  return {
    attDice: k, defDice: j, attRoll, defRoll, special,
    attGroups: att.groups, defGroups: def.groups,
    attKills: att.kills, defKills: def.kills, cancels, adds,
    attLoss: res.attLoss, defLoss: res.defLoss,
    a: a2, d: d2, winner, bothWiped,
  };
}

// Random source for the browser: crypto when available, Math.random otherwise.
export function cryptoRng() {
  const c = globalThis.crypto;
  if (!c?.getRandomValues) return Math.random();
  const buf = new Uint32Array(1);
  c.getRandomValues(buf);
  return buf[0] / 2 ** 32;
}
