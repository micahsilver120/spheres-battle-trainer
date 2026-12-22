// Elo rating of each AI level, Easy = 1000 (the chess scale: +120 wins 2 games in 3).
// Plackett-Luce ratings (every finishing place) measured by tools/tournament.mjs from 1106 games; it rewrites this file.
// Levels in "estimated" have played too few tournament games to be rated.
export const LEVEL_RATINGS = {"measured":true,"games":1106,"rules":916,"low":1000,"medium":1132,"high":1217,"nn-low":1148,"nn-medium":1234,"nn-high":1362,"nn":1412};
