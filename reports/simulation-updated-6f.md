# AI vs AI: updated board, 6 factions, 1000 games

Ran in 9.8s. Average game 6.0 rounds; 0 ties (bonus rounds). A winner holds 3.3 spheres on average. A fair share of wins is 17%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Mexico City | 296 | 114 | 39% |
| Brasilia | 289 | 102 | 35% |
| Abuja | 312 | 94 | 30% |
| Washington | 296 | 84 | 28% |
| Canberra | 288 | 68 | 24% |
| Jakarta | 316 | 68 | 22% |
| Berlin | 290 | 51 | 18% |
| London | 296 | 52 | 18% |
| Ottawa | 312 | 54 | 17% |
| Warsaw | 306 | 43 | 14% |
| Cairo | 298 | 40 | 13% |
| Riyadh | 278 | 30 | 11% |
| Moscow | 283 | 27 | 10% |
| Tokyo | 305 | 28 | 9% |
| Ankara | 306 | 28 | 9% |
| Pretoria | 299 | 26 | 9% |
| Beijing | 320 | 27 | 8% |
| Astana | 292 | 23 | 8% |
| Tehran | 315 | 22 | 7% |
| New Delhi | 303 | 19 | 6% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 2000 | 17% |
| steady | 60%+ | 2000 | 17% |
| bold | 45%+ | 2000 | 16% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 43045 | 95% | 6.7 | 1.4 |
| Storming the beach | 787 | 88% | 4.8 | 1.1 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Bombard | 50 | 38% (17%) |
| Resupply | 351 | 38% (17%) |
| Conversion | 255 | 31% (17%) |
| Oil Boom | 616 | 30% (17%) |
| Carrier Support | 49 | 29% (17%) |
| Surface | 662 | 28% (17%) |
| Infrastructure | 472 | 28% (17%) |
| Research | 919 | 27% (17%) |
| Revolution | 584 | 27% (17%) |
| Maritime Power | 511 | 26% (17%) |
| Draft | 785 | 26% (17%) |
| Charismatic Leader | 661 | 26% (17%) |
| ICBM | 153 | 25% (17%) |
| Rocket Fire | 575 | 24% (17%) |
| Drone | 449 | 24% (17%) |
| Combat Copter | 672 | 24% (17%) |
| Energy Sector | 258 | 23% (17%) |
| Air Supremacy | 741 | 23% (17%) |
| Anti-Air | 513 | 22% (17%) |
| Sniper | 661 | 21% (17%) |
| Special Forces | 472 | 21% (17%) |
| Heavy Armor | 610 | 20% (17%) |
| Elite Unit | 410 | 20% (17%) |
| Intercept | 256 | 17% (17%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| East Coast ★ | United States | 2 |  |  | 85% | 43% |
| Mexico ★ | Central America | 3 | ● |  | 87% | 42% |
| Brazil ★ | South America | 4 | ● |  | 80% | 42% |
| South West | United States | 2 | ● |  | 83% | 41% |
| Great Lakes | United States | 3 |  |  | 82% | 41% |
| Quebec ★ | Canada | 2 |  |  | 86% | 40% |
| Northwest | United States | 1 |  | ● | 82% | 40% |
| West Coast | United States | 3 |  |  | 82% | 40% |
| Venezuela | Central America | 1 | ● |  | 71% | 39% |
| Alberta | Canada | 1 | ● |  | 79% | 38% |
| Panama | Central America | 1 |  | ● | 71% | 37% |
| Alaska | Canada | 1 | ● |  | 76% | 37% |
| Northwest Territories | Canada | 1 |  | ● | 74% | 37% |
| Colombia | Central America | 1 |  |  | 65% | 36% |
| Peru | South America | 1 |  |  | 66% | 36% |
| Argentina | South America | 1 |  | ● | 65% | 34% |
| Egypt ★ | North Africa | 2 |  |  | 88% | 34% |
| Nigeria ★ | West Africa | 2 | ● |  | 82% | 32% |
| Cuba | Central America | 1 |  | ● | 68% | 31% |
| Turkey ★ | Mediterranean | 3 |  |  | 98% | 31% |
| Congo | West Africa | 1 |  | ● | 77% | 30% |
| Volga | Russia | 2 | ● |  | 95% | 30% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 95% | 29% |
| Germany ★ | Western Europe | 5 |  |  | 91% | 29% |
| Libya | North Africa | 1 | ● |  | 77% | 29% |
| Poland ★ | Eastern Europe | 2 |  |  | 90% | 28% |
| Greece | Mediterranean | 2 |  |  | 87% | 28% |
| Ukraine | Eastern Europe | 2 |  | ● | 91% | 28% |
| Italy | Mediterranean | 2 |  | ● | 86% | 28% |
| Morocco | North Africa | 1 |  | ● | 64% | 28% |
| Central ★ | Russia | 3 |  |  | 90% | 27% |
| Algeria | North Africa | 1 | ● |  | 62% | 27% |
| Ivory Coast | West Africa | 1 |  |  | 65% | 27% |
| France | Western Europe | 3 |  |  | 78% | 27% |
| UK ★ | Northern Europe | 4 | ● |  | 96% | 27% |
| Romania | Eastern Europe | 1 | ● |  | 88% | 26% |
| Baltics | Eastern Europe | 1 |  |  | 83% | 25% |
| Spain | Western Europe | 2 |  | ● | 71% | 25% |
| Austria | Western Europe | 2 |  |  | 84% | 25% |
| Urals | Russia | 1 | ● |  | 88% | 25% |
| Japan ★ | East Asia | 4 |  |  | 92% | 25% |
| India ★ | South Asia | 7 |  |  | 96% | 23% |
| Tibet | China | 1 | ● |  | 92% | 23% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 88% | 23% |
| New South Wales ★ | Oceania | 3 |  |  | 75% | 22% |
| Israel | Arabia | 2 |  | ● | 77% | 22% |
| Zhongyuan ★ | China | 6 |  |  | 91% | 21% |
| Scandinavia | Northern Europe | 2 | ● |  | 70% | 19% |
| Siberia | Russia | 1 |  |  | 67% | 19% |
| Burma | South Asia | 2 |  |  | 82% | 19% |
| Saudi Arabia ★ | Arabia | 2 | ● |  | 69% | 19% |
| Far East | Russia | 1 | ● |  | 65% | 19% |
| Lingnan | China | 3 |  |  | 86% | 18% |
| Western Australia | Oceania | 1 | ● |  | 64% | 18% |
| Iraq | Middle East | 1 | ● |  | 66% | 17% |
| Iceland | Northern Europe | 1 |  | ● | 44% | 17% |
| Iran ★ | Middle East | 2 | ● |  | 63% | 17% |
| Vietnam | Southeast Asia | 2 |  | ● | 76% | 17% |
| Thailand | South Asia | 1 |  |  | 76% | 16% |
| New Zealand | Oceania | 1 |  | ● | 58% | 16% |
| U.A.E. | Arabia | 1 | ● |  | 58% | 16% |
| Syria | Middle East | 1 |  |  | 63% | 14% |
| Afghanistan | Middle East | 1 |  | ● | 59% | 14% |
| South Korea | East Asia | 3 |  |  | 54% | 13% |
| Manchuria | China | 2 |  |  | 61% | 13% |
| Uzbekistan | Central Asia | 1 |  |  | 49% | 13% |
| New Guinea | Southeast Asia | 1 |  | ● | 52% | 13% |
| Finland | Northern Europe | 1 |  | ● | 55% | 13% |
| Turkmenistan | Central Asia | 1 |  | ● | 53% | 12% |
| Yemen | Arabia | 1 |  |  | 44% | 12% |
| Pakistan | Middle East | 2 |  |  | 54% | 12% |
| Ethiopia | Southern Africa | 1 |  |  | 37% | 11% |
| Angola | Southern Africa | 1 | ● |  | 43% | 10% |
| South Africa ★ | Southern Africa | 2 |  |  | 44% | 10% |
| Philippines | Southeast Asia | 1 |  | ● | 44% | 10% |
| North Korea | China | 1 |  | ● | 50% | 9% |
| Taiwan | East Asia | 2 |  | ● | 44% | 9% |
| Mozambique | Southern Africa | 1 |  | ● | 33% | 8% |
| Madagascar | Southern Africa | 1 |  | ● | 30% | 6% |
