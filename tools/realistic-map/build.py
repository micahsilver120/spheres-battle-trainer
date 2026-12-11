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
    'ukr': ['UKR', 'MDA'],
    'srus': ['BLR'],  # the board's Southern Russia sits where Belarus is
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


def merc(lon, lat):
    """Mercator (conformal: small shapes keep their real proportions), in degree-like units."""
    lat = np.clip(lat, -80, 80)
    return lon, np.degrees(np.log(np.tan(np.pi / 4 + np.radians(lat) / 2)))


def fill_lakes(p, keep=40):
    """Fill small holes (lakes); keep big ones (inland seas such as the Black Sea and Caspian)."""
    return Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area >= keep])


def parts_of(g):
    if g.is_empty:
        return []
    return [p for p in (g.geoms if hasattr(g, 'geoms') else [g]) if p.geom_type == 'Polygon' and not p.is_empty]


def build(ne, board, smoothing):
    terr = {t['id']: t for t in board['terr']}
    shapes = {t['id']: path_to_shape(t['d']) for t in board['terr']}
    seas = [Point(s['x'], s['y']).buffer(s['r'], 32) for s in board['seas']]

    clip_ll = box(*LONLAT)
    countries = {}
    for f in ne['features']:
        g = shape(f['geometry']).buffer(0).intersection(clip_ll)
        if not g.is_empty:
            countries[f['properties']['ADM0_A3']] = g

    # 1. Control points: centre of each board territory <-> centre of its real countries.
    src, dst, used = [], [], []
    for tid, codes in TERRITORY_COUNTRIES.items():
        real = [countries[c] for c in codes if c in countries]
        if tid not in shapes or not real:
            continue
        rc = main_part(unary_union(real)).centroid
        bc = main_part(shapes[tid]).centroid
        src.append(merc(rc.x, rc.y))
        dst.append((bc.x, bc.y))
        used.append(tid)
    src, dst = np.array(src, dtype=float), np.array(dst, dtype=float)

    # 2. Warp. Mercator keeps real proportions; heavy smoothing keeps the warp close to a plain
    #    scale-and-shift, so countries aren't stretched to hit every board centre exactly.
    # Base: one uniform scale + turn + shift for the whole map (true proportions everywhere).
    ms, md = src.mean(0), dst.mean(0)
    a0, b0 = src - ms, dst - md
    u, sv, vt = np.linalg.svd(a0.T @ b0)
    rot = u @ vt
    scale = sv.sum() / (a0 ** 2).sum()
    sim = lambda q: (q - ms) @ rot * scale + md
    # Then local nudges toward each board position that fade out over ~WIDTH degrees, so
    # territories land where the board has them without bending whole countries.
    width = float(__import__("os").environ.get("WARP_WIDTH", "9"))
    nudge = RBFInterpolator(src, dst - sim(src), kernel='gaussian', epsilon=1 / width, degree=-1, smoothing=smoothing)
    warp = lambda q: sim(np.asarray(q, dtype=float)) + nudge(np.asarray(q, dtype=float))
    err = np.hypot(*(warp(src) - dst).T)
    print('distance from board centre', {t: round(float(e), 1) for t, e in zip(used, err)})

    def to_board(coords):
        c = np.asarray(coords)
        x, y = merc(c[:, 0], c[:, 1])
        return warp(np.column_stack([x, y]))

    # How much the warp stretches up-down vs left-right (1.0 = real proportions), over the region.
    lon, lat = np.meshgrid(np.linspace(-10, 60, 15), np.linspace(25, 65, 9))
    x, y = merc(lon.ravel(), lat.ravel())
    p0 = warp(np.column_stack([x, y]))
    px = warp(np.column_stack([x + 0.5, y]))
    py = warp(np.column_stack([x, y + 0.5]))
    stretch = np.hypot(*(py - p0).T) / np.hypot(*(px - p0).T)

    local = {}
    for tid, (sx, sy) in zip(used, src):
        q0, qx, qy = warp(np.array([[sx, sy], [sx + 0.5, sy], [sx, sy + 0.5]]))
        local[tid] = round(float(np.hypot(*(qy - q0)) / np.hypot(*(qx - q0))), 2)
    print('stretch by territory', local)
    warped = {code: shapely.transform(shapely.segmentize(g, 0.25), to_board).buffer(0) for code, g in countries.items()}

    # 3. Land: one smooth outline. Close narrow inlets (fjords, gulfs), cut thin spits,
    #    drop small islands, and simplify.
    land = unary_union(list(warped.values()))
    land = land.buffer(2.2, 8).buffer(-2.2, 8)      # fill inlets narrower than ~4 units
    land = land.buffer(-1.2, 8).buffer(1.2, 8)      # remove spits thinner than ~2.4 units
    keep_islands = {'ice', 'gbr'}                     # islands that are territories
    big = []
    for p in parts_of(land):
        is_terr = any(p.intersects(main_part(shapes[t]).centroid.buffer(3)) for t in keep_islands if t in shapes)
        if p.area >= 60 or is_terr:                  # 60 board units² ≈ Sicily-sized and up
            big.append(fill_lakes(p))
    land = unary_union(big)
    # Sea zones sit in open water, as on the board: pull the coast back from every circle,
    # then round off the cut so it reads as a bay, not a bite.
    land = land.difference(unary_union([c.buffer(1.5) for c in seas]))
    land = land.buffer(-1.5, 8).buffer(1.5, 8)
    land = unary_union([p for p in parts_of(land) if p.area >= 20 or any(p.intersects(main_part(shapes[t])) for t in keep_islands)])
    land = land.simplify(0.9)

    # 4. Which territory each bit of land belongs to: real borders for listed countries,
    #    the board's own borders for the rest, then smoothed and cleaned of slivers.
    assigned = {c: t for t, cs in TERRITORY_COUNTRIES.items() for c in cs}
    cells = board_cells(shapes)
    raw = {}
    for code, g in warped.items():
        if code in assigned and assigned[code] in shapes:
            raw.setdefault(assigned[code], []).append(g)
        else:
            for tid, cell in cells.items():
                part = g.intersection(cell)
                if part.area > 0.3:
                    raw.setdefault(tid, []).append(part)
    # A clean split of the land: each bit belongs to exactly one territory (real borders).
    result, taken = {}, None
    for tid in sorted(raw, key=lambda t: t not in TERRITORY_COUNTRIES):  # listed countries first
        g = unary_union(raw[tid]).buffer(0).intersection(land)
        if taken is not None:
            g = g.difference(taken)
        g = shapely.set_precision(g, 0.05)
        if not g.is_empty:
            result[tid] = g
            taken = g if taken is None else unary_union([taken, g])
    # Unclaimed scraps of land (from smoothing the coast) go to the nearest territory.
    for scrap in parts_of(land.difference(taken)):
        best = min(result, key=lambda t: result[t].distance(scrap))
        result[best] = unary_union([result[best], scrap])

    def neighbour_for(piece, owner):
        """The territory sharing the longest border with this piece (None if it touches none)."""
        best, length = None, 0.05
        for t, g in result.items():
            if t != owner:
                shared = piece.buffer(0.2).intersection(g).area
                if shared > length:
                    best, length = t, shared
        return best

    # Fingers and exclaves: anything thinner than ~5 units that pokes out of a territory,
    # or a detached piece that touches a neighbour, joins that neighbour. Repeat until stable.
    for _ in range(3):
        moved = False
        for tid in list(result):
            g = result[tid]
            core = g.buffer(-2.5, 8).buffer(2.5, 8).intersection(g)
            main = max(parts_of(core) or parts_of(g), key=lambda p: p.area)
            for piece in parts_of(g.difference(main.buffer(0.01))):
                if piece.area < 0.3:
                    continue
                to = neighbour_for(piece, tid)
                if to:  # pokes into (or touches) a neighbour: hand it over
                    result[tid] = result[tid].difference(piece)
                    result[to] = unary_union([result[to], piece])
                    moved = True
        if not moved:
            break
    # Tidy: one solid piece per territory plus only big islands of its own.
    for tid in list(result):
        ps = parts_of(result[tid])
        if not ps:
            del result[tid]
            continue
        biggest = max(p.area for p in ps)
        result[tid] = unary_union([fill_lakes(p) if p is max(ps, key=lambda q: q.area) else p
                                   for p in ps if p.area >= 0.999 * biggest or p.area >= 40])
    tids = list(result)
    simplified = shapely.coverage_simplify([result[t] for t in tids], tolerance=0.9)
    result = dict(zip(tids, simplified))

    window = box(*WINDOW)
    sea_area = sum(c.intersection(window).area for c in seas)
    overlap_new = sum(unary_union(list(result.values())).intersection(c).area for c in seas) / sea_area
    classic = unary_union([s.intersection(window) for s in shapes.values()])
    overlap_old = sum(classic.intersection(c).area for c in seas) / sea_area
    stats = dict(points=len(used), err_mean=float(err.mean()), err_max=float(err.max()),
                 stretch_med=float(np.median(stretch)), stretch_max=float(stretch.max()),
                 stretch_min=float(stretch.min()), overlap_new=overlap_new, overlap_old=overlap_old)
    return terr, shapes, result, stats


