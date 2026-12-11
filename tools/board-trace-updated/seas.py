import cv2, numpy as np, json
im = cv2.imread('work.png'); hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
land = np.load('land.npy'); H, W = land.shape
white = ((hsv[..., 1] < 45) & (hsv[..., 2] > 200) & ~cv2.dilate(land.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool)).astype(np.uint8)
white[930:1300, 70:275] = 0; white[1030:1130, 1250:1500] = 0
cv2.imwrite('white.png', white * 255)
# ring score: fraction of angles with white within +-2px of radius r
ang = np.linspace(0, 2 * np.pi, 180, endpoint=False)
wd = cv2.dilate(white, np.ones((3, 3), np.uint8))
best = []
blur = cv2.GaussianBlur(white.astype(np.float32), (0, 0), 3)
cands = cv2.HoughCircles((white * 255).astype(np.uint8), cv2.HOUGH_GRADIENT, dp=1.5, minDist=40, param1=100, param2=18, minRadius=22, maxRadius=90)
found = []
for x, y, r in (cands[0] if cands is not None else []):
    # refine around the Hough guess
    bestc = None
    for dx in range(-4, 5, 2):
        for dy in range(-4, 5, 2):
            for dr in range(-4, 5, 1):
                cx, cy, rr = x + dx, y + dy, r + dr
                xs = (cx + rr * np.cos(ang)).astype(int); ys = (cy + rr * np.sin(ang)).astype(int)
                ok = (xs >= 0) & (xs < W) & (ys >= 0) & (ys < H)
                if ok.sum() < 90: continue
                sc = wd[ys[ok], xs[ok]].mean()
                if bestc is None or sc > bestc[3]: bestc = (cx, cy, rr, sc)
    if bestc and bestc[3] > 0.45: found.append(bestc)
# dedupe
found.sort(key=lambda c: -c[3]); keep = []
for c in found:
    if all((c[0] - k[0]) ** 2 + (c[1] - k[1]) ** 2 > (max(c[2], k[2])) ** 2 for k in keep): keep.append(c)
keep.sort(key=lambda c: (c[0], c[1]))
ov = im.copy()
for i, (x, y, r, sc) in enumerate(keep):
    cv2.circle(ov, (int(x), int(y)), int(r), (0, 0, 255), 2)
    cv2.putText(ov, str(i), (int(x) - 8, int(y) + 6), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (0, 255, 255), 2)
cv2.imwrite('seas_ov.png', cv2.resize(ov, (1600, 1096)))
json.dump([[round(float(x)), round(float(y)), round(float(r)), round(float(s), 2)] for x, y, r, s in keep], open('seas_found.json', 'w'))
print(len(keep)); print([(i, round(float(x)), round(float(y)), round(float(r)), round(float(s), 2)) for i, (x, y, r, s) in enumerate(keep)])
