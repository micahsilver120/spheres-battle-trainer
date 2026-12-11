import cv2, numpy as np, json, sys
sys.path.insert(0, '.')
from seeds2 import SEEDS
from spheres2 import SPHERES, SPHERE_OF
SC = 2
COAST_SMOOTH = 3.5
terr = np.load('terr.npy'); sphere = np.load('sphere.npy')
H, W = terr.shape; N = len(SEEDS)
k3 = np.ones((3, 3), np.uint8)
# fragments touching other land join the neighbour they border most
for _ in range(3):
    changed = 0
    for i in range(N):
        n, cc, st, _ = cv2.connectedComponentsWithStats((terr == i).astype(np.uint8), connectivity=8)
        if n <= 2: continue
        main = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
        for c in range(1, n):
            if c == main: continue
            piece = cc == c
            ring = cv2.dilate(piece.astype(np.uint8), k3, iterations=2).astype(bool) & ~piece
            nb = terr[ring]; land_nb = nb[(nb >= 0) & (nb != i)]
            if len(land_nb) == 0 or (len(land_nb) < 0.25 * (nb != i).sum() and st[c, cv2.CC_STAT_AREA] > 250):
                continue
            terr[piece] = np.bincount(land_nb).argmax(); changed += 1
    if not changed: break
labels = terr.copy()
ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
best_f = np.zeros((H, W), np.float32); best_i = np.full((H, W), -1, np.int32)
for i in range(N):
    m = (labels == i).astype(np.uint8)
    closed = cv2.morphologyEx(m, cv2.MORPH_CLOSE, ker).astype(bool)
    frac = cv2.blur(m.astype(np.float32), (41, 41))
    cand = closed & (labels < 0) & (sphere == -1) & (frac > best_f)
    best_f[cand] = frac[cand]; best_i[cand] = i
labels[best_i >= 0] = best_i[best_i >= 0]
terr = labels.copy()
NEU = N
labels[sphere == -2] = NEU
best_v = np.zeros((H * SC, W * SC), np.float32); best_l = np.full((H * SC, W * SC), -1, np.int32)
for l in range(N + 1):
    m = labels == l
    if not m.any(): continue
    ys, xs = np.nonzero(m)
    y0, y1 = max(0, ys.min() - 6), min(H, ys.max() + 7); x0, x1 = max(0, xs.min() - 6), min(W, xs.max() + 7)
    up = cv2.resize(m[y0:y1, x0:x1].astype(np.float32), ((x1 - x0) * SC, (y1 - y0) * SC), interpolation=cv2.INTER_LINEAR)
    up = cv2.GaussianBlur(up, (0, 0), SC * 1.2)
    bv = best_v[y0 * SC:y1 * SC, x0 * SC:x1 * SC]; bl = best_l[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    take = (up > bv) & (up > 0.5); bv[take] = up[take]; bl[take] = l
# Coastlines: smooth the whole land outline; islands the blur would erase keep their light outline.
land_light = best_l >= 0
heavy_land = cv2.GaussianBlur(land_light.astype(np.float32), (0, 0), SC * COAST_SMOOTH) > 0.5
n_cc, cc_l = cv2.connectedComponents(land_light.astype(np.uint8))
kept = np.unique(cc_l[heavy_land & land_light])
lost = np.isin(cc_l, kept, invert=True) & land_light
land_up = heavy_land | lost
heavy_v = np.zeros((H * SC, W * SC), np.float32); heavy_l = best_l.copy()
for l in range(N + 1):
    m = labels == l
    if not m.any(): continue
    ys, xs = np.nonzero(m)
    y0, y1 = max(0, ys.min() - 20), min(H, ys.max() + 21); x0, x1 = max(0, xs.min() - 20), min(W, xs.max() + 21)
    up = cv2.resize(m[y0:y1, x0:x1].astype(np.float32), ((x1 - x0) * SC, (y1 - y0) * SC), interpolation=cv2.INTER_LINEAR)
    up = cv2.GaussianBlur(up, (0, 0), SC * 5.0)
    hv = heavy_v[y0 * SC:y1 * SC, x0 * SC:x1 * SC]; hl = heavy_l[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    lu = land_up[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    take = lu & (up > hv); hv[take] = up[take]; hl[take] = l
best_l = np.where(land_up, heavy_l, -1)
def contours_of(mask, min_area):
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        a = cv2.contourArea(c)
        if a < min_area: continue
        out.append((cv2.approxPolyDP(c, 1.8 * SC, True)[:, 0, :] / SC, a / SC / SC))
    return out
path_d = lambda polys: ''.join('M' + 'L'.join(f'{x:.0f},{y:.0f}' for x, y in ap) + 'Z' for ap, _ in polys)
territories = []
for i, sd in enumerate(SEEDS):
    m = best_l == i
    polys = contours_of(m, 30 * SC * SC)
    if not polys: print('NO SHAPE', sd['id']); continue
    dt = cv2.distanceTransform(m.astype(np.uint8), cv2.DIST_L2, 5)
    y, x = np.unravel_index(np.argmax(dt), dt.shape)
    territories.append({**{k: sd[k] for k in ('id', 'name', 'value', 'oil', 'poi', 'capital')},
                        'sphere': SPHERE_OF[sd['id']], 'x': round(x / SC), 'y': round(y / SC), 'd': path_d(polys),
                        '_pieces': sorted([round(a) for _, a in polys], reverse=True)})
neutral = contours_of(best_l == NEU, 100 * SC * SC)
adj = set()
for i in range(N):
    m = (terr == i).astype(np.uint8)
    ring = cv2.dilate(m, k3, iterations=3).astype(bool) & ~m.astype(bool)
    for j in np.unique(terr[ring]):
        if j >= 0 and j != i and (ring & (terr == j)).sum() >= 10:
            adj.add(tuple(sorted((SEEDS[i]['id'], SEEDS[j]['id']))))
json.dump({'territories': territories, 'neutral': path_d(neutral), 'land_adj': sorted(adj)}, open('map_shapes.json', 'w'), indent=1)
# preview
lab = json.load(open('sphere_lab.json'))
prev = np.full((H, W, 3), 28, np.uint8)
rng = np.random.default_rng(2)
for t in territories:
    col = [int(v) for v in rng.integers(70, 230, 3)]
    for part in t['d'].split('M')[1:]:
        pts = np.array([[float(v) for v in p.split(',')] for p in part.rstrip('Z').split('L')], np.int32)
        cv2.fillPoly(prev, [pts], col); cv2.polylines(prev, [pts], True, (240, 240, 240), 1, cv2.LINE_AA)
for ap, _ in neutral: cv2.fillPoly(prev, [ap.astype(np.int32)], (150, 150, 150))
for t in territories:
    cv2.putText(prev, t['id'], (t['x'] - 25, t['y'] + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 3)
    cv2.putText(prev, t['id'], (t['x'] - 25, t['y'] + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
cv2.imwrite('v_full.png', cv2.resize(prev, (1600, 1096), interpolation=cv2.INTER_AREA))
for t in territories:
    if len(t['_pieces']) > 1: print(t['id'], 'pieces', t['_pieces'][:5])
print(len(territories), 'territories;', len(adj), 'land links')
