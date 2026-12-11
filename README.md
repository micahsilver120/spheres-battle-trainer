# Spheres of Influence Battle Trainer

A phone-friendly companion tool for the *Spheres of Influence* board game. It gives the exact odds of any battle (no Monte Carlo), lets you roll battles round by round, trains your feel for the odds, and has a draft board map for setting up situations.

Plain HTML, CSS and JavaScript (ES modules), with no build step. It runs on GitHub Pages as is.

## Combat rules modeled

All numbers are **troops in the fight**. The one troop that must stay behind in the attacking territory is never counted.

1. Each round the attacker rolls `min(5, attackers left)` d6 and the defender rolls `min(5, defenders left)` d6. The attacker may commit fewer than 5 dice in a round.
2. **Kills:** split a side's dice into the largest possible number of disjoint groups that each **sum to 6 or more**. Each group is one kill on the other side. Dice that are not in a group do nothing. (The Rules menu switches this to "exactly 6".)
3. **Special dice:** the defender also rolls B special dice (default 1; 0, 1 or 2 in the Rules menu). Each one is 1/3 *cancel one attacker kill* (to a minimum of 0), 1/3 *add one defender kill*, 1/3 blank.
4. Losses are capped at the number of troops fighting that round. Both sides take losses at the same time.
5. The attacker keeps attacking until one side reaches 0, or stops.
6. If both sides reach 0 in the same round, the **defender wins and keeps 1 troop**.

## The math

- `killDistribution(n)` enumerates all 6ⁿ rolls for 1–5 dice and finds the best grouping of each (bitmask search), giving an exact kill distribution.
- `roundOutcomes(k, j)` combines the two kill distributions with the special dice into the joint distribution of losses for one round.
- `createSolver(rules)` solves P(attacker wins | a, d) with a memoized Markov chain. Rounds where nobody loses a troop are a self-loop, handled by dividing by (1 − p_self). The same recursion gives E[attackers left | attacker wins] and E[defenders left | defender wins].
- Odds assume the attacker always rolls the most dice allowed and fights to the end.

Sanity values (6+ grouping, 1 special die), all checked in the tests:

| Battle | Attacker wins | Note |
|---|---|---|
| 1v1 | 9.43% (exactly 5/53) | |
| 2v1 | 71.2% | |
| 5v5 | 10.0% | |
| 10v7 | 67.75% | attacker keeps 3.32 on a win |
| 13v10 | 47.9% | |
| 14v10 | 64.8% | 14 is the fewest attackers that reach 50% vs 10 |

The original spec listed 14v10 at about 50%. The exact chain gives 64.8%, because the 10-defender row is steep (13v10 is 47.9%). What does hold is that you need 14 attackers to be at least 50% against 10, so the test checks that.

## Features

- **Battle:** set attacker and defender troops (1–40) with − / + or by typing. *Roll round* shows each side's dice with the best grouping labeled (G1, G2…) and the special die. Also *Auto-finish*, *Stop attacking*, *Reset*, and a choice of how many dice the attacker commits this round.
- **Live odds bar:** attacker win % if they fight to the end, plus the expected survivors for each side when it wins. It updates every round. The battle log reads like `R3 5v4: att lost 2, def lost 1 → 8v6 (62% → 55%)`, where `5v4` is the dice rolled.
- **Guess the odds first:** hides the odds until you pick a range (0–20%, 20–40%…), then shows the real number. Your accuracy, near misses and streak are saved in localStorage.
- **Heat map:** attacker win % for 1–15 attackers × 1–15 defenders, red to yellow to green, with 45–55% cells outlined. Tap a cell to see the favored side's expected survivors when it wins, or to simulate that battle.
- **Table:** fewest attackers needed for 50 / 75 / 90% against 1–15 defenders. Tap a cell to simulate it.
- **Map (draft):** territories from the board, colored by sphere. Tap one to set its troops and owner, then *Attack from here* and tap a target to see the odds (troops − 1 attack). *Simulate in Battle* sends the fight to the Battle tab. *Apply result to map* writes the outcome back. For now a winning attacker moves its survivors in and takes the territory.

### Map caveats

The board layout in `js/map-data.js` was read by eye from a photo of the board. Territory names, printed values, the oil and ⊛ markers, and sphere groupings are best guesses. There are no borders yet, so any territory can attack any other. All of this goes in that one data file, ready to correct once the full rulebook is in.

## Run it locally

ES modules need a web server (opening `index.html` from disk won't work):

```sh
python -m http.server 8130
# then open http://localhost:8130
```

## Tests

```sh
node --test
```

Needs Node 18 or newer. The tests cover the grouping, distributions, caps, the sanity values, monotonicity, rule toggles, and a seeded Monte Carlo cross-check of the exact math.

## Deploy to GitHub Pages

1. Create a GitHub repository and push this folder to its `main` branch.
2. In the repository, go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/pages.yml`: it runs the tests and, if they pass, publishes the site at `https://<user>.github.io/<repo>/`.

(Without Actions: set Source to **Deploy from a branch**, pick `main` and `/ (root)`. That skips the test gate.)

## Code layout

```
index.html          page shell, tabs, rules menu
css/style.css       mobile-first styles
js/combat.js        combat engine: pure functions, no DOM (reusable)
js/map-data.js      draft board: spheres, territories, faction colors
js/store.js         settings, training stats, map setup (localStorage)
js/ui.js            formatting helpers
js/app.js           wires tabs, rules and views together
js/views/*.js       battle, heatmap, table, map views
test/combat.test.js unit tests (node --test)
```

`combat.js` has no DOM or app dependencies, so a later map mode with territories and reinforcements can reuse `createSolver`, `rollRound` and `odds` as they are.
