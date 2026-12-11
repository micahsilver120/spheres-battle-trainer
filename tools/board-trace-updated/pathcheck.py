import cv2, numpy as np, json, sys
from skimage.graph import MCP_Geometric
im = cv2.imread('work.png'); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
land = np.load('land.npy'); H, W = land.shape
seas = json.load(open('seas_found.json'))
s, v = hsv[..., 1].astype(int), hsv[..., 2].astype(int)
white = ((s < 50) & (v > 190)); wd = cv2.dilate(white.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
yy, xx = np.mgrid[0:H, 0:W]
base = np.where(wd, 1.0, 30.0); base[cv2.dilate(land.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)] = np.inf
pairs = [tuple(map(int, p.split('-'))) for p in sys.argv[1:]]
for a, b in pairs:
    cost = base.copy()
    for k, (x, y, r, _) in enumerate(seas):
        if k not in (a, b): cost[((xx - x) ** 2 + (yy - y) ** 2) < (r + 4) ** 2] = np.inf
    xa, ya, ra, _ = seas[a]; xb, yb, rb, _ = seas[b]
    ang = np.linspace(0, 2 * np.pi, 90, endpoint=False)
    st = [(int(ya + (ra + 4) * np.sin(t)), int(xa + (ra + 4) * np.cos(t))) for t in ang]
    en = [(int(yb + (rb + 4) * np.sin(t)), int(xb + (rb + 4) * np.cos(t))) for t in ang]
    st = [p for p in st if 0 <= p[0] < H and 0 <= p[1] < W and np.isfinite(cost[p])]
    en = [p for p in en if 0 <= p[0] < H and 0 <= p[1] < W and np.isfinite(cost[p])]
    m = MCP_Geometric(cost); c, _ = m.find_costs(st, en)
    e = min(en, key=lambda p: c[p]); path = m.traceback(e)
    path = [p for p in path if ((p[1] - xa) ** 2 + (p[0] - ya) ** 2) > (ra + 6) ** 2 and ((p[1] - xb) ** 2 + (p[0] - yb) ** 2) > (rb + 6) ** 2]
    vals = np.array([wd[p] for p in path])
    # longest dark run (gap) along the path
    gap = run = 0
    for t in vals:
        run = 0 if t else run + 1; gap = max(gap, run)
    print(f'{a}-{b}: path {len(path)} white {vals.mean():.2f} longest gap {gap}')
