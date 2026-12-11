import cv2, numpy as np, json
from seeds import SEEDS, NEUTRAL

im = cv2.imread('board.png')
H, W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
lab = cv2.cvtColor(im, cv2.COLOR_BGR2LAB).astype(np.float32)
S = hsv[..., 1].astype(int); V = hsv[..., 2].astype(int)
L = lab[..., 0]

board = np.zeros((H, W), np.uint8)
cv2.fillPoly(board, [np.array([(176, 18), (1088, 18), (1060, 612), (140, 612)])], 255)
board[300:612, 140:250] = 0  # legend panel
board[275:345, 150:235] = 0  # hourglass
board[455:505, 715:880] = 0  # title logo

colored = (S > 35) & (V > 75)
grey0 = ((S < 30) & (V > 150) & (V < 230) & (board > 0)).astype(np.uint8) * 255
grey0 = cv2.morphologyEx(grey0, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
n, cc, stats, _ = cv2.connectedComponentsWithStats(grey0)
grey = np.zeros((H, W), bool)
for nm, x, y in NEUTRAL:
    i = cc[y, x]
    if i: grey |= cc == i
np.save('grey.npy', grey)
land = ((colored | grey) & (board > 0)).astype(np.uint8) * 255
land = cv2.morphologyEx(land, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
land = cv2.morphologyEx(land, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
n, cc, stats, _ = cv2.connectedComponentsWithStats(land)
for i in range(1, n):
    if stats[i, cv2.CC_STAT_AREA] < 40:
        land[cc == i] = 0
inv = cv2.bitwise_not(land)
n, cc, stats, _ = cv2.connectedComponentsWithStats(inv)
WATER = [(630, 164), (615, 160), (692, 166), (688, 150)]  # Black Sea, Caspian Sea: inland water, keep as water
water_cc = {cc[y, x] for x, y in WATER}
for i in range(1, n):
    x, y, w, h, a = stats[i]
    if a < 900 and x > 0 and y > 0 and i not in water_cc:
        land[cc == i] = 255  # holes from white digits
landb = land > 0

# ---- 1. sphere colour classification --------------------------------------
whiteish = (L > 200) & (S < 60)
fill = landb & ~whiteish
groups = {}
for sd in SEEDS:
    groups.setdefault(sd[2], []).append((sd[3], sd[4]))
for nm, x, y in NEUTRAL:
    groups.setdefault('x', []).append((x, y))
yy, xx = np.mgrid[0:H, 0:W]
ref, centers = {}, {}
for g, pts in groups.items():
    samples = []
    for x, y in pts:
        m = fill & ((xx - x) ** 2 + (yy - y) ** 2 < 14 ** 2)
        samples.append(lab[m])
    ref[g] = np.median(np.concatenate(samples), axis=0)
    centers[g] = pts
gnames = list(groups)
dist = np.full((len(gnames), H, W), 1e9, np.float32)
for k, g in enumerate(gnames):
    d = np.sqrt(((lab - ref[g]) ** 2).sum(-1))
    # only spheres with a seed nearby can claim a pixel
    near = np.zeros((H, W), bool)
    for x, y in centers[g]:
        near |= (xx - x) ** 2 + (yy - y) ** 2 < 150 ** 2
    dist[k][near] = d[near]
sph = np.argmin(dist, 0)
sph_ok = fill & (np.min(dist, 0) < 45)
sphere = np.full((H, W), -1, np.int32)
sphere[sph_ok] = sph[sph_ok]
# fill unassigned land (text, lines) from nearest assigned pixel
def grow(labels, mask, iters=40):
    labels = labels.copy()
    for _ in range(iters):
        un = (labels < 0) & mask
        if not un.any(): break
        for dy, dx in ((0, 1), (1, 0), (0, -1), (-1, 0)):
            sh = np.roll(np.roll(labels, dy, 0), dx, 1)
            take = un & (sh >= 0) & (labels < 0)
            labels[take] = sh[take]
    return labels
sphere = grow(sphere, landb)
# mode filter to clean speckle
for _ in range(2):
    votes = np.zeros((len(gnames), H, W), np.float32)
    for k in range(len(gnames)):
        votes[k] = cv2.blur((sphere == k).astype(np.float32), (5, 5))
    best = np.argmax(votes, 0)
    sphere = np.where(landb, best, -1)
xk0 = gnames.index('x')
sphere[(sphere == xk0) & ~grey] = -1
sphere[grey & landb] = xk0
sphere = grow(sphere, landb)
# --- targeted fixes where two sphere colours are too close in the photo -------
G = {g: i for i, g in enumerate(gnames)}
def force(g, x0, y0, x1, y1, only=None):
    sub = sphere[y0:y1, x0:x1]
    m = (sub >= 0) if only is None else np.isin(sub, [G[o] for o in only])
    sub[m] = G[g]
force('can', 176, 18, 335, 127, only=['usa'])
force('can', 176, 18, 440, 60, only=['usa'])   # 49th parallel: north of it is Canada
force('sea', 845, 318, 905, 385, only=['ind'])  # Sumatra
force('jpn', 966, 115, 1030, 265, only=['ind', 'chn'])  # Japanese islands
# --- fill dark notches (capital name boxes) inside a single sphere -----------
inland_water = np.isin(cc, list(water_cc)) if water_cc else np.zeros_like(landb)
for win, thr in ((15, 0.62), (15, 0.62), (31, 0.5), (31, 0.5)):
    holes = (sphere < 0) & (board > 0)
    for k, g in enumerate(gnames):
        frac = cv2.blur((sphere == k).astype(np.float32), (win, win))
        fillme = holes & (frac > thr) & (L < 90) & ~inland_water
        sphere[fillme] = k
        landb |= fillme
np.save('sphere.npy', sphere); json.dump(gnames, open('gnames.json', 'w'))

# ---- 2. territories inside each sphere: cheapest-path growth ----------------
from skimage.graph import MCP_Geometric
from helpers import HELPERS
gray = L.astype(np.uint8)
tophat = cv2.morphologyEx(gray, cv2.MORPH_TOPHAT, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
line = tophat > 8
terr = np.full((H, W), -1, np.int32)
tid = {s[0]: i for i, s in enumerate(SEEDS)}
report = []
for k, g in enumerate(gnames):
    if g == 'x':
        continue
    smask = sphere == k
    seeds = [s for s in SEEDS if s[2] == g]
    ys_, xs_ = np.nonzero(smask)
    y0, y1, x0, x1 = ys_.min(), ys_.max() + 1, xs_.min(), xs_.max() + 1
    dirty = cv2.dilate((line | whiteish).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
    cys, cxs = np.nonzero(smask & ~dirty)
    sm = smask[y0:y1, x0:x1]
    cost = np.where(sm, 1.0 + 14.0 * line[y0:y1, x0:x1], np.inf)
    costs = []
    for sd in seeds:
        pts = [(sd[3], sd[4])] + HELPERS.get(sd[0], [])
        starts = []
        for (x, y) in pts:
            d = (cxs - x) ** 2 + (cys - y) ** 2
            if len(d) and d.min() < 22 ** 2:
                for j in np.argsort(d)[:12]:
                    starts.append((cys[j] - y0, cxs[j] - x0))
            else:
                d = (xs_ - x) ** 2 + (ys_ - y) ** 2
                j = np.argmin(d)
                if d[j] > 15 ** 2: report.append(f'{sd[0]}: point {(x, y)} is {int(d[j] ** .5)}px from sphere')
                starts.append((ys_[j] - y0, xs_[j] - x0))
        m = MCP_Geometric(cost)
        c, _ = m.find_costs(starts)
        costs.append(c)
    costs = np.stack(costs)
    best = np.argmin(costs, 0)
    reach = np.isfinite(costs.min(0))
    lbl = np.full(sm.shape, -1, np.int32)
    ids = np.array([tid[sd[0]] for sd in seeds])
    lbl[reach & sm] = ids[best[reach & sm]]
    # unreachable pieces (islands): nearest labelled pixel
    if (sm & ~reach).any():
        seeded = lbl >= 0
        _, idx = cv2.distanceTransformWithLabels((~seeded).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
        pix = np.zeros(idx.max() + 1, np.int32)
        pix[idx[seeded]] = lbl[seeded]
        near = pix[idx]
        fm = sm & ~reach
        lbl[fm] = near[fm]
    sub = terr[y0:y1, x0:x1]
    sub[sm] = lbl[sm]
    for sd in seeds:
        if not (terr == tid[sd[0]]).any(): report.append(f'{sd[0]} got no pixels')
np.save('terr.npy', terr)
print('\n'.join(report))

rng = np.random.default_rng(3)
cols = rng.integers(60, 255, (len(SEEDS), 3))
ov = (im * 0.3).astype(np.uint8)
for i in range(len(SEEDS)):
    m = terr == i
    ov[m] = (cols[i] * 0.75 + im[m] * 0.25).astype(np.uint8)
xk = gnames.index('x')
ov[sphere == xk] = (150, 150, 150)
edges = np.zeros((H, W), bool)
edges[:, 1:] |= terr[:, 1:] != terr[:, :-1]
edges[1:, :] |= terr[1:, :] != terr[:-1, :]
ov[edges & landb] = (255, 255, 255)
big = cv2.resize(ov, None, fx=2, fy=2, interpolation=cv2.INTER_NEAREST)
for s in SEEDS:
    cv2.putText(big, s[0], (s[3] * 2 - 14, s[4] * 2), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (0, 0, 0), 3)
    cv2.putText(big, s[0], (s[3] * 2 - 14, s[4] * 2), cv2.FONT_HERSHEY_SIMPLEX, 0.42, (255, 255, 255), 1)
cv2.imwrite('t_full.png', ov)
cv2.imwrite('t_w.png', big[0:700, 300:1300]); cv2.imwrite('t_e.png', big[0:700, 1100:2180])
cv2.imwrite('t_s.png', big[500:1240, 400:1500]); cv2.imwrite('t_se.png', big[480:1200, 1500:2180])
