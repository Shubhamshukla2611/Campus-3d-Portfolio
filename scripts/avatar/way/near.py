# Leads the guide up the open steps of the library, and brings him close to the visitor where the walk begins and at the stops.
# python near.py <folder with cams.json and heights.bin from heights.mjs> <walkway.json before> <walkway.json after>, in the project folder
import json, subprocess, sys
import numpy as np
folder, before, after = sys.argv[1:4]
walk = json.load(open(before)); way = np.array(walk['way']).reshape(-1, 2) / 100; n = len(way); S = np.arange(n) / 10
code = "import('./src/data/route.js').then(r=>{const o=[];for(let i=0;i<%d;i++){const a=[],s={set:(...v)=>a.push(...v)};r.sampleCamera(i/10,s,s);o.push(a)}console.log(JSON.stringify(o))})" % n
cam = np.array(json.loads(subprocess.run(['node', '--input-type=module', '-e', code], capture_output=True, text=True, check=True).stdout))
eye = cam[:, [0, 2]]; look = cam[:, [3, 5]] - eye; look /= np.linalg.norm(look, axis=1)[:, None]; side = np.stack([-look[:, 1], look[:, 0]], 1)

# In front of the potted plants, not behind them
library = {20.0: (-2.9, -203.3), 20.1: (-2.9, -204.9), 20.2: (-3.1, -206.6), 20.3: (-3.7, -208.3), 20.4: (-4.9, -209.9), 20.5: (-6.6, -211.2), 20.6: (-8.4, -212.3), 20.7: (-10.2, -213.2), 20.8: (-12.0, -214.0), 20.9: (-13.8, -214.7), 21.0: (-15.5, -215.1), 21.1: (-17.3, -215.4), 21.2: (-19.0, -215.65),
    23.4: (-22.2, -228.0), 23.5: (-20.1, -227.5), 23.6: (-18.0, -227.0), 23.7: (-15.9, -226.6), 23.8: (-13.8, -226.35), 23.9: (-11.7, -226.2), 24.0: (-9.8, -226.2), 24.1: (-8.2, -226.4), 24.2: (-6.9, -226.8), 24.3: (-5.8, -227.4), 24.4: (-4.95, -228.2), 24.5: (-4.3, -229.2), 24.6: (-3.75, -230.3), 24.7: (-3.3, -231.4), 24.8: (-2.95, -232.5), 24.9: (-2.4, -233.6), 25.0: (-1.85, -234.6), 25.1: (-1.5, -235.6), 25.2: (-1.4, -236.6), 25.3: (-1.4, -237.6), 25.4: (-1.5, -238.6), 25.5: (-1.65, -239.6), 25.6: (-1.75, -240.5), 25.7: (-1.86, -241.4), 25.8: (-1.86, -242.2), 25.9: (-1.85, -242.9), 26.0: (-1.83, -243.5)}
# To the menu below the bridge, then up the steps
canteen = {29.4: (-1.3, -304.5), 29.5: (-1.5, -305.9), 29.6: (-1.7, -307.1), 29.7: (-1.9, -308.1), 29.8: (-2.1, -308.9), 29.9: (-2.3, -309.5), 30.0: (-2.6, -310.0), 30.1: (-2.85, -310.25), 30.2: (-3.02, -310.4), 30.3: (-3.12, -310.47), 30.4: (-3.18, -310.5), 30.5: (-3.12, -310.6), 30.6: (-2.6, -311.5), 30.7: (-1.6, -314.1), 30.8: (-.85, -317.4), 30.9: (0, -320.8), 31.0: (1.2, -324.1),
    31.1: (2.9, -327.2), 31.2: (4.5, -330.4), 31.3: (4.9, -333.8), 31.4: (3.6, -336.9), 31.5: (1.5, -339.5), 31.6: (.1, -342.0), 31.7: (-.6, -344.4)}
# Along the path with the projects he keeps a few metres ahead
path = {s / 10: (eye[s, 0] * .9, max(eye[s, 1] - 6.4, -203)) for s in range(153, 200)}
fixed = {**library, **canteen, **path}
for s, p in fixed.items(): way[round(s * 10)] = p

