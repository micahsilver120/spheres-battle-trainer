# Project checklist

Work goes top to bottom. Each item is committed on its own.

## Done

- [x] Combat math engine with exact odds and tests (`js/combat.js`)
- [x] Battle simulator, live odds bar, guess-the-odds training, heat map, reference table
- [x] GitHub Pages deploy (tests must pass first)
- [x] Original board traced from the board photo: territories, sea zones, links
- [x] Map tab draws the real board and checks that attacks are between connected spaces
- [x] Rules summary (`RULES.md`)
- [x] Game engine part 1: setup, start locations, mobilization, turn deck
- [x] Game engine part 2: move, attack, annex, sea bonus action, local resistance, scoring

## Map

- [x] Original board: move Colombia and Venezuela into Central America
- [x] Smoother borders on both boards (Congo and other complex borders)
- [x] Updated board (from the PDF): 79 territories, 20 spheres, 25 sea zones, links
- [x] Board choice: original by default, updated as an option (Map tab now; game setup next)
- [x] Edge connectors: A is one sea zone (half circle on each edge); B and C are lanes around the board
- [x] Confirmed: the "3 + oil" Urals territory touches Ukraine and Turkey
- [x] Original board: Black Sea and Caspian Sea are open water; Ukraine–Turkey only by strait
- [x] Board review of the original board, finished 2026-12-12 (islands, UK, Japan, Taiwan, Chile, Philippines, sea links, Central Europe, Sumatra, India–Western China, Central Asia, Persian Gulf, France/Italy/Iberia, Korea, Manchuria, Mongolia neutral, Iraq–Turkey, Bengal, Alaska/Canada, Great Lakes, Congo, India and Myanmar shapes). The updated board is still a test option.

## Playable game in the app

- [x] Hotseat play (Game tab): new game setup, start-card draft, whose turn, legal moves highlighted
- [x] Battle flow inside a game, with exact odds shown for each attack and each round
- [x] Mobilization screen: units to place, placement order
- [x] Score panel: spheres, capitals, start cards, production, oil, turn deck
- [ ] Sandbox mode: set up any position and play from it
- [ ] Save and load several games; replay a game from its seed and moves (the current game already survives a reload)
- [ ] Your feedback after playing a hotseat game

## Next session (requested 2026-12-11), in this order

1. Hotseat fixes (both boards)
   - [x] Start-location draft: add a "pass the device" screen between players so the next player can't see what was picked
   - [x] Turn deck display: show only cards left and cards drawn, not how many each faction has left
   - [x] Information settings at setup, each on/off, for practice vs real games: attack odds (done), turn cards per faction, other players' hand sizes, opponents' production / mobilization numbers, score table, others as they come up
   - [x] Production tracker view drawn like the printed board tracker (regional production 1–49 → units, spheres + capital cities rows, oil barrels 0–7 → 2–9 turn cards), with each faction's marker on it; keep the score table too for quick glance. The engine's numbers already match the tracker (production → floor(p/3)+1, max 17; turn cards = 2 + oil)
   - [x] Check every sea-zone connection line on both boards; any line crossing land gets curved around it (like the Japan bend)
2. [x] AI opponent to practice against (rule-based first, using the exact odds)
3. [x] AI vs AI games for playtesting and balance reports
4. [x] Online play on separate devices with a room code (Firebase: Google sign-in, rooms, cloud backup; working on phones 2026-12-11)
   - [x] Player profiles with Elo ratings, on the same scale as the AI levels (Easy = 1000), so a player's strength can be measured against the AI and the AI matched to them
   - [x] Multiplayer rating method (chosen: Plackett-Luce, 5-player games half): start with pairwise Elo (each game = head-to-head results between every pair of players: the winner beats each other player, tied winners split), because it's simple and matches the AI tournament. Consider Plackett-Luce (models the whole finishing order; the usual recommendation now, e.g. the OpenSkill library) or TrueSkill (Bayesian, also tracks how sure a rating is) once there are enough games. Weight 5-player games half, as in the AI tournament. Sources: arxiv.org/abs/2008.06787, arxiv.org/abs/2401.05451, eprints.whiterose.ac.uk/id/document/2852485
