# AI vs AI: updated board, 6 factions, 1000 games

Ran in 21.9s. Average game 6.0 rounds; 38 ties (bonus rounds). A winner holds 3.3 spheres on average. A fair share of wins is 17%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Abuja | 312 | 119 | 38% |
| Mexico City | 296 | 104 | 35% |
| Brasilia | 289 | 88 | 30% |
| Washington | 296 | 82 | 28% |
| Jakarta | 316 | 72 | 23% |
| London | 296 | 66 | 22% |
| Canberra | 288 | 58 | 20% |
| Ottawa | 312 | 60 | 19% |
| Cairo | 298 | 49 | 16% |
| Berlin | 290 | 45 | 16% |
| Warsaw | 306 | 35 | 11% |
| Moscow | 283 | 31 | 11% |
| Ankara | 306 | 33 | 11% |
| Riyadh | 278 | 23 | 8% |
| Tehran | 315 | 22 | 7% |
| Astana | 292 | 20 | 7% |
| Beijing | 320 | 18 | 6% |
| Pretoria | 299 | 16 | 5% |
| Tokyo | 305 | 14 | 5% |
| New Delhi | 303 | 7 | 2% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 2000 | 15% |
| steady | 60%+ | 2000 | 17% |
| bold | 45%+ | 2000 | 15% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 46013 | 96% | 8.0 | 1.5 |
| Storming the beach | 1011 | 89% | 5.5 | 1.2 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Bombard | 85 | 35% (17%) |
| Carrier Support | 75 | 33% (17%) |
| Resupply | 378 | 33% (17%) |
| Conversion | 257 | 32% (17%) |
| Revolution | 592 | 29% (17%) |
| Oil Boom | 643 | 27% (17%) |
| ICBM | 195 | 27% (17%) |
| Energy Sector | 261 | 26% (17%) |
| Research | 954 | 26% (17%) |
| Charismatic Leader | 667 | 26% (17%) |
| Rocket Fire | 577 | 25% (17%) |
| Surface | 669 | 25% (17%) |
| Sniper | 681 | 24% (17%) |
| Drone | 485 | 24% (17%) |
| Infrastructure | 492 | 24% (17%) |
| Air Supremacy | 772 | 24% (17%) |
| Elite Unit | 423 | 23% (17%) |
| Maritime Power | 536 | 23% (17%) |
| Draft | 796 | 23% (17%) |
| Combat Copter | 706 | 23% (17%) |
| Anti-Air | 514 | 21% (17%) |
| Special Forces | 504 | 21% (17%) |
| Intercept | 287 | 20% (17%) |
| Heavy Armor | 665 | 19% (17%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 84% | 44% |
| Venezuela | Central America | 1 | ● |  | 74% | 41% |
| Mexico ★ | Central America | 3 | ● |  | 87% | 40% |
| East Coast ★ | United States | 2 |  |  | 86% | 39% |
| Quebec ★ | Canada | 2 |  |  | 87% | 39% |
| Great Lakes | United States | 3 |  |  | 83% | 39% |
| South West | United States | 2 | ● |  | 84% | 39% |
| West Coast | United States | 3 |  |  | 83% | 39% |
| Northwest | United States | 1 |  | ● | 82% | 39% |
| Alberta | Canada | 1 | ● |  | 79% | 38% |
| Alaska | Canada | 1 | ● |  | 78% | 38% |
| Northwest Territories | Canada | 1 |  | ● | 75% | 37% |
| Colombia | Central America | 1 |  |  | 68% | 37% |
| Peru | South America | 1 |  |  | 67% | 37% |
| Argentina | South America | 1 |  | ● | 67% | 36% |
| Panama | Central America | 1 |  | ● | 72% | 36% |
| Egypt ★ | North Africa | 2 |  |  | 87% | 34% |
| Nigeria ★ | West Africa | 2 | ● |  | 83% | 34% |
| Congo | West Africa | 1 |  | ● | 78% | 31% |
| Cuba | Central America | 1 |  | ● | 68% | 30% |
| Central ★ | Russia | 3 |  |  | 93% | 30% |
| Turkey ★ | Mediterranean | 3 |  |  | 98% | 29% |
| Volga | Russia | 2 | ● |  | 96% | 29% |
| Germany ★ | Western Europe | 5 |  |  | 91% | 28% |
| UK ★ | Northern Europe | 4 | ● |  | 97% | 28% |
| Poland ★ | Eastern Europe | 2 |  |  | 90% | 28% |
| Italy | Mediterranean | 2 |  | ● | 82% | 28% |
| Greece | Mediterranean | 2 |  |  | 85% | 28% |
| Ivory Coast | West Africa | 1 |  |  | 67% | 27% |
| Ukraine | Eastern Europe | 2 |  | ● | 89% | 27% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 95% | 27% |
| Libya | North Africa | 1 | ● |  | 76% | 27% |
| Romania | Eastern Europe | 1 | ● |  | 86% | 27% |
| Austria | Western Europe | 2 |  |  | 81% | 27% |
| Urals | Russia | 1 | ● |  | 87% | 27% |
| Morocco | North Africa | 1 |  | ● | 65% | 26% |
| France | Western Europe | 3 |  |  | 80% | 26% |
| Algeria | North Africa | 1 | ● |  | 63% | 25% |
| Baltics | Eastern Europe | 1 |  |  | 81% | 25% |
| Spain | Western Europe | 2 |  | ● | 73% | 25% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 90% | 23% |
| Israel | Arabia | 2 |  | ● | 74% | 22% |
| Japan ★ | East Asia | 4 |  |  | 91% | 22% |
| India ★ | South Asia | 7 |  |  | 96% | 22% |
| New South Wales ★ | Oceania | 3 |  |  | 75% | 21% |
| Tibet | China | 1 | ● |  | 93% | 20% |
| Saudi Arabia ★ | Arabia | 2 | ● |  | 68% | 20% |
| Zhongyuan ★ | China | 6 |  |  | 91% | 19% |
| Scandinavia | Northern Europe | 2 | ● |  | 70% | 18% |
| Far East | Russia | 1 | ● |  | 64% | 18% |
| Iraq | Middle East | 1 | ● |  | 66% | 18% |
| Western Australia | Oceania | 1 | ● |  | 64% | 18% |
| Siberia | Russia | 1 |  |  | 65% | 18% |
| Burma | South Asia | 2 |  |  | 83% | 18% |
| Lingnan | China | 3 |  |  | 85% | 17% |
| Iran ★ | Middle East | 2 | ● |  | 65% | 16% |
| Vietnam | Southeast Asia | 2 |  | ● | 77% | 16% |
| Thailand | South Asia | 1 |  |  | 76% | 15% |
| Iceland | Northern Europe | 1 |  | ● | 41% | 15% |
| New Zealand | Oceania | 1 |  | ● | 57% | 15% |
| U.A.E. | Arabia | 1 | ● |  | 56% | 15% |
| Syria | Middle East | 1 |  |  | 63% | 14% |
| Pakistan | Middle East | 2 |  |  | 57% | 14% |
| Yemen | Arabia | 1 |  |  | 47% | 13% |
| Afghanistan | Middle East | 1 |  | ● | 64% | 13% |
| New Guinea | Southeast Asia | 1 |  | ● | 53% | 13% |
| Manchuria | China | 2 |  |  | 60% | 12% |
| Turkmenistan | Central Asia | 1 |  | ● | 54% | 12% |
| Uzbekistan | Central Asia | 1 |  |  | 46% | 12% |
| Finland | Northern Europe | 1 |  | ● | 52% | 11% |
| Angola | Southern Africa | 1 | ● |  | 46% | 10% |
| South Korea | East Asia | 3 |  |  | 51% | 10% |
| Ethiopia | Southern Africa | 1 |  |  | 37% | 10% |
| North Korea | China | 1 |  | ● | 53% | 9% |
| South Africa ★ | Southern Africa | 2 |  |  | 43% | 9% |
| Philippines | Southeast Asia | 1 |  | ● | 44% | 9% |
| Mozambique | Southern Africa | 1 |  | ● | 34% | 8% |
| Taiwan | East Asia | 2 |  | ● | 43% | 6% |
| Madagascar | Southern Africa | 1 |  | ● | 30% | 5% |
