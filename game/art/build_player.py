"""blender -b -P art/build_player.py -- [preview|export]"""
import sys, os, json, time
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy
from body import *

OUT = os.path.join(HERE, '..', 'public', 'assets')
CACHE = os.path.join(HERE, 'cache')
os.makedirs(CACHE, exist_ok=True)
os.makedirs(OUT, exist_ok=True)
mode = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else 'preview'
T0 = time.time()
log = lambda *a: print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene
REG = dict(skin=0, shirt=1, shorts=2, sock=3, boot=4, eye=5, glove=6, teeth=7)


def to_bl(p):      # game (x,y,z) -> blender (x,-z,y)
    return np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)


def add(name, pts, faces, col=None):
    me = bpy.data.meshes.new(name)
    me.from_pydata([], [], [])
    p = to_bl(np.asarray(pts, np.float32))
    me.vertices.add(len(p))
    me.vertices.foreach_set('co', p.ravel())
    n = faces.shape[1]
    me.loops.add(faces.size)
    me.loops.foreach_set('vertex_index', faces.ravel().astype(np.int32))
    me.polygons.add(len(faces))
    me.polygons.foreach_set('loop_start', np.arange(0, faces.size, n, dtype=np.int32))
    me.update(calc_edges=True)
    me.validate()
    me.shade_smooth()
    if col is not None:
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        c = np.ones((len(p), 4), np.float32)
        c[:, :col.shape[1]] = col
        a.data.foreach_set('color', c.ravel())
    ob = bpy.data.objects.new(name, me)
    SC.collection.objects.link(ob)
    return ob


def fix_winding(pts, faces):
    p = pts
    v = 0
    a, b, c = p[faces[:, 0]], p[faces[:, 1]], p[faces[:, 2]]
    vol = np.einsum('ij,ij->i', a, np.cross(b, c)).sum()
    return faces[:, ::-1] if vol < 0 else faces


def mirror(pts, faces):
    q = pts.copy()
    q[:, 0] *= -1
    return q, faces[:, ::-1]


def eyeball(side):
    c = HO + EYE * np.array((side, 1, 1), F)
    nu, nv = 20, 10
    P, Fc = [], []
    for j in range(nv + 1):
        t = np.pi * 0.62 * (j / nv)**1.25                            # narrow rings under the cornea, wide ones behind the lids
        for i in range(nu):
            a = 2 * np.pi * i / nu
            bulge = 1 + 0.045 * np.exp(-(t / 0.42)**4)
            P.append(c + EYE_R * bulge * np.array((np.sin(t) * np.cos(a), np.sin(t) * np.sin(a), np.cos(t))))
    for j in range(nv):
        for i in range(nu):
            i2 = (i + 1) % nu
            Fc.append((j * nu + i, (j + 1) * nu + i, (j + 1) * nu + i2, j * nu + i2))
    return np.array(P, np.float32), np.array(Fc)


def high_parts(gk, only=None):
    """name -> (pts, quads, colour, region, target tris)"""
    H = {}
    def put(name, f, reg, tris, col=None, xf=None, mir=False):
        p, q = f.mesh()
        q = fix_winding(p, q)
        c = col(p) if col else None
        if xf:
            p = xf(p).astype(np.float32)
        H[name + ('_L' if mir else '')] = (p, q, c, reg, tris)
        if mir:
            p2, q2 = mirror(p, q)
            H[name + '_R'] = (p2, q2, c, reg, tris)
        log(name, len(p))
    put('head', build_head(), 'skin', 6920, head_paint)
    if only == 'head': return H
    # hands and boots get what the clothes no longer spend on their insides (kit_grain): the sum stays 21456 with eyes and teeth
    put('arm', build_arm(gk), 'glove' if gk else 'skin', 2300, None, hang_to_rest, True)
    put('leg', build_leg(), 'skin', 480, None, None, True)
    put('sock', build_sock(), 'sock', 520, None, None, True)
    put('boot', build_boot(), 'boot', 1500, None, None, True)
    put('shirt', build_shirt(gk), 'shirt', 2700)
    put('shorts', build_shorts(), 'shorts', 1380)
    return H


