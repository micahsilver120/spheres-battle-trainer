import cv2, numpy as np, json
from seeds import SEEDS

SEA = [  # id, name, x, y, r (hand-read, refined below), wrap tag
  ('npac_w', 'North Pacific', 184, 123, 26, 'A'),
  ('epac', 'Eastern Pacific', 192, 201, 12, 'B'),
  ('spac', 'South Pacific', 256, 344, 18, 'C'),
  ('gulf', 'Gulf of Mexico', 291, 240, 12, None),
  ('carib', 'Caribbean Sea', 306, 294, 13, None),
  ('watl', 'Western Atlantic', 364, 193, 18, None),
  ('natl', 'North Atlantic', 432, 73, 16, None),
  ('biscay', 'Bay of Biscay', 448, 118, 14, None),
  ('north', 'North Sea', 508, 67, 12, None),
  ('matl', 'Mid Atlantic', 428, 253, 14, None),
  ('eqatl', 'Equatorial Atlantic', 400, 309, 15, None),
  ('satl', 'South Atlantic', 478, 420, 25, None),
  ('fsatl', 'Southern Atlantic', 380, 582, 26, None),
  ('wmed', 'Western Mediterranean', 514, 221, 16, None),
  ('emed', 'Eastern Mediterranean', 601, 231, 16, None),
  ('cape', 'Cape of Good Hope', 628, 550, 24, None),
  ('wind', 'Western Indian Ocean', 692, 424, 22, None),
  ('arab', 'Arabian Sea', 750, 328, 28, None),
  ('bengal', 'Bay of Bengal', 856, 302, 14, None),
  ('eind', 'Eastern Indian Ocean', 872, 448, 22, None),
  ('scs', 'South China Sea', 944, 320, 13, None),
  ('timor', 'Timor Sea', 962, 431, 14, None),
  ('coral', 'Coral Sea', 1010, 468, 25, 'C'),  # keep hand reading
  ('saus', 'Southern Ocean', 910, 549, 14, None),
  ('phil', 'Philippine Sea', 986, 241, 15, 'B'),
  ('npac_e', 'North Pacific', 1000, 71, 18, 'A'),
]

im = cv2.imread('board.png')
H, W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
S = hsv[..., 1].astype(int); V = hsv[..., 2].astype(int)
terr = np.load('terr.npy'); sphere = np.load('sphere.npy')
landm = sphere >= 0
white = (V > 135) & (S < 60) & ~cv2.dilate(landm.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)

# ---- refine circle centres/radii: maximise white coverage of the ring -------
def ring_score(x, y, r):
    t = np.linspace(0, 2 * np.pi, 90, endpoint=False)
    xs = np.clip(np.round(x + r * np.cos(t)).astype(int), 0, W - 1)
    ys = np.clip(np.round(y + r * np.sin(t)).astype(int), 0, H - 1)
    wd = cv2.dilate(white.astype(np.uint8), np.ones((2, 2), np.uint8))
    return wd[ys, xs].mean()
wd = cv2.dilate(white.astype(np.uint8), np.ones((2, 2), np.uint8))
t = np.linspace(0, 2 * np.pi, 90, endpoint=False)
sea = []
for sid, name, x, y, r, tag in SEA:
    best = (-1, x, y, r)
    for rr in range(max(8, r - 6), r + 7):
        for dy in range(-18, 19):
            for dx in range(-18, 19):
                cx, cy = x + dx, y + dy
                xs = np.round(cx + rr * np.cos(t)).astype(int); ys = np.round(cy + rr * np.sin(t)).astype(int)
                ok = (xs >= 0) & (xs < W) & (ys >= 0) & (ys < H)
                sc = wd[ys[ok], xs[ok]].sum() / 90.0
                if sc > best[0]: best = (sc, cx, cy, rr)
    sc, cx, cy, rr = best
    moved = ((cx - x) ** 2 + (cy - y) ** 2) ** .5
    print(f'{sid:8s} ({x},{y},{r}) -> ({cx},{cy},{rr}) score {sc:.2f} moved {moved:.0f}')
    sea.append({'id': sid, 'name': name, 'x': cx, 'y': cy, 'r': rr, 'wrap': tag, 'score': round(sc, 2)})

# ---- dashed lines: remove rings, join dashes, find what each line touches ---
lines = white.copy()
for s in sea:
    cv2.circle(lines.view(np.uint8), (s['x'], s['y']), s['r'], 0, 5)
lines_u = lines.astype(np.uint8) * 255
board = np.zeros((H, W), np.uint8)
cv2.fillPoly(board, [np.array([(176, 18), (1088, 18), (1060, 612), (140, 612)])], 255)
lines_u &= board
lines_u[300:612, 140:250] = 0; lines_u[275:345, 150:235] = 0; lines_u[455:505, 715:880] = 0
joined = cv2.dilate(lines_u, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
n, cc, st, _ = cv2.connectedComponentsWithStats(joined)
terr_d = terr.copy()
land_near = cv2.dilate((terr >= 0).astype(np.uint8), np.ones((7, 7), np.uint8)).astype(bool)
# nearest territory label for coastal pixels
_, idx = cv2.distanceTransformWithLabels((terr < 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
pix = np.zeros(idx.max() + 1, np.int32); pix[idx[terr >= 0]] = terr[terr >= 0]
nearest_terr = pix[idx]
links, multi = set(), []
yy, xx = np.mgrid[0:H, 0:W]
for c in range(1, n):
    if st[c, cv2.CC_STAT_AREA] < 25: continue
    m = cc == c
    touches = set()
    for s in sea:
        ring = (np.abs(np.sqrt((xx - s['x']) ** 2 + (yy - s['y']) ** 2) - s['r']) < 6)
        if (m & ring).sum() >= 3: touches.add(s['id'])
    coast = m & land_near
    if coast.sum() >= 3:
        labs, cnt = np.unique(nearest_terr[coast], return_counts=True)
        for l, k in zip(labs, cnt):
            if k >= 3: touches.add(SEEDS[l][0])
    ys_, xs_ = np.nonzero(m)
    info = {'comp': c, 'touches': sorted(touches), 'bbox': [int(xs_.min()), int(ys_.min()), int(xs_.max()), int(ys_.max())], 'area': int(st[c, cv2.CC_STAT_AREA])}
    if len(touches) == 2:
        links.add(tuple(sorted(touches)))
    elif len(touches) > 2 or len(touches) == 1:
        multi.append(info)
json.dump({'sea': sea, 'auto_links': sorted(links), 'review': multi}, open('sea_links.json', 'w'), indent=1)
print(len(links), 'clean links;', len(multi), 'components to review')
for l in sorted(links): print('  ', l)
for m_ in multi: print('REVIEW', m_)

ov = (im * 0.6).astype(np.uint8)
ov[joined > 0] = (0, 255, 255)
for s in sea:
    cv2.circle(ov, (s['x'], s['y']), s['r'], (0, 0, 255), 2)
    cv2.putText(ov, s['id'], (s['x'] - 15, s['y'] + 4), cv2.FONT_HERSHEY_SIMPLEX, 0.35, (255, 255, 255), 1)
cv2.imwrite('links_full.png', ov)
