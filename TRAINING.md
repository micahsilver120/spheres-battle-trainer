# Training the neural AI

One command does the whole job. It runs on this computer only and uses no Claude tokens.

```powershell
node tools/learn.mjs
```

- Run it from the `spheres-battle-trainer` folder, in the evening, with the computer plugged in and set not to sleep.
- Stop it any time with Ctrl+C. Run the same command again and it carries on.
- It uses all but one processor core. To keep the computer more usable, add `--workers 4` (slower).

## Where it stands (2026-12-14)

`models/neural-v3.json` (b3, in the app since 2026-12-18) is the Neural level now: b0 beat neural-v1 57%, b1 beat b0 60%, b2 beat b1 54%, b3 beat b2 59%; b4 did not beat b3 (51%) (all in every game size, and each held up against Easy, Medium and Hard). Not rated in the tournament yet. Before that, `models/neural-v1.json` was the Neural level. The tournament (300 new games, 650 in all) rates it **1218**, plus or minus about 105; Hard is 1193, Medium 1126, Easy 1000. It is clearly strong 1 vs 1 (15 of 21 against Hard) and with 5 players, and only average with 4 (24% of games won, 25% is a fair share). Directly against neural-v1 it scored 64% over 94 games (likely range 54–74%; 1v1 68–75%, 3–5 players 52–63%). The tournament rates it 1487 ± 114 (neural-v1 was 1218; Hard 1193).

### New method, 2026-12-14

| Test | Result |
|---|---|
| b0 (new inputs, learned from 2,000 neural games) against neural-v1 | 58% over 220 games (likely range 52–65%): better. Ahead in every game size, least with 5 players (51%) |
| b0 playing its own cards against b0 with the rule AI playing them | 53% over 181 games (likely range 46–60%): no worse, perhaps a little better |

b0 learned from games in which the rules played the cards, so its own card play should improve with the coming rounds.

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
2. **Rounds of improving, up to 6.** The best network so far plays itself 3,000 times, a new network learns from all the games up to now, and the two play each other in every game size. A new network becomes the best only if it comes out ahead, isn't clearly worse in any game size, and holds up against Easy, Medium and Hard. Three rounds in a row with nothing better end it early.

The full tournament (`node tools/tournament.mjs`), which gives the rating, comes after all of this.

Training games are a mix of 1 vs 1 (3 and 4 factions each), 3, 4 and 5 players. 5-player games count half.

## What changed on 2026-12-14

- **It sees each rival.** Before, all opponents were one lump, and so were a player's own factions. Now the network sees the player's best faction, their others, and each rival apart, plus which places are in danger and which cards the player holds. On the same games the check error fell from 0.137 to 0.130.
- **It learns from every move, not only the result.** One decision in four gets 240 looks, and the estimates for the position and for each option are saved. The other decisions get 60 looks, which keeps the games quick.
- **More games,** and games from earlier rounds stay in use. Rule AI games are never used for training.
- **It plays its own cards.** Which card, when, on what, whether to keep it, discards, answers to other players' cards and when to stop a battle: the network now decides all of it (`js/engine/choices.js` lists the options). Games saved before this change (r1, r2 and the first 2,231 of b1) still had the rule AI playing the cards.
- **Opponents of every strength.** In 4 of 10 training games some seats go to an earlier network or to one that hardly thinks. All of them are neural. Only the best network's own estimates are learned from; everyone's results count.
- **Tested against every strength.** After beating the old network, the new one plays 90 games against a mix of Easy, Medium and Hard, and the old one plays the same games. It must do about as well or better. These games are a test only, never learned from.
- **New against old in every game size.** Up to 400 games; 53% or more is enough, because small real gains add up.

Better prediction does not always mean better play (r0 showed that), so the match decides.

## Cards and territories

Every training game also saves its start locations, who held what each round, each special card (who drew it, when, how it was used) and each attack: the `track` part, explained in `tools/track.mjs`. It is for balance reports; the network doesn't learn from it. Read it with care:

- Results depend on who was playing, so always say which network played.
- In the games without neural card play (see above), the rule AI chose the cards. Leave those out of card reports.
- Unit losses in each attack and army sizes per round (land and sea) are saved from round 3 (b3) on.
- A game's `who` lists the seats that weren't the best network: `[network, looks]`, or null for the best.

## How useful and how situational is each card?

    node tools/cards.mjs --model models/<best>.json --games 300

Run it when training is done, with the best network. The network plays itself in every game size, and each round every player is tested with two cards they might have held. Each chance to play the card that round is compared with the same position without the card, in the same guessed worlds with the same dice. The best use found is then measured again on 300 new looks, so a lucky estimate doesn't count. The scale runs from 0 (last) to 100 (first).

- **could**: share of rounds in which the card can be played at all.
- **helps**: share of rounds in which its best use gains 2 points or more. Low means situational.
- **gain**: average gain when it helps. **worth**: average gain over all rounds, counting 0 when playing it would do harm.

Also split by stage of the game and by game size. Limits: one round at a time (holding a card longer gives more chances), the look-ahead after the card still uses rule-based moves, and using a card as a discard isn't counted. Cards that only pay off through clever follow-up, such as Convoy and Arms Race, may therefore come out too low.

## What is still rule-based

The network judges positions. To get there, the search plays a short way ahead (40 steps), and in that look-ahead a simple rule player makes everyone's moves. Rules also draw up the list of moves worth trying. Next step, once this run is done: let the network choose the look-ahead moves as well.

A network that starts from random weights would be the purest form, but needs far more games than one computer can play in days. This one had a head start, and has learned only from neural games since.

## How long it takes (6 cores)

About 6 to 10 hours per round, so about two days in all.

## Reading the result

- **BETTER** means clearly ahead, or at least 53% after all the games. The match ends as soon as it is clear.
- Against a level (`--against high`, 1 vs 1): **PASS** means clearly stronger, in line with winning 2 in 3. That is "very promising", not a rating.

## Files

- `models/b0.json`, `b1.json`, …: the network after each stage (`r0` to `r2` are from the old method). To redo a stage, delete its file.
- `data/`: training games and test results. Stays on this computer (not in git). Delete it to start over.

## The single steps, if needed

```powershell
node tools/selfplay.mjs --games 3000 --level nn --model models/neural-v1.json --tag b1-games
node tools/train.mjs --data r1-games,r2-games,b1-games --init models/neural-v1.json --lr 0.0001 --out models/b1.json
node tools/gate.mjs --model models/b1.json --against models/neural-v1.json --max 400 --playouts 320
node tools/gate.mjs --model models/b1.json --against models/neural-v1.json --max 90 --playouts 320 --field yes
```

`gate.mjs` can also test against another level (`--against medium`) or give the network more thinking (`--playouts 1280`, `--depth 60`).
