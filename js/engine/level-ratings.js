// Elo rating of each AI level, Easy = 1000 (the chess scale: +120 wins 2 games in 3).
// Targets until `node tools/tournament.mjs` measures them; it rewrites this file.
export const LEVEL_RATINGS = { measured: false, games: 0, rules: null, low: 1000, medium: 1120, high: 1240 };