if mode == 'preview':
    from mathutils import Vector
    sel = sys.argv[sys.argv.index('--') + 2:] or ['body', 'face', 'hair']
    H = high_parts('keeper' in sel, None if 'body' in sel or 'kit' in sel else 'head')
    cols = dict(skin=(.62, .38, .26), shirt=(.75, .03, .04), shorts=(.85, .85, .85), sock=(.7, .03, .04), boot=(.9, .75, .05), glove=(.2, .8, .3))
    def mat(name, c, vc=False, rough=.55):
        m = bpy.data.materials.new(name); m.use_nodes = True
        b = m.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Roughness'].default_value = rough
        if vc:
            nt = m.node_tree
            a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
            sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(a.outputs[0], sp.inputs[0])
            prev = None
            col = (*c, 1)
            last = None
            for i, cc in ((3, (.05, .03, .022, 1)), (2, (.10, .06, .045, 1)), (0, (.45, .17, .15, 1)), (1, (.02, .012, .01, 1))):
                mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'
                fac = a.outputs[1] if i == 3 else sp.outputs[i]
                if i >= 2:
                    mm = nt.nodes.new('ShaderNodeMath'); mm.operation = 'MULTIPLY'; mm.inputs[1].default_value = .55 if i == 2 else .8
                    nt.links.new(fac, mm.inputs[0]); fac = mm.outputs[0]
                nt.links.new(fac, mx.inputs[0])
                if last is None: mx.inputs[6].default_value = col
                else: nt.links.new(last, mx.inputs[6])
                mx.inputs[7].default_value = cc
                last = mx.outputs[2]
            nt.links.new(last, b.inputs['Base Color'])
        return m
    obs = []
    for k, (p, q, c, reg, _) in H.items():
        o = add(k, p, q, c); o.data.materials.append(mat(k, cols[reg], c is not None)); obs.append(o)
    for s in (1, -1):
        p, q = eyeball(s)
        o = add('eye', p, q); o.data.materials.append(mat('eye', (.85, .85, .85), rough=.1))
        # iris disc
        c = HO + EYE * np.array((s, 1, 1), F)
        a = np.linspace(0, 2 * np.pi, 24, endpoint=False)
        pp = np.concatenate([[[0, 0, 0]], np.stack([np.cos(a), np.sin(a), 0 * a], 1) * 0.0055]) + c + np.array((0, 0, EYE_R * 1.046))
        o = add('iris', pp, np.array([(0, i + 1, (i + 1) % 24 + 1) for i in range(24)])); o.data.materials.append(mat('iris', (.03, .015, .01), rough=.1))
    tp, tq = teeth(); o = add('teeth', tp, tq); o.data.materials.append(mat('teeth', (.8, .77, .7), rough=.3))
    kinds = HAIR if 'hair' in sys.argv else ['quiff', 'crop'] if 'body' in sel else ['crop']
    hm = mat('hair', (.018, .012, .009), rough=.5)
    hair = {}
    for k in kinds:
        p, q = build_hair(k).mesh(); hair[k] = add('hair_' + k, p, fix_winding(p, q)); hair[k].data.materials.append(hm); hair[k].hide_render = True
        log('hair', k)
    w = bpy.data.worlds.new('w'); SC.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.25, .3, .38, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    for loc, e, sz in (((2.2, -2.6, 3.0), 220, 1.2), ((-2.6, -1.2, 2.2), 70, 1.5), ((0.5, 2.8, 2.8), 200, 1.0)):
        L = bpy.data.lights.new('l', 'AREA'); L.energy = e; L.size = sz
        o = bpy.data.objects.new('l', L); o.location = loc; SC.collection.objects.link(o)
        o.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); SC.collection.objects.link(cam); SC.camera = cam
    SC.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    SC.cycles.device = 'GPU'; SC.cycles.samples = 24; SC.cycles.use_denoising = True
    SC.view_settings.view_transform = 'AgX'
    def shot(name, loc, tgt, lens, w, h, hk=None):
        for k in hair: hair[k].hide_render = k != hk
        cam.location = loc; cam.data.lens = lens
        cam.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        SC.render.resolution_x = w; SC.render.resolution_y = h
        SC.render.filepath = os.path.join(CACHE, name); bpy.ops.render.render(write_still=True)
    if 'body' in sel:
        shot('p_front.png', (0, -5, 1.0), (0, 0, .93), 85, 620, 900, 'quiff')
        shot('p_34.png', (3.2, -3.8, 1.3), (0, 0, .93), 85, 620, 900, 'quiff')
        shot('p_back.png', (-1.8, 4.6, 1.2), (0, 0, .93), 85, 620, 900, 'quiff')
    if 'kit' in sel:                                # `preview kit` or `preview kit keeper`: hands, boots, the edges of the clothes, knee and elbow
        tag = 'k' if 'keeper' in sel else 'p'
        for name, loc, tgt, lens in (('back', (1.00, -.30, 1.36), (.632, .015, .995), 100), ('palm', (.33, -.36, .60), (.632, .015, .995), 100), ('boot', (.46, -.52, .36), (.1155, -.045, .055), 85), ('sole', (.34, -.32, -.42), (.1155, -.045, .02), 85),
                                     ('hem', (.40, -1.6, .92), (0, 0, .80), 85), ('sleeve', (.85, -1.15, 1.12), (.27, 0, 1.33), 85), ('knee', (.42, -.95, .60), (.11, 0, .54), 85), ('elbow', (.95, .80, 1.35), (.39, 0, 1.23), 85)):
            shot(f'{tag}_{name}.png', loc, tgt, lens, 760, 760)
    if 'face' in sel:
        shot('p_face.png', (0, -1.6, 1.69), (0, 0, 1.69), 130, 700, 800, 'crop')
        shot('p_face34.png', (.95, -1.25, 1.72), (0, 0, 1.69), 130, 700, 800, 'crop')
        shot('p_face90.png', (1.6, -.05, 1.70), (0, 0, 1.69), 130, 700, 800, 'crop')
        shot('p_bare.png', (.55, -1.5, 1.60), (0, 0, 1.68), 130, 700, 800, None)
    if 'hair' in sel:
        for k in kinds: shot(f'h_{k}.png', (.95, -1.25, 1.80), (0, 0, 1.70), 105, 420, 480, k)
    log('done')


