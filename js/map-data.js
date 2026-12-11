// Board layout, read by eye from a photo of the board. DRAFT: names, values and
// markers are best guesses until the full rules are scanned. Fix them here.
//
// x / y are positions in the board photo (1200×630 image); the map view draws
// them in that coordinate space. `value` is the number printed on the territory.
// `icon`: 'oil' = oil derrick marker, 'mark' = the circled ⊛ marker (meaning TBD).
// `capital`: name of the capital city printed on the board, if any.
// No adjacency yet: the map allows any attack until the rules say otherwise.

export const SPHERES = [
  { id: 'can', name: 'Canada', color: '#86a9cc' },
  { id: 'usa', name: 'United States', color: '#3f7fd6' },
  { id: 'lat', name: 'Latin America', color: '#5fae4c' },
  { id: 'nor', name: 'UK & Scandinavia', color: '#c23b3b' },
  { id: 'weu', name: 'Western Europe', color: '#5a44a6' },
  { id: 'eeu', name: 'Eastern Europe & Turkey', color: '#3fa0d8' },
  { id: 'rus', name: 'Russia', color: '#6a3a80' },
  { id: 'cas', name: 'Central Asia', color: '#2c5a8c' },
  { id: 'chn', name: 'China', color: '#c8312c' },
  { id: 'jpn', name: 'Japan & Korea', color: '#f0c330' },
  { id: 'mea', name: 'Middle East', color: '#e3a66a' },
  { id: 'ind', name: 'South Asia', color: '#8a6a50' },
  { id: 'sea', name: 'Southeast Asia', color: '#7cbf52' },
  { id: 'naf', name: 'North Africa', color: '#f0ab2c' },
  { id: 'waf', name: 'West & Central Africa', color: '#c7a36b' },
  { id: 'saf', name: 'East & Southern Africa', color: '#e8892c' },
  { id: 'aus', name: 'Oceania', color: '#f2b640' },
];

const t = (id, name, sphere, x, y, value, icon = null, capital = null) => ({ id, name, sphere, x, y, value, icon, capital });

