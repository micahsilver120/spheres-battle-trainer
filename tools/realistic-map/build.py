"""Proof of concept: real coastlines and borders bent onto the board's layout.

Region: Europe, North Africa and the Middle East (original board).

How it works:
1. Each board territory is paired with the real countries it stands for (TERRITORY_COUNTRIES).
   The centre of the board shape and the centre of the real countries make one control point.
2. A smooth thin-plate-spline warp is fitted to those pairs. It moves real lon/lat onto board
   coordinates while keeping the board's (stylised) layout.
3. Real country outlines (Natural Earth 1:50m, public domain) are warped. Countries listed for a
   territory are merged into it, so the borders between territories are real borders. Land not
   listed (most of Russia, the Caucasus) is split along the board's own borders.
4. The result is simplified and drawn next to the classic board as one HTML page.

Only the look changes: the game's links and rules come from the board data, not from shapes.

Usage:
  python -I tools/realistic-map/build.py NATURAL_EARTH_COUNTRIES.geojson BOARD.json OUT.html
BOARD.json is the original board exported from js/boards/original.js (see README.md).
"""
import json
import math
import re
import sys

import numpy as np
import shapely
from scipy.interpolate import RBFInterpolator
from shapely.geometry import MultiPoint, Point, Polygon, box, shape
from shapely.ops import unary_union

# Board territory -> Natural Earth ADM0_A3 codes it stands for.
TERRITORY_COUNTRIES = {
    'ice': ['ISL'],
    'gbr': ['GBR', 'IRL'],
    'sca': ['NOR', 'SWE', 'DNK'],
    'fin': ['FIN', 'EST'],
    'ger': ['DEU', 'NLD', 'BEL', 'LUX'],
    'fra': ['FRA', 'CHE'],
    'ceu': ['AUT', 'CZE', 'SVK', 'HUN', 'SVN'],
    'ita': ['ITA'],
    'ibe': ['ESP', 'PRT', 'AND'],
    'pol': ['POL', 'LTU', 'LVA'],
    'ukr': ['UKR', 'BLR', 'MDA'],
    'bkn': ['ROU', 'BGR', 'GRC', 'SRB', 'HRV', 'BIH', 'MNE', 'ALB', 'MKD', 'KOS'],
    'tur': ['TUR', 'CYP', 'CYN'],
    'lev': ['ISR', 'PSX', 'JOR', 'LBN'],
    'syr': ['SYR'],
    'irq': ['IRQ', 'KWT'],
    'irn': ['IRN'],
    'afg': ['AFG'],
    'sau': ['SAU', 'YEM', 'OMN', 'ARE', 'QAT', 'BHR'],
    'mag': ['MAR', 'SAH'],
    'alg': ['DZA', 'TUN'],
    'lby': ['LBY'],
    'egy': ['EGY'],
    'kaz': ['KAZ'],
    'cas2': ['TKM'],
    'uzb': ['UZB'],
    'pak': ['PAK'],
}
# Extra control points (board x, board y, lon, lat) where centres alone don't pin the shape down:
# straits and capes that the board shows clearly.
EXTRA_POINTS = [
]
# Area of interest in board coordinates, and in lon/lat.
WINDOW = (425, 15, 800, 345)
LONLAT = (-32, 12, 75, 74)
KX = math.cos(math.radians(45))  # equirectangular, true at 45°N


def path_to_shape(d):
    polys = []
    for sub in re.findall(r'M[^M]*', d):
        pts = [tuple(map(float, p.split(','))) for p in re.findall(r'-?[\d.]+,-?[\d.]+', sub)]
        if len(pts) >= 3:
            polys.append(Polygon(pts).buffer(0))
    return unary_union(polys)


def main_part(geom):
    if geom.geom_type == 'MultiPolygon':
        return max(geom.geoms, key=lambda g: g.area)
    return geom