# =====================================================================  export
def weights(p, part):
    """analytic skinning: returns (idx[n,4], w[n,4])"""
    n = len(p)
    W = np.zeros((n, len(BONES)), np.float32)
    B = {b: i for i, b in enumerate(BONES)}
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    ax = np.abs(x)
    d = np.array((ARM, -ARM), np.float32)
    rx, ry = ax - S[0], y - S[1]
    u = rx * d[0] + ry * d[1]
    perp = np.sqrt((rx - u * d[0])**2 + (ry - u * d[1])**2 + (z - S[2])**2)
    left = x > 0

    def side(name, w):
        W[:, B[name + 'L']] += w * left
        W[:, B[name + 'R']] += w * ~left

    def torso(rem, yy):
        a = sstep(0.98, 1.13, yy); b = sstep(1.15, 1.31, yy); c = sstep(1.485, 1.545, yy); e = sstep(1.565, 1.622, yy)
        W[:, B['hips']] += rem * (1 - a)
        W[:, B['spine']] += rem * a * (1 - b)
        W[:, B['chest']] += rem * b * (1 - c)
        W[:, B['neck']] += rem * c * (1 - e)
        W[:, B['head']] += rem * e

    def thighs(yy):
        t = sstep(0.985, 0.835, yy) * 0.97
        l = sstep(-0.035, 0.035, x)
        W[:, B['thighL']] += t * l
        W[:, B['thighR']] += t * (1 - l)
        return 1 - t
    if part == 'head':
        torso(np.ones(n), y + 0.6 * np.maximum(z, 0) + 0.2 * np.minimum(z, 0))
    elif part in ('eye', 'teeth'):
        W[:, B['head']] = 1
    elif part.startswith('arm'):
        f = sstep(-0.042, 0.042, u - UP); h = sstep(-0.024, 0.024, u - UP - FO)
        side('arm', 1 - f); side('fore', f * (1 - h)); side('hand', f * h)
    elif part.startswith('leg'):
        k = sstep(0.050, -0.050, y - J['shinL'][1])
        side('thigh', 1 - k); side('shin', k)
    elif part.startswith('sock'):
        k = sstep(0.050, -0.050, y - J['shinL'][1])
        q = sstep(0.125, 0.075, y - 0.25 * (z + 0.02))
        side('thigh', 1 - k); side('shin', k * (1 - q)); side('foot', k * q)
    elif part.startswith('boot'):
        t = sstep(0.080, 0.128, z)
        side('foot', 1 - t); side('toe', t)
    elif part == 'shorts':
        r = thighs(y); W[:, B['hips']] += r
    elif part == 'shirt':
        a = sstep(-0.060, 0.065, u) * sstep(0.135, 0.078, perp) * sstep(0.12, 0.17, ax)
        # Tether the side seam to the ribs below the shoulder. Points there
        # are near the upper arm in the rest pose but belong to the torso.
        a *= 1 - 0.30 * sstep(1.445, 1.323, y) * sstep(0.250, 0.194, ax)
        fo = a * sstep(-0.042, 0.042, u - UP); ha = a * sstep(-0.02, 0.02, u - UP - FO)
        side('arm', a - fo); side('fore', fo - ha); side('hand', ha)
        c = sstep(0.05, 0.16, ax) * sstep(1.28, 1.42, y) * 0.75 * (1 - a)
        side('clav', c)
        rem = 1 - a - c
        t = sstep(0.985, 0.835, y) * 0.97
        l = sstep(-0.035, 0.035, x)
        W[:, B['thighL']] += t * l * rem
        W[:, B['thighR']] += t * (1 - l) * rem
        torso(rem * (1 - t), np.minimum(y, 1.50))
    idx = np.argsort(-W, 1)[:, :4]
    w = np.take_along_axis(W, idx, 1)
    w /= w.sum(1, keepdims=True)
    idx = np.where(w > 0.002, idx, 0)
    w = np.where(w > 0.002, w, 0)
    w /= w.sum(1, keepdims=True)
    return idx.astype(np.uint8), w


def np_mesh(me):
    me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    t = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', t)
    lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv)
    return v, t.reshape(-1, 3), lv


def from_bl(p):
    return np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)


CH, INNER = {}, {}


def dead_end(part, p, n):
    """the flat ends of the hollows in shirt, sleeves and shorts, and what lies under the next piece of clothing: nobody ever looks there. p, n: points of the resting body, where they look"""
    ax, y = np.abs(p[:, 0]), p[:, 1]
    if part == 'shirt':
        u = (ax - S[0] - y + S[1]) * ARM
        return np.where(ax > 0.222, (np.abs(u - 0.105) < 0.008) & ((np.sign(p[:, 0]) * n[:, 0] - n[:, 1]) * ARM > 0.7),
                        ((np.abs(y - 0.965) < 0.010) & (n[:, 1] < -0.7)) | ((np.abs(y - 1.40) < 0.008) & (n[:, 1] > 0.7)))
    if part == 'shorts': return ((np.abs(y - 0.745) < 0.010) & (n[:, 1] < -0.7)) | (y > 1.005)
    if part == 'leg': return (y > 0.665) | (y < 0.436)
    return y < 0.085                                                                       # the sock in the boot


