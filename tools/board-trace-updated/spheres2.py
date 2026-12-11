# Sphere membership, from the measured fill colours. (id, name, capital, display colour, members)
SPHERES = [
  ('can', 'Canada', 'Ottawa', '#8fb3d3', 'alaska nwt alberta quebec'),
  ('usa', 'United States', 'Washington', '#3d8fd1', 'northwest westcoast greatlakes southwest eastcoast'),
  ('gco', 'Central America', 'Mexico City', '#8a9c3c', 'mexico cuba panama colombia venezuela'),
  ('sam', 'South America', 'Brasilia', '#44a33f', 'peru brazil argentina'),
  ('nor', 'Northern Europe', 'London', '#d9474f', 'iceland uk scandinavia finland'),
  ('weu', 'Western Europe', 'Berlin', '#5747a3', 'germany france spain austria'),
  ('eeu', 'Eastern Europe', 'Warsaw', '#5c6b84', 'baltics poland ukraine romania'),
  ('med', 'Mediterranean', 'Ankara', '#2fb3c4', 'italy greece turkey'),
  ('rus', 'Russia', 'Moscow', '#6a4a7c', 'central volga urals siberia fareast'),
  ('cas', 'Central Asia', 'Astana', '#2f6383', 'kazakhstan uzbekistan turkmenistan'),
  ('chn', 'China', 'Beijing', '#d42c36', 'tibet zhongyuan manchuria nkorea lingnan'),
  ('eas', 'East Asia', 'Tokyo', '#f0c419', 'skorea japan taiwan'),
  ('mea', 'Middle East', 'Tehran', '#b4683a', 'syria iraq iran afghanistan pakistan'),
  ('ara', 'Arabia', 'Riyadh', '#efa76c', 'israel saudi uae yemen'),
  ('sas', 'South Asia', 'New Delhi', '#7a5c4a', 'india burma thailand'),
  ('sea', 'Southeast Asia', 'Jakarta', '#4fb36a', 'vietnam philippines indonesia newguinea'),
  ('naf', 'North Africa', 'Cairo', '#f3ab1c', 'morocco algeria libya egypt'),
  ('waf', 'West Africa', 'Abuja', '#c7a27c', 'ivorycoast nigeria congo'),
  ('saf', 'Southern Africa', 'Pretoria', '#e8822e', 'ethiopia mozambique angola southafrica madagascar'),
  ('oce', 'Oceania', 'Canberra', '#f3b23a', 'wau nsw nz'),
]
SPHERE_OF = {t: s[0] for s in SPHERES for t in s[4].split()}
