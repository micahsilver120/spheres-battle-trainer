# AI strength tournament

350 games so far (45.8 hours of computer time), original board. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 902 |  |  | 112 | 277 |
| Easy | 1000 | 1000 |  | 104 | 280 |
| Medium | 1122 | 1120 | +2 | 105 | 287 |
| Hard | 1198 | 1240 | -42 | 110 | 276 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 888 | 34% | 28% | 17% |
| Easy | 1000 |  | 43% | 29% |
| Medium | 1049 | 57% |  | 35% |
| Hard | 1158 | 71% | 65% |  |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) |
| Easy | 65% (26) |  | 53% (30) | 32% (22) |
| Medium | 89% (18) | 47% (30) |  | 41% (17) |
| Hard | 96% (27) | 68% (22) | 59% (17) |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) |
| Easy | 58% (84) |  | 48% (115) | 30% (101) |
| Medium | 74% (98) | 52% (115) |  | 38% (109) |
| Hard | 86% (121) | 70% (101) | 62% (109) |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy | Medium | Hard | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 70 | 50% | 10% (40) | 54% (39) | 56% (27) | 88% (34) | 8.4 |
| 1 vs 1, 4 factions each | 70 | 50% | 26% (31) | 49% (39) | 58% (38) | 66% (32) | 8.9 |
| 3 players, 2 factions each | 70 | 33% | 19% (52) | 32% (60) | 34% (50) | 50% (48) | 8.6 |
| 4 players, 2 factions each | 70 | 25% | 13% (76) | 18% (61) | 27% (74) | 42% (69) | 8.1 |
| 5 players, 1 faction each (counts half) | 70 | 20% | 10% (78) | 16% (81) | 22% (98) | 29% (93) | 5.3 |