def charts(ob, part, gk=False):
    """mark seams between hand picked charts"""
    me = ob.data
    nf = len(me.polygons)
    c = np.empty(nf * 3, np.float32); me.polygons.foreach_get('center', c); c = from_bl(c.reshape(-1, 3))
    nrm = np.empty(nf * 3, np.float32); me.polygons.foreach_get('normal', nrm); nrm = from_bl(nrm.reshape(-1, 3))
    x, y, z = c.T
    s = np.where(x > 0, 1, -1)
    if part == 'shirt' or part.startswith('arm'):
        d = np.stack([s * ARM, -ARM * np.ones(nf), 0 * x], 1)
        o = np.stack([s * S[0], np.full(nf, S[1]), np.full(nf, S[2])], 1)
        u = ((c - o) * d).sum(1)
        ax_arm = o + d * u[:, None]
        isarm = (np.abs(x) > 0.215) & (y > 1.0) if part == 'shirt' else np.ones(nf, bool)
        axis = np.where(isarm[:, None], ax_arm, np.stack([x * 0.5, y, np.full(nf, -0.006)], 1))
        out = c - axis
        if part == 'shirt':
            out[:, 0] *= np.where(isarm, 1, 1.0)
        inner = (out * nrm).sum(1) < -0.002
        if part == 'shirt': inner = inner | dead_end(part, c, nrm)
        ch = (z > axis[:, 2]).astype(int) + 2 * inner
        if part == 'shirt':
            ch += 4 * (inner & isarm) * (1 + (x > 0))
        else:                                                                     # 0, 1: hidden in the sleeve; 2, 3: forearm, back and front; 4, 5: palm and back of the hand, split along the sides of the fingers
            bend = 0.9 * sstep(0.085, 0.160, u - UP - FO)                         # the fingers are curled: which way their backs look
            back = nrm[:, 0] * s * ARM * (np.cos(bend) + np.sin(bend)) + nrm[:, 1] * ARM * (np.cos(bend) - np.sin(bend)) > 0
            ch = np.where(u > (0.505 if gk else 0.530), 4 + back, (z > axis[:, 2]) + 2 * (u > 0.188))
    elif part == 'shorts':
        cx = np.where(y > 0.80, x * 0.5, s * 0.112)
        out = np.stack([x - cx, 0 * x, z + 0.002], 1)
        inner = ((out * nrm).sum(1) < -0.002) | dead_end(part, c, nrm)
        ch = (z > 0).astype(int) + 2 * inner + 4 * (inner & (x > 0))
    elif part == 'head':
        ch = np.where(z > -0.012 + HO[2], 1, 0)                                   # face / back of skull
        under = (y < 1.598 + 0.30 * np.clip(0.075 - z, 0, 0.2) * 0.35) & ((nrm[:, 1] < 0.25) | (y < 1.585)) & (z < 0.060)
        ch = np.where((y < 1.600) & (under | (y < 1.575)), np.where(z > -0.022, 2, 3), ch)     # neck front / back
        ch = np.where(ear_zone(x, y, z), np.where(x > 0, 4, 5), ch)
        hollow = (x / 0.0262)**2 + ((y - HO[1] + 0.0722) / 0.0148)**2 + ((z - HO[2] - 0.054) / 0.0295)**2 < 1.12        # inside of the mouth
        ch = np.where(hollow, 6, ch)
        for sx in (1, -1):                                                        # the cup behind each eyeball
            e = c - (HO + EYE * np.array((sx, 1, 1), np.float32))
            ch = np.where((np.linalg.norm(e, axis=1) < EYE_R + 0.0012) & ((e * nrm).sum(1) < 0), 7 + (sx > 0), ch)
    elif part.startswith('boot'):
        ch = np.where((nrm[:, 1] < -0.45) | (y < 0.0105), 0, np.where(x > (0.117 * s), 1, 2))      # 0: the sole and its studs, in one piece
        ch = np.where(in_boot(c, nrm), 3, ch)
    elif part.startswith('leg') or part.startswith('sock'):
        ch = (z > 0).astype(int)
        rad = (x - s * 0.111) * nrm[:, 0] + (z) * nrm[:, 2]
        ch = ch + 2 * ((rad < -0.004) | dead_end(part, c, nrm))
    else:
        ch = np.zeros(nf, int)
    import bmesh
    from collections import Counter
    bm = bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table()
    nb = [[g.index for e in f.edges for g in e.link_faces if g is not f] for f in bm.faces]
    for _ in range(6):                                                   # majority filter: no confetti islands
        new = ch.copy()
        for i, ns in enumerate(nb):
            if ns:
                c0, k = Counter(ch[j] for j in ns).most_common(1)[0]
                if k >= 2 and c0 != ch[i]: new[i] = c0
        ch = new
    CH[ob.name] = ch
    if part in ('shirt', 'shorts', 'leg', 'sock'): INNER[ob.name] = (ch & 2) > 0
    for e in bm.edges:
        fs = e.link_faces
        e.seam = bool(len(fs) != 2 or ch[fs[0].index] != ch[fs[1].index])
    bm.to_mesh(me); bm.free()


