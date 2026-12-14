# Training the neural AI

One command does the whole job. It runs on this computer only and uses no Claude tokens.

```powershell
node tools/learn.mjs
```

- Run it from the `spheres-battle-trainer` folder, in the evening, with the computer plugged in and set not to sleep.
- Stop it any time with Ctrl+C. Run the same command again and it carries on.
- It uses all but one processor core. To keep the computer more usable, add `--workers 4` (slower).

## Where it stands (2026-12-12)

`models/neural-v1.json`, trained while these tools were being built on 20,000 quick games (no Medium games), scored 75% against Hard over 28 games, 1 vs 1 (likely range 59–91%), thinking about 1.2 s per decision against Hard's 4 s. Not tested with 3 or more players yet. It is in the app as the Neural level, and it is the network the rounds must beat.

### Training rounds, 2026-12-14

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

1. **The basics.** 60,000 quick games by the simple rule AI; a first network learns from them and plays the one in the app (`models/neural-v1.json`).
2. **Rounds of improving, up to 6.** The best network so far plays itself 1,000 times, a new network learns from those games, and the two play each other. Only a new network that wins becomes the best. Two rounds in a row with nothing better end it early.
3. **Final test.** The best network plays Hard, to see how far it has come.

The full tournament, which gives the rating, comes after all of this.

Training games are a mix of 1 vs 1 (3 and 4 factions each), 3, 4 and 5 players. 5-player games count half. The matches between networks are 1 vs 1.

## How long it takes (6 or 7 cores)

| Stage | About |
|---|---|
| The basics | 1 to 2 hours |
| Each round | 3 to 4 hours |
| Final test against Hard | 1 to 4 hours |
| Everything | 8 hours if it stops early, about a day if every round helps |

## Reading the result

- Network against network: up to 200 games, ending as soon as it is clear. **BETTER** means it wins about 60%, or at least 55% after all 200.
- Against Hard: **PASS** means clearly stronger, in line with winning 2 in 3. Both tests are quick, so a pass is "very promising", not a final rating.

## Files

- `models/r0.json`, `r1.json`, …: the network after each stage. To redo a stage, delete its file.
- `data/`: training games and test results. Stays on this computer (not in git). Delete it to start over.

## The single steps, if needed

```powershell
node tools/selfplay.mjs --games 1000 --level nn --model models/neural-v1.json --tag r1-games
node tools/train.mjs --data r1-games --init models/neural-v1.json --lr 0.0003 --out models/r1.json
node tools/gate.mjs --model models/r1.json --against models/neural-v1.json
```

`gate.mjs` can also test against another level (`--against medium`) or give the network more thinking (`--playouts 1280`, `--depth 60`).

The network looks at 640 short futures per decision in the test, and only 160 when it plays itself for training, which is several times faster.
