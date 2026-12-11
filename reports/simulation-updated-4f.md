# AI vs AI: updated board, 4 factions, 1000 games

Ran in 14.7s. Average game 6.0 rounds; 37 ties (bonus rounds). A winner holds 3.5 spheres on average. A fair share of wins is 25%.

Every AI uses the same rules of thumb; they differ only in how eager they are to attack. These are first numbers from simple AIs, so read them as pointers for playtesting, not verdicts.

## Start locations

| Start | Games | Wins | Win rate |
|---|---:|---:|---:|
| Brasilia | 199 | 101 | 51% |
| Abuja | 218 | 95 | 44% |
| Canberra | 184 | 67 | 36% |
| Cairo | 200 | 71 | 36% |
| Mexico City | 173 | 58 | 34% |
| Jakarta | 208 | 68 | 33% |
| Berlin | 184 | 52 | 28% |
| Washington | 198 | 53 | 27% |
| London | 203 | 51 | 25% |
| Moscow | 190 | 41 | 22% |
| Astana | 191 | 38 | 20% |
| Ottawa | 223 | 44 | 20% |
| Beijing | 219 | 42 | 19% |
| Ankara | 197 | 35 | 18% |
| Warsaw | 202 | 35 | 17% |
| Riyadh | 202 | 32 | 16% |
| Tehran | 212 | 29 | 14% |
| Tokyo | 211 | 25 | 12% |
| New Delhi | 194 | 20 | 10% |
| Pretoria | 192 | 6 | 3% |

## Attacking style

| Style | Attacks at odds of | Games | Win rate |
|---|---:|---:|---:|
| cautious | 75%+ | 1333 | 23% |
| steady | 60%+ | 1334 | 25% |
| bold | 45%+ | 1333 | 24% |

## Attacks by situation

| Situation | Attacks | Taken | Avg attackers | Avg defenders |
|---|---:|---:|---:|---:|
| Storming the beach | 695 | 90% | 6.0 | 1.1 |
| Fortified | 27787 | 97% | 9.1 | 1.6 |

## Special cards

Share of plays made by the eventual winner (fair share in brackets). High means the card goes with winning; it may also just be played more by players already ahead.

| Card | Plays | By the winner |
|---|---:|---:|
| Carrier Support | 61 | 43% (25%) |
| Resupply | 300 | 39% (25%) |
| Conversion | 196 | 37% (25%) |
| Draft | 555 | 36% (25%) |
| Bombard | 52 | 35% (25%) |
| Oil Boom | 467 | 34% (25%) |
| Rocket Fire | 404 | 34% (25%) |
| Energy Sector | 181 | 33% (25%) |
| ICBM | 156 | 33% (25%) |
| Research | 673 | 32% (25%) |
| Charismatic Leader | 470 | 32% (25%) |
| Infrastructure | 339 | 31% (25%) |
| Drone | 333 | 31% (25%) |
| Combat Copter | 450 | 31% (25%) |
| Revolution | 437 | 30% (25%) |
| Maritime Power | 388 | 30% (25%) |
| Surface | 507 | 30% (25%) |
| Anti-Air | 366 | 30% (25%) |
| Sniper | 455 | 28% (25%) |
| Elite Unit | 301 | 27% (25%) |
| Air Supremacy | 503 | 27% (25%) |
| Special Forces | 336 | 25% (25%) |
| Heavy Armor | 438 | 24% (25%) |
| Intercept | 142 | 21% (25%) |

