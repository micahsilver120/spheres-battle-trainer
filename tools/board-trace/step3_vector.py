import cv2, numpy as np, json, sys
sys.path.insert(0, '.')
from seeds import SEEDS, NEUTRAL

SPHERE_COLORS = {
  'can': '#86a9cc', 'usa': '#3f7fd6', 'lat': '#5fae4c', 'nor': '#c23b3b', 'weu': '#5a44a6',
  'eeu': '#3fa0d8', 'rus': '#6a3a80', 'cas': '#2c5a8c', 'chn': '#c8312c', 'jpn': '#f0c330',
  'mea': '#e3a66a', 'ind': '#8a6a50', 'sea': '#7cbf52', 'naf': '#f0ab2c', 'waf': '#c7a36b',
  'saf': '#e8892c', 'aus': '#f2b640'}
SC = 3  # upsample factor for smoother outlines
BORDER_SMOOTH = 3.0  # blur (board px) for borders between territories
COAST_SMOOTH = 1.8   # blur (board px) for coastlines

im = cv2.imread('board.png')
terr = np.load('terr.npy')
sphere = np.load('sphere.npy')
gnames = json.load(open('gnames.json'))
H, W = terr.shape
N = len(SEEDS)
# --- cleanup: fragments that touch other land go to the neighbour they border most
k3 = np.ones((3, 3), np.uint8)
for _ in range(3):
    changed = 0
    for i in range(len(SEEDS)):
        m = (terr == i).astype(np.uint8)
        n, cc, st, _ = cv2.connectedComponentsWithStats(m, connectivity=8)
        if n <= 2: continue
        main = 1 + np.argmax(st[1:, cv2.CC_STAT_AREA])
        for c in range(1, n):
            if c == main: continue
            piece = cc == c
            ring = cv2.dilate(piece.astype(np.uint8), k3, iterations=2).astype(bool) & ~piece
            nb = terr[ring]
            land_nb = nb[(nb >= 0) & (nb != i)]
            if len(land_nb) == 0 or (len(land_nb) < 0.25 * (nb != i).sum() and st[c, cv2.CC_STAT_AREA] > 60):
                continue  # genuine island (mostly sea around it)
            terr[piece] = np.bincount(land_nb).argmax()
            changed += 1
    if not changed: break
labels = terr.copy()
# close notches (white digits / label boxes on the coast) without crossing into neighbours
ker = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (13, 13))
for i in range(len(SEEDS)):
    m = (labels == i).astype(np.uint8)
    if not m.any(): continue
    closed = cv2.morphologyEx(m, cv2.MORPH_CLOSE, ker).astype(bool)
    add = closed & (labels < 0) & (sphere < 0)
    labels[add] = i
terr = labels.copy()
xk = gnames.index('x')
NEU = N  # neutral grey as one extra label
labels[(sphere == xk)] = NEU

