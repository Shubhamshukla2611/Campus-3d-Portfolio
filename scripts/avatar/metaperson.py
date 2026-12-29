# Makes the guide from a MetaPerson GLB: python metaperson.py model.glb ../../public/models/avatar.glb
# Same skeleton as build.py: 21 bones, at rest in line with the world axes, arms down, feet under the body.
import io, json, struct, sys
import numpy as np
from PIL import Image
from mhlib import GLB

raw = open(sys.argv[1], 'rb').read()
size = struct.unpack('<I', raw[12:16])[0]
J = json.loads(raw[20:20 + size])
START = 28 + size
KIND = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def read(i):
    a = J['accessors'][i]; n = WIDE[a['type']]; t = np.dtype('<' + KIND[a['componentType']])
    out = np.zeros((a['count'], n), t)
    def part(view, offset, count, t, n):
        v = J['bufferViews'][view]; o = START + v.get('byteOffset', 0) + offset; step = v.get('byteStride', t.itemsize * n)
        return np.ndarray((count, n), t, raw, o, (step, t.itemsize)).copy()
    if 'bufferView' in a: out = part(a['bufferView'], a.get('byteOffset', 0), a['count'], t, n)
    if 'sparse' in a:
        s = a['sparse']; it = np.dtype('<' + KIND[s['indices']['componentType']])
        at = part(s['indices']['bufferView'], s['indices'].get('byteOffset', 0), s['count'], it, 1)[:, 0]
        out[at] = part(s['values']['bufferView'], s['values'].get('byteOffset', 0), s['count'], t, n)
    return out.astype(float) / np.iinfo(t).max if a.get('normalized') else out

def axis(u, a):
    u = np.array(u, float); u /= np.linalg.norm(u); K = np.array([[0, -u[2], u[1]], [u[2], 0, -u[0]], [-u[1], u[0], 0]])
    return np.eye(3) + np.sin(a) * K + (1 - np.cos(a)) * K @ K
def turn(a, b):  # the shortest turn from direction a to b
    a = a / np.linalg.norm(a); b = np.array(b, float) / np.linalg.norm(b); c = np.cross(a, b)
    return axis(c, np.arctan2(np.linalg.norm(c), a @ b)) if np.linalg.norm(c) > 1e-9 else np.eye(3)
Y = [0, 1, 0]