Never played by the AI: Arms Race, Cease Fire, Conspiracy, Convoy, Diplomacy, Nuclear Missile, Paradrop, Police State, Spark Unrest, Sub Strike. (The AI doesn't use every card yet.)

## Space value

How often the winner holds each territory at the end. Spaces near the top matter most to winning; near the bottom, least. Candidates for small production, oil or point-of-interest tweaks.

| Territory | Sphere | Prod. | Oil | POI | Held at end | Held by winner |
|---|---|---:|:-:|:-:|---:|---:|
| Brazil ★ | South America | 4 | ● |  | 71% | 41% |
| Turkey ★ | Mediterranean | 3 |  |  | 93% | 40% |
| Volga | Russia | 2 | ● |  | 90% | 38% |
| Kazakhstan ★ | Central Asia | 1 | ● |  | 91% | 38% |
| Egypt ★ | North Africa | 2 |  |  | 75% | 37% |
| Germany ★ | Western Europe | 5 |  |  | 82% | 37% |
| Nigeria ★ | West Africa | 2 | ● |  | 71% | 37% |
| Venezuela | Central America | 1 | ● |  | 59% | 36% |
| Central ★ | Russia | 3 |  |  | 84% | 35% |
| Poland ★ | Eastern Europe | 2 |  |  | 80% | 34% |
| Mexico ★ | Central America | 3 | ● |  | 72% | 34% |
| Greece | Mediterranean | 2 |  |  | 75% | 34% |
| Urals | Russia | 1 | ● |  | 81% | 34% |
| East Coast ★ | United States | 2 |  |  | 70% | 33% |
| India ★ | South Asia | 7 |  |  | 91% | 33% |
| Romania | Eastern Europe | 1 | ● |  | 76% | 33% |
| South West | United States | 2 | ● |  | 69% | 33% |
| Italy | Mediterranean | 2 |  | ● | 74% | 33% |
| Congo | West Africa | 1 |  | ● | 65% | 33% |
| Ukraine | Eastern Europe | 2 |  | ● | 80% | 32% |
| Quebec ★ | Canada | 2 |  |  | 74% | 32% |
| Great Lakes | United States | 3 |  |  | 68% | 32% |
| Libya | North Africa | 1 | ● |  | 64% | 32% |
| West Coast | United States | 3 |  |  | 66% | 31% |
| Northwest | United States | 1 |  | ● | 65% | 31% |
| Tibet | China | 1 | ● |  | 84% | 31% |
| France | Western Europe | 3 |  |  | 68% | 30% |
| Austria | Western Europe | 2 |  |  | 69% | 30% |
| Zhongyuan ★ | China | 6 |  |  | 83% | 30% |
| UK ★ | Northern Europe | 4 | ● |  | 93% | 30% |
| Spain | Western Europe | 2 |  | ● | 65% | 29% |
| Colombia | Central America | 1 |  |  | 49% | 29% |
| Peru | South America | 1 |  |  | 50% | 29% |
| Alberta | Canada | 1 | ● |  | 61% | 29% |
| Argentina | South America | 1 |  | ● | 49% | 28% |
| Baltics | Eastern Europe | 1 |  |  | 74% | 28% |
| Panama | Central America | 1 |  | ● | 51% | 28% |
| Ivory Coast | West Africa | 1 |  |  | 54% | 28% |
| Indonesia ★ | Southeast Asia | 2 | ● |  | 79% | 28% |
| Alaska | Canada | 1 | ● |  | 59% | 27% |
| Japan ★ | East Asia | 4 |  |  | 82% | 27% |
| Burma | South Asia | 2 |  |  | 74% | 27% |
| Northwest Territories | Canada | 1 |  | ● | 56% | 26% |
| Algeria | North Africa | 1 | ● |  | 49% | 26% |
| Siberia | Russia | 1 |  |  | 59% | 26% |
| Morocco | North Africa | 1 |  | ● | 50% | 26% |
| Lingnan | China | 3 |  |  | 75% | 26% |
| Far East | Russia | 1 | ● |  | 55% | 26% |
| Thailand | South Asia | 1 |  |  | 69% | 24% |
| Cuba | Central America | 1 |  | ● | 45% | 24% |
| New South Wales ★ | Oceania | 3 |  |  | 57% | 24% |
| Scandinavia | Northern Europe | 2 | ● |  | 62% | 22% |
| Vietnam | Southeast Asia | 2 |  | ● | 64% | 22% |
| Israel | Arabia | 2 |  | ● | 53% | 19% |
| Iran ★ | Middle East | 2 | ● |  | 48% | 19% |
| Saudi Arabia ★ | Arabia | 2 | ● |  | 49% | 19% |
| Western Australia | Oceania | 1 | ● |  | 45% | 18% |
| Iraq | Middle East | 1 | ● |  | 47% | 18% |
| Manchuria | China | 2 |  |  | 50% | 18% |
| New Zealand | Oceania | 1 |  | ● | 40% | 16% |
| Pakistan | Middle East | 2 |  |  | 41% | 16% |
| Syria | Middle East | 1 |  |  | 45% | 16% |
| Turkmenistan | Central Asia | 1 |  | ● | 44% | 15% |
| Afghanistan | Middle East | 1 |  | ● | 45% | 15% |
| Uzbekistan | Central Asia | 1 |  |  | 38% | 15% |
| Iceland | Northern Europe | 1 |  | ● | 31% | 14% |
| Finland | Northern Europe | 1 |  | ● | 42% | 14% |
| U.A.E. | Arabia | 1 | ● |  | 40% | 13% |
| North Korea | China | 1 |  | ● | 43% | 12% |
| Yemen | Arabia | 1 |  |  | 33% | 12% |
| New Guinea | Southeast Asia | 1 |  | ● | 35% | 11% |
| South Korea | East Asia | 3 |  |  | 38% | 10% |
| Philippines | Southeast Asia | 1 |  | ● | 30% | 9% |
| Ethiopia | Southern Africa | 1 |  |  | 22% | 9% |
| Angola | Southern Africa | 1 | ● |  | 31% | 8% |
| South Africa ★ | Southern Africa | 2 |  |  | 29% | 8% |
| Mozambique | Southern Africa | 1 |  | ● | 21% | 7% |
| Taiwan | East Asia | 2 |  | ● | 29% | 5% |
| Madagascar | Southern Africa | 1 |  | ● | 19% | 5% |