# --- smooth: per-label blurred vote at SC x resolution -----------------------
best_v = np.zeros((H * SC, W * SC), np.float32)
best_l = np.full((H * SC, W * SC), -1, np.int32)
for l in range(N + 1):
    m = labels == l
    if not m.any():
        continue
    ys, xs = np.nonzero(m)
    y0, y1 = max(0, ys.min() - 4), min(H, ys.max() + 5)
    x0, x1 = max(0, xs.min() - 4), min(W, xs.max() + 5)
    sub = m[y0:y1, x0:x1].astype(np.float32)
    up = cv2.resize(sub, ((x1 - x0) * SC, (y1 - y0) * SC), interpolation=cv2.INTER_LINEAR)
    up = cv2.GaussianBlur(up, (0, 0), SC * 0.9)
    bv = best_v[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    bl = best_l[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    take = (up > bv) & (up > 0.5)
    bv[take] = up[take]
    bl[take] = l

# Interior borders: re-decide labels inside the land with a much stronger blur,
# so borders between territories are smooth while coastlines keep their detail.
# Coastlines: smooth the whole land outline; islands the blur would erase keep their light outline.
land_light = best_l >= 0
heavy_land = cv2.GaussianBlur(land_light.astype(np.float32), (0, 0), SC * COAST_SMOOTH) > 0.5
n_cc, cc_l = cv2.connectedComponents(land_light.astype(np.uint8))
kept = np.unique(cc_l[heavy_land & land_light])
lost = np.isin(cc_l, kept, invert=True) & land_light
land_up = heavy_land | lost
heavy_v = np.zeros((H * SC, W * SC), np.float32)
heavy_l = best_l.copy()
for l in range(N + 1):
    m = labels == l
    if not m.any(): continue
    ys, xs = np.nonzero(m)
    y0, y1 = max(0, ys.min() - 12), min(H, ys.max() + 13)
    x0, x1 = max(0, xs.min() - 12), min(W, xs.max() + 13)
    up = cv2.resize(m[y0:y1, x0:x1].astype(np.float32), ((x1 - x0) * SC, (y1 - y0) * SC), interpolation=cv2.INTER_LINEAR)
    up = cv2.GaussianBlur(up, (0, 0), SC * BORDER_SMOOTH)
    hv = heavy_v[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    hl = heavy_l[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    lu = land_up[y0 * SC:y1 * SC, x0 * SC:x1 * SC]
    take = lu & (up > hv)
    hv[take] = up[take]
    hl[take] = l
best_l = np.where(land_up, heavy_l, -1)

out = []
def contours_of(mask, min_area):
    cs, hier = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    polys = []
    if hier is None:
        return polys
    for c, h in zip(cs, hier[0]):
        a = cv2.contourArea(c)
        if a < min_area:
            continue
        ap = cv2.approxPolyDP(c, 0.9 * SC, True)[:, 0, :] / SC
        polys.append((False, ap, a / SC / SC))
    return polys

def path_d(polys):
    parts = []
    for is_hole, ap, _ in polys:
        parts.append('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in ap) + 'Z')
    return ''.join(parts)

prev = cv2.cvtColor(np.zeros((H * 2, W * 2), np.uint8), cv2.COLOR_GRAY2BGR) + 28
territories = []
for i, sd in enumerate(SEEDS):
    m = best_l == i
    polys = contours_of(m, 6 * SC * SC)
    if not polys:
        print('NO SHAPE', sd[0]); continue
    # label anchor: deepest point of the largest outer piece
    mm = m.astype(np.uint8)
    dt = cv2.distanceTransform(mm, cv2.DIST_L2, 5)
    y, x = np.unravel_index(np.argmax(dt), dt.shape)
    area = sum(a for h, _, a in polys if not h)
    pieces = sorted([a for h, _, a in polys if not h], reverse=True)
    territories.append({
        'id': sd[0], 'name': sd[1], 'sphere': sd[2], 'value': sd[5],
        'icon': {'mark': 'compass'}.get(sd[6], sd[6]), 'capital': sd[7],
        'x': round(x / SC, 1), 'y': round(y / SC, 1), 'd': path_d(polys),
        '_pieces': [round(p) for p in pieces], '_area': round(area),
    })
    col = tuple(int(SPHERE_COLORS[sd[2]][k:k + 2], 16) for k in (5, 3, 1))
    for is_hole, ap, _ in polys:
        pts = (ap * 2).astype(np.int32)
        cv2.fillPoly(prev, [pts], (28, 28, 28) if is_hole else col)
        cv2.polylines(prev, [pts], True, (240, 240, 240), 1, cv2.LINE_AA)
neutral = contours_of(best_l == NEU, 20 * SC * SC)
for is_hole, ap, _ in neutral:
    cv2.fillPoly(prev, [(ap * 2).astype(np.int32)], (150, 150, 150))
for t in territories:
    x, y = int(t['x'] * 2), int(t['y'] * 2)
    cv2.putText(prev, t['id'], (x - 14, y + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 3)
    cv2.putText(prev, t['id'], (x - 14, y + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1)
cv2.imwrite('v_full.png', cv2.resize(prev, (W, H), interpolation=cv2.INTER_AREA))
cv2.imwrite('v_w.png', prev[0:700, 300:1300]); cv2.imwrite('v_e.png', prev[0:700, 1100:2180])
cv2.imwrite('v_s.png', prev[500:1240, 400:1500]); cv2.imwrite('v_se.png', prev[480:1200, 1500:2180])

# --- land adjacency (territories whose pixels touch) -------------------------
adj = set()
k = np.ones((3, 3), np.uint8)
for i in range(N):
    m = (terr == i).astype(np.uint8)
    if not m.any(): continue
    ring = cv2.dilate(m, k, iterations=2).astype(bool) & ~m.astype(bool)
    for j in np.unique(terr[ring]):
        if j >= 0 and j != i:
            # require a real shared edge, not a corner touch
            if (ring & (terr == j)).sum() >= 4:
                adj.add(tuple(sorted((SEEDS[i][0], SEEDS[j][0]))))
json.dump({'territories': territories, 'neutral': path_d(neutral), 'land_adj': sorted(adj)},
          open('map_shapes.json', 'w'), indent=1)
for t in territories:
    if len(t['_pieces']) > 1:
        print(t['id'], 'pieces', t['_pieces'][:6])
print(len(territories), 'territories;', len(adj), 'land links')
