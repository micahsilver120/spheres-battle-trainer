# AI strength tournament

471 games so far (54.5 hours of computer time), original board. Neural is models/neural-v3.json; 179 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 896 |  |  | 112 | 277 |
| Easy | 1000 | 1000 |  | 89 | 386 |
| Medium | 1131 | 1120 | +11 | 88 | 401 |
| Hard | 1168 | 1240 | -72 | 90 | 407 |
| Neural | 1051 |  |  | 491 | 0 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 889 | 35% | 27% | 18% |
| Easy | 1000 |  | 41% | 30% |
| Medium | 1061 | 59% |  | 38% |
| Hard | 1149 | 70% | 62% |  |
| Neural | 1083 | 62% | 53% | 41% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – |
| Easy | 65% (26) |  | 48% (52) | 29% (42) | – |
| Medium | 89% (18) | 52% (52) |  | 44% (36) | – |
| Hard | 96% (27) | 71% (42) | 56% (36) |  | – |
| Neural | – | – | – | – |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy | Medium | Hard | Neural |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – |
| Easy | 58% (84) |  | 45% (171) | 29% (161) | – |
| Medium | 74% (98) | 55% (171) |  | 41% (179) | – |
| Hard | 86% (121) | 71% (161) | 59% (179) |  | – |
| Neural | – | – | – | – |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy | Medium | Hard | Neural | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 101 | 50% | 10% (40) | 46% (61) | 57% (47) | 78% (54) | – | 7.1 |
| 1 vs 1, 4 factions each | 100 | 50% | 26% (31) | 44% (59) | 54% (59) | 67% (51) | – | 7.5 |
| 3 players, 2 factions each | 95 | 33% | 19% (52) | 28% (86) | 36% (73) | 47% (74) | – | 7.5 |
| 4 players, 2 factions each | 91 | 25% | 13% (76) | 18% (85) | 24% (98) | 40% (105) | – | 7.4 |
| 5 players, 1 faction each (counts half) | 84 | 20% | 10% (78) | 17% (95) | 23% (124) | 25% (123) | – | 5.0 |

