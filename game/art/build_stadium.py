"""blender -b -P art/build_stadium.py   -> public/assets/stadium.{json,bin}
An invented 45k seat bowl. Lighting (floodlights + pitch bounce) is path traced in Cycles and stored per vertex."""
import bpy, os, sys, json, math, time
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'assets')
T0 = time.time()
log = lambda *a: print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

A, B, R = 60.0, 41.0, 14.0          # first row half extents, corner radius
LOW = [(0.82 * i, 1.10 + 0.40 * i) for i in range(24)]
UPP = [(18.4 + 0.80 * j, 14.9 + 0.56 * j) for j in range(26)]


def path(n_corner=12, step=3.2):
    """closed list of (x, z, nx, nz) on the base rounded rectangle, counter clockwise from +x"""
    P = []
    cx, cz = A - R, B - R
    def seg(p0, p1, n):
        L = math.dist(p0, p1); k = max(1, round(L / step))
        for i in range(k):
            t = i / k; P.append((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, *n))
    def arc(c, a0):
        for i in range(n_corner):
            a = a0 + math.pi / 2 * i / n_corner; P.append((c[0] + R * math.cos(a), c[1] + R * math.sin(a), math.cos(a), math.sin(a)))
    seg((A, -cz), (A, cz), (1, 0)); arc((cx, cz), 0)
    seg((cx, B), (-cx, B), (0, 1)); arc((-cx, cz), math.pi / 2)
    seg((-A, cz), (-A, -cz), (-1, 0)); arc((-cx, -cz), math.pi)
    seg((-cx, -B), (cx, -B), (0, -1)); arc((cx, -cz), 1.5 * math.pi)
    return np.array(P)


PATH = path()
NP = len(PATH)


class Mesh:
    def __init__(self): self.v = []; self.f = []; self.uv = []; self.n = 0
    def strip(self, d0, h0, d1, h1, flip=False):
        """sweep one profile segment around the bowl; own vertices so it stays faceted"""
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.vstack([PATH, PATH[:1]])[:, :2] + np.vstack([PATH, PATH[:1]])[:, 2:] * d0, axis=0).T))])
        P = np.vstack([PATH, PATH[:1]])
        for (d, h, w) in ((d0, h0, 0), (d1, h1, 1)):
            self.v += [(p[0] + p[2] * d, h, p[1] + p[3] * d) for p in P]
            self.uv += [(s[i], w) for i in range(NP + 1)]
        b, m = self.n, NP + 1
        for i in range(NP):
            q = (b + i, b + i + 1, b + m + i + 1, b + m + i)
            self.f.append(q if flip else q[::-1])
        self.n += 2 * m
    def box(self, a, b, w, h=None):
        """beam from a to b"""
        a, b = np.array(a, float), np.array(b, float)
        h = h or w
        d = b - a; d /= np.linalg.norm(d)
        up = np.array((0, 1, 0.)) if abs(d[1]) < .95 else np.array((1., 0, 0))
        s = np.cross(d, up); s /= np.linalg.norm(s); u = np.cross(s, d)
        c = [a + s * w * x / 2 + u * h * y / 2 + (b - a) * t for t in (0, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for q in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (3, 2, 1, 0), (4, 5, 6, 7)):
            self.v += [tuple(c[i]) for i in q]; self.uv += [(0, 0), (1, 0), (1, 1), (0, 1)]
            self.f.append((self.n, self.n + 1, self.n + 2, self.n + 3)); self.n += 4
    def quad(self, *p):
        self.v += [tuple(q) for q in p]; self.uv += [(0, 0), (1, 0), (1, 1), (0, 1)]
        self.f.append((self.n, self.n + 1, self.n + 2, self.n + 3)); self.n += 4
    def make(self, name, col):
        me = bpy.data.meshes.new(name)
        me.from_pydata([(x, -z, y) for x, y, z in self.v], [], self.f); me.update()
        me.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT')
        me.color_attributes.active_color_index = 0
        m = bpy.data.materials.new(name); m.use_nodes = True
        m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*col, 1)
        m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = .8
        me.materials.append(m)
        o = bpy.data.objects.new(name, me); SC.collection.objects.link(o)
        return o


bowl, glass, ribbon, roof, steel, dark = (Mesh() for _ in range(6))
# front wall + lower tier
bowl.strip(-0.9, 0, -0.9, 1.45); bowl.strip(-0.9, 1.45, -0.7, 1.45); bowl.strip(-0.7, 1.45, -0.7, 1.05)
bowl.strip(-0.7, 1.05, 0, 1.10)
for (d0, h0), (d1, h1) in zip(LOW[:-1], LOW[1:]):
    bowl.strip(d0, h0, d1, h0); bowl.strip(d1, h0, d1, h1)
