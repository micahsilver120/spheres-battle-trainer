# AI strength tournament

971 games so far (244.8 hours of computer time), original board. Neural is models/neural-v3.json; 579 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 916 |  |  | 112 | 277 |
| Easy (plain search) | 1000 | 1000 |  | 80 | 506 |
| Medium (plain search) | 1132 | 1120 | +12 | 78 | 536 |
| Hard (plain search) | 1221 | 1240 | -19 | 70 | 794 |
| Easy (network) | 1139 |  |  | 103 | 256 |
| Medium (network) | 1250 |  |  | 106 | 244 |
| Hard (network) | 1416 |  |  | 118 | 189 |
| Expert (network) | 1333 |  |  | 112 | 206 |

## Time per turn

Average seconds an AI level thinks during one of its turns (turn card to the next), on the computer that ran the tournament: a desktop browser is about as fast, a phone slower.

| Level | Seconds per turn | Turns measured |
|---|---:|---:|
| Hard (plain search) | 4.1 | 6283 |
| Easy (network) | 0.1 | 7398 |
| Medium (network) | 0.3 | 7081 |
| Hard (network) | 1.5 | 7716 |
| Expert (network) | 6.1 | 8367 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 902 | 36% | 26% | 18% |
| Easy (plain search) | 1000 |  | 39% | 27% |
| Medium (plain search) | 1081 | 61% |  | 38% |
| Hard (plain search) | 1169 | 73% | 62% |  |
| Easy (network) | 1107 | 65% | 54% | 41% |
| Medium (network) | 1218 | 78% | 69% | 57% |
| Hard (network) | 1328 | 87% | 81% | 71% |
| Expert (network) | 1347 | 88% | 82% | 74% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – | – | – | – |
| Easy (plain search) | 65% (26) |  | 45% (69) | 26% (61) | – | – | – | – |
| Medium (plain search) | 89% (18) | 55% (69) |  | 33% (61) | – | – | – | – |
| Hard (plain search) | 96% (27) | 74% (61) | 67% (61) |  | 53% (30) | 36% (25) | 15% (13) | 20% (15) |
| Easy (network) | – | – | – | 47% (30) |  | 19% (21) | 0% (14) | 8% (13) |
| Medium (network) | – | – | – | 64% (25) | 81% (21) |  | 8% (13) | 0% (8) |
| Hard (network) | – | – | – | 85% (13) | 100% (14) | 92% (13) |  | 25% (12) |
| Expert (network) | – | – | – | 80% (15) | 92% (13) | 100% (8) | 75% (12) |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – | – | – | – |
| Easy (plain search) | 58% (84) |  | 40% (232) | 28% (217) | – | – | – | – |
| Medium (plain search) | 74% (98) | 60% (232) |  | 39% (249) | – | – | – | – |
| Hard (plain search) | 86% (121) | 72% (217) | 61% (249) |  | 54% (83) | 46% (88) | 29% (65) | 28% (65) |
| Easy (network) | – | – | – | 46% (83) |  | 34% (86) | 16% (49) | 18% (55) |
| Medium (network) | – | – | – | 54% (88) | 66% (86) |  | 30% (55) | 40% (58) |
| Hard (network) | – | – | – | 71% (65) | 84% (49) | 70% (55) |  | 40% (69) |
| Expert (network) | – | – | – | 72% (65) | 82% (55) | 60% (58) | 60% (69) |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 215 | 50% | 10% (40) | 42% (78) | 49% (69) | 60% (124) | 30% (30) | 54% (37) | 72% (25) | 81% (27) | 16.4 |
| 1 vs 1, 4 factions each | 211 | 50% | 26% (31) | 40% (78) | 51% (79) | 62% (108) | 21% (48) | 47% (30) | 81% (27) | 90% (21) | 16.3 |
| 3 players, 2 factions each | 193 | 33% | 19% (52) | 24% (107) | 37% (99) | 39% (140) | 29% (58) | 31% (49) | 43% (28) | 46% (46) | 12.3 |
| 4 players, 2 factions each | 183 | 25% | 13% (76) | 15% (111) | 27% (131) | 33% (192) | 9% (58) | 29% (65) | 34% (41) | 33% (58) | 18.2 |
| 5 players, 1 faction each (counts half) | 169 | 20% | 10% (78) | 17% (132) | 22% (158) | 23% (230) | 19% (62) | 16% (63) | 22% (68) | 26% (54) | 12.1 |

