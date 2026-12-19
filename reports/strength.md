# AI strength tournament

671 games so far (88.7 hours of computer time), original board. Neural is models/neural-v3.json; 579 games with an older network are left out. 5-player games count half in the combined numbers.

Levels: **Easy**, **Medium** and **Hard** are the search AI with more simulated games per decision. **Neural** looks a short way ahead and asks a trained network who is winning. **Rules** is the plain rule AI, kept only as a fixed baseline to measure against.

## Level rating (finishing places, Plackett-Luce): the official yardstick

The levels are judged on this rating. It uses every finishing place, not just wins; the same system player profiles use, and the rating shown on the Game page. Easy = 1000. Targets: Medium 1120 and Hard 1240 (a 120 gap is 2 games in 3; Hard vs Easy, 240, is 4 in 5).

| Level | Rating | Target | Off by | Uncertainty (±) | Seats played |
|---|---:|---:|---:|---:|---:|
| Rules (baseline) | 916 |  |  | 112 | 277 |
| Easy (plain search) | 1000 | 1000 |  | 80 | 506 |
| Medium (plain search) | 1132 | 1120 | +12 | 78 | 536 |
| Hard (plain search) | 1186 | 1240 | -54 | 76 | 605 |
| Easy (network) | 1195 |  |  | 172 | 61 |
| Medium (network) | 1313 |  |  | 169 | 63 |
| Hard (network) | 1071 |  |  | 491 | 0 |
| Expert (network) | 1071 |  |  | 491 | 0 |

## Time per turn

Average seconds an AI level thinks during one of its turns (turn card to the next), on the computer that ran the tournament: a desktop browser is about as fast, a phone slower.

| Level | Seconds per turn | Turns measured |
|---|---:|---:|

## Head-to-head rating (wins only), tracked for information

Not used to judge the levels, but kept because it shows who actually wins. Chess Elo scale, Easy at 1000.

| Level | Rating | Expected vs Easy | vs Medium | vs Hard |
|---|---:|---:|---:|---:|
| Rules (baseline) | 902 | 36% | 26% | 18% |
| Easy (plain search) | 1000 |  | 39% | 27% |
| Medium (plain search) | 1081 | 61% |  | 38% |
| Hard (plain search) | 1169 | 73% | 62% |  |
| Easy (network) | 1168 | 72% | 62% | 50% |
| Medium (network) | 1250 | 81% | 73% | 61% |
| Hard (network) | 1114 | 66% | 55% | 42% |
| Expert (network) | 1114 | 66% | 55% | 42% |

## Head to head, 1 vs 1 games

Share of games won (number of games in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 35% (26) | 11% (18) | 4% (27) | – | – | – | – |
| Easy (plain search) | 65% (26) |  | 45% (69) | 26% (61) | – | – | – | – |
| Medium (plain search) | 89% (18) | 55% (69) |  | 33% (61) | – | – | – | – |
| Hard (plain search) | 96% (27) | 74% (61) | 67% (61) |  | 53% (15) | 31% (16) | – | – |
| Easy (network) | – | – | – | 47% (15) |  | 23% (13) | – | – |
| Medium (network) | – | – | – | 69% (16) | 77% (13) |  | – | – |
| Hard (network) | – | – | – | – | – | – |  | – |
| Expert (network) | – | – | – | – | – | – | – |  |

## All setups combined

Whenever one of the two won the game, how often it was the row level (number of such pairings in brackets).

| Row beats column | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Rules (baseline) |  | 42% (84) | 26% (98) | 14% (121) | – | – | – | – |
| Easy (plain search) | 58% (84) |  | 40% (232) | 28% (217) | – | – | – | – |
| Medium (plain search) | 74% (98) | 60% (232) |  | 39% (249) | – | – | – | – |
| Hard (plain search) | 86% (121) | 72% (217) | 61% (249) |  | 47% (34) | 41% (39) | – | – |
| Easy (network) | – | – | – | 53% (34) |  | 35% (29) | – | – |
| Medium (network) | – | – | – | 59% (39) | 65% (29) |  | – | – |
| Hard (network) | – | – | – | – | – | – |  | – |
| Expert (network) | – | – | – | – | – | – | – |  |

## By setup

Share of games each level won, against a fair share for that setup.

| Setup | Games | Fair share | Rules (baseline) | Easy (plain search) | Medium (plain search) | Hard (plain search) | Easy (network) | Medium (network) | Hard (network) | Expert (network) | Avg minutes per game |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 vs 1, 3 factions each | 155 | 50% | 10% (40) | 42% (78) | 49% (69) | 72% (94) | 25% (12) | 76% (17) | – | – | 6.3 |
| 1 vs 1, 4 factions each | 151 | 50% | 26% (31) | 40% (78) | 51% (79) | 66% (86) | 44% (16) | 67% (12) | – | – | 10.4 |
| 3 players, 2 factions each | 133 | 33% | 19% (52) | 24% (107) | 37% (99) | 45% (114) | 38% (16) | 27% (11) | – | – | 6.7 |
| 4 players, 2 factions each | 123 | 25% | 13% (76) | 15% (111) | 27% (131) | 35% (147) | 20% (10) | 35% (17) | – | – | 11.4 |
| 5 players, 1 faction each (counts half) | 109 | 20% | 10% (78) | 17% (132) | 22% (158) | 26% (164) | 29% (7) | 0% (6) | – | – | 4.6 |

