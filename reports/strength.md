# AI strength tournament

607 games so far (61.5 hours of computer time), original board. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 910 |  |  | 112 | 277 |
| Easy | 1000 | 1000 |  | 84 | 490 |
| Medium | 1141 | 1120 | +21 | 83 | 495 |
| Hard | 1195 | 1240 | -45 | 85 | 482 |
| Neural | 1305 |  |  | 114 | 196 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 892 | 35% | 26% | 19% |
| Easy | 1000 |  | 40% | 30% |
| Medium | 1070 | 60% |  | 39% |
| Hard | 1148 | 70% | 61% |  |
| Neural | 1219 | 78% | 70% | 60% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – |
| Easy | 65% (26) |  | 48% (50) | 28% (40) | 10% (21) |
| Medium | 89% (18) | 52% (50) |  | 47% (32) | 25% (12) |
| Hard | 96% (27) | 73% (40) | 53% (32) |  | 28% (18) |
| Neural | – | 90% (21) | 75% (12) | 72% (18) |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – |
| Easy | 58% (84) |  | 45% (180) | 30% (172) | 17% (93) |
| Medium | 74% (98) | 55% (180) |  | 40% (188) | 39% (83) |
| Hard | 86% (121) | 70% (172) | 60% (188) |  | 36% (78) |
| Neural | – | 83% (93) | 61% (83) | 64% (78) |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy | Medium | Hard | Neural | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 122 | 50% | 10% (40) | 38% (68) | 53% (53) | 74% (58) | 84% (25) | 6.4 |
| 1 vs 1, 4 factions each | 122 | 50% | 26% (31) | 41% (69) | 54% (59) | 58% (59) | 77% (26) | 6.8 |
| 3 players, 2 factions each | 121 | 33% | 19% (52) | 27% (103) | 33% (88) | 44% (85) | 49% (35) | 6.6 |
| 4 players, 2 factions each | 121 | 25% | 13% (76) | 16% (110) | 25% (128) | 38% (129) | 29% (41) | 6.4 |
| 5 players, 1 faction each (counts half) | 121 | 20% | 10% (78) | 14% (140) | 20% (167) | 24% (151) | 36% (69) | 4.2 |

