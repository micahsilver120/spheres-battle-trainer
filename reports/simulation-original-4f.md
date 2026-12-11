# AI vs AI: original board, 4 factions, 1000 games

Ran in 17.9s. Average game 6.0 rounds; 38 ties (bonus rounds). A winner holds 3.4 spheres on average. A fair share of wins is 25%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Washington | 196 | 113 | 58% |
| Mexico City | 208 | 115 | 55% |
| Brasilia | 211 | 110 | 52% |
| Ottawa | 235 | 122 | 52% |
| Abuja | 198 | 91 | 46% |
| Canberra | 225 | 64 | 28% |
| Jakarta | 221 | 55 | 25% |
| Pretoria | 216 | 51 | 24% |
| Riyadh | 239 | 33 | 14% |
| London | 223 | 29 | 13% |
| Berlin | 220 | 26 | 12% |
| Tokyo | 233 | 27 | 12% |
| Ankara | 217 | 24 | 11% |
| New Delhi | 224 | 24 | 11% |
| Cairo | 236 | 22 | 9% |
| Moscow | 218 | 18 | 8% |
| Astana | 248 | 20 | 8% |
| Beijing | 232 | 18 | 8% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 1333 | 24% |
| steady | 60%+ | 1334 | 25% |
| bold | 45%+ | 1333 | 23% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 28787 | 96% | 8.5 | 1.5 |
| Storming the beach | 579 | 86% | 5.1 | 1.1 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Conversion | 244 | 39% (25%) |
| ICBM | 120 | 38% (25%) |
| Resupply | 372 | 38% (25%) |
| Bombard | 47 | 36% (25%) |
| Revolution | 524 | 35% (25%) |
| Charismatic Leader | 577 | 34% (25%) |
| Oil Boom | 551 | 33% (25%) |
| Maritime Power | 483 | 33% (25%) |
| Research | 802 | 32% (25%) |
| Surface | 593 | 31% (25%) |
| Infrastructure | 430 | 30% (25%) |
| Draft | 687 | 30% (25%) |
| Intercept | 222 | 29% (25%) |
| Energy Sector | 219 | 29% (25%) |
| Combat Copter | 579 | 28% (25%) |
| Air Supremacy | 641 | 26% (25%) |
| Rocket Fire | 505 | 26% (25%) |
| Special Forces | 408 | 26% (25%) |
| Heavy Armor | 513 | 26% (25%) |
| Sniper | 591 | 26% (25%) |
| Drone | 423 | 25% (25%) |
| Carrier Support | 57 | 25% (25%) |
| Anti-Air | 419 | 24% (25%) |
| Elite Unit | 350 | 22% (25%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 70% | 53% |
| Venezuela | Central America | 1 | ● |  | 67% | 50% |
| Colombia | Central America | 1 |  |  | 66% | 49% |
| Mexico ★ | Central America | 3 | ● |  | 68% | 45% |
| Nigeria ★ | West Africa | 2 | ● |  | 69% | 44% |
| Argentina | South America | 1 |  | ● | 59% | 44% |
| Peru | South America | 1 |  |  | 59% | 43% |
| US Southeast ★ | United States | 2 |  |  | 68% | 43% |
| US South Central | United States | 2 | ● |  | 64% | 42% |
| Eastern Canada ★ | Canada | 2 |  |  | 63% | 42% |
| Congo | West Africa | 1 |  | ● | 70% | 42% |
| US Northeast | United States | 3 |  |  | 63% | 42% |
| US West Coast | United States | 3 |  |  | 61% | 42% |
| US North | United States | 1 |  | ● | 60% | 41% |
| Western Canada | Canada | 1 | ● |  | 60% | 41% |
| Central America | Central America | 1 |  | ● | 58% | 41% |
| Alaska | Canada | 1 | ● |  | 61% | 41% |
| Egypt ★ | North Africa | 2 |  |  | 82% | 41% |
| Northern Canada | Canada | 1 |  | ● | 58% | 40% |
| Caribbean | Central America | 1 |  | ● | 55% | 38% |
| West Africa | West Africa | 1 |  |  | 60% | 38% |
| Levant | Middle East | 2 |  | ● | 81% | 31% |
| Morocco | North Africa | 1 |  | ● | 53% | 29% |
| Iran | Middle East | 2 | ● |  | 85% | 29% |
| Libya | North Africa | 1 | ● |  | 66% | 29% |
| Arabia ★ | Middle East | 3 | ● |  | 86% | 28% |
| Britain ★ | Northern Europe | 4 |  |  | 74% | 26% |
| Iraq | Middle East | 1 | ● |  | 80% | 26% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 92% | 25% |
| Urals | Russia | 3 | ● |  | 94% | 25% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 85% | 25% |
| Turkey ★ | Eastern Europe | 3 |  |  | 97% | 24% |
| Eastern Australia ★ | Oceania | 3 |  |  | 65% | 24% |
| Japan ★ | East Asia | 4 |  |  | 83% | 24% |
| Algeria | North Africa | 1 | ● |  | 45% | 24% |
| India ★ | South Asia | 6 |  |  | 92% | 24% |
| Afghanistan | Middle East | 1 |  | ● | 75% | 23% |
| Angola | Southern Africa | 1 | ● |  | 48% | 23% |
| South Africa ★ | Southern Africa | 2 |  |  | 48% | 23% |
| Syria | Middle East | 1 |  |  | 76% | 23% |
| Mozambique | Southern Africa | 1 |  | ● | 46% | 23% |
| East Africa | Southern Africa | 1 |  |  | 45% | 22% |
| Western Russia ★ | Russia | 4 |  |  | 90% | 21% |
| Western China | China | 1 | ● |  | 74% | 20% |
| Pakistan | South Asia | 2 |  |  | 64% | 19% |
| North China ★ | China | 5 |  |  | 74% | 19% |
| Uzbekistan | Central Asia | 1 |  | ● | 71% | 18% |
| Turkmenistan | Central Asia | 1 |  |  | 56% | 17% |
| Western Australia | Oceania | 1 | ● |  | 46% | 17% |
| South China | China | 3 |  |  | 66% | 17% |
| Indochina | Southeast Asia | 2 |  | ● | 55% | 17% |
| Siberia | Russia | 1 |  | ● | 78% | 16% |
| Balkans | Eastern Europe | 1 |  | ● | 68% | 16% |
| Russian Far East | Russia | 1 | ● |  | 68% | 16% |
| Bengal | South Asia | 2 |  |  | 55% | 16% |
| Ukraine | Eastern Europe | 2 |  |  | 63% | 15% |
| Southern Russia | Russia | 1 |  |  | 68% | 15% |
| Madagascar | Southern Africa | 1 |  | ● | 39% | 15% |
| New Zealand | Oceania | 1 |  | ● | 42% | 15% |
| Germany ★ | Western Europe | 4 |  |  | 66% | 14% |
| Korea | East Asia | 3 |  |  | 60% | 13% |
| Northeast China | China | 1 |  | ● | 55% | 13% |
| Central Europe | Western Europe | 2 |  | ● | 61% | 13% |
| New Guinea | Southeast Asia | 1 |  | ● | 40% | 12% |
| Poland | Eastern Europe | 2 |  |  | 52% | 12% |
| Iberia | Western Europe | 2 |  | ● | 50% | 12% |
| Italy | Western Europe | 2 |  |  | 55% | 11% |
| France | Western Europe | 3 |  |  | 50% | 11% |
| Taiwan | East Asia | 2 |  | ● | 45% | 11% |
| Philippines | Southeast Asia | 1 |  | ● | 34% | 11% |
| Manchuria | China | 1 |  |  | 46% | 10% |
| Myanmar | South Asia | 1 |  |  | 30% | 9% |
| Scandinavia | Northern Europe | 2 | ● |  | 47% | 9% |
| Finland | Northern Europe | 1 |  |  | 42% | 8% |
| Iceland | Northern Europe | 1 |  | ● | 36% | 8% |
