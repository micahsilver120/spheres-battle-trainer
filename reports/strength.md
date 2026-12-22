# AI strength tournament

1106 games so far (458.2 hours of computer time), original board. Neural is models/neural-v3.json; 744 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 916 |  |  | 112 | 277 |
| Easy (plain search) | 1000 | 1000 |  | 80 | 506 |
| Medium (plain search) | 1132 | 1120 | +12 | 78 | 536 |
| Hard (plain search) | 1217 | 1240 | -23 | 67 | 883 |
| Easy (network) | 1148 |  |  | 93 | 342 |
| Medium (network) | 1234 |  |  | 89 | 364 |
| Hard (network) | 1362 |  |  | 97 | 302 |
| Expert (network) | 1412 |  |  | 109 | 195 |

## Time per turn

Average seconds an AI level thinks during one of its turns (turn card to the next), on the computer that ran the tournament: a desktop browser is about as fast, a phone slower.

| Level | Seconds per turn | Turns measured |
|---|---:|---:|
| Hard (plain search) | 4.6 | 9212 |
| Easy (network) | 0.1 | 10538 |
| Medium (network) | 0.3 | 12381 |
| Hard (network) | 1.7 | 12834 |
| Expert (network) | 5.9 | 7641 |

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 902 | 36% | 26% | 18% |
| Easy (plain search) | 1000 |  | 39% | 27% |
| Medium (plain search) | 1081 | 61% |  | 38% |
| Hard (plain search) | 1169 | 73% | 62% |  |
| Easy (network) | 1146 | 70% | 59% | 47% |
| Medium (network) | 1222 | 78% | 69% | 58% |
| Hard (network) | 1355 | 89% | 83% | 74% |
| Expert (network) | 1376 | 90% | 85% | 77% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – | – | – | – |
| Easy (plain search) | 65% (26) |  | 45% (69) | 26% (61) | – | – | – | – |
| Medium (plain search) | 89% (18) | 55% (69) |  | 33% (61) | – | – | – | – |
| Hard (plain search) | 96% (27) | 74% (61) | 67% (61) |  | 62% (39) | 37% (35) | 12% (26) | 20% (10) |
| Easy (network) | – | – | – | 38% (39) |  | 30% (33) | 4% (26) | 17% (12) |
| Medium (network) | – | – | – | 63% (35) | 70% (33) |  | 20% (30) | 13% (16) |
| Hard (network) | – | – | – | 88% (26) | 96% (26) | 80% (30) |  | 56% (9) |
| Expert (network) | – | – | – | 80% (10) | 83% (12) | 88% (16) | 44% (9) |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – | – | – | – |
| Easy (plain search) | 58% (84) |  | 40% (232) | 28% (217) | – | – | – | – |
| Medium (plain search) | 74% (98) | 60% (232) |  | 39% (249) | – | – | – | – |
| Hard (plain search) | 86% (121) | 72% (217) | 61% (249) |  | 54% (110) | 42% (120) | 23% (117) | 28% (47) |
| Easy (network) | – | – | – | 46% (110) |  | 37% (116) | 26% (74) | 24% (71) |
| Medium (network) | – | – | – | 58% (120) | 63% (116) |  | 32% (102) | 24% (62) |
| Hard (network) | – | – | – | 77% (117) | 74% (74) | 68% (102) |  | 46% (73) |
| Expert (network) | – | – | – | 72% (47) | 76% (71) | 76% (62) | 54% (73) |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 248 | 50% | 10% (40) | 42% (78) | 49% (69) | 59% (136) | 27% (48) | 50% (56) | 83% (48) | 76% (21) | 17.9 |
| 1 vs 1, 4 factions each | 250 | 50% | 26% (31) | 40% (78) | 51% (79) | 60% (123) | 24% (62) | 43% (58) | 86% (43) | 77% (26) | 22.4 |
| 3 players, 2 factions each | 215 | 33% | 19% (52) | 24% (107) | 37% (99) | 37% (158) | 29% (65) | 32% (66) | 48% (56) | 38% (42) | 32.1 |
| 4 players, 2 factions each | 201 | 25% | 13% (76) | 15% (111) | 27% (131) | 30% (203) | 14% (70) | 25% (96) | 30% (63) | 44% (54) | 29.5 |
| 5 players, 1 faction each (counts half) | 192 | 20% | 10% (78) | 17% (132) | 22% (158) | 22% (263) | 19% (97) | 17% (88) | 23% (92) | 27% (52) | 23.9 |