d, h = LOW[-1]
bowl.strip(d, h, d + 1.6, h); bowl.strip(d + 1.6, h, d + 1.6, h + 0.7)
glass.strip(d + 1.62, h + 0.7, d + 1.62, h + 3.1)
bowl.strip(d + 1.6, h + 3.1, 17.4, 13.55)                    # slab underside
ribbon.strip(17.40, 13.55, 17.40, 14.75)                     # LED fascia
bowl.strip(17.4, 14.75, 17.6, 14.75); bowl.strip(17.6, 14.75, 17.6, 14.4); bowl.strip(17.6, 14.4, 18.4, 14.9)
for (d0, h0), (d1, h1) in zip(UPP[:-1], UPP[1:]):
    bowl.strip(d0, h0, d1, h0); bowl.strip(d1, h0, d1, h1)
d, h = UPP[-1]
bowl.strip(d, h, d + 1.8, h); dark.strip(d + 1.8, h, d + 1.8, h + 6.5)
# roof: thin wing profile, light coloured soffit
RF = [(41.5, 36.4), (30, 37.4), (18, 37.0), (9.0, 35.6)]
for (d0, h0), (d1, h1) in zip(RF[:-1], RF[1:]):
    roof.strip(d0, h0, d1, h1)
roof.strip(9.0, 35.6, 9.0, 36.7)
for (d0, h0), (d1, h1) in zip(RF[:-1], RF[1:]):
    roof.strip(d0, h0 + (1.6 if d0 < 41 else .6), d1, h1 + (1.6 if d1 > 9 else 1.1), True)
# radial trusses + ring beams
for i in range(0, NP, 3):
    x, z, nx, nz = PATH[i]
    P = lambda d, h: (x + nx * d, h, z + nz * d)
    top = [(41.0, 35.9), (33, 36.7), (25, 36.8), (17, 36.4), (9.4, 35.2)]
    bot = [(41.0, 31.0), (33, 33.4), (25, 34.6), (17, 34.9), (9.4, 34.4)]
    for a, b in zip(bot[:-1], bot[1:]): steel.box(P(*a), P(*b), .24, .30)
    for a, b in zip(top[:-1], bot[1:]): steel.box(P(*a), P(*b), .13)
    for a, b in zip(top, bot): steel.box(P(*a), P(*b), .15)
for d, h, w in ((9.4, 34.4, .34), (17, 34.9, .2), (25, 34.6, .2), (33, 33.4, .2)):
    for i in range(NP):
        p, q = PATH[i], PATH[(i + 1) % NP]
        steel.box((p[0] + p[2] * d, h, p[1] + p[3] * d), (q[0] + q[2] * d, h, q[1] + q[3] * d), w)
# hand rails
for d, h in ((-0.8, 2.15), (17.5, 15.55)):
    for i in range(NP):
        p, q = PATH[i], PATH[(i + 1) % NP]
        steel.box((p[0] + p[2] * d, h, p[1] + p[3] * d), (q[0] + q[2] * d, h, q[1] + q[3] * d), .07)
        if i % 2 == 0: steel.box((p[0] + p[2] * d, h - .7, p[1] + p[3] * d), (p[0] + p[2] * d, h, p[1] + p[3] * d), .06)
# vomitories: dark doorways cut into the lower tier
VOM = []
acc = 0
for i in range(NP):
    p, q = PATH[i], PATH[(i + 1) % NP]
    acc += math.hypot(q[0] - p[0], q[1] - p[1])
    if acc > 21 and abs(p[2] * p[3]) < .05:
        acc = 0
        x, z, nx, nz = p; tx, tz = -nz, nx
        d0, h0 = LOW[9]; d1, h1 = LOW[15]; w = 1.7
        Q = lambda s, d, h: (x + nx * d + tx * s, h, z + nz * d + tz * s)
        dark.quad(Q(-w, d0, h0 + .02), Q(w, d0, h0 + .02), Q(w, d0 + .02, h0 + 2.5), Q(-w, d0 + .02, h0 + 2.5))
        for s in (-w, w):
            bowl.quad(*[Q(s, a, b) for a, b in ((d0 - .15, h0), (d1, h0), (d1, h1 + .5), (d0 - .15, h0 + 2.5))][:: (1 if s > 0 else -1)])
        bowl.quad(Q(-w - .1, d0 - .15, h0 + 2.5), Q(w + .1, d0 - .15, h0 + 2.5), Q(w + .1, d1, h1 + .5), Q(-w - .1, d1, h1 + .5))
        VOM.append([float(x), float(z), float(nx), float(nz)])