def board_cells(shapes, step=3, smooth=6):
    """Split the plane between shapes: every point goes to the nearest shape. Smooth borders."""
    pts, labels, seen = [], [], set()
    for tid, s in shapes.items():
        for p in parts_of(s):
            for x, y in shapely.segmentize(p.exterior, step).coords:
                key = (round(x * 2) / 2, round(y * 2) / 2)
                if key in seen:
                    continue  # shared borders: each point once
                seen.add(key)
                pts.append(key)
                labels.append(tid)
    cells = shapely.voronoi_polygons(MultiPoint(pts), extend_to=box(-500, -500, 2500, 2500), ordered=True)
    by_tid = {}
    for cell, tid in zip(cells.geoms, labels):
        by_tid.setdefault(tid, []).append(shapely.make_valid(cell))
    tids = list(by_tid)
    merged = [shapely.set_precision(unary_union(by_tid[t]).buffer(0), 0.01) for t in tids]
    merged = shapely.coverage_simplify(merged, tolerance=smooth)
    return dict(zip(tids, merged))


def main(ne_path, board_path, out_path, smoothing='0.3'):
    ne = json.load(open(ne_path, encoding='utf-8'))
    board = json.load(open(board_path, encoding='utf-8'))
    terr, shapes, real_shapes, st = build(ne, board, float(smoothing))
    sphere_color = {s['id']: s['color'] for s in board['spheres']}
    window = box(*WINDOW)

    def panel(shapes_by_tid, title):
        x0, y0, x1, y1 = WINDOW
        parts = [f'<svg viewBox="{x0} {y0} {x1 - x0} {y1 - y0}" class="map"><rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="#1d3a57"/>']
        for tid, g in shapes_by_tid.items():
            g = g.intersection(window)
            if g.is_empty or tid not in terr:
                continue
            color = sphere_color.get(terr[tid]['sphere'], '#888')
            parts.append(f'<path d="{fmt(g)}" fill="{color}" fill-opacity="0.85" stroke="#0e1d2b" stroke-width="0.8" stroke-linejoin="round"><title>{terr[tid]["name"]}</title></path>')
        for s in board['seas']:
            if x0 - 10 < s['x'] < x1 + 10 and y0 - 10 < s['y'] < y1 + 10:
                parts.append(f'<circle cx="{s["x"]}" cy="{s["y"]}" r="{s["r"]}" fill="none" stroke="#9cc3e6" stroke-width="0.6" stroke-dasharray="2 1.5"/>')
        for tid in shapes_by_tid:
            t = terr.get(tid)
            if t and x0 < t['x'] < x1 and y0 < t['y'] < y1:
                parts.append(f'<text x="{t["x"]}" y="{t["y"]}">{t["name"]}</text>')
        parts.append('</svg>')
        return f'<figure><figcaption>{title}</figcaption>{"".join(parts)}</figure>'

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
<h1>Realistic map: proof of concept (v2)</h1>
<p>Europe, North Africa and the Middle East. Right: real coastlines (Natural Earth 1:50m, public domain), simplified and
fitted to the board's layout so every territory and sea zone stays where it is. Only borders between territories are drawn,
small islands and narrow inlets are left out, and territories are kept in one solid piece.</p>
<div class="row">{panel(shapes, "Classic (traced from the board)")}{panel(real_shapes, "Realistic v2")}</div>
<p class="fine">Proportions: up-down vs left-right stretch {st["stretch_med"]:.2f} typical (1.00 = true shape; range {st["stretch_min"]:.2f}–{st["stretch_max"]:.2f}).
Land inside sea-zone circles: {st["overlap_new"]:.0%} of the circles (classic board {st["overlap_old"]:.0%}).
Territory centres are on average {st["err_mean"]:.1f} board units from the board's (max {st["err_max"]:.1f}). Built by tools/realistic-map/build.py.</p>
</body></html>'''
    open(out_path, 'w', encoding='utf-8').write(html)
    print({k: round(v, 3) for k, v in st.items()})
    print('wrote', out_path)


if __name__ == '__main__':
    main(*sys.argv[1:5])