def fmt(geom, k=1):
    """SVG path data for a (multi)polygon."""
    out = []
    polys = geom.geoms if hasattr(geom, 'geoms') else [geom]
    for p in polys:
        if p.is_empty or p.geom_type != 'Polygon':
            continue
        for ring in [p.exterior, *p.interiors]:
            c = list(ring.coords)
            out.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in c[:-1]) + 'Z')
    return ''.join(out)


def main(ne_path, board_path, out_path):
    ne = json.load(open(ne_path, encoding='utf-8'))
    board = json.load(open(board_path, encoding='utf-8'))
    terr = {t['id']: t for t in board['terr']}
    shapes = {t['id']: path_to_shape(t['d']) for t in board['terr']}
    sphere_color = {s['id']: s['color'] for s in board['spheres']}

    clip_ll = box(*LONLAT)
    countries = {}
    for f in ne['features']:
        code = f['properties']['ADM0_A3']
        g = shape(f['geometry']).buffer(0).intersection(clip_ll)
        if not g.is_empty:
            countries[code] = g

    # 1. Control points: board centre <-> real centre.
    src, dst, used = [], [], []
    for tid, codes in TERRITORY_COUNTRIES.items():
        real = [countries[c] for c in codes if c in countries]
        if tid not in shapes or not real:
            continue
        rc = main_part(unary_union(real)).centroid
        bc = main_part(shapes[tid]).centroid
        src.append((rc.x * KX, rc.y))
        dst.append((bc.x, bc.y))
        used.append(tid)
    for bx, by, lon, lat in EXTRA_POINTS:
        src.append((lon * KX, lat))
        dst.append((bx, by))
    src, dst = np.array(src), np.array(dst)

    # 2. Smooth warp (smoothing keeps it from folding when centres disagree).
    warp = RBFInterpolator(src, dst, kernel='thin_plate_spline', smoothing=2.0)
    fit = warp(src)
    err = np.hypot(*(fit - dst).T)

    def to_board(coords):
        c = np.asarray(coords)
        return warp(np.column_stack([c[:, 0] * KX, c[:, 1]]))

    def warp_geom(g):
        g = shapely.segmentize(g, 0.2)
        return shapely.transform(g, to_board).buffer(0)

    # 3. Partition the plane by the board's own borders (nearest board territory).
    pts, labels, seen = [], [], set()
    for tid, s in shapes.items():
        for p in (s.geoms if hasattr(s, 'geoms') else [s]):
            ring = shapely.segmentize(p.exterior, 3)
            for x, y in ring.coords:
                key = (round(x, 1), round(y, 1))
                if key in seen:
                    continue  # shared borders: each point once
                seen.add(key)
                pts.append(key)
                labels.append(tid)
    cells = shapely.voronoi_polygons(MultiPoint(pts), extend_to=box(-500, -500, 2500, 2500), ordered=True)
    by_tid = {}
    for cell, tid in zip(cells.geoms, labels):
        by_tid.setdefault(tid, []).append(cell)
    tids = list(by_tid)
    cells_u = [unary_union(by_tid[t]).buffer(0) for t in tids]
    # The raw cells zigzag where board shapes are far apart: smooth them together (no gaps).
    cells_u = shapely.coverage_simplify(cells_u, tolerance=6)
    region = dict(zip(tids, cells_u))

    # Warp every country once.
    warped = {code: warp_geom(g) for code, g in countries.items()}
    assigned = {c: t for t, cs in TERRITORY_COUNTRIES.items() for c in cs}
    pieces = {}
    inner_borders = []  # real country borders inside one territory, drawn faintly
    for code, g in warped.items():
        if code in assigned and assigned[code] in shapes:
            pieces.setdefault(assigned[code], []).append(g)
        else:
            for tid, cell in region.items():
                part = g.intersection(cell)
                if not part.is_empty and part.area > 0.5:
                    pieces.setdefault(tid, []).append(part)
    window = box(*WINDOW)
    real_shapes = {}
    for tid, parts in pieces.items():
        u = unary_union(parts)
        if len(parts) > 1 and tid in TERRITORY_COUNTRIES:
            for p in parts:
                inner_borders.append(p.boundary)
        real_shapes[tid] = u.simplify(0.35).intersection(window)
    inner = unary_union(inner_borders).simplify(0.35).intersection(window) if inner_borders else None

    # 4. Draw both versions.
    def panel(shapes_by_tid, title, inner_lines=None):
        x0, y0, x1, y1 = WINDOW
        parts = [f'<svg viewBox="{x0} {y0} {x1 - x0} {y1 - y0}" class="map"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="#1d3a57"/>']
        for tid, g in shapes_by_tid.items():
            g = g.intersection(window)
            if g.is_empty or tid not in terr:
                continue
            color = sphere_color.get(terr[tid]['sphere'], '#888')
            parts.append(f'<path d="{fmt(g)}" fill="{color}" fill-opacity="0.82" stroke="#0e1d2b" stroke-width="0.7" stroke-linejoin="round"><title>{terr[tid]["name"]}</title></path>')
        if inner_lines is not None and not inner_lines.is_empty:
            lines = inner_lines.geoms if hasattr(inner_lines, 'geoms') else [inner_lines]
            d = ''.join('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in ln.coords) for ln in lines if ln.geom_type == 'LineString')
            parts.append(f'<path d="{d}" fill="none" stroke="#0e1d2b" stroke-opacity="0.45" stroke-width="0.35" stroke-dasharray="1.2 1"/>')
        for s in board['seas']:
            if x0 - 10 < s['x'] < x1 + 10 and y0 - 10 < s['y'] < y1 + 10:
                parts.append(f'<circle cx="{s["x"]}" cy="{s["y"]}" r="{s["r"]}" fill="none" stroke="#9cc3e6" stroke-width="0.6" stroke-dasharray="2 1.5"/>')
        for tid in shapes_by_tid:
            t = terr.get(tid)
            if t and x0 < t['x'] < x1 and y0 < t['y'] < y1:
                parts.append(f'<text x="{t["x"]}" y="{t["y"]}">{t["name"]}</text>')
        parts.append('</svg>')
        return f'<figure><figcaption>{title}</figcaption>{"".join(parts)}</figure>'

    classic = {tid: s for tid, s in shapes.items()}
    html = f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Realistic map: proof of concept</title>
<style>
 body {{ background:#0b1520; color:#e6edf3; font:15px/1.45 system-ui, sans-serif; margin:0; padding:16px; }}
 h1 {{ font-size:20px; margin:0 0 6px; }} p {{ max-width:900px; color:#b9c6d2; }}
 .row {{ display:grid; grid-template-columns:repeat(auto-fit, minmax(420px, 1fr)); gap:16px; }}
 figure {{ margin:0; }} figcaption {{ font-weight:600; margin:6px 0; }}
 .map {{ width:100%; height:auto; border-radius:8px; display:block; }}
 .map text {{ font-size:5.5px; fill:#fff; text-anchor:middle; paint-order:stroke; stroke:#0e1d2b; stroke-width:1.2px; pointer-events:none; }}
 .fine {{ font-size:13px; color:#8a9bab; }}
</style></head><body>
<h1>Realistic map: proof of concept</h1>
<p>Europe, North Africa and the Middle East. Right: real coastlines and country borders
(Natural Earth 1:50m, public domain) bent to fit the board's layout, so every territory stays where it is on the board
and the sea zones still line up. Dotted lines are real country borders inside one territory. The game itself doesn't change: which spaces touch still comes from the board.</p>
<div class="row">{panel(classic, "Classic (traced from the board)")}{panel(real_shapes, "Realistic (real outlines, board layout)", inner)}</div>
<p class="fine">Fit: {len(used)} territories used as control points; average distance between a territory's board centre and its bent real centre {err.mean():.1f} board units (max {err.max():.1f}).
Built by tools/realistic-map/build.py.</p>
</body></html>'''
    open(out_path, 'w', encoding='utf-8').write(html)
    print(f'control points {len(used)}, fit error mean {err.mean():.1f} max {err.max():.1f} ({used[int(err.argmax())]})')
    print('wrote', out_path)


if __name__ == '__main__':
    main(*sys.argv[1:4])
