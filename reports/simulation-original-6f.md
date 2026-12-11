# AI vs AI: original board, 6 factions, 1000 games

Ran in 10.8s. Average game 6.0 rounds; 1 ties (bonus rounds). A winner holds 3.2 spheres on average. A fair share of wins is 17%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Mexico City | 327 | 172 | 53% |
| Washington | 303 | 138 | 46% |
| Brasilia | 326 | 144 | 44% |
| Ottawa | 339 | 134 | 40% |
| Abuja | 324 | 112 | 35% |
| Canberra | 344 | 64 | 19% |
| Pretoria | 333 | 61 | 18% |
| London | 340 | 39 | 11% |
| Jakarta | 338 | 33 | 10% |
| Riyadh | 346 | 19 | 5% |
| Berlin | 333 | 16 | 5% |
| Tokyo | 351 | 16 | 5% |
| Cairo | 322 | 14 | 4% |
| New Delhi | 331 | 12 | 4% |
| Beijing | 325 | 8 | 2% |
| Ankara | 349 | 8 | 2% |
| Astana | 346 | 5 | 1% |
| Moscow | 323 | 4 | 1% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 2000 | 16% |
| steady | 60%+ | 2000 | 17% |
| bold | 45%+ | 2000 | 18% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 44839 | 95% | 6.7 | 1.4 |
| Storming the beach | 884 | 83% | 4.2 | 1.1 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| ICBM | 105 | 37% (17%) |
| Bombard | 62 | 34% (17%) |
| Resupply | 439 | 33% (17%) |
| Carrier Support | 66 | 30% (17%) |
| Oil Boom | 754 | 26% (17%) |
| Draft | 944 | 25% (17%) |
| Charismatic Leader | 772 | 25% (17%) |
| Conversion | 303 | 25% (17%) |
| Infrastructure | 568 | 24% (17%) |
| Rocket Fire | 676 | 24% (17%) |
| Research | 1077 | 24% (17%) |
| Surface | 772 | 24% (17%) |
| Revolution | 691 | 24% (17%) |
| Air Supremacy | 892 | 23% (17%) |
| Energy Sector | 298 | 22% (17%) |
| Special Forces | 598 | 21% (17%) |
| Combat Copter | 795 | 21% (17%) |
| Maritime Power | 635 | 20% (17%) |
| Drone | 556 | 20% (17%) |
| Sniper | 774 | 20% (17%) |
| Intercept | 345 | 19% (17%) |
| Heavy Armor | 746 | 18% (17%) |
| Anti-Air | 591 | 18% (17%) |
| Elite Unit | 463 | 18% (17%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 85% | 62% |
| Venezuela | Central America | 1 | ● |  | 82% | 60% |
| Peru | South America | 1 |  |  | 79% | 55% |
| Mexico ★ | Central America | 3 | ● |  | 84% | 54% |
| Argentina | South America | 1 |  | ● | 78% | 54% |
| US Southeast ★ | United States | 2 |  |  | 84% | 54% |
| US South Central | United States | 2 | ● |  | 81% | 54% |
| US Northeast | United States | 3 |  |  | 81% | 53% |
| US West Coast | United States | 3 |  |  | 79% | 53% |
| US North | United States | 1 |  | ● | 79% | 53% |
| Alaska | Canada | 1 | ● |  | 79% | 52% |
| Eastern Canada ★ | Canada | 2 |  |  | 80% | 52% |
| Western Canada | Canada | 1 | ● |  | 79% | 52% |
| Northern Canada | Canada | 1 |  | ● | 77% | 51% |
| Colombia | Central America | 1 |  |  | 70% | 50% |
| Central America | Central America | 1 |  | ● | 76% | 50% |
| Caribbean | Central America | 1 |  | ● | 75% | 48% |
| Congo | West Africa | 1 |  | ● | 84% | 42% |
| Nigeria ★ | West Africa | 2 | ● |  | 82% | 42% |
| Egypt ★ | North Africa | 2 |  |  | 90% | 36% |
| West Africa | West Africa | 1 |  |  | 71% | 35% |
| Morocco | North Africa | 1 |  | ● | 68% | 32% |
| Libya | North Africa | 1 | ● |  | 79% | 30% |
| South Africa ★ | Southern Africa | 2 |  |  | 67% | 27% |
| Algeria | North Africa | 1 | ● |  | 60% | 27% |
| Angola | Southern Africa | 1 | ● |  | 65% | 26% |
| Mozambique | Southern Africa | 1 |  | ● | 64% | 26% |
| East Africa | Southern Africa | 1 |  |  | 64% | 25% |
| Britain ★ | Northern Europe | 4 |  |  | 87% | 24% |
| Levant | Middle East | 2 |  | ● | 90% | 22% |
| Arabia ★ | Middle East | 3 | ● |  | 94% | 20% |
| Iran | Middle East | 2 | ● |  | 90% | 19% |
| Japan ★ | East Asia | 4 |  |  | 92% | 18% |
| Turkey ★ | Eastern Europe | 3 |  |  | 99% | 17% |
| Iraq | Middle East | 1 | ● |  | 88% | 17% |
| Urals | Russia | 3 | ● |  | 97% | 17% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 95% | 17% |
| Eastern Australia ★ | Oceania | 3 |  |  | 79% | 15% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 92% | 15% |
| India ★ | South Asia | 6 |  |  | 96% | 15% |
| Syria | Middle East | 1 |  |  | 79% | 14% |
| Iberia | Western Europe | 2 |  | ● | 71% | 14% |
| Afghanistan | Middle East | 1 |  | ● | 79% | 14% |
| Western Russia ★ | Russia | 4 |  |  | 92% | 14% |
| Madagascar | Southern Africa | 1 |  | ● | 48% | 14% |
| France | Western Europe | 3 |  |  | 69% | 14% |
| Balkans | Eastern Europe | 1 |  | ● | 84% | 14% |
| North China ★ | China | 5 |  |  | 87% | 13% |
| Uzbekistan | Central Asia | 1 |  | ● | 78% | 13% |
| Western China | China | 1 | ● |  | 87% | 13% |
| Pakistan | South Asia | 2 |  |  | 76% | 13% |
| Western Australia | Oceania | 1 | ● |  | 61% | 12% |
| Italy | Western Europe | 2 |  |  | 70% | 12% |
| Indochina | Southeast Asia | 2 |  | ● | 74% | 12% |
| Germany ★ | Western Europe | 4 |  |  | 79% | 12% |
| Central Europe | Western Europe | 2 |  | ● | 78% | 12% |
| Bengal | South Asia | 2 |  |  | 74% | 12% |
| Ukraine | Eastern Europe | 2 |  |  | 74% | 11% |
| New Zealand | Oceania | 1 |  | ● | 57% | 11% |
| South China | China | 3 |  |  | 82% | 11% |
| Iceland | Northern Europe | 1 |  | ● | 47% | 11% |
| Southern Russia | Russia | 1 |  |  | 76% | 10% |
| Russian Far East | Russia | 1 | ● |  | 72% | 10% |
| Turkmenistan | Central Asia | 1 |  |  | 62% | 10% |
| Poland | Eastern Europe | 2 |  |  | 65% | 10% |
| Siberia | Russia | 1 |  | ● | 83% | 10% |
| Korea | East Asia | 3 |  |  | 77% | 9% |
| New Guinea | Southeast Asia | 1 |  | ● | 54% | 9% |
| Taiwan | East Asia | 2 |  | ● | 60% | 9% |
| Northeast China | China | 1 |  | ● | 66% | 8% |
| Myanmar | South Asia | 1 |  |  | 48% | 7% |
| Philippines | Southeast Asia | 1 |  | ● | 46% | 7% |
| Scandinavia | Northern Europe | 2 | ● |  | 65% | 7% |
| Finland | Northern Europe | 1 |  |  | 54% | 7% |
| Manchuria | China | 1 |  |  | 53% | 6% |
