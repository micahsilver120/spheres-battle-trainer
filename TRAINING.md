# Training the neural AI

One command does the whole job. It runs on this computer only and uses no Claude tokens.

```powershell
node tools/learn.mjs
```

- Run it from the `spheres-battle-trainer` folder, in the evening, with the computer plugged in and set not to sleep.
- Stop it any time with Ctrl+C. Run the same command again and it carries on.
- It uses all but one processor core. To keep the computer more usable, add `--workers 4` (slower).

## Where it stands (2026-12-12)

`models/neural-v1.json`, trained while these tools were being built on 20,000 quick games (no Medium games), scored 75% against Hard over 28 games, 1 vs 1 (likely range 59–91%), thinking about 1.2 s per decision against Hard's 4 s. Not tested with 3 or more players yet. `learn.mjs` starts fresh with three times as many games.

## What it does

1. **The basics.** 60,000 quick games by the simple rule AI, then a first network learns from them and is tested against Hard. If it passes, the job is done here.
2. **Round 1**, only if needed. 1,000 games of Medium against itself, the network trains on them, then a test against Hard.
3. **Rounds 2 and 3**, only if needed: the network plays 600 games against itself, trains again, and is tested again.

Games are a mix of 1 vs 1 (3 and 4 factions each), 3, 4 and 5 players. 5-player games count half.

## How long it takes (7 cores)

| Stage | About |
|---|---|
| The basics | half an hour |
| Round 1: 1,000 Medium games | 7 hours |
| Each training | a few minutes |
| Each test against Hard | 1 to 4 hours |
| Rounds 2 and 3: 600 games each | not measured yet; should be quicker than Medium's |

## Reading the result

The test is 1 vs 1 against Hard and stops as soon as the answer is clear, at 100 games at most.

- **PASS**: clearly stronger than Hard, in line with winning 2 in 3. Training stops there.
- **NOT YET**: no sign it wins 2 in 3. The next round starts by itself.
- **UNDECIDED**: 100 games weren't enough to tell. The next round starts by itself.

The test is quick, so treat a pass as "very promising", not as a final rating. After a pass, the network gets added to the app as a new level and the full tournament runs once to rate it.

## Files

- `models/r0.json`, `r1.json`, …: the network after each stage. To redo a stage, delete its file.
- `data/`: training games and test results. Stays on this computer (not in git). Delete it to start over.

## The single steps, if needed

```powershell
node tools/selfplay.mjs --games 1000 --level medium --tag medium
node tools/train.mjs --data medium --init models/r0.json --lr 0.0002 --out models/r1.json
node tools/gate.mjs --model models/r1.json
```

`gate.mjs` can also test against another level (`--against medium`) or give the network more thinking (`--playouts 1280`, `--depth 60`).

The network looks at 640 short futures per decision in the test, and only 160 when it plays itself for training, which is several times faster.
