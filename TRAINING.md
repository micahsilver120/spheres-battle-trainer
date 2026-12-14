# Training the neural AI

One command does the whole job. It runs on this computer only and uses no Claude tokens.

```powershell
node tools/learn.mjs
```

- Run it from the `spheres-battle-trainer` folder, in the evening, with the computer plugged in and set not to sleep.
- Stop it any time with Ctrl+C. Run the same command again and it carries on.
- It uses all but one processor core. To keep the computer more usable, add `--workers 4` (slower).

## Where it stands (2026-12-14)

`models/neural-v1.json` is the Neural level in the app. The tournament (300 new games, 650 in all) rates it **1218**, plus or minus about 105; Hard is 1193, Medium 1126, Easy 1000. It is clearly strong 1 vs 1 (15 of 21 against Hard) and with 5 players, and only average with 4 (24% of games won, 25% is a fair share).

### First training rounds, 2026-12-14 (old method)

`models/neural-v1.json` is still the best. The run stopped itself after two rounds with no clear winner.

| New network | Learned from | Against neural-v1 |
|---|---|---|
| r0 | 60,000 quick games | 2 of 14 (14%) |
| r1 | 1,000 of its own games | 109 of 200 (55%, likely range 48–61%) |
| r2 | 2,000 of its own games | 108 of 200 (54%, likely range 47–61%) |

- r1 missed the bar (110 of 200) by one game. Together the two won 217 of 400: at most a small gain.
- More quick games did not help: r0 predicted winners well but played worse.
- Rounds 1 and 2 were best after a single pass over their games, then got worse on the check games. That points to too few strong games to learn from.

## What it does

1. **Warm-up.** A new network starts from the app's and learns from all the games already saved.
2. **Rounds of improving, up to 6.** The best network so far plays itself 3,000 times, a new network learns from all the games up to now, and the two play each other in every game size. Only a new network that comes out ahead becomes the best. Three rounds in a row with nothing better end it early.

The full tournament (`node tools/tournament.mjs`), which gives the rating, comes after all of this.

Training games are a mix of 1 vs 1 (3 and 4 factions each), 3, 4 and 5 players. 5-player games count half.

## What changed on 2026-12-14

- **It sees each rival.** Before, all opponents were one lump, and so were a player's own factions. Now the network sees the player's best faction, their others, and each rival apart, plus which places are in danger and which cards the player holds. On the same games the check error fell from 0.137 to 0.130.
- **It learns from every move, not only the result.** One decision in four gets 240 looks, and the estimates for the position and for each option are saved. The other decisions get 60 looks, which keeps the games quick.
- **More games,** and games from earlier rounds stay in use. Quick rule AI games count for a tenth.
- **New against old in every game size.** Up to 400 games; 53% or more is enough, because small real gains add up.

Better prediction does not always mean better play (r0 showed that), so the match decides.

## Cards and territories

Every training game also saves its start locations, who held what each round, each special card (who drew it, when, how it was used) and each attack: the `track` part, explained in `tools/track.mjs`. It is for balance reports; the network doesn't learn from it. Read it with care:

- Results depend on who was playing, so never mix rule AI games and neural games in one number.
- The rule AI decides when cards are played, at every level. So the numbers show what a card did in its hands, which can be less than a good player gets out of it.

## How long it takes (6 cores)

About 5 to 8 hours per round, so a day to two days in all.

## Reading the result

- **BETTER** means clearly ahead, or at least 53% after all the games. The match ends as soon as it is clear.
- Against a level (`--against high`, 1 vs 1): **PASS** means clearly stronger, in line with winning 2 in 3. That is "very promising", not a rating.

## Files

- `models/b0.json`, `b1.json`, …: the network after each stage (`r0` to `r2` are from the old method). To redo a stage, delete its file.
- `data/`: training games and test results. Stays on this computer (not in git). Delete it to start over.

## The single steps, if needed

```powershell
node tools/selfplay.mjs --games 3000 --level nn --model models/neural-v1.json --tag b1-games
node tools/train.mjs --data rules:20000:0.1,b1-games --init models/neural-v1.json --lr 0.0001 --out models/b1.json
node tools/gate.mjs --model models/b1.json --against models/neural-v1.json --max 400 --playouts 320
```

`gate.mjs` can also test against another level (`--against medium`) or give the network more thinking (`--playouts 1280`, `--depth 60`).