- [x] Search AI (Easy / Medium / Hard = simulated games per move); the Rules option was removed from the Game page
- [ ] Strength tournament, running (judged on the finishing-place level rating: Easy 1000, targets Medium 1120 / Hard 1240; head-to-head tracked for information) (`node tools/tournament.mjs`, report in reports/strength.md); AI levels: Easy 20, Medium 80, Hard 320 simulated games per move (halved 2026-12-11 for speed), each with an Elo rating shown at setup (targets until measured); tune so each level beats the one below 2 games in 3 (Hard beats Easy ~4 in 5)
- [x] Neural network tools built 2026-12-12: run `node tools/learn.mjs` (see TRAINING.md). First network `models/neural-v1.json`: 21 of 28 against Hard, 1v1
- [x] Neural AI in the app as a level above Hard (original board only; Elo ~1320 is an estimate)
- [x] Training rounds run 2026-12-14: nothing clearly beat `models/neural-v1.json`, so the app keeps it (results in TRAINING.md)
- [x] Neural rated by the tournament 2026-12-14: 1218 (Hard 1193); strong 1v1 and 5 players, average with 4
- [ ] New training run going (`node tools/learn.mjs`, see TRAINING.md); then put the best network in the app and rate it
- [x] Neural plays its own special cards, discards and card answers, and decides when to stop a battle (2026-12-14)
- [ ] Neural chooses the moves inside its look-ahead too (the last rule-based part), after this training run
- [ ] Neural network (step 2), waiting for the training run: train on a mix of 1v1 ×3 factions, 1v1 ×4, 3, 4 and 5 players (none above 5); 5-player games count half when scoring
- [x] Tool that scores how useful and how situational each card is (`tools/cards.mjs`, see TRAINING.md) (2026-12-15)
- [ ] Run it on 300 games once training is done, with the best network
- [ ] Balance reports from the strongest AI: start locations, spheres, territories, cards (and how situational), strategies, attack tipping point
- [ ] Stronger AI: smarter naval play and card targets (the simple AI turtles well in the Americas, which may inflate those starts' win rates)
- [ ] Reports: rerun after AI improvements; first results in reports/ (Americas starts win far above a fair share on the original board)

## Special cards (last step before AI training)

72 cards, 34 kinds. Images are saved locally in `../soi-assets/` (not in this public repo).

- [x] Card data: name, count, timing (own turn / opponent's turn / combat / mobilization), effect
- [x] Deck, drawing (points of interest, Research, Diplomacy), hand, discard
- [x] Discard a card for +1 unit at mobilization
- [x] Card effects in the engine, each with tests
- [x] Card play in the app, including cards played on an opponent's turn (Intercept, Sub Strike, Anti-Air, Spark Unrest)
- [x] Hotseat: full-screen board, player names and colours, visible turn-card draws, odds on/off
- [x] Diplomacy: a person chooses which 2 cards to keep and who gets the rest (the AI still deals automatically)
- [x] Combat Copter and Special Forces: a person picks the dice to ignore and how many Special Forces dice are kills (the AI still chooses automatically)

Card counts read from the sheets:

| Card | # | Card | # | Card | # |
|---|---|---|---|---|---|
| Air Supremacy | 3 | Diplomacy | 2 | Paradrop | 2 |
| Anti-Air | 2 | Draft | 3 | Police State | 2 |
| Arms Race | 2 | Drone | 2 | Research | 3 |
| Bombard | 2 | Elite Unit | 2 | Resupply | 2 |
| Carrier Support | 2 | Energy Sector | 1 | Revolution | 2 |
| Cease Fire | 2 | Heavy Armor | 3 | Rocket Fire | 2 |
| Charismatic Leader | 2 | ICBM | 2 | Sniper | 3 |
| Combat Copter | 3 | Infrastructure | 2 | Spark Unrest | 2 |
| Conspiracy | 2 | Intercept | 2 | Special Forces | 2 |
| Conversion | 1 | Maritime Power | 2 | Sub Strike | 2 |
| Convoy | 2 | Nuclear Missile | 2 | Surface | 2 |
| | | Oil Boom | 2 | | |

## AI

- [x] Rule-based AI using the exact odds (attack when the odds and the prize are good)
- [x] Practice mode: play against AI factions in the app
- [x] Search AI on top of the engine, with difficulty levels
- [ ] Learned AI trained by self-play (approved as step 2: the neural network above)

- [ ] After the tournament (started 2026-12-18): duel neural-v3 against neural-v1 (`node tools/gate.mjs --model models/neural-v3.json --against models/neural-v1.json --max 400 --playouts 320`), then card scores with `tools/cards.mjs --model models/neural-v3.json --games 300`, then rebuild Easy/Medium/Hard on the network (fewer looks = weaker) so Hard is clearly harder
## Balance testing

### Questions to answer

1. **Start locations.** Are some starting capitals better than others? Which factors decide it:
   neighbours, sea access, oil and compass spaces nearby, how easy the home sphere is to finish,
   distance from other capitals, player count?
2. **Dominant strategies.** What keeps showing up in winning games (early sphere grabs, turtling,
   naval play, capital hunting, oil rush, holding cards)? Is any one strategy too strong?
3. **Special card ratings.** Give each card two scores:
   - *Power:* how much it swings the game when played well (win-rate change, units or territory gained)
   - *Situational:* how often it is a good play when held (share of turns with a worthwhile use)
4. **Attacking.** When is attacking worth it? Attacking should be hard, but it should pay off often
   enough that players want to do it. Measure the cost of attacks (units lost, odds) against the
   gains (production, spheres, capitals, cards) and whether games stall when nobody attacks.
5. **Space strength.** How valuable is each territory and sea zone (how often it is held by
   winners, fought over, or used as a route)? Find small adjustments only, since the board should
   already be close to balanced: production up or down by 1, or adding or removing an oil field or
   a point of interest.

### Tools

- [x] Command-line runner: thousands of AI games with no browser (`node tools/simulate.mjs`)
- [x] Reports: win rate by start location, sphere, faction count and board
- [ ] Reports: how often each sphere is taken, average game length, card impact
- [ ] Reports: strategy profile of winners (attacks per turn, sea moves, sphere timing, cards held)
- [ ] (data now saved with every training game, see tools/track.mjs) Reports: card power and situational scores, attack cost vs reward by situation
- [x] Reports: value of each space, with suggested production / oil / point-of-interest tweaks
- [x] Compare the original and updated boards
- [ ] Try rule changes (production table, turn deck, special dice) and compare results
