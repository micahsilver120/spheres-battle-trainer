# AI vs AI: original board, 6 factions, 1000 games

Ran in 24.4s. Average game 6.0 rounds; 57 ties (bonus rounds). A winner holds 3.4 spheres on average. A fair share of wins is 17%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Mexico City | 327 | 152 | 46% |
| Brasilia | 326 | 144 | 44% |
| Washington | 303 | 131 | 43% |
| Abuja | 324 | 120 | 37% |
| Ottawa | 339 | 123 | 36% |
| Pretoria | 333 | 55 | 17% |
| Canberra | 344 | 51 | 15% |
| Jakarta | 338 | 34 | 10% |
| London | 340 | 25 | 7% |
| Riyadh | 346 | 20 | 6% |
| Berlin | 333 | 18 | 5% |
| Cairo | 322 | 17 | 5% |
| Tokyo | 351 | 18 | 5% |
| New Delhi | 331 | 11 | 3% |
| Moscow | 323 | 8 | 2% |
| Ankara | 349 | 8 | 2% |
| Beijing | 325 | 5 | 2% |
| Astana | 346 | 3 | 1% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 2000 | 15% |
| steady | 60%+ | 2000 | 17% |
| bold | 45%+ | 2000 | 16% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 47103 | 96% | 7.7 | 1.5 |
| Storming the beach | 945 | 86% | 5.0 | 1.1 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Bombard | 76 | 29% (17%) |
| ICBM | 132 | 29% (17%) |
| Resupply | 465 | 28% (17%) |
| Carrier Support | 71 | 28% (17%) |
| Charismatic Leader | 764 | 24% (17%) |
| Revolution | 683 | 24% (17%) |
| Oil Boom | 751 | 24% (17%) |
| Rocket Fire | 677 | 23% (17%) |
| Infrastructure | 576 | 23% (17%) |
| Special Forces | 590 | 23% (17%) |
| Draft | 951 | 23% (17%) |
| Surface | 780 | 22% (17%) |
| Research | 1116 | 22% (17%) |
| Air Supremacy | 931 | 21% (17%) |
| Drone | 597 | 21% (17%) |
| Intercept | 370 | 21% (17%) |
| Maritime Power | 635 | 20% (17%) |
| Sniper | 778 | 20% (17%) |
| Conversion | 303 | 19% (17%) |
| Combat Copter | 814 | 18% (17%) |
| Energy Sector | 312 | 18% (17%) |
| Heavy Armor | 749 | 18% (17%) |
| Elite Unit | 486 | 17% (17%) |
| Anti-Air | 608 | 16% (17%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 86% | 60% |
| Venezuela | Central America | 1 | ● |  | 82% | 57% |
| Colombia | Central America | 1 |  |  | 81% | 57% |
| Peru | South America | 1 |  |  | 79% | 55% |
| Argentina | South America | 1 |  | ● | 79% | 54% |
| Mexico ★ | Central America | 3 | ● |  | 84% | 52% |
| US Southeast ★ | United States | 2 |  |  | 84% | 52% |
| US South Central | United States | 2 | ● |  | 82% | 51% |
| US Northeast | United States | 3 |  |  | 81% | 50% |
| US North | United States | 1 |  | ● | 80% | 50% |
| Eastern Canada ★ | Canada | 2 |  |  | 80% | 50% |
| US West Coast | United States | 3 |  |  | 80% | 49% |
| Western Canada | Canada | 1 | ● |  | 78% | 49% |
| Alaska | Canada | 1 | ● |  | 79% | 49% |
| Northern Canada | Canada | 1 |  | ● | 76% | 49% |
| Central America | Central America | 1 |  | ● | 74% | 48% |
| Caribbean | Central America | 1 |  | ● | 74% | 45% |
| Nigeria ★ | West Africa | 2 | ● |  | 83% | 42% |
| Congo | West Africa | 1 |  | ● | 85% | 42% |
| Egypt ★ | North Africa | 2 |  |  | 90% | 38% |
| West Africa | West Africa | 1 |  |  | 74% | 38% |
| Morocco | North Africa | 1 |  | ● | 67% | 33% |
| Libya | North Africa | 1 | ● |  | 77% | 31% |
| South Africa ★ | Southern Africa | 2 |  |  | 66% | 28% |
| Angola | Southern Africa | 1 | ● |  | 65% | 27% |
| Algeria | North Africa | 1 | ● |  | 60% | 27% |
| Mozambique | Southern Africa | 1 |  | ● | 63% | 26% |
| East Africa | Southern Africa | 1 |  |  | 63% | 25% |
| Levant | Middle East | 2 |  | ● | 89% | 23% |
| Britain ★ | Northern Europe | 4 |  |  | 87% | 20% |
| Arabia ★ | Middle East | 3 | ● |  | 93% | 19% |
| Iran | Middle East | 2 | ● |  | 88% | 17% |
| Japan ★ | East Asia | 4 |  |  | 92% | 17% |
| Iraq | Middle East | 1 | ● |  | 87% | 17% |
| Madagascar | Southern Africa | 1 |  | ● | 53% | 16% |
| Turkey ★ | Eastern Europe | 3 |  |  | 99% | 16% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 96% | 16% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 92% | 16% |
| Syria | Middle East | 1 |  |  | 81% | 15% |
| Eastern Australia ★ | Oceania | 3 |  |  | 79% | 14% |
| Afghanistan | Middle East | 1 |  | ● | 78% | 13% |
| India ★ | South Asia | 6 |  |  | 96% | 13% |
| Urals | Russia | 3 | ● |  | 96% | 13% |
| Uzbekistan | Central Asia | 1 |  | ● | 77% | 12% |
| Western Russia ★ | Russia | 4 |  |  | 92% | 12% |
| North China ★ | China | 5 |  |  | 87% | 12% |
| Germany ★ | Western Europe | 4 |  |  | 78% | 12% |
| Pakistan | South Asia | 2 |  |  | 74% | 12% |
| Balkans | Eastern Europe | 1 |  | ● | 80% | 11% |
| Western China | China | 1 | ● |  | 86% | 11% |
| Indochina | Southeast Asia | 2 |  | ● | 73% | 11% |
| France | Western Europe | 3 |  |  | 66% | 11% |
| Central Europe | Western Europe | 2 |  | ● | 75% | 11% |
| Western Australia | Oceania | 1 | ● |  | 60% | 11% |
| Iberia | Western Europe | 2 |  | ● | 68% | 10% |
| South China | China | 3 |  |  | 82% | 10% |
| Russian Far East | Russia | 1 | ● |  | 73% | 10% |
| Italy | Western Europe | 2 |  |  | 65% | 10% |
| New Zealand | Oceania | 1 |  | ● | 56% | 10% |
| Turkmenistan | Central Asia | 1 |  |  | 62% | 10% |
| Bengal | South Asia | 2 |  |  | 71% | 10% |
| Iceland | Northern Europe | 1 |  | ● | 46% | 9% |
| Ukraine | Eastern Europe | 2 |  |  | 71% | 9% |
| Siberia | Russia | 1 |  | ● | 81% | 9% |
| Taiwan | East Asia | 2 |  | ● | 61% | 9% |
| New Guinea | Southeast Asia | 1 |  | ● | 54% | 9% |
| Poland | Eastern Europe | 2 |  |  | 64% | 9% |
| Korea | East Asia | 3 |  |  | 76% | 9% |
| Southern Russia | Russia | 1 |  |  | 75% | 8% |
| Northeast China | China | 1 |  | ● | 67% | 7% |
| Myanmar | South Asia | 1 |  |  | 43% | 7% |
| Philippines | Southeast Asia | 1 |  | ● | 43% | 7% |
| Scandinavia | Northern Europe | 2 | ● |  | 64% | 6% |
| Finland | Northern Europe | 1 |  |  | 51% | 6% |
| Manchuria | China | 1 |  |  | 52% | 5% |
