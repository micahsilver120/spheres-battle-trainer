import cv2, numpy as np, json, sys
sys.path.insert(0, '.')
from seeds2 import SEEDS, NEUTRAL, LABELS, EXTRA
from spheres2 import SPHERES, SPHERE_OF
from skimage.graph import MCP_Geometric

im = cv2.imread('work.png'); H, W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
S = hsv[..., 1].astype(int); V = hsv[..., 2].astype(int); L = lab[..., 0]
board = np.full((H, W), 255, np.uint8)
board[930:1300, 70:275] = 0      # legend + hourglass
board[1030:1130, 1250:1500] = 0  # title

colored = (S > 45) & (V > 85)
grey0 = ((S < 25) & (V > 150) & (V < 235)).astype(np.uint8) * 255
grey0 = cv2.morphologyEx(grey0, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
n, cc, st, _ = cv2.connectedComponentsWithStats(grey0)
grey = np.zeros((H, W), bool)
for x, y in NEUTRAL:
    if cc[y, x]: grey |= cc == cc[y, x]
    else: print('neutral seed misses grey', x, y)
land = ((colored | grey) & (board > 0)).astype(np.uint8) * 255
land = cv2.morphologyEx(land, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))   # drop dotted sea lines
land = cv2.morphologyEx(land, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
n, cc, st, _ = cv2.connectedComponentsWithStats(land)
for i in range(1, n):
    if st[i, cv2.CC_STAT_AREA] < 150: land[cc == i] = 0
inv = cv2.bitwise_not(land)
n, cc, st, _ = cv2.connectedComponentsWithStats(inv)
for i in range(1, n):
    x, y, w, h, a = st[i]
    if a < 4000 and x > 0 and y > 0: land[cc == i] = 255   # holes: digits, labels, icons
landb = land > 0

# --- sphere classification by colour, limited to spheres with a seed nearby
whiteish = (L > 205) & (S < 70)
fill = landb & ~whiteish & ~grey
yy, xx = np.mgrid[0:H, 0:W]
gn = [s[0] for s in SPHERES]
ref = {}
for g in gn:
    pts = [(s['x'], s['y']) for s in SEEDS if SPHERE_OF[s['id']] == g]
    samp = np.concatenate([lab[fill & ((xx - x) ** 2 + (yy - y) ** 2 < 70 ** 2)] for x, y in pts])
    med = np.median(samp, 0)
    ref[g] = np.median(samp[np.linalg.norm(samp - med, axis=1) < 15], 0)
dist = np.full((len(gn), H, W), 1e9, np.float32)
for k, g in enumerate(gn):
    near = np.zeros((H, W), bool)
    for s in SEEDS:
        if SPHERE_OF[s['id']] == g: near |= (xx - s['x']) ** 2 + (yy - s['y']) ** 2 < 330 ** 2
    df = lab - ref[g]
    d = np.sqrt(0.2 * df[..., 0] ** 2 + df[..., 1] ** 2 + df[..., 2] ** 2)
    dist[k][near] = d[near]
sph = np.argmin(dist, 0)
sphere = np.where(fill & (dist.min(0) < 30), sph, -1).astype(np.int32)
def grow(lbl, mask, iters=60):
    lbl = lbl.copy()
    for _ in range(iters):
        un = (lbl < 0) & mask
        if not un.any(): break
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            sh = np.roll(np.roll(lbl, dy, 0), dx, 1)
            take = un & (sh >= 0) & (lbl < 0)
            lbl[take] = sh[take]
    return lbl
landng = landb & ~grey
sphere = grow(sphere, landng)
for _ in range(3):
    votes = np.stack([cv2.blur((sphere == k).astype(np.float32), (9, 9)) for k in range(len(gn))])
    sphere = np.where(landng, np.argmax(votes, 0), -1)
sphere[grey] = -2
def absorb(lbl, keep_pts, max_area):
    # Small enclosed blobs with no seed take the most common label around them.
    for k in np.unique(lbl[lbl >= 0]):
        n, cc, st, _ = cv2.connectedComponentsWithStats((lbl == k).astype(np.uint8), connectivity=4)
        for i in range(1, n):
            if st[i, cv2.CC_STAT_AREA] > max_area: continue
            blob = cc == i
            if any(blob[y, x] for x, y in keep_pts.get(k, [])): continue
            ring = (cv2.dilate(blob.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0) & ~blob
            vals = lbl[ring]
            land_vals = vals[vals >= 0]
            if len(land_vals) < 0.6 * len(vals): continue   # coastal piece: leave it
            lbl[blob] = np.bincount(land_vals).argmax()
    return lbl
keep = {}
for s_ in SEEDS:
    keep.setdefault(gn.index(SPHERE_OF[s_['id']]), []).extend([(s_['x'], s_['y']), LABELS[s_['id']]])
sphere = absorb(sphere, keep, 6000)
np.save('sphere.npy', sphere); np.save('grey.npy', grey); np.save('land.npy', landb)
json.dump({g: [round(float(v)) for v in ref[g]] for g in gn}, open('sphere_lab.json', 'w'))

# --- territories inside each sphere: cheapest path, borders cost more
gray = L.astype(np.uint8)
tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
line = tophat > 10
dirty = cv2.dilate((line | whiteish).astype(np.uint8), np.ones((7, 7), np.uint8)) > 0
tid = {s['id']: i for i, s in enumerate(SEEDS)}
terr = np.full((H, W), -1, np.int32)
for k, g in enumerate(gn):
    sm_full = sphere == k
    seeds = [s for s in SEEDS if SPHERE_OF[s['id']] == g]
    ys, xs = np.nonzero(sm_full)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    sm = sm_full[y0:y1, x0:x1]
    cost = np.where(sm, 1.0 + 20.0 * line[y0:y1, x0:x1], np.inf)
    cys, cxs = np.nonzero(sm_full & ~dirty)
    costs = []
    for sd in seeds:
        starts = []
        for px, py in [(sd['x'], sd['y']), LABELS[sd['id']]] + EXTRA.get(sd['id'], []):
            d = (cxs - px) ** 2 + (cys - py) ** 2
            if len(d) and d.min() < 45 ** 2:
                starts += [(cys[j] - y0, cxs[j] - x0) for j in np.argsort(d)[:25]]
        if not starts: print('no start for', sd['id'])
        c, _ = MCP_Geometric(cost).find_costs(starts)
        costs.append(c)
    costs = np.stack(costs)
    reach = np.isfinite(costs.min(0))
    ids = np.array([tid[s['id']] for s in seeds])
    lbl = np.full(sm.shape, -1, np.int32)
    lbl[reach & sm] = ids[np.argmin(costs, 0)[reach & sm]]
    if (sm & ~reach).any():   # islands not reachable: whole island to the nearest seed
        n_, cc_ = cv2.connectedComponents((sm & ~reach).astype(np.uint8))
        for i in range(1, n_):
            ys_, xs_ = np.nonzero(cc_ == i)
            cx, cy = xs_.mean() + x0, ys_.mean() + y0
            dd = [min((cx - px) ** 2 + (cy - py) ** 2 for px, py in [(sd['x'], sd['y']), LABELS[sd['id']]] + EXTRA.get(sd['id'], [])) for sd in seeds]
            lbl[cc_ == i] = ids[int(np.argmin(dd))]
    sub = terr[y0:y1, x0:x1]; sub[sm] = lbl[sm]
# Hand fixes: (territory, x0, y0, x1, y1, only-from)
for to, x0, y0, x1, y1, frm in [('nigeria', 805, 785, 905, 845, 'ivorycoast')]:
    sub = terr[y0:y1, x0:x1]; sub[sub == tid[frm]] = tid[to]
keep_t = {tid[s_['id']]: [(s_['x'], s_['y']), LABELS[s_['id']]] for s_ in SEEDS}
terr = absorb(terr, keep_t, 6000)
np.save('terr.npy', terr)
for s in SEEDS:
    a = (terr == tid[s['id']]).sum()
    if a < 400: print('small', s['id'], a)

rng = np.random.default_rng(5)
cols = rng.integers(60, 255, (len(SEEDS), 3))
ov = (im * 0.35).astype(np.uint8)
for i in range(len(SEEDS)):
    m = terr == i; ov[m] = (cols[i] * 0.7 + im[m] * 0.3).astype(np.uint8)
ov[grey] = (150, 150, 150)
e = np.zeros((H, W), bool); e[:, 1:] |= terr[:, 1:] != terr[:, :-1]; e[1:] |= terr[1:] != terr[:-1]
ov[e & landb] = 255
for s in SEEDS:
    cv2.putText(ov, s['id'], (s['x'] - 25, s['y']), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 0, 0), 3)
    cv2.putText(ov, s['id'], (s['x'] - 25, s['y']), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255, 255, 255), 1)
cv2.imwrite('t_full.png', cv2.resize(ov, (1600, 1096)))
cv2.imwrite('t_nw.png', ov[0:700, 100:1150]); cv2.imwrite('t_ne.png', ov[0:700, 950:2000])
cv2.imwrite('t_sw.png', ov[650:1370, 300:1350]); cv2.imwrite('t_se.png', ov[600:1320, 1000:2000])