def select(obs, active):
    for o in bpy.data.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = active


FINEST = 1.1                                                          # the rim of the lids: it is 2 mm thick, with edges longer than that it is a saw


def grain(p):
    """how long the edges of the triangles may be, in millimetres, for each point of the head: short where a face is read, long where hair, collar or lips hide it. Only the proportions count, the budget does the rest"""
    q = p - HO
    ax, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    ball = lambda c, r: np.exp(-(((ax - c[0]) / r[0])**2 + ((y - c[1]) / r[1])**2 + ((z - c[2]) / r[2])**2)**2)       # flat in the middle, then a quick end
    edge = p[:, 1] - (1.518 - 0.28 * (p[:, 2] + 0.020) + 0.10 * ax)                        # height over the rim of the collar, and how far out from the middle of its ring (1: the ring itself), as in build_shirt()
    ring = np.sqrt((ax / 0.080)**2 + ((p[:, 2] + 0.020) / 0.078)**2)
    l = np.full(len(p), np.log(5.0))                                                       # cheeks, jaw, chin and temples: the outline of a face
    for mm, w in ((6.5, sstep(0.030, 0.046, y) * sstep(-0.010, 0.030, z)),                 # forehead
                  (11.0, sstep(-0.004, 0.030, hairline(*p.T))),                            # under the hair
                  (9.0, sstep(-0.004, -0.022, y - jaw_edge(z))),                           # neck
                  (24.0, np.maximum(sstep(-0.036, -0.056, edge), sstep(1.05, 1.25, ring) * sstep(-0.004, -0.016, edge))),        # inside the shirt: deeper than one can look into the collar, and the shoulders beside it
                  (3.4, ball((0, -0.008, 0.088), (0.0140, 0.0260, 0.0200))), (2.8, ball((0, -0.036, 0.097), (0.0240, 0.0170, 0.0260))),       # bridge, tip and wings of the nose
                  (1.9, ball((0, -0.0715, 0.0820), (0.0335, 0.0165, 0.0185))), (1.8, ball((0.0318, 0, 0.0780), (0.0215, 0.0130, 0.0205)))):       # lips, lids
        l = lerp(l, np.log(mm), w)
    u, v, w = ((np.stack([ax, y, z], 1) - EAR) @ ear_frame(1)).T
    l = lerp(l, np.log(5.2), sstep(1.35, 0.90, (v / 0.034)**2 + ((w + 0.0015) / 0.0215)**2) * sstep(-0.016, -0.008, u))                       # ear: its back, then its folds
    l[ear_zone(*p.T)] = np.log(3.4)
    hollow = (q[:, 0] / 0.0262)**2 + ((y + 0.0722) / 0.0148)**2 + ((z - 0.054) / 0.0295)**2 < 1.12
    l = np.where(hollow, lerp(l, np.log(7.0), sstep(0.080, 0.066, z)), l)                 # inside of the mouth, behind the lips
    e = np.stack([ax, y, z], 1) - EYE
    far = np.linalg.norm(e, axis=1)
    up, lo = opening(e[:, 0] / 0.0146)
    off = np.maximum(np.maximum(e[:, 1] - up, lo - e[:, 1]), np.abs(e[:, 0]) - 0.0146 * CORNER)     # how far from the rim of the lids
    l = lerp(l, np.log(FINEST), sstep(0.0018, 0.0008, np.abs(off)) * (far < 0.0175) * (e[:, 2] > 0))
    back = np.maximum(sstep(0.0012, 0.0045, off), sstep(0.003, -0.003, e[:, 2]))
    l = np.where(far < EYE_R + 0.0010, lerp(l, np.log(7.0), back), l)       # the cup around the eyeball: only the rim of the lids is ever seen
    return np.exp(l)


def facing(p, q):
    """which way the points of a sculpt look"""
    c = np.cross(p[q[:, 2]] - p[q[:, 0]], p[q[:, 3]] - p[q[:, 1]])
    n = np.stack([sum(np.bincount(q[:, i], c[:, k], len(p)) for i in range(4)) for k in range(3)], 1)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-20)


def in_boot(p, n):
    """the lining of a boot: around the axis of its opening, and looking at it"""
    e = np.stack([p[:, 0] - np.sign(p[:, 0]) * 0.112, p[:, 1] - np.clip(p[:, 1], 0.085, 0.150), p[:, 2] + 0.029], 1)
    return (np.linalg.norm(e, axis=1) < 0.0415) & ((e * n).sum(1) < 0)


