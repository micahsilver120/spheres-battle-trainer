import cv2, numpy as np, json, math
from skimage.morphology import skeletonize
from seeds import SEEDS

data = json.load(open('sea_links.json'))
sea = data['sea']
for s in sea:  # hand fixes for bad snaps
    if s['id'] == 'coral': s.update(x=1010, y=468, r=25)
im = cv2.imread('board.png')
H, W = im.shape[:2]
hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
S = hsv[..., 1].astype(int); V = hsv[..., 2].astype(int)
terr = np.load('terr.npy'); sphere = np.load('sphere.npy')
landm = (sphere >= 0).astype(np.uint8)
near_land = cv2.dilate(landm, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))).astype(bool)
# white or light-blue dashes/dots on dark sea
light = ((V > 125) & (S < 90)) | ((V > 120) & (hsv[..., 0] > 95) & (hsv[..., 0] < 125))
board = np.zeros((H, W), np.uint8)
cv2.fillPoly(board, [np.array([(178, 20), (1086, 20), (1058, 610), (142, 610)])], 255)
board[300:612, 140:250] = 0; board[275:345, 150:235] = 0; board[455:505, 715:880] = 0
mask = light & (board > 0) & ~near_land
yy, xx = np.mgrid[0:H, 0:W]
ringzone = np.zeros((H, W), np.int32) - 1
for i, s in enumerate(sea):
    d = np.sqrt((xx - s['x']) ** 2 + (yy - s['y']) ** 2)
    ringzone[d < s['r'] + 5] = i
mask &= ringzone < 0
m8 = mask.astype(np.uint8)
m8 = cv2.morphologyEx(m8, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
n, cc, st, _ = cv2.connectedComponentsWithStats(m8)
for c in range(1, n):
    if st[c, cv2.CC_STAT_AREA] < 6: m8[cc == c] = 0
skel = skeletonize(m8 > 0)

# territory lookup for coast endpoints
coast_dist, idx = cv2.distanceTransformWithLabels((terr < 0).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
pix = np.zeros(idx.max() + 1, np.int32); pix[idx[terr >= 0]] = terr[terr >= 0]
nearest_terr = pix[idx]

def classify(x, y):
    """What is at (x, y): ('sea', i) / ('land', id) / None"""
    if 0 <= x < W and 0 <= y < H:
        if ringzone[y, x] >= 0: return ('sea', ringzone[y, x])
        if coast_dist[y, x] <= 7: return ('land', SEEDS[nearest_terr[y, x]][0])
    return None

def trace(x, y, dx, dy, max_steps=900):
    """Follow skeleton from (x,y) heading (dx,dy). Jumps gaps up to 9px within a 35° cone."""
    px, py = float(x), float(y)
    visited = set()
    for step in range(max_steps):
        hit = classify(int(round(px)), int(round(py)))
        if hit and step > 3: return hit, (px, py)
        best = None
        for rad in range(1, 10):
            cands = []
            for ox in range(-rad, rad + 1):
                for oy in range(-rad, rad + 1):
                    if max(abs(ox), abs(oy)) != rad: continue
                    qx, qy = int(round(px)) + ox, int(round(py)) + oy
                    if not (0 <= qx < W and 0 <= qy < H): continue
                    if (qx, qy) in visited: continue
                    hit = classify(qx, qy)
                    if not skel[qy, qx] and not (hit and rad <= 4): continue
                    L = math.hypot(ox, oy)
                    cosang = (ox * dx + oy * dy) / L
                    lim = 0.5 if rad <= 2 else 0.82
                    if cosang >= lim: cands.append((cosang, L, qx, qy))
            if cands:
                cands.sort(key=lambda c: (-c[0] + 0.02 * c[1]))
                best = cands[0]; break
        if best is None: return None, (px, py)
        _, L, qx, qy = best
        ndx, ndy = (qx - px) / L, (qy - py) / L
        dx, dy = 0.6 * dx + 0.4 * ndx, 0.6 * dy + 0.4 * ndy
        nrm = math.hypot(dx, dy); dx, dy = dx / nrm, dy / nrm
        for vx in range(-1, 2):
            for vy in range(-1, 2): visited.add((int(round(px)) + vx, int(round(py)) + vy))
        px, py = qx, qy
    return None, (px, py)

links = {}
paths = []
for i, s in enumerate(sea):
    # exit points: skeleton pixels just outside the ring zone
    ang_hits = []
    for a in np.linspace(0, 2 * np.pi, 180, endpoint=False):
        for rr in range(s['r'] + 5, s['r'] + 9):
            x = int(round(s['x'] + rr * math.cos(a))); y = int(round(s['y'] + rr * math.sin(a)))
            if 0 <= x < W and 0 <= y < H and skel[y, x]:
                ang_hits.append(a); break
    # group neighbouring angles into exits
    exits = []
    for a in sorted(ang_hits):
        if exits and a - exits[-1][-1] < 0.12: exits[-1].append(a)
        else: exits.append([a])
    if len(exits) > 1 and (exits[0][0] + 2 * np.pi - exits[-1][-1]) < 0.12:
        exits[0] = exits.pop() + exits[0]
    for ex in exits:
        a = math.atan2(np.mean(np.sin(ex)), np.mean(np.cos(ex)))
        x = s['x'] + (s['r'] + 6) * math.cos(a); y = s['y'] + (s['r'] + 6) * math.sin(a)
        hit, end = trace(x, y, math.cos(a), math.sin(a))
        key = None
        if hit:
            other = sea[hit[1]]['id'] if hit[0] == 'sea' else hit[1]
            if other != s['id']:
                key = tuple(sorted((s['id'], other)))
                links.setdefault(key, 0); links[key] += 1
        paths.append({'from': s['id'], 'angle': round(math.degrees(a)), 'to': key and (key[0] if key[1] == s['id'] else key[1]), 'end': [round(end[0]), round(end[1])]})
json.dump({'links': [list(k) + [v] for k, v in sorted(links.items())], 'paths': paths}, open('traced.json', 'w'), indent=1)
for k, v in sorted(links.items()): print(k, v)
print('dead ends:', [(p['from'], p['angle'], p['end']) for p in paths if not p['to']])

ov = (im * 0.55).astype(np.uint8)
ov[skel] = (0, 200, 255)
for k in links:
    pts = []
    for e in k:
        s = next((q for q in sea if q['id'] == e), None)
        if s: pts.append((s['x'], s['y']))
        else:
            sd = next(q for q in SEEDS if q[0] == e); pts.append((sd[3], sd[4]))
    cv2.line(ov, pts[0], pts[1], (80, 255, 80), 1, cv2.LINE_AA)
for s in sea:
    cv2.circle(ov, (s['x'], s['y']), s['r'], (0, 0, 255), 1)
    cv2.putText(ov, s['id'], (s['x'] - 14, s['y'] + 3), cv2.FONT_HERSHEY_SIMPLEX, 0.3, (255, 255, 255), 1)
big = cv2.resize(ov, None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
cv2.imwrite('T_w.png', big[0:700, 280:1300]); cv2.imwrite('T_sw.png', big[500:1240, 280:1300])
cv2.imwrite('T_e.png', big[0:700, 1100:2180]); cv2.imwrite('T_se.png', big[500:1240, 1100:2180])