# --- The skeleton as it came, standing with its arms out ---
skin = J['skins'][0]
names = [J['nodes'][k]['name'].replace('mixamorig:', '') for k in skin['joints']]
index = {n: i for i, n in enumerate(names)}
binds = read(skin['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float)
at = np.linalg.inv(binds)[:, :3, 3]
P = lambda n: at[index[n]]

# --- The 21 bones, and which of the old ones go into each ---
BONES = {'hips': 'Hips', 'spine': 'Spine', 'chest': 'Spine1', 'neck': 'Neck', 'head': 'Head'}
PARENT = {'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck'}
for s, side in (('L', 'Left'), ('R', 'Right')):
    BONES.update({f'{n}{s}': side + o for n, o in (('shoulder', 'Shoulder'), ('arm', 'Arm'), ('fore', 'ForeArm'), ('hand', 'Hand'), ('thigh', 'UpLeg'), ('shin', 'Leg'), ('foot', 'Foot'), ('toes', 'ToeBase'))})
    PARENT.update({f'shoulder{s}': 'chest', f'arm{s}': f'shoulder{s}', f'fore{s}': f'arm{s}', f'hand{s}': f'fore{s}', f'thigh{s}': 'hips', f'shin{s}': f'thigh{s}', f'foot{s}': f'shin{s}', f'toes{s}': f'foot{s}'})
NAMES = list(BONES); NI = {n: i for i, n in enumerate(NAMES)}; BACK = {o: n for n, o in BONES.items()}
def owner(n):
    if n in BACK: return BACK[n]
    if n == 'Spine2': return 'chest'
    if n.endswith('Eye') or n.startswith('HeadTop'): return 'head'
    s = 'L' if n.startswith('Left') else 'R'
    return ('hand' if 'Hand' in n else 'toes') + s
into = np.zeros((len(names), len(NAMES)))
for i, n in enumerate(names): into[i, NI[owner(n)]] = 1

# --- Standing at ease ---
R = {n: np.eye(3) for n in NAMES}
fingers = {}  # old joint: turn and place, with the arms still out
for s, side, x in (('L', 'Left', 1), ('R', 'Right', -1)):
    upper = turn(P(side + 'ForeArm') - P(side + 'Arm'), [x * .2, -1, -.03])
    R[f'shoulder{s}'] = turn(P(side + 'Arm') - P(side + 'Shoulder'), upper @ (P(side + 'Arm') - P(side + 'Shoulder')) * .12 + (P(side + 'Arm') - P(side + 'Shoulder')) * .88)
    R[f'arm{s}'] = upper
    lower = turn(upper @ (P(side + 'Hand') - P(side + 'ForeArm')), [x * .04, -1, .22]) @ upper
    # avatar.js turns the palms in by these angles
    R[f'fore{s}'] = axis(Y, x * .4) @ lower
    R[f'hand{s}'] = axis(Y, x * 1.05) @ lower
    R[f'thigh{s}'] = turn(P(side + 'Leg') - P(side + 'UpLeg'), [x * .045, -1, .02])
    R[f'shin{s}'] = turn(P(side + 'Foot') - P(side + 'Leg'), [x * .03, -1, -.04])
    f = P(side + 'ToeBase') - P(side + 'Foot')
    R[f'foot{s}'] = R[f'toes{s}'] = axis(Y, x * .06 - np.arctan2(f[0], f[2]))
    for finger, bend in (('Index', 13), ('Middle', 17), ('Ring', 20), ('Pinky', 23), ('Thumb', 7)):
        Q, place = np.eye(3), P(f'{side}Hand{finger}1')
        for k in range(1, 5):
            n = f'{side}Hand{finger}{k}'
            if k > 1: place = place + Q @ (P(n) - P(f'{side}Hand{finger}{k - 1}'))
            if k < 4:
                along = Q @ (P(f'{side}Hand{finger}{k + 1}') - P(n))
                Q = axis(np.cross(along, [0, -1, 0]), np.radians(bend)) @ Q
            fingers[index[n]] = (Q, place - Q @ P(n))
rest = {}
for n in NAMES:
    p = PARENT.get(n)
    rest[n] = P(BONES[n]) if p is None else rest[p] + R[p] @ (P(BONES[n]) - P(BONES[p]))

def curl(v, normals, w):
    A = np.tile(np.eye(3), (len(names), 1, 1)); T = np.zeros((len(names), 3))
    for i, (q, t) in fingers.items(): A[i], T[i] = q, t
    M = np.einsum('nj,jab->nab', w, A)
    return np.einsum('nab,nb->na', M, v) + w @ T, np.einsum('nab,nb->na', M, normals)
def stand(v, w):
    A = np.array([R[n] for n in NAMES]); T = np.array([rest[n] - R[n] @ P(BONES[n]) for n in NAMES])
    return np.einsum('nj,jab,nb->na', w, A, v) + w @ T

def part(name):
    m = next(m for m in J['meshes'] if m['name'] == name); p = m['primitives'][0]; a = p['attributes']
    v, n = read(a['POSITION']).astype(float), read(a['NORMAL']).astype(float)
    known = m.get('extras', {}).get('targetNames', p.get('extras', {}).get('targetNames', []))
    for i, k in enumerate(known):
        if k in SMILE: v = v + SMILE[k] * read(p['targets'][i]['POSITION'])
    # The changes of the face that avatar.js mixes while he speaks; none of its points lie on the fingers.
    faces = np.zeros((len(FACES), len(v), 3))
    for k, parts in enumerate(FACES.values()):
        for shape, much in parts.items():
            for side in ('', 'Left', 'Right'):
                if shape + side in known: faces[k] += much * read(p['targets'][known.index(shape + side)]['POSITION'])
    w = np.zeros((len(v), len(names))); j, q = read(a['JOINTS_0']).astype(int), read(a['WEIGHTS_0']).astype(float)
    np.add.at(w, (np.arange(len(v))[:, None], j), q); w /= w.sum(1, keepdims=True)
    v, n = curl(v, n, w)
    return v, n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9), read(a['TEXCOORD_0']).astype(float), read(p['indices']).reshape(-1, 3).astype(int), w @ into, J['materials'][p['material']], faces
FACES = {
    'blink': {'eyeBlink': 1}, 'open': {'jawOpen': .62, 'mouthLowerDown': .2, 'mouthUpperUp': .12}, 'wide': {'jawOpen': .16, 'mouthStretch': .4, 'mouthSmile': .25, 'mouthLowerDown': .45, 'mouthUpperUp': .3},
    'round': {'jawOpen': .2, 'mouthFunnel': .55, 'mouthPucker': .45}, 'smile': {'mouthSmile': .5, 'cheekSquint': .45, 'eyeSquint': .25, 'mouthDimple': .2}, 'brows': {'browInnerUp': .6, 'browOuterUp': .5}}
SMILE = {'mouthSmileLeft': .22, 'mouthSmileRight': .22, 'cheekSquintLeft': .1, 'cheekSquintRight': .1}
print('expressions', (J['meshes'][2].get('extras') or J['meshes'][2]['primitives'][0].get('extras') or {}).get('targetNames', [])[:60])

# --- Write it down ---
out = GLB()
out.j['extensionsUsed'].append('EXT_texture_webp'); out.j['extensionsRequired'].append('EXT_texture_webp')
def picture(texture, most, quality, lift=1):
    v = J['bufferViews'][J['images'][J['textures'][texture]['source']]['bufferView']]; o = START + v.get('byteOffset', 0)
    im = Image.open(io.BytesIO(raw[o:o + v['byteLength']]))
    im = im.convert('RGBA' if 'A' in im.getbands() else 'RGB')
    if im.width > most: im = im.resize((most, most), Image.LANCZOS)
    if lift != 1: im = im.point([min(255, round(255 * (k / 255) ** (1 / lift))) for k in range(256)] * 3)
    b = io.BytesIO(); im.save(b, 'WEBP', quality=quality, method=6)
    out.j['images'].append({'bufferView': out.view(b.getvalue()), 'mimeType': 'image/webp'})
    out.j['textures'].append({'extensions': {'EXT_texture_webp': {'source': len(out.j['images']) - 1}}, 'sampler': 0})
    return {'index': len(out.j['textures']) - 1}

def change(d):  # only the points that move; in floats, as the loader of drei misreads short ones that are sparse
    d = d.astype('f4'); at = np.flatnonzero(np.abs(d).max(1) > 6e-5)
    if not len(at): at = np.array([0])
    low, high = (np.concatenate([d[at], np.zeros((1, 3), 'f4')]).min(0), np.concatenate([d[at], np.zeros((1, 3), 'f4')]).max(0))
    out.j['accessors'].append({'componentType': 5126, 'count': len(d), 'type': 'VEC3', 'min': low.tolist(), 'max': high.tolist(),
        'sparse': {'count': len(at), 'indices': {'bufferView': out.view(at.astype('u2').tobytes()), 'componentType': 5123}, 'values': {'bufferView': out.view(d[at].tobytes())}}})
    return len(out.j['accessors']) - 1

shoes = part('outfit_shoes'); low = stand(shoes[0], shoes[4])[:, 1].min()
for n in NAMES: rest[n] = rest[n] - [0, low, 0]
HALF, MID = 1.02, np.array([0, .92, 0.])
nodes = out.j['nodes']
for n in NAMES: nodes.append({'name': n, 'translation': (rest[n] - (rest[PARENT[n]] if n in PARENT else 0)).round(5).tolist(), 'children': []})
for n in NAMES:
    if n in PARENT: nodes[NI[PARENT[n]]]['children'].append(NI[n])
for n in nodes:
    if not n['children']: del n['children']
ib = np.tile(np.eye(4), (len(NAMES), 1, 1))
for n in NAMES: ib[NI[n], :3, :3] = R[n] * HALF; ib[NI[n], :3, 3] = R[n] @ (MID - P(BONES[n]))
out.j['skins'] = [{'joints': list(range(len(NAMES))), 'inverseBindMatrices': out.acc(ib.transpose(0, 2, 1).astype('f4').reshape(-1, 16), 5126, 'MAT4'), 'skeleton': 0}]
top = [0]
# name, meshes, sizes of colour, relief and roughness
for name, meshes, colour, relief, rough in (
    ('skin_head', ['AvatarHead'], 1024, 512, 512), ('skin_body', ['AvatarBody'], 512, 512, 256), ('eyes', ['AvatarLeftEyeball', 'AvatarRightEyeball'], 512, 0, 0),
    ('lashes', ['AvatarEyelashes'], 0, 0, 0), ('teeth', ['AvatarTeethLower', 'AvatarTeethUpper'], 256, 0, 0), ('shirt', ['outfit_top'], 1024, 1024, 256), ('denim', ['outfit_bottom'], 1024, 1024, 512), ('shoes', ['outfit_shoes'], 512, 512, 256), ('glasses', ['glasses'], 256, 0, 0)):
    parts = [part(m) for m in meshes]; start = np.cumsum([0] + [len(p[0]) for p in parts])
    v, n, uv, w = (np.concatenate([p[i] for p in parts]) for i in (0, 1, 2, 4)); f = np.concatenate([p[3] + s for p, s in zip(parts, start)])
    o = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, o, 1); q = np.round(q / q.sum(1, keepdims=True) * 255).astype(int); q[:, 0] += 255 - q.sum(1); o[q == 0] = 0
    assert np.abs(v - MID).max() < HALF and np.isfinite(v).all()
    A = {'POSITION': out.acc(np.round((v - MID) / HALF * 32767).astype('i2'), 5122, 'VEC3', 34962, norm=True, mm=True, pad=1), 'NORMAL': out.acc(np.round(n * 127).astype('i1'), 5120, 'VEC3', 34962, norm=True, pad=1),
         'JOINTS_0': out.acc(o.astype('u1'), 5121, 'VEC4', 34962), 'WEIGHTS_0': out.acc(q.astype('u1'), 5121, 'VEC4', 34962, norm=True)}
    old = parts[0][5]; given = old['pbrMetallicRoughness']
    new = {'name': name, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': {'eyes': .22, 'glasses': .25, 'lashes': .9}.get(name, 1)}}
    if colour:
        new['pbrMetallicRoughness']['baseColorTexture'] = picture(given['baseColorTexture']['index'], colour, 90, {'shoes': 1.5, 'denim': 1.25}.get(name, 1))
        A['TEXCOORD_0'] = out.acc(uv.astype('f4'), 5126, 'VEC2', 34962)
    else: new['pbrMetallicRoughness']['baseColorFactor'] = [.02, .015, .012, 1]
    if relief: new['normalTexture'] = picture(old['normalTexture']['index'], relief, 88)
    if rough: new['pbrMetallicRoughness'].update(metallicRoughnessTexture=picture(given['metallicRoughnessTexture']['index'], rough, 85), metallicFactor=1)
    if old.get('alphaMode'): new['alphaMode'] = old['alphaMode']
    out.j['materials'].append(new)
    faces = np.concatenate([p[6] for p in parts], 1); used = np.abs(faces).max((1, 2)) > 1e-4; extra = {}
    if used.any():
        # Every part has the same list, so that one set of weights fits all of them.
        extra = {'targets': [{'POSITION': change(d / HALF)} for d in faces]}
        print(name, 'moves with', [k for k, u in zip(FACES, used) if u], 'by up to', np.abs(faces).max((1, 2)).round(4))
    out.j['meshes'].append({'name': name, **({'weights': [0] * len(FACES), 'extras': {'targetNames': list(FACES)}} if extra else {}), 'primitives': [{**extra, 'attributes': A, 'indices': out.acc(f.ravel().astype('u2'), 5123, 'SCALAR', 34963), 'material': len(out.j['materials']) - 1}]})
    nodes.append({'mesh': len(out.j['meshes']) - 1, 'skin': 0, 'name': name}); top.append(len(nodes) - 1)
    print(name, len(v), 'points', len(f), 'triangles')
out.j['scenes'][0]['nodes'] = top
out.save(sys.argv[2])
print('KB', len(open(sys.argv[2], 'rb').read()) >> 10, 'sole', low, {n: rest[n].round(3).tolist() for n in ('hips', 'head', 'thighL', 'footL', 'toesL', 'handL')})