def kit_grain(part, p, n):
    """like grain(), for everything below the head: long where a sleeve, the shirt or a boot hides it, short on hands, boots, knees and at the edges of the clothes. p, n: points of the resting body, where they look"""
    ax, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
    u = (ax - S[0] - y + S[1]) * ARM                                                       # along the arm
    if part == 'arm':
        l = np.interp(u, [0.165, 0.200, 0.250, 0.290, 0.330, 0.460, 0.500, 0.540, 0.600, 0.625], [60, 36, 33, 25, 32, 30, 12, 9.5, 8.5, 7.0])      # on the smooth forearm its form asks for enough edges by itself
        return np.where((u > 0.555) & (z - S[2] > 0.046), 7.0, l)                          # fingers and thumb: eight or nine edges around each
    if part == 'leg': return np.interp(y, [0.440, 0.452, 0.480, 0.515, 0.550, 0.600, 0.625, 0.660], [32, 15, 11.5, 10.5, 12, 18, 30, 55])
    if part == 'sock': return np.interp(y, [0.085, 0.110, 0.140, 0.300, 0.400, 0.430, 0.455], [40, 20, 16, 20, 17, 11, 10])
    if part == 'boot':
        s = lace_line(y, z)
        l = np.where(z > 0.150, 7.5, 8.5)
        l = np.where((np.abs(ax - 0.1155) < 0.026) & (s > -0.008) & (s < 0.080) & (y > 0.055), 6.5, l)
        l = np.where((y < 0.0205) & (n[:, 1] < -0.45), 13.0, l)
        return np.where(in_boot(p, n), 22.0, np.where(y < 0.0095, 5.5, l))
    s = np.sign(p[:, 0])
    if part == 'shirt':
        arm = (ax > 0.215) & (y > 1.0)
        out = np.stack([np.where(arm, p[:, 0] - s * (S[0] + u * ARM), p[:, 0] * 0.5), np.where(arm, y - S[1] + u * ARM, 0), z - np.where(arm, S[2], -0.006)], 1)
        l = np.where(arm, np.interp(u, [0.10, 0.16, 0.198], [23, 19, 15]), np.interp(y, [0.872, 0.90, 0.96, 1.15, 1.25], [17, 21, 26, 26, 23]))
        l = np.where((y > 1.470) & (ax < 0.100), 13, l)
        rim = np.where(arm, u > 0.185, (y < 0.888) | (y > 1.485))
    else:
        out = np.stack([p[:, 0] - np.where(y > 0.80, p[:, 0] * 0.5, s * 0.112), 0 * y, z + 0.002], 1)
        l = np.interp(y, [0.612, 0.640, 0.700, 0.880, 0.905], [15, 18, 23, 23, 45])
        l = np.where((ax < 0.045) & (y < 0.80), np.minimum(l, 15), l)
        rim = y < 0.624
    lining = (out * n).sum(1) < -0.15 * np.linalg.norm(out, axis=1)
    return np.where(dead_end(part, p, n), 55, np.where(lining, np.where(rim, np.minimum(l + 5, 22), 55), l))


FORM = dict(arm=0.030, leg=0.020, sock=0.020, boot=0.030, shirt=0.015, shorts=0.015)       # how much length counts beside form (1 for the head: length alone). So low that rims, studs, laces and the rows between two fingers cost more than any edge


def even_out(ob, part, p, n):
    """spread() for everything below the head"""
    l = kit_grain(part, p, n)
    weigh(ob, 1 - 0.9 * l.min() / l)


def weigh(ob, w):
    v = ob.vertex_groups.get('dec') or ob.vertex_groups.new(name='dec')
    k = np.round(w * 200).astype(int)
    for i in np.unique(k): v.add(np.nonzero(k == i)[0].tolist(), float(i / 200), 'REPLACE')


def spread(ob, p, even=1.0):
    """
    Tells the decimator where the triangles of the head belong. It pays length * (2 - w1 - w2) for an edge on top of what the shape loses, and the shape loses next to nothing in metres: where
    every edge costs the same, length * (1 - w) is the same, so 1 - w goes with 1 / length. A place that keeps weight 1 is free and gives up its triangles first: never leave a cheek or a jaw
    there, they turn into a few flat facets (tools/headform.ts measures them). even: below 1 the differences shrink, for the far model whose outline counts more than its lids
    """
    w = 1 - 0.9 * (FINEST / grain(p))**even
    w[p[:, 1] < 1.4185] = 1                                          # the flat bottom inside the shirt really is free
    weigh(ob, w)


def decimated(ob, tris, name, length=1.0):
    dg = bpy.context.evaluated_depsgraph_get()
    m = ob.modifiers.new('d', 'DECIMATE')
    ob.data.calc_loop_triangles()
    m.ratio = min(1, tris / len(ob.data.loop_triangles)); m.use_collapse_triangulate = True
    if 'dec' in ob.vertex_groups: m.vertex_group = 'dec'; m.vertex_group_factor = length
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.remove(m)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me); SC.collection.objects.link(o)
    return o


