# AI strength tournament

806 games so far (139.7 hours of computer time), original board. Neural is models/neural-v3.json; 744 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 916 |  |  | 112 | 277 |
| Easy (plain search) | 1000 | 1000 |  | 80 | 506 |
| Medium (plain search) | 1132 | 1120 | +12 | 78 | 536 |
| Hard (plain search) | 1205 | 1240 | -35 | 72 | 705 |
| Easy (network) | 1105 |  |  | 121 | 158 |
| Medium (network) | 1221 |  |  | 119 | 168 |
| Hard (network) | 1539 |  |  | 158 | 95 |
| Expert (network) | 1071 |  |  | 491 | 0 |

## Time per turn

Average seconds an AI level thinks during one of its turns (turn card to the next), on the computer that ran the tournament: a desktop browser is about as fast, a phone slower.

| Level | Seconds per turn | Turns measured |
|---|---:|---:|
| Hard (plain search) | 4.1 | 3632 |
| Easy (network) | 0.1 | 4161 |
| Medium (network) | 0.2 | 4522 |
| Hard (network) | 1.5 | 4483 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 902 | 36% | 26% | 18% |
| Easy (plain search) | 1000 |  | 39% | 27% |
| Medium (plain search) | 1081 | 61% |  | 38% |
| Hard (plain search) | 1169 | 73% | 62% |  |
| Easy (network) | 1134 | 68% | 58% | 45% |
| Medium (network) | 1204 | 76% | 67% | 55% |
| Hard (network) | 1398 | 91% | 86% | 79% |
| Expert (network) | 1139 | 69% | 58% | 46% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – | – | – | – |
| Easy (plain search) | 65% (26) |  | 45% (69) | 26% (61) | – | – | – | – |
| Medium (plain search) | 89% (18) | 55% (69) |  | 33% (61) | – | – | – | – |
| Hard (plain search) | 96% (27) | 74% (61) | 67% (61) |  | 53% (30) | 36% (25) | 15% (13) | – |
| Easy (network) | – | – | – | 47% (30) |  | 19% (21) | 0% (14) | – |
| Medium (network) | – | – | – | 64% (25) | 81% (21) |  | 8% (13) | – |
| Hard (network) | – | – | – | 85% (13) | 100% (14) | 92% (13) |  | – |
| Expert (network) | – | – | – | – | – | – | – |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – | – | – | – |
| Easy (plain search) | 58% (84) |  | 40% (232) | 28% (217) | – | – | – | – |
| Medium (plain search) | 74% (98) | 60% (232) |  | 39% (249) | – | – | – | – |
| Hard (plain search) | 86% (121) | 72% (217) | 61% (249) |  | 50% (67) | 47% (72) | 26% (53) | – |
| Easy (network) | – | – | – | 50% (67) |  | 35% (73) | 18% (30) | – |
| Medium (network) | – | – | – | 53% (72) | 65% (73) |  | 18% (34) | – |
| Hard (network) | – | – | – | 74% (53) | 82% (30) | 82% (34) |  | – |
| Expert (network) | – | – | – | – | – | – | – |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 188 | 50% | 10% (40) | 42% (78) | 49% (69) | 63% (116) | 36% (25) | 63% (32) | 94% (16) | – | 8.4 |
| 1 vs 1, 4 factions each | 190 | 50% | 26% (31) | 40% (78) | 51% (79) | 65% (101) | 23% (40) | 52% (27) | 92% (24) | – | 11.3 |
| 3 players, 2 factions each | 155 | 33% | 19% (52) | 24% (107) | 37% (99) | 42% (126) | 32% (38) | 34% (32) | 55% (11) | – | 10.0 |
| 4 players, 2 factions each | 141 | 25% | 13% (76) | 15% (111) | 27% (131) | 34% (167) | 17% (24) | 27% (41) | 50% (14) | – | 13.7 |
| 5 players, 1 faction each (counts half) | 132 | 20% | 10% (78) | 17% (132) | 22% (158) | 25% (195) | 26% (31) | 11% (36) | 20% (30) | – | 8.9 |

