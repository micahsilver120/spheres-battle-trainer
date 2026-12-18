# AI strength tournament

771 games so far (76.4 hours of computer time), original board. Neural is models/neural-v3.json; 179 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 916 |  |  | 112 | 277 |
| Easy (plain search) | 1000 | 1000 |  | 77 | 619 |
| Medium (plain search) | 1122 | 1120 | +2 | 73 | 661 |
| Hard (plain search) | 1193 | 1240 | -47 | 74 | 659 |
| Easy (network) | 1071 | 1240 | -169 | 491 | 0 |
| Medium (network) | 1071 | 1360 | -289 | 491 | 0 |
| Hard (network) | 1071 | 1480 | -409 | 491 | 0 |
| Expert (network) | 1487 |  |  | 114 | 215 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 898 | 36% | 26% | 18% |
| Easy (plain search) | 1000 |  | 39% | 28% |
| Medium (plain search) | 1076 | 61% |  | 38% |
| Hard (plain search) | 1162 | 72% | 62% |  |
| Easy (network) | 1155 | 71% | 61% | 49% |
| Medium (network) | 1155 | 71% | 61% | 49% |
| Hard (network) | 1155 | 71% | 61% | 49% |
| Expert (network) | 1367 | 89% | 84% | 76% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – | – | – | – |
| Easy (plain search) | 65% (26) |  | 45% (69) | 26% (61) | – | – | – | 0% (21) |
| Medium (plain search) | 89% (18) | 55% (69) |  | 33% (61) | – | – | – | 14% (21) |
| Hard (plain search) | 96% (27) | 74% (61) | 67% (61) |  | – | – | – | 6% (17) |
| Easy (network) | – | – | – | – |  | – | – | – |
| Medium (network) | – | – | – | – | – |  | – | – |
| Hard (network) | – | – | – | – | – | – |  | – |
| Expert (network) | – | 100% (21) | 86% (21) | 94% (17) | – | – | – |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – | – | – | – |
| Easy (plain search) | 58% (84) |  | 40% (244) | 29% (237) | – | – | – | 11% (83) |
| Medium (plain search) | 74% (98) | 60% (244) |  | 39% (264) | – | – | – | 15% (112) |
| Hard (plain search) | 86% (121) | 71% (237) | 61% (264) |  | – | – | – | 25% (101) |
| Easy (network) | – | – | – | – |  | – | – | – |
| Medium (network) | – | – | – | – | – |  | – | – |
| Hard (network) | – | – | – | – | – | – |  | – |
| Expert (network) | – | 89% (83) | 85% (112) | 75% (101) | – | – | – |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 161 | 50% | 10% (40) | 38% (88) | 45% (80) | 72% (86) | – | – | – | 93% (28) | 6.3 |
| 1 vs 1, 4 factions each | 160 | 50% | 26% (31) | 35% (89) | 46% (89) | 64% (80) | – | – | – | 94% (31) | 6.4 |
| 3 players, 2 factions each | 155 | 33% | 19% (52) | 22% (122) | 33% (121) | 41% (122) | – | – | – | 58% (48) | 6.4 |
| 4 players, 2 factions each | 151 | 25% | 13% (76) | 14% (140) | 23% (167) | 34% (170) | – | – | – | 51% (51) | 6.3 |
| 5 players, 1 faction each (counts half) | 144 | 20% | 10% (78) | 17% (180) | 19% (204) | 23% (201) | – | – | – | 37% (57) | 4.3 |

