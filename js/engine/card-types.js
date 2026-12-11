// The 34 kinds of special card (72 cards). Effects are summarized in our own words; see
// cards.js for how each one works. `when` says when it can be played:
//   own       on your turn (does not use your action unless `action` is set)
//   place     during mobilization, when it is your faction's turn to place units
//   mobilize  any time during mobilization
//   mobStart  at the start of mobilization, before anyone places
//   declare   when you declare an attack (attacker)
//   defend    when an attack is declared on your space (defender)
//   combat    during a combat round you are in
//   opponent  on an opponent's turn
//   response  in response to another card being played
export const CARD_TYPES = {
  airSupremacy: { name: 'Air Supremacy', count: 3, when: 'own', text: 'Take one extra action this turn.' },
  antiAir: { name: 'Anti-Air', count: 2, when: 'defend', text: 'When an attack is declared on your territory, remove up to 2 of the attacking units. The attacker may go on or call the attack off.' },
  armsRace: { name: 'Arms Race', count: 2, when: 'mobStart', text: 'Choose a faction. It places its units first or last this mobilization (your choice).' },
  bombard: { name: 'Bombard', count: 2, when: 'declare', text: 'Attacking from a sea zone onto a territory: in the first round the defender rolls no dice of any kind and can play no cards except Intercept.' },
  carrierSupport: { name: 'Carrier Support', count: 2, when: 'declare', text: 'Attacking from a sea zone onto a territory: the defender rolls no special dice for the rest of the battle.' },
  ceaseFire: { name: 'Cease Fire', count: 2, when: 'mobilize', text: 'Choose a territory. Nobody may attack or move into it until next round. The effect ends if its own units attack.' },
  charismaticLeader: { name: 'Charismatic Leader', count: 2, when: 'own', text: 'Place 1 unit per capital you hold on one of your territories.' },
  combatCopter: { name: 'Combat Copter', count: 3, when: 'combat', text: "Ignore 2 of your opponent's dice this round; special dice may be chosen." },
  conspiracy: { name: 'Conspiracy', count: 2, when: 'mobilize', text: "Take up to 3 of one faction's turn cards out of the turn deck, shuffle the deck, then put those cards on the top or bottom." },
  conversion: { name: 'Conversion', count: 1, when: 'own', text: 'Place 1 unit in an empty territory worth 2 or less next to one of yours, then 1 unit in an empty territory worth 1 or less next to one of yours.' },
  convoy: { name: 'Convoy', count: 2, when: 'own', text: 'Take up to 3 extra actions this turn, each a redeploy (a move into a space you already hold).' },
  diplomacy: { name: 'Diplomacy', count: 2, when: 'mobilize', text: 'Draw one special card per player plus one. Keep 2 and give each other player 1.' },
  draft: { name: 'Draft', count: 3, when: 'place', text: 'Place 2 more units this mobilization.' },
  drone: { name: 'Drone', count: 2, when: 'declare', text: 'Remove up to 5 of your attacking units to remove the same number of defenders. Anti-Air can reduce this.' },
  eliteUnit: { name: 'Elite Unit', count: 2, when: 'combat', text: 'Defending with a single unit: add a kill and cancel the kills the attacker has just scored.' },
  energySector: { name: 'Energy Sector', count: 1, when: 'mobilize', text: 'Add 2 turn cards for your faction to this round\'s turn deck.' },
  heavyArmor: { name: 'Heavy Armor', count: 3, when: 'combat', text: 'Defending: cancel the kills the attacker has just scored this round.' },
  icbm: { name: 'ICBM', count: 2, when: 'own', action: true, text: 'Uses your action; not in round 1. Choose a territory with a capital, roll 6 special dice and remove 1 unit there per kill.' },
  infrastructure: { name: 'Infrastructure', count: 2, when: 'place', text: 'Place 1 more unit now. Until the round ends, each time you pass you may place 1 unit on one of your territories.' },
  intercept: { name: 'Intercept', count: 2, when: 'response', text: 'Cancel a special card another faction just played. A cancelled Nuclear Missile still costs its 3 cards and ends that turn.' },
  maritimePower: { name: 'Maritime Power', count: 2, when: 'place', text: 'Place 2 units in empty sea zones next to your territories (both in one zone or 1 in each of two).' },
  nuclearMissile: { name: 'Nuclear Missile', count: 2, when: 'own', action: true, text: 'Uses your action and 3 other cards from your hand. Remove all units from a space next to one of your territories; nobody may enter it this round.' },
  oilBoom: { name: 'Oil Boom', count: 2, when: 'own', text: 'Place 1 unit on each of your territories with an oil field.' },
  paradrop: { name: 'Paradrop', count: 2, when: 'own', text: 'A territory 2 spaces from one of yours counts as next to it this turn. An attack there lasts one round, and only that round\'s survivors may move in.' },
  policeState: { name: 'Police State', count: 2, when: 'place', text: 'Take 3 of your turn cards out of the turn deck and reshuffle it. Place 5 more units.' },
  research: { name: 'Research', count: 3, when: 'own', text: 'Show the top 3 special cards to everyone. Keep 1 and put the other 2 at the bottom of the deck.' },
  resupply: { name: 'Resupply', count: 2, when: 'own', text: 'Place 2 units in a sea zone you hold.' },
  revolution: { name: 'Revolution', count: 2, when: 'mobilize|own', text: 'During mobilization or on your turn (not in a battle): take any card from the discard pile into your hand.' },
  rocketFire: { name: 'Rocket Fire', count: 2, when: 'own', text: 'Replace a lone unit in a territory next to one of yours with one of your own.' },
  sniper: { name: 'Sniper', count: 3, when: 'combat', text: 'Add a kill against your opponent this round.' },
  sparkUnrest: { name: 'Spark Unrest', count: 2, when: 'opponent', text: "On an opponent's turn, before their action is carried out (an attack may be declared but not rolled): their turn ends." },
  specialForces: { name: 'Special Forces', count: 2, when: 'combat', text: 'From this round on, roll 1 extra special die each round, and your special dice may count as a block or a kill, as you choose.' },
  subStrike: { name: 'Sub Strike', count: 2, when: 'opponent', text: 'When an opponent moves into a sea zone, or attacks a sea zone you hold: remove up to 2 of those units. An attacker may go on or stop.' },
  surface: { name: 'Surface', count: 2, when: 'own', text: 'Place 1 unit in any empty sea zone.' },
};

export const CARD_KINDS = Object.keys(CARD_TYPES);
export const DECK_SIZE = CARD_KINDS.reduce((n, k) => n + CARD_TYPES[k].count, 0);
