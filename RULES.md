# Rules the engine follows

My own summary of the Spheres of Influence rules (v1.4) that the game engine in
`js/engine/` implements. The rulebook is the authority. Special cards are left out
for now.

## Board

- Two boards are supported. The **original board** (the default) has 75 territories in 18
  spheres. The **updated board** being tested has 79 territories in 20 spheres. Each sphere has
  one capital, and the capitals are the start locations.
- Both boards have 25 sea zones. The A connector on the left and right edges is a single sea zone
  (North Pacific). B and C connect the zones they touch on the two edges.
- Grey land is neutral and can never be entered.
- Each territory shows its regional production. Some have an oil field, and some have a
  compass (a point of interest, or POI).

### What is next to what

| Connection | Joins |
|---|---|
| Shared border | two territories |
| Orange dashed line (strait) | two territories across water |
| White dashed line | two sea zones |
| Blue dashed line | a sea zone and a territory |
| A, B or C on the edges | sea zones on opposite edges |

## Holding spaces

- A faction controls a space when it has at least 1 unit there.
- A territory you control must always keep at least 1 unit. A sea zone can be left empty.
- Factions never share a space. This holds even for two factions run by the same player.

## Setup

- Players run factions as follows: 2 players take 3–4 each, 3–4 players take 2 each, 5 or more take 1 each.
  There are 8 factions.
- The start-location cards (one per capital) are shuffled. For each faction, its player draws 2 cards, keeps 1 and
  puts the other on the bottom.
- Each faction starts with 3 units on its start capital.
- Game length is 6 rounds with 5–7 factions and 5 rounds with 8 factions. The 4-faction variant also plays 6 rounds.

## A round

### 1. Mobilization (skipped in round 1)

- **Production units:** total your territories' production, divide by 3, round down and add 1.
  Production counts up to 49, so this is at most 17 units.
- **Extra units:** add 1 per start-location card you hold and 1 per sphere you fully control.
- **Placement:** put the units only on territories you control.
- **Placement order:** highest production first. Ties go to more spheres, then more capitals, then
  more oil, then a die roll.

### 2. Turn deck

- Each faction puts 2 cards in the deck, plus 1 for each oil field it controls. In round 1 there
  are only the 2 base cards each.
- Shuffle the deck. Each card flipped gives that faction one action.

### 3. Actions

- **Pass.**
- **Move.** Move 1 or more units from one space to a connected space that is empty or your own.
- **Attack.** Attack a connected space held by another faction (see Combat).
- **Annex.** Move into a connected space held by another faction run by the same player. You must
  bring more units than are there. Their units are removed, you take the space, and you draw no
  card.
- **Sea bonus.** After moving units that started the turn on a sea zone to another sea zone, the
  units on the destination may take one more move or attack, as long as it ends on a sea zone.

## Combat

- **Committing units.** Each round the attacker commits 1–5 of the eligible units. Attacking from
  a territory means 1 unit stays home. The defender commits up to 5.
- **Rolling.** Everyone rolls one die per committed unit. Each side sorts its dice into as many
  groups summing to 6 or more as it can, and each group is one kill.
- **Losses.** Only units that fought that round can be lost. After any round the attacker may stop.
- **Special dice.** The defender also rolls special dice: a third cancel one attacker kill, a third add
  one kill, and a third do nothing. How many depends on the situation:

| Situation | From → to | Defender's special dice |
|---|---|---|
| Fortified | territory → territory | 1 |
| Blockade | territory → sea | 1 |
| Naval combat | sea → sea | 0 |
| Storming the beach | sea → territory | 2 |

- **Winning.** If the defenders are wiped out, the attacker moves in at least the survivors of the
  last round, and may bring up to every eligible unit from the source.
- **Local resistance.** If both sides are wiped out in a territory, the defender gets 1 new
  unit there and keeps it. This applies only to territories.

### After taking a space

- **Capitals.** Taking a capital takes its start-location card. A card for an empty capital nobody
  holds goes to whoever occupies it next.
- **Points of interest.** Taking a POI (other than by annexing) draws a special card. For now the
  engine only counts these cards.

## Winning

- The faction controlling the most spheres wins.
- Ties are broken by most capitals, then most start-location cards held. If still tied, the tied
  factions play bonus rounds, each starting with +3 units.
- If every tied faction belongs to the same player, that player wins.

## Not in the engine yet

- Special cards: the engine counts draws only.
- The advanced turn deck.
- Team rules from the extras.
