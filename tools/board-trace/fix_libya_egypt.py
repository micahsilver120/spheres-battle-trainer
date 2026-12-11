# Original board: the Libya–Egypt border is a straight north–south line (x = 587 on the
# photo), and Egypt holds the whole coast east of it. The trace had Libya wrapping over
# Egypt's coast and out into the sea by the Suez. Run with the tracing venv:
#   python fix_libya_egypt.py ../../js/boards/original.js
import re, sys
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

BORDER_X = 587   # Libya | Egypt
COAST_Y = 253    # Egypt's north coast; Libya's land above it east of the border is sea

path = sys.argv[1]
src = open(path, encoding='utf-8').read()

def d_of(tid):
    return re.search(r'"id": "%s"[^\n]*?"d": "([^"]+)"' % tid, src).group(1)

def to_geom(d):
    polys = []
    for part in d.split('Z'):
        part = part.strip()
        if not part:
            continue
        pts = [tuple(map(float, p.split(','))) for p in part.lstrip('M').split('L')]
        if len(pts) >= 3:
            polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)

def to_d(g):
    geoms = getattr(g, 'geoms', [g])
    out = []
    for p in geoms:
        if p.area < 2:
            continue
        coords = list(p.exterior.coords)[:-1]
        out.append('M' + 'L'.join('%.1f,%.1f' % c for c in coords) + 'Z')
    return ''.join(out)

L = to_geom(d_of('lby'))
E = to_geom(d_of('egy'))
big = 10000
# Both countries together (less the bit of 'Libya' that is really sea by the Suez), split at
# one straight north–south line. Closing the union removes the hairline seam between them.
sea = L.intersection(box(BORDER_X, -big, big, COAST_Y))
U = unary_union([L.difference(sea), E]).buffer(1.2, join_style=2).buffer(-1.2, join_style=2)
# The border runs from the coast down to the neutral land (Chad). The thin strip west of
# the line and south of Chad belongs to Egypt, so the line stops there.
SOUTH_Y = 311
L_new = U.intersection(box(-big, -big, BORDER_X, big)).difference(box(560, SOUTH_Y, BORDER_X, big))
E_new = U.difference(L_new.buffer(0.01))
print('Libya area %.0f -> %.0f, Egypt area %.0f -> %.0f' % (L.area, L_new.area, E.area, E_new.area))
src = src.replace(d_of('lby'), to_d(L_new)).replace(d_of('egy'), to_d(E_new))
open(path, 'w', encoding='utf-8').write(src)