# from, to: where he is all the way near; before, after: screens it takes him to come and to go; metres ahead and to the right
near = [(-1, 0, .7, .7, 4.7, 1.75), (3.3, 3.45, .5, .3, 5.4, -2.1), (4.0, 4.2, .35, .4, 5.9, 1.7), (6.75, 7.25, .6, .4, 6.4, -2.5),
        (15.45, 15.65, .4, .35, 5.9, 1.8), (16.25, 16.45, .35, .35, 5.9, -1.8), (17.05, 17.25, .35, .35, 5.9, 1.8), (17.85, 18.05, .35, .4, 5.9, -1.8), (19.45, 19.65, .5, .3, 5.9, -1.8),
        (26.3, 26.5, .4, .4, 5.9, -1.8), (36.65, 36.85, .4, .4, 5.9, 1.7)]
rel = way - eye; ahead, right = (rel * look).sum(1), (rel * side).sum(1)
ease = lambda t: (lambda x: x * x * (3 - 2 * x))(np.clip(t, 0, 1))
touched = np.zeros(n, bool)
for a, b, come, go, far, across in near:
    w = ease((S - a + come) / come) * ease((b + go - S) / go)
    ahead += (far - ahead) * w; right += (across - right) * w; touched |= w > 0
way = np.where(touched[:, None], eye + look * ahead[:, None] + side * right[:, None], way)
for s in fixed: touched[round(s * 10)] = True

# The ground under the new parts of the way
cams = np.array(json.load(open(folder + '/cams.json'))); raw = np.fromfile(folder + '/heights.bin', 'u1').reshape(len(cams), 256, 256, 2).astype(float); H = (raw[..., 0] * 256 + raw[..., 1]) / 400 - 20
turn = cams[:, [4, 6]] - cams[:, [1, 3]]; centre = cams[:, [1, 3]] + turn / np.linalg.norm(turn, axis=1)[:, None] * 5
def ground(s, p):
    if -203.5 < p[1] < -107 and abs(p[0]) < 3.7: return .04 # the paving of the path
    i = min(round(s * 10), len(cams) - 1); col, row = int((p[0] - centre[i, 0] + 11) / 22 * 256), int((centre[i, 1] + 11 - p[1]) / 22 * 256)
    return H[i, row, col] if 0 <= col < 256 and 0 <= row < 256 else np.nan
def at(s):
    t = min(s * 10, n - 1.001); i = int(t); u = t - i; a, b, c, d = (way[min(max(k, 0), n - 1)] for k in (i - 1, i, i + 1, i + 2))
    return .5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3)
runs = []; k = 0
while k < n:
    if touched[k]:
        j = k
        while j + 1 < n and touched[j + 1]: j += 1
        runs.append((max(k - 1, 0) / 10, min(j + 1, n - 1) / 10)); k = j
    k += 1
old = walk['ground']; new = [g for g in old if not any(a <= g[0] <= b for a, b in runs)]
for a, b in runs:
    pts = [(round(s, 3), round(float(ground(s, at(s))), 2)) for s in np.arange(a, b + .001, .005)]; pts = [p for p in pts if p[1] == p[1] and p[1] > -5]
    keep = [pts[0]]
    for p, q in zip(pts, pts[1:]):
        if abs(q[1] - p[1]) > .02 or abs(q[1] - keep[-1][1]) > .03:
            if keep[-1] != p: keep.append(p)
            keep.append(q)
    keep.append(pts[-1]); new += [list(p) for p in keep]
    print('ground', a, b, 'from', min(p[1] for p in pts), 'to', max(p[1] for p in pts), len(keep))
new.sort()
walk['way'] = np.round(way * 100).astype(int).ravel().tolist(); walk['ground'] = [[float(a), float(b)] for a, b in new]
json.dump(walk, open(after, 'w'), separators=(',', ':'))
step = np.linalg.norm(np.diff(way, axis=0), axis=1); back = (np.diff(way, axis=0) * look[:-1]).sum(1)
dist = np.linalg.norm(way - eye, axis=1)
print('slowest', [(S[i], round(step[i], 2)) for i in np.argsort(step)[:8]]); print('fastest', [(S[i], round(step[i], 2)) for i in np.argsort(-step)[:8]])
print('closest', [(S[i], round(dist[i], 2)) for i in np.argsort(dist)[:8]])
print('jumps', [(p[0], p[1], q[1]) for p, q in zip(new, new[1:]) if abs(q[1] - p[1]) > .32])
