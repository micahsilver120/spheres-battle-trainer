// Elo rating of each AI level, Easy = 1000 (the chess scale: +120 wins 2 games in 3).
// Plackett-Luce ratings (every finishing place) measured by tools/tournament.mjs from 471 games; it rewrites this file.
// Levels in "estimated" have played too few tournament games to be rated.
export const LEVEL_RATINGS = {"measured":true,"games":471,"rules":896,"low":1000,"medium":1131,"high":1168,"nn":1320,"estimated":["nn"]};
