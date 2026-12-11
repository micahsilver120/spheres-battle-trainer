// Player ratings with the Plackett-Luce model (the Weng-Lin method used by the OpenSkill
// library). Every finishing place counts, not just the winner. Each rating is a skill
// estimate `mu` and an uncertainty `sigma`: new players move fast, settled ones slowly.
//
// Shown on the chess Elo scale (Easy AI ≈ 1000; +120 ≈ wins 2 games in 3 head to head) so
// people and AI levels can be compared directly.

export const MU = 25;
export const SIGMA = 25 / 3;
const BETA = SIGMA / 2; // how much one game's result varies around true skill
const KAPPA = 0.0001; // keeps sigma from collapsing to zero

export const newRating = () => ({ mu: MU, sigma: SIGMA, games: 0 });

/**
 * Update ratings after one game.
 * @param {{mu:number, sigma:number}[]} ratings one per player
 * @param {number[]} places finishing place per player (1 = first; ties share a place)
 * @param {number} weight how much this game counts (5-player games count 0.5)
 * @returns new ratings (inputs are not changed)
 */
export function rateGame(ratings, places, weight = 1) {
  const n = ratings.length;
  const c = Math.sqrt(ratings.reduce((t, r) => t + r.sigma ** 2 + BETA ** 2, 0));
  const ex = ratings.map((r) => Math.exp(r.mu / c));
  // sumQ[q]: strength of everyone who finished at q's place or below; a[q]: players sharing q's place.
  const sumQ = places.map((pq) => places.reduce((t, pi, i) => t + (pi >= pq ? ex[i] : 0), 0));
  const a = places.map((pq) => places.filter((x) => x === pq).length);
  return ratings.map((r, i) => {
    let omega = 0;
    let delta = 0;
    for (let q = 0; q < n; q++) {
      if (places[q] > places[i]) continue;
      const share = ex[i] / sumQ[q];
      delta += (share * (1 - share)) / a[q];
      omega += (q === i ? 1 - share : -share) / a[q];
    }
    const s2 = r.sigma ** 2;
    omega *= (s2 / c) * weight;
    delta *= (s2 / c ** 2) * (Math.sqrt(s2) / c) * weight;
    return {
      ...r,
      mu: r.mu + omega,
      sigma: r.sigma * Math.sqrt(Math.max(1 - delta, KAPPA)),
      games: (r.games || 0) + 1,
    };
  });
}

// Two settled players: P(a beats b) = 1 / (1 + e^((mu_b - mu_a) / c)), c ≈ sqrt(2)·BETA.
// Elo: 1 / (1 + 10^(-d/400)). So 1 mu point ≈ 400 / (ln 10 · sqrt(2) · BETA) Elo points.
export const ELO_PER_MU = 400 / (Math.LN10 * Math.SQRT2 * BETA);

/** A rating on the Elo scale. `anchorMu` is the mu shown as 1000 (the Easy AI's). */
export const toElo = (r, anchorMu = MU) => Math.round(1000 + (r.mu - anchorMu) * ELO_PER_MU);

/** A cautious rating: what the player is very likely at least as good as (mu − 3σ). */
export const conservativeElo = (r, anchorMu = MU) => toElo({ mu: r.mu - 3 * r.sigma }, anchorMu);

/** Chance that a beats b in a two-player game. */
export function winChance(a, b) {
  const c = Math.sqrt(a.sigma ** 2 + b.sigma ** 2 + 2 * BETA ** 2);
  return 1 / (1 + Math.exp((b.mu - a.mu) / c));
}