class Pack:
    def __init__(self): self.buf = bytearray(); self.meta = {}
    def put(self, k, a, comps, norm=False):
        while len(self.buf) % 4: self.buf += b'\0'
        self.meta[k] = dict(o=len(self.buf), n=int(a.size // comps), c=comps, t=str(a.dtype), norm=norm)
        self.buf += a.tobytes()


def export_mesh(objs, pk, key, parts):
    P, N, T4, UV, SI, SW, RG, IX = [], [], [], [], [], [], [], []
    base = 0
    for o in objs:
        me = o.data
        part, reg = parts[o.name.split('.')[0]]
        me.calc_tangents(uvmap=me.uv_layers[0].name)
        v, tri, lv = np_mesh(me)
        nl = len(me.loops)
        nr = np.empty(nl * 3, np.float32); me.loops.foreach_get('normal', nr); nr = from_bl(nr.reshape(-1, 3))
        tg = np.empty(nl * 3, np.float32); me.loops.foreach_get('tangent', tg); tg = from_bl(tg.reshape(-1, 3))
        bs = np.empty(nl, np.float32); me.loops.foreach_get('bitangent_sign', bs)
        uv = np.empty(nl * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        k = np.concatenate([lv[:, None], np.round(uv * 8192).astype(np.int64), (bs > 0)[:, None], np.round(tg * 8)], 1).astype(np.int64)
        _, first, inv = np.unique(k, axis=0, return_index=True, return_inverse=True)
        inv = inv.ravel()
        pos = from_bl(v)[lv[first]]
        i, w = weights(pos, part)
        P.append(pos); N.append(nr[first]); T4.append(np.concatenate([tg[first], bs[first][:, None]], 1)); UV.append(uv[first]); SI.append(i); SW.append(w)
        rg = np.zeros((len(first), 4), np.uint8); rg[:, 0] = REG[reg]; rg[:, 1] = pos[:, 0] > 0; RG.append(rg)
        IX.append(inv[tri] + base); base += len(first)
    c = np.concatenate
    q16 = lambda a: np.clip(np.round(a * 32767), -32767, 32767).astype(np.int16)
    nn = c(N); nn = c([nn, np.zeros((len(nn), 1), np.float32)], 1)
    pk.put(key + '.position', c(P).astype(np.float32), 3)
    pk.put(key + '.normal', q16(nn), 4, True)
    pk.put(key + '.tangent', q16(c(T4)), 4, True)
    pk.put(key + '.uv', np.round(np.clip(c(UV), 0, 1) * 65535).astype(np.uint16), 2, True)
    pk.put(key + '.skinIndex', c(SI), 4)
    sw = np.round(c(SW) * 255).astype(np.int32); sw[:, 0] += 255 - sw.sum(1)
    pk.put(key + '.skinWeight', sw.astype(np.uint8), 4, True)
    pk.put(key + '.region', c(RG), 4)
    pk.put(key + '.index', c(IX).astype(np.uint32).ravel(), 1)
    log(key, 'verts', base, 'tris', len(c(IX)))


# how fine the pictures are on each chart, see charts(). What nobody sees gets next to nothing, hands and the upper of a boot the most after the face
DENSE = {'head': [0.8, 3.0, 0.9, 0.7, 1.9, 1.9, 0.5, 0.3, 0.3], 'arm': [0.35, 0.35, 1.0, 1.0, 1.9, 1.9], 'boot': [0.6, 1.55, 1.55, 0.3]}
# from how far outside a ray looks for the sculpt, and how far it goes, m. Lips are only millimetres apart and so are fingers, the next one must not be painted on this one
CAGE = dict(head=(0.0030, 0.0085), arm=(0.0022, 0.0070), boot=(0.0035, 0.0100), shorts=(0.0060, 0.0160), shirt=(0.0080, 0.0200), leg=(0.0100, 0.0220), sock=(0.0100, 0.0220))


def export_body(gk):
    tag = 'keeper' if gk else 'player'
    H = high_parts(gk)
    SC.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
    for d in pr.devices: d.use = d.type == 'OPTIX'
    SC.cycles.device = 'GPU'
    highs, lows, parts = {}, [], {}
    for k, (p, q, col, reg, tris) in H.items():
        h = add('H' + k, p, q, col if col is not None else np.zeros((len(p), 4), np.float32))
        part = k.split('_')[0]
        if k == 'head': spread(h, p)
        else: even_out(h, part, p, facing(p, q))
        l = decimated(h, tris, k, FORM.get(part, 1.0))
        highs[k] = h; lows.append(l); parts[k] = (k if not k.startswith('shorts') else 'shorts', reg)
        charts(l, part, gk)
        for a in list(l.data.color_attributes): l.data.color_attributes.remove(a)
        l.data.uv_layers.new(name='UV')
    # eyes
    for s, nm in ((1, 'eyeL'), (-1, 'eyeR')):
        p, q = eyeball(s)
        l = add(nm, p, fix_winding(p, q)); l.data.uv_layers.new(name='UV'); parts[nm] = ('eye', 'eye')
        me = l.data
        uv = np.full(len(me.loops) * 2, 0.0005, np.float32); me.uv_layers[0].data.foreach_set('uv', uv)
        lows.append(l)
    p, q = teeth()
    l = add('teeth', p, q); l.data.uv_layers.new(name='UV'); parts['teeth'] = ('teeth', 'teeth')
    uv = np.full(len(l.data.loops) * 2, 0.0005, np.float32); l.data.uv_layers[0].data.foreach_set('uv', uv); lows.append(l)
    log('decimated')
    loose = ('eyeL', 'eyeR', 'teeth')
    body = [o for o in lows if o.name not in loose]
    select(body, body[0])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH', margin=0.002, iterations=30)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in body:
        kind = o.name.split('_')[0]
        d = o.data.uv_layers[0].data
        uv = np.empty(len(d) * 2, np.float32); d.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        ls = np.empty(len(o.data.polygons), np.int32); o.data.polygons.foreach_get('loop_start', ls)
        sc = np.full(len(ls), {'leg': 0.9}.get(kind, 0.85), np.float32)
        if kind in DENSE: sc = np.array(DENSE[kind], np.float32)[CH[o.name]]
        elif o.name in INNER: sc = np.where(INNER[o.name], 0.22, sc)
        uv *= np.repeat(sc, 3)[:, None]
        d.foreach_set('uv', uv.ravel())
    select(body, body[0])
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004, margin_method='FRACTION', shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    log('uv packed')
    # ---- bake
    SZ = 2048
    mat = bpy.data.materials.new('bake'); mat.use_nodes = True
    nt = mat.node_tree
    node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
    hm = bpy.data.materials.new('hm'); hm.use_nodes = True
    ht = hm.node_tree; ht.nodes.clear()
    out = ht.nodes.new('ShaderNodeOutputMaterial'); em = ht.nodes.new('ShaderNodeEmission'); vc = ht.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'Col'
    ht.links.new(em.outputs[0], out.inputs[0])
    for o in body: o.data.materials.append(mat)
    for o in highs.values(): o.data.materials.append(hm)
    bk = SC.render.bake
    bk.use_selected_to_active = True; bk.cage_extrusion = 0.010; bk.max_ray_distance = 0.022; bk.margin = 10
    imgs = {}
    def bake(name, typ, samples, noncolor=True, only=None):
        im = bpy.data.images.new(name, SZ, SZ, alpha=False, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color'
        node.image = im; nt.nodes.active = node
        SC.cycles.samples = samples
        first = True
        for o in body:
            if only and not o.name.startswith(only): continue
            select([highs[o.name], o], o)
            bk.cage_extrusion, bk.max_ray_distance = CAGE[o.name.split('_')[0]]
            for q in body: q.hide_render = q is not o
            for k, q in highs.items(): q.hide_render = (k != o.name) if typ != 'AO' else False
            bpy.ops.object.bake(type=typ, use_clear=first)
            first = False
        im.filepath_raw = os.path.join(CACHE, f'{tag}_{name}.png'); im.file_format = 'PNG'; im.save()
        log('baked', name)
    bake('normal', 'NORMAL', 4)
    SC.world = SC.world or bpy.data.worlds.new('w')
    SC.world.light_settings.distance = 0.12
    bake('ao', 'AO', 48)
    ht.links.new(vc.outputs[0], em.inputs[0])
    bake('paint', 'EMIT', 2, only='head')
    ht.links.new(vc.outputs[1], em.inputs[0])
    bake('scalp', 'EMIT', 2, only='head')
    pk = Pack()
    export_mesh(lows, pk, 'lod0', parts)
    low2 = []
    for o in lows:
        if o.name in loose: low2.append(o); continue
        o.data.calc_loop_triangles()
        n = len(o.data.loop_triangles)
        if o.name == 'head': spread(o, from_bl(np_mesh(o.data)[0]), 0.75)
        else: o.vertex_groups.clear()                                                      # from afar the form alone decides
        l = decimated(o, max(160, int(n * (0.332 if o.name == 'head' else 0.36))), o.name + '.lod'); low2.append(l)
    export_mesh(low2, pk, 'lod1', parts)
    pk.meta['bones'] = [dict(n=b, p=PARENT[b], j=[float(v) for v in J[b]]) for b in BONES]
    json.dump(pk.meta, open(os.path.join(OUT, tag + '.json'), 'w'), separators=(',', ':'))
    open(os.path.join(OUT, tag + '.bin'), 'wb').write(pk.buf)
    log('wrote', tag, len(pk.buf))


def export_hair():
    pk = Pack()
    head = np.array(J['head'], np.float32)
    for k in HAIR:
        f = build_hair(k)
        p, q = f.mesh()
        h = add('h', p, fix_winding(p, q))
        for i, tris in enumerate(({'afro': 6400, 'curlytop': 6000, 'long': 5600}.get(k, 4800), {'afro': 1500, 'curlytop': 1400}.get(k, 1100))):       # 0 for close-ups, 1 for the match
            o = decimated(h, tris, f'{k}{i}')
            v, tri, lv = np_mesh(o.data)
            n = np.empty(len(o.data.vertices) * 3, np.float32); o.data.vertex_normals.foreach_get('vector', n)
            g = from_bl(v)
            pk.put(f'{k}{i}.position', (g - head).astype(np.float32), 3)
            edge = np.clip(lift_over_skin(f, g) / 0.012, -1, 1)[:, None]                 # how far it stands off the skin: thin edges are frayed by the shader
            nn = np.concatenate([from_bl(n.reshape(-1, 3)), edge], 1)
            pk.put(f'{k}{i}.normal', np.round(nn * 32767).astype(np.int16), 4, True)
            pk.put(f'{k}{i}.index', lv[tri].astype(np.uint32).ravel(), 1)
            log('hair', k, i, len(tri))
    json.dump(pk.meta, open(os.path.join(OUT, 'hair.json'), 'w'), separators=(',', ':'))
    open(os.path.join(OUT, 'hair.bin'), 'wb').write(pk.buf)


if mode == 'export':
    export_body(False)
elif mode == 'keeper':
    export_body(True)
elif mode == 'hair':
    export_hair()
