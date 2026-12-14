# AI strength tournament

650 games so far (64.5 hours of computer time), original board. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 892 |  |  | 112 | 277 |
| Easy | 1000 | 1000 |  | 82 | 519 |
| Medium | 1126 | 1120 | +6 | 81 | 534 |
| Hard | 1193 | 1240 | -47 | 82 | 515 |
| Neural | 1218 |  |  | 105 | 235 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 889 | 35% | 27% | 19% |
| Easy | 1000 |  | 41% | 30% |
| Medium | 1065 | 59% |  | 39% |
| Hard | 1145 | 70% | 61% |  |
| Neural | 1184 | 74% | 66% | 56% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – |
| Easy | 65% (26) |  | 48% (52) | 29% (42) | 17% (24) |
| Medium | 89% (18) | 52% (52) |  | 44% (36) | 21% (14) |
| Hard | 96% (27) | 71% (42) | 56% (36) |  | 29% (21) |
| Neural | – | 83% (24) | 79% (14) | 71% (21) |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – |
| Easy | 58% (84) |  | 46% (193) | 30% (183) | 23% (103) |
| Medium | 74% (98) | 54% (193) |  | 40% (202) | 40% (98) |
| Hard | 86% (121) | 70% (183) | 60% (202) |  | 41% (95) |
| Neural | – | 77% (103) | 60% (98) | 59% (95) |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy | Medium | Hard | Neural | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 130 | 50% | 10% (40) | 39% (72) | 49% (57) | 73% (62) | 86% (29) | 6.3 |
| 1 vs 1, 4 factions each | 130 | 50% | 26% (31) | 42% (72) | 54% (63) | 58% (64) | 70% (30) | 6.7 |
| 3 players, 2 factions each | 130 | 33% | 19% (52) | 26% (110) | 34% (94) | 45% (92) | 43% (42) | 6.4 |
| 4 players, 2 factions each | 130 | 25% | 13% (76) | 18% (115) | 25% (140) | 38% (135) | 24% (54) | 6.2 |
| 5 players, 1 faction each (counts half) | 130 | 20% | 10% (78) | 13% (150) | 19% (180) | 24% (162) | 36% (80) | 4.2 |

