# AI vs AI: original board, 4 factions, 1000 games

Ran in 7.3s. Average game 6.0 rounds; 0 ties (bonus rounds). A winner holds 3.3 spheres on average. A fair share of wins is 25%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Mexico City | 208 | 138 | 66% |
| Washington | 196 | 117 | 60% |
| Ottawa | 235 | 138 | 59% |
| Brasilia | 211 | 102 | 48% |
| Abuja | 198 | 85 | 43% |
| Canberra | 225 | 66 | 29% |
| Pretoria | 216 | 50 | 23% |
| Jakarta | 221 | 51 | 23% |
| Tokyo | 233 | 36 | 15% |
| Berlin | 220 | 30 | 14% |
| Beijing | 232 | 31 | 13% |
| London | 223 | 29 | 13% |
| Riyadh | 239 | 31 | 13% |
| New Delhi | 224 | 28 | 13% |
| Moscow | 218 | 20 | 9% |
| Ankara | 217 | 19 | 9% |
| Cairo | 236 | 18 | 8% |
| Astana | 248 | 11 | 4% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 1333 | 25% |
| steady | 60%+ | 1334 | 26% |
| bold | 45%+ | 1333 | 25% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Fortified | 27426 | 96% | 7.2 | 1.4 |
| Storming the beach | 514 | 85% | 4.6 | 1.1 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Bombard | 44 | 41% (25%) |
| Resupply | 362 | 39% (25%) |
| Revolution | 514 | 36% (25%) |
| Oil Boom | 555 | 35% (25%) |
| Energy Sector | 231 | 34% (25%) |
| Surface | 592 | 34% (25%) |
| Conversion | 224 | 33% (25%) |
| ICBM | 100 | 33% (25%) |
| Research | 813 | 33% (25%) |
| Charismatic Leader | 561 | 32% (25%) |
| Draft | 688 | 32% (25%) |
| Infrastructure | 426 | 32% (25%) |
| Maritime Power | 487 | 31% (25%) |
| Intercept | 220 | 30% (25%) |
| Carrier Support | 35 | 29% (25%) |
| Rocket Fire | 492 | 27% (25%) |
| Sniper | 555 | 26% (25%) |
| Combat Copter | 547 | 25% (25%) |
| Air Supremacy | 638 | 25% (25%) |
| Special Forces | 417 | 25% (25%) |
| Drone | 408 | 24% (25%) |
| Anti-Air | 422 | 23% (25%) |
| Heavy Armor | 510 | 23% (25%) |
| Elite Unit | 346 | 18% (25%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 72% | 56% |
| Venezuela | Central America | 1 | ● |  | 69% | 54% |
| Peru | South America | 1 |  |  | 64% | 49% |
| Mexico ★ | Central America | 3 | ● |  | 68% | 48% |
| Argentina | South America | 1 |  | ● | 63% | 48% |
| US Southeast ★ | United States | 2 |  |  | 68% | 47% |
| US South Central | United States | 2 | ● |  | 63% | 46% |
| US West Coast | United States | 3 |  |  | 61% | 46% |
| Eastern Canada ★ | Canada | 2 |  |  | 62% | 46% |
| US Northeast | United States | 3 |  |  | 62% | 46% |
| US North | United States | 1 |  | ● | 60% | 46% |
| Alaska | Canada | 1 | ● |  | 60% | 45% |
| Western Canada | Canada | 1 | ● |  | 59% | 45% |
| Central America | Central America | 1 |  | ● | 59% | 45% |
| Colombia | Central America | 1 |  |  | 56% | 44% |
| Congo | West Africa | 1 |  | ● | 73% | 44% |
| Nigeria ★ | West Africa | 2 | ● |  | 70% | 44% |
| Northern Canada | Canada | 1 |  | ● | 58% | 44% |
| Caribbean | Central America | 1 |  | ● | 56% | 42% |
| Egypt ★ | North Africa | 2 |  |  | 83% | 40% |
| West Africa | West Africa | 1 |  |  | 55% | 32% |
| Britain ★ | Northern Europe | 4 |  |  | 74% | 28% |
| Japan ★ | East Asia | 4 |  |  | 85% | 28% |
| Morocco | North Africa | 1 |  | ● | 54% | 28% |
| Libya | North Africa | 1 | ● |  | 66% | 27% |
| Arabia ★ | Middle East | 3 | ● |  | 87% | 27% |
| Levant | Middle East | 2 |  | ● | 82% | 26% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 92% | 26% |
| Iran | Middle East | 2 | ● |  | 85% | 26% |
| Iraq | Middle East | 1 | ● |  | 81% | 23% |
| Urals | Russia | 3 | ● |  | 94% | 23% |
| Algeria | North Africa | 1 | ● |  | 47% | 23% |
| Eastern Australia ★ | Oceania | 3 |  |  | 63% | 23% |
| South Africa ★ | Southern Africa | 2 |  |  | 50% | 23% |
| India ★ | South Asia | 6 |  |  | 91% | 22% |
| Turkey ★ | Eastern Europe | 3 |  |  | 97% | 22% |
| Angola | Southern Africa | 1 | ● |  | 49% | 22% |
| Mozambique | Southern Africa | 1 |  | ● | 47% | 21% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 85% | 21% |
| East Africa | Southern Africa | 1 |  |  | 47% | 21% |
| Western Russia ★ | Russia | 4 |  |  | 90% | 21% |
| Afghanistan | Middle East | 1 |  | ● | 76% | 21% |
| Syria | Middle East | 1 |  |  | 74% | 20% |
| Uzbekistan | Central Asia | 1 |  | ● | 76% | 20% |
| Western China | China | 1 | ● |  | 75% | 19% |
| North China ★ | China | 5 |  |  | 74% | 19% |
| Siberia | Russia | 1 |  | ● | 78% | 17% |
| South China | China | 3 |  |  | 67% | 17% |
| Turkmenistan | Central Asia | 1 |  |  | 61% | 16% |
| Pakistan | South Asia | 2 |  |  | 67% | 16% |
| Western Australia | Oceania | 1 | ● |  | 45% | 16% |
| Balkans | Eastern Europe | 1 |  | ● | 71% | 15% |
| Bengal | South Asia | 2 |  |  | 61% | 15% |
| Germany ★ | Western Europe | 4 |  |  | 65% | 15% |
| Indochina | Southeast Asia | 2 |  | ● | 57% | 15% |
| Southern Russia | Russia | 1 |  |  | 66% | 15% |
| Russian Far East | Russia | 1 | ● |  | 66% | 14% |
| Ukraine | Eastern Europe | 2 |  |  | 63% | 14% |
| New Zealand | Oceania | 1 |  | ● | 42% | 14% |
| Poland | Eastern Europe | 2 |  |  | 55% | 13% |
| Korea | East Asia | 3 |  |  | 61% | 13% |
| Central Europe | Western Europe | 2 |  | ● | 63% | 13% |
| New Guinea | Southeast Asia | 1 |  | ● | 40% | 12% |
| Northeast China | China | 1 |  | ● | 55% | 12% |
| Taiwan | East Asia | 2 |  | ● | 46% | 12% |
| France | Western Europe | 3 |  |  | 51% | 12% |
| Italy | Western Europe | 2 |  |  | 57% | 12% |
| Iberia | Western Europe | 2 |  | ● | 54% | 12% |
| Philippines | Southeast Asia | 1 |  | ● | 33% | 10% |
| Madagascar | Southern Africa | 1 |  | ● | 31% | 10% |
| Manchuria | China | 1 |  |  | 46% | 10% |
| Myanmar | South Asia | 1 |  |  | 36% | 10% |
| Scandinavia | Northern Europe | 2 | ● |  | 47% | 9% |
| Iceland | Northern Europe | 1 |  | ● | 36% | 9% |
| Finland | Northern Europe | 1 |  |  | 42% | 8% |
