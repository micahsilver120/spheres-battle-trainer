# Links read from the board photo (rulebook p.3 line types). Verify against the real board.
REMOVE_LAND = [('lby', 'lev'), ('pak', 'sau'), ('fe', 'jap'), ('jap', 'twn'), ('sch', 'twn')]
STRAITS = [('cam', 'col'), ('ukr', 'tur'), ('bkn', 'tur'), ('egy', 'lev')]  # orange dashed
SEA_SEA = '''npac-epac epac-spac spac-fsatl gulf-carib gulf-watl gulf-matl carib-eqatl carib-matl carib-watl
watl-natl watl-biscay watl-matl natl-biscay natl-north biscay-north biscay-matl matl-eqatl matl-wmed wmed-emed emed-arab
eqatl-satl satl-fsatl satl-cape fsatl-cape cape-wind cape-saus wind-arab wind-eind arab-bengal arab-eind
bengal-eind bengal-scs eind-timor eind-saus scs-timor scs-phil timor-coral coral-saus coral-phil phil-npac'''
WRAPS = [('epac', 'phil', 'B'), ('spac', 'coral', 'C')]  # A: npac is one space on both edges
COAST = {
  'npac': 'alaska fe jap', 'epac': 'wus mex', 'spac': 'cam col per', 'gulf': 'mex cus seus car',
  'carib': 'car cam col', 'watl': 'seus neus', 'natl': 'ecan ice gbr', 'north': 'gbr sca ger ice',
  'biscay': 'gbr fra', 'matl': 'ibe mag', 'eqatl': 'ven mag', 'wmed': 'ibe fra ita alg',
  'emed': 'bkn tur lev egy lby', 'satl': 'bra nga cng', 'fsatl': 'arg', 'cape': 'rsa mad',
  'wind': 'eaf moz mad', 'arab': 'sau del eaf', 'bengal': 'del ben mya', 'eind': 'idn wau',
  'scs': 'ich phi idn twn', 'timor': 'idn png eau', 'coral': 'eau nzl png', 'saus': 'wau eau nzl',
  'phil': 'kor jap twn',
}
