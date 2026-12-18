// Elo rating of each AI level, Easy = 1000 (the chess scale: +120 wins 2 games in 3).
// Plackett-Luce ratings (every finishing place) measured by tools/tournament.mjs from 771 games; it rewrites this file.
// Levels in "estimated" have played too few tournament games to be rated.
export const LEVEL_RATINGS = {"measured":true,"games":771,"rules":916,"low":1000,"medium":1122,"high":1193,"nn-low":1250,"nn-medium":1350,"nn-high":1430,"nn":1487,"estimated":["nn-low","nn-medium","nn-high"]};