objs = dict(bowl=(bowl, (.42, .43, .46)), glass=(glass, (.05, .06, .08)), ribbon=(ribbon, (.02, .02, .02)), roof=(roof, (.62, .64, .68)), steel=(steel, (.70, .72, .75)), dark=(dark, (.05, .055, .07)))
made = {k: (m, m.make(k, c)) for k, (m, c) in objs.items()}
log({k: len(m.v) for k, (m, _) in made.items()})
# pitch as bounce card
me = bpy.data.meshes.new('pitch'); me.from_pydata([(-59, -40, 0), (59, -40, 0), (59, 40, 0), (-59, 40, 0)], [], [(0, 1, 2, 3)])
g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.09, .19, .045, 1); me.materials.append(g)
SC.collection.objects.link(bpy.data.objects.new('pitch', me))
# floodlights: clusters hanging from the inner roof ring
LAMPS = []
for i in range(NP):
    x, z, nx, nz = PATH[i]
    corner = abs(nx * nz) > .05
    k = i % 4 == 1 if not corner else i % 3 == 1
    if k:
        LAMPS.append([float(x + nx * 8.6), 34.0, float(z + nz * 8.6), float(-nx), float(-nz)])
for x, y, z, nx, nz in LAMPS:
    L = bpy.data.lights.new('f', 'SPOT'); L.energy = 52000; L.color = (.93, .96, 1); L.spot_size = math.radians(118); L.spot_blend = .8; L.shadow_soft_size = .8
    o = bpy.data.objects.new('f', L); o.location = (x, -z, y)
    t = Vector((x * .25, -z * .15, 0)); o.rotation_euler = (t - o.location).to_track_quat('-Z', 'Y').to_euler(); SC.collection.objects.link(o)
w = bpy.data.worlds.new('w'); SC.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .13, .24, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
SC.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for dv in pr.devices: dv.use = dv.type == 'OPTIX'
SC.cycles.device = 'GPU'; SC.cycles.samples = 220; SC.cycles.max_bounces = 4
SC.render.bake.target = 'VERTEX_COLORS'
buf, meta = bytearray(), {}
def put(k, a, c, norm=False):
    while len(buf) % 4: buf.extend(b'\0')
    meta[k] = dict(o=len(buf), n=int(a.size // c), c=c, t=str(a.dtype), norm=norm); buf.extend(a.tobytes())
scale = None
for k, (m, o) in made.items():
    for q in bpy.data.objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS')
    n = len(o.data.vertices)
    c = np.empty(n * 4, np.float32); o.data.color_attributes['Bake'].data.foreach_get('color', c); c = c.reshape(-1, 4)[:, :3]
    if scale is None: scale = 1 / max(1e-6, np.percentile(c.max(1), 96))
    c = np.clip(c * scale, 0, 4) ** (1 / 2.2) / (4 ** (1 / 2.2))
    v = np.array(m.v, np.float32); tri = np.array(m.f, np.uint32)[:, [0, 1, 2, 0, 2, 3]].reshape(-1)
    nr = np.empty(n * 3, np.float32); o.data.vertex_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3); nr = np.stack([nr[:, 0], nr[:, 2], -nr[:, 1]], 1)
    put(k + '.position', v, 3); put(k + '.normal', np.round(np.concatenate([nr, nr[:, :1] * 0], 1) * 32767).astype(np.int16), 4, True)
    put(k + '.color', np.round(np.concatenate([c, c[:, :1] * 0 + 1], 1) * 255).astype(np.uint8), 4, True)
    put(k + '.uv', np.array(m.uv, np.float32), 2); put(k + '.index', tri, 1)
    log('baked', k, n, 'mean', float(c.mean()))
json.dump(meta, open(os.path.join(OUT, 'stadium.json'), 'w'), separators=(',', ':'))
open(os.path.join(OUT, 'stadium.bin'), 'wb').write(buf)
json.dump(dict(A=A, B=B, R=R, low=LOW, upp=UPP, lamps=LAMPS, vom=VOM), open(os.path.join(HERE, '..', 'src', 'render', 'stadium-data.json'), 'w'))
log('bytes', len(buf), 'lamps', len(LAMPS), 'vom', len(VOM))