export const TERRITORIES = [
  t('alaska', 'Alaska', 'can', 240, 68, 1, 'oil'),
  t('ncan', 'Northern Canada', 'can', 305, 68, 1, 'mark'),
  t('wcan', 'Western Canada', 'can', 272, 108, 1, 'oil'),
  t('ecan', 'Eastern Canada', 'can', 385, 100, 2, null, 'Ottawa'),

  t('nwus', 'US Northwest', 'usa', 248, 150, 1, 'mark'),
  t('neus', 'US Northeast', 'usa', 335, 160, 3),
  t('wus', 'US West Coast', 'usa', 222, 205, 3),
  t('cus', 'US Central', 'usa', 275, 200, 2, 'oil'),
  t('seus', 'US Southeast', 'usa', 314, 200, 2, null, 'Washington'),

  t('mex', 'Mexico', 'lat', 232, 242, 3, 'oil', 'Mexico City'),
  t('car', 'Caribbean', 'lat', 330, 268, 1, 'mark'),
  t('cam', 'Central America', 'lat', 268, 302, 1, 'mark'),
  t('col', 'Colombia', 'lat', 315, 332, 1),
  t('ven', 'Venezuela', 'lat', 362, 342, 1, 'oil'),
  t('per', 'Peru', 'lat', 318, 415, 1, 'mark'),
  t('bra', 'Brazil', 'lat', 380, 410, 4, 'oil', 'Brasilia'),
  t('arg', 'Argentina', 'lat', 345, 490, 1, 'mark'),

  t('gbr', 'Britain', 'nor', 475, 78, 4, null, 'London'),
  t('sca', 'Scandinavia', 'nor', 545, 48, 2, 'oil'),
  t('fin', 'Finland', 'nor', 598, 48, 1),

  t('ger', 'Germany', 'weu', 520, 125, 4, null, 'Berlin'),
  t('fra', 'France', 'weu', 465, 160, 3),
  t('ceu', 'Central Europe', 'weu', 556, 148, 2, 'mark'),
  t('ita', 'Italy', 'weu', 530, 180, 2),
  t('ibe', 'Iberia', 'weu', 455, 212, 2, 'mark'),

  t('bal', 'Baltics', 'eeu', 580, 112, 2),
  t('ukr', 'Ukraine', 'eeu', 627, 130, 2),
  t('bkn', 'Balkans', 'eeu', 582, 178, 1, 'mark'),
  t('tur', 'Turkey', 'eeu', 625, 212, 3, null, 'Ankara'),

  t('wrus', 'Western Russia', 'rus', 655, 58, 4, null, 'Moscow'),
  t('vol', 'Volga', 'rus', 622, 92, 1),
  t('ura', 'Urals', 'rus', 705, 88, 3, 'oil'),
  t('sib', 'Siberia', 'rus', 815, 62, 1, 'mark'),
  t('fe', 'Russian Far East', 'rus', 900, 65, 1, 'oil'),

  t('kaz', 'Kazakhstan', 'cas', 755, 122, 1, 'oil', 'Astana'),
  t('uzb', 'Uzbekistan', 'cas', 730, 168, 1, 'mark'),
  t('kyr', 'Kyrgyzstan', 'cas', 778, 150, 1),

  t('xin', 'Western China', 'chn', 822, 180, 1, 'oil'),
  t('bej', 'North China', 'chn', 885, 182, 5, null, 'Beijing'),
  t('man', 'Manchuria', 'chn', 915, 122, 1),
  t('nec', 'Northeast China', 'chn', 942, 148, 1, 'mark'),
  t('sch', 'South China', 'chn', 915, 228, 3),

  t('hok', 'Northern Japan', 'jpn', 992, 135, 1),
  t('jap', 'Japan', 'jpn', 997, 192, 4, null, 'Tokyo'),
  t('kor', 'Korea', 'jpn', 958, 184, 2, 'mark'),
  t('twn', 'Taiwan', 'jpn', 958, 244, 2, 'mark'),

  t('lev', 'Levant', 'mea', 632, 238, 2, 'mark'),
  t('irq', 'Iraq', 'mea', 680, 244, 1, 'oil'),
  t('irn', 'Iran', 'mea', 722, 218, 2, 'oil'),
  t('afg', 'Afghanistan', 'mea', 765, 205, 1, 'mark'),
  t('sau', 'Arabia', 'mea', 700, 284, 3, 'oil', 'Riyadh'),

  t('pak', 'Pakistan', 'ind', 790, 232, 2),
  t('del', 'India', 'ind', 815, 264, 6, null, 'New Delhi'),
  t('ben', 'Bengal', 'ind', 865, 242, 2, 'mark'),
  t('mya', 'Myanmar', 'ind', 885, 270, 1),

  t('ich', 'Indochina', 'sea', 912, 298, 1, 'mark'),
  t('phi', 'Philippines', 'sea', 985, 330, 1, 'mark'),
  t('sum', 'Sumatra', 'sea', 870, 348, 1),
  t('idn', 'Indonesia', 'sea', 920, 384, 2, null, 'Jakarta'),
  t('png', 'New Guinea', 'sea', 992, 405, 1, 'mark'),

  t('mag', 'Maghreb', 'naf', 480, 282, 1, 'oil'),
  t('lby', 'Libya', 'naf', 548, 280, 1, 'oil'),
  t('egy', 'Egypt', 'naf', 600, 302, 2, null, 'Cairo'),
  t('wafr', 'West Africa', 'naf', 450, 320, 1, 'mark'),

  t('sah', 'Sahel', 'waf', 482, 352, 1),
  t('nga', 'Nigeria', 'waf', 532, 352, 2, 'oil', 'Abuja'),
  t('cng', 'Congo', 'waf', 562, 404, 1, 'mark'),

  t('eaf', 'East Africa', 'saf', 648, 372, 1),
  t('tza', 'Tanzania', 'saf', 635, 438, 1, 'mark'),
  t('ang', 'Angola', 'saf', 570, 460, 1, 'oil'),
  t('rsa', 'South Africa', 'saf', 572, 514, 2, null, 'Pretoria'),
  t('mad', 'Madagascar', 'saf', 668, 497, 1, 'mark'),

  t('wau', 'Western Australia', 'aus', 905, 494, 1, 'oil'),
  t('eau', 'Eastern Australia', 'aus', 962, 494, 3, null, 'Canberra'),
  t('nzl', 'New Zealand', 'aus', 1040, 522, 1, 'mark'),
];

// Piece colors for factions (owner ring on the map).
export const FACTIONS = [
  { name: 'Red', color: '#e04a3a' },
  { name: 'Blue', color: '#3b8bf0' },
  { name: 'Yellow', color: '#f2cd3a' },
  { name: 'Green', color: '#3fbf5a' },
  { name: 'Purple', color: '#a45ce0' },
  { name: 'White', color: '#f2f2f2' },
  { name: 'Black', color: '#1a1a1a' },
  { name: 'Brown', color: '#9a6a42' },
];

export const BOARD_VIEWBOX = { x: 190, y: 20, w: 880, h: 530 };
