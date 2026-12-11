# AI vs AI: updated board, 4 factions, 1000 games

Ran in 6.2s. Average game 6.0 rounds; 0 ties (bonus rounds). A winner holds 3.3 spheres on average. A fair share of wins is 25%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Brasilia | 199 | 105 | 53% |
| Abuja | 218 | 93 | 43% |
| Canberra | 184 | 75 | 41% |
| Mexico City | 173 | 68 | 39% |
| Jakarta | 208 | 74 | 36% |
| Washington | 198 | 70 | 35% |
| Berlin | 184 | 47 | 26% |
| Cairo | 200 | 51 | 26% |
| Moscow | 190 | 41 | 22% |
| London | 203 | 43 | 21% |
| Astana | 191 | 39 | 20% |
| Beijing | 219 | 43 | 20% |
| Riyadh | 202 | 38 | 19% |
| Warsaw | 202 | 36 | 18% |
| Ankara | 197 | 34 | 17% |
| Ottawa | 223 | 37 | 17% |
| Tokyo | 211 | 34 | 16% |
| Tehran | 212 | 33 | 16% |
| New Delhi | 194 | 27 | 14% |
| Pretoria | 192 | 12 | 6% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 1333 | 24% |
| steady | 60%+ | 1334 | 26% |
| bold | 45%+ | 1333 | 25% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Storming the beach | 556 | 89% | 5.5 | 1.1 |
| Fortified | 26004 | 96% | 7.3 | 1.4 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Resupply | 273 | 47% (25%) |
| Carrier Support | 43 | 42% (25%) |
| Conversion | 200 | 40% (25%) |
| Maritime Power | 393 | 39% (25%) |
| Charismatic Leader | 459 | 37% (25%) |
| Draft | 552 | 37% (25%) |
| Research | 678 | 36% (25%) |
| Surface | 482 | 36% (25%) |
| Oil Boom | 459 | 36% (25%) |
| Energy Sector | 184 | 34% (25%) |
| Infrastructure | 352 | 34% (25%) |
| Revolution | 429 | 33% (25%) |
| ICBM | 129 | 33% (25%) |
| Rocket Fire | 394 | 31% (25%) |
| Drone | 316 | 30% (25%) |
| Intercept | 146 | 29% (25%) |
| Sniper | 446 | 29% (25%) |
| Anti-Air | 350 | 29% (25%) |
| Air Supremacy | 479 | 28% (25%) |
| Special Forces | 328 | 27% (25%) |
| Combat Copter | 435 | 26% (25%) |
| Bombard | 35 | 26% (25%) |
| Elite Unit | 283 | 25% (25%) |
| Heavy Armor | 450 | 23% (25%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 66% | 39% |
| Egypt ★ | North Africa | 2 |  |  | 74% | 37% |
| East Coast ★ | United States | 2 |  |  | 71% | 37% |
| Mexico ★ | Central America | 3 | ● |  | 72% | 36% |
| Nigeria ★ | West Africa | 2 | ● |  | 69% | 36% |
| Turkey ★ | Mediterranean | 3 |  |  | 94% | 36% |
| Venezuela | Central America | 1 | ● |  | 57% | 36% |
| Quebec ★ | Canada | 2 |  |  | 74% | 35% |
| South West | United States | 2 | ● |  | 67% | 35% |
| Great Lakes | United States | 3 |  |  | 67% | 35% |
| Northwest | United States | 1 |  | ● | 66% | 34% |
| West Coast | United States | 3 |  |  | 66% | 34% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 91% | 34% |
| Germany ★ | Western Europe | 5 |  |  | 82% | 34% |
| Volga | Russia | 2 | ● |  | 90% | 34% |
| Greece | Mediterranean | 2 |  |  | 80% | 33% |
| Congo | West Africa | 1 |  | ● | 63% | 33% |
| Peru | South America | 1 |  |  | 53% | 32% |
| Poland ★ | Eastern Europe | 2 |  |  | 81% | 32% |
| Italy | Mediterranean | 2 |  | ● | 78% | 32% |
| Japan ★ | East Asia | 4 |  |  | 83% | 32% |
| Alberta | Canada | 1 | ● |  | 61% | 32% |
| Alaska | Canada | 1 | ● |  | 60% | 31% |
| Argentina | South America | 1 |  | ● | 52% | 31% |
| India ★ | South Asia | 7 |  |  | 90% | 31% |
| Ukraine | Eastern Europe | 2 |  | ● | 81% | 31% |
| Central ★ | Russia | 3 |  |  | 83% | 31% |
| Panama | Central America | 1 |  | ● | 52% | 31% |
| Libya | North Africa | 1 | ● |  | 64% | 31% |
| Northwest Territories | Canada | 1 |  | ● | 58% | 30% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 79% | 30% |
| Colombia | Central America | 1 |  |  | 49% | 30% |
| Romania | Eastern Europe | 1 | ● |  | 77% | 30% |
| Urals | Russia | 1 | ● |  | 80% | 29% |
| Austria | Western Europe | 2 |  |  | 73% | 29% |
| Baltics | Eastern Europe | 1 |  |  | 75% | 28% |
| Tibet | China | 1 | ● |  | 83% | 28% |
| Cuba | Central America | 1 |  | ● | 47% | 27% |
| UK ★ | Northern Europe | 4 | ● |  | 91% | 27% |
| Ivory Coast | West Africa | 1 |  |  | 51% | 27% |
| Zhongyuan ★ | China | 6 |  |  | 79% | 26% |
| Morocco | North Africa | 1 |  | ● | 49% | 26% |
| New South Wales ★ | Oceania | 3 |  |  | 56% | 26% |
| Spain | Western Europe | 2 |  | ● | 59% | 26% |
| France | Western Europe | 3 |  |  | 64% | 25% |
| Algeria | North Africa | 1 | ● |  | 49% | 25% |
| Lingnan | China | 3 |  |  | 74% | 24% |
| Burma | South Asia | 2 |  |  | 70% | 23% |
| Israel | Arabia | 2 |  | ● | 54% | 22% |
| Vietnam | Southeast Asia | 2 |  | ● | 62% | 22% |
| Siberia | Russia | 1 |  |  | 58% | 21% |
| Far East | Russia | 1 | ● |  | 51% | 21% |
| Thailand | South Asia | 1 |  |  | 63% | 20% |
| Western Australia | Oceania | 1 | ● |  | 44% | 20% |
| Scandinavia | Northern Europe | 2 | ● |  | 60% | 19% |
| Saudi Arabia ★ | Arabia | 2 | ● |  | 47% | 19% |
| Iraq | Middle East | 1 | ● |  | 47% | 18% |
| New Zealand | Oceania | 1 |  | ● | 40% | 18% |
| Iran ★ | Middle East | 2 | ● |  | 46% | 17% |
| Iceland | Northern Europe | 1 |  | ● | 33% | 15% |
| Manchuria | China | 2 |  |  | 50% | 15% |
| New Guinea | Southeast Asia | 1 |  | ● | 35% | 15% |
| Uzbekistan | Central Asia | 1 |  |  | 42% | 14% |
| Syria | Middle East | 1 |  |  | 45% | 14% |
| U.A.E. | Arabia | 1 | ● |  | 39% | 14% |
| Pakistan | Middle East | 2 |  |  | 38% | 14% |
| Afghanistan | Middle East | 1 |  | ● | 44% | 14% |
| Finland | Northern Europe | 1 |  | ● | 43% | 13% |
| Turkmenistan | Central Asia | 1 |  | ● | 43% | 12% |
| South Korea | East Asia | 3 |  |  | 38% | 12% |
| Philippines | Southeast Asia | 1 |  | ● | 30% | 12% |
| North Korea | China | 1 |  | ● | 40% | 11% |
| Yemen | Arabia | 1 |  |  | 28% | 11% |
| Angola | Southern Africa | 1 | ● |  | 29% | 8% |
| Taiwan | East Asia | 2 |  | ● | 31% | 8% |
| South Africa ★ | Southern Africa | 2 |  |  | 29% | 8% |
| Ethiopia | Southern Africa | 1 |  |  | 19% | 7% |
| Mozambique | Southern Africa | 1 |  | ● | 18% | 5% |
| Madagascar | Southern Africa | 1 |  | ● | 16% | 4% |
