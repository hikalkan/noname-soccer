"""blender -b -P art/build_compact.py   -> public/assets/stadium-compact.{json,bin}
The other ground: an invented, compact one in the middle of a neighbourhood. Four steep stands of their own under low roofs on columns, brick houses in
the corners between them, a pylon behind each. Front wall, first rows and doorways are those of the big bowl (build_stadium.py), so whatever stands
there stands in both. The measures come from src/render/compact-data.json, which the game reads as well; this script never writes them.
Lighting (pylons, lamps under the roofs, pitch bounce) is path traced in Cycles and stored per vertex, in the same parts and the same format"""
import bpy, os, json, math, time
import numpy as np
from mathutils import Vector
HERE = os.path.dirname(os.path.abspath(__file__))
OUT, SRC = os.path.join(HERE, '..', 'public', 'assets'), os.path.join(HERE, '..', 'src', 'render')
T0 = time.time()
log = lambda *a: print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)
read = lambda f: json.load(open(os.path.join(SRC, f), encoding='utf8'))
bpy.ops.wm.read_factory_settings(use_empty=True)
SC = bpy.context.scene

G, D = read('stadium-data.json'), read('compact-data.json')
A, B, R = G['A'], G['B'], G['R']          # first row half extents, corner radius
LOW, UPP = G['low'][:D['low']], D['upp']
FRONT, BAY, AISLE, COL, ROOF, LAMP, MAST = D['front'], D['bay'], D['aisle'], D['column'], D['roof'], D['lamps'], D['masts']
FLOOR, SILL, LID, CAP = D['wall']         # what stands behind the walkway: floor, lower and upper edge of the LED ribbon, coping
TAN = math.tan(math.pi / 8)
# what a face is made of: the whole number in uv.y, the shaders of src/render/stadium.ts go by it. uv.x = metres along
STEP, BRICK, STONE, SHEET, SEAT, STAIR = range(6)          # bowl
SOFFIT, TOP, FASCIA, SLATE, TRIM = range(5)                # roof
GREEN, WHITE, ZINC = range(3)                              # steel
tag = lambda code, w=.5: code + .02 + .96 * float(w)
under = lambda e: ROOF['under'] - ROOF['fall'] * (e - ROOF['front'])          # the roof from below
over = lambda e: under(e) + .95                                               # and from above


class Side:
    """One of the eight straight sides behind the first rows, counted from +x the way the rows run: stands and corners in turn. t = metres along it from its middle, e = metres behind the first row, y = up"""
    def __init__(self, k):
        a = k * math.pi / 4; self.k = k; self.n = (round(math.cos(a), 12), round(math.sin(a), 12)); self.t = (-self.n[1], self.n[0])
        self.stand = k % 2 == 0; self.core = (B - R if k % 4 == 0 else A - R) if self.stand else 0.0
        self.c = (self.n[0] * (A - R), self.n[1] * (B - R)) if self.stand else (math.copysign(A - R, self.n[0]), math.copysign(B - R, self.n[1]))
    def half(self, e): return self.core + (R + e) * TAN
    def at(self, t, e, y): return (self.c[0] + self.n[0] * (R + e) + self.t[0] * t, y, self.c[1] + self.n[1] * (R + e) + self.t[1] * t)
    def look(self, out, up): return (self.n[0] * out, up, self.n[1] * out)
    def way(self, s): return (self.t[0] * s, 0, self.t[1] * s)
    def cut(self, e, more=0.0): w = self.half(e) + more; return np.linspace(-w, w, max(2, round(2 * self.half(9) / 3.2)) + 1)
    def columns(self): m = COL['side'] if self.core > 40 else COL['end']; return [i * BAY for i in range(-m, m + 1)]
    def aisles(self): m = COL['side'] if self.core > 40 else COL['end']; return [(i + .5) * BAY for i in range(-m - 1, m + 1)]


SIDES = [Side(k) for k in range(8)]; STANDS, CORNERS = SIDES[::2], SIDES[1::2]


def path(n_corner=12, step=3.2):
    """closed list of (x, z, nx, nz) along the first row, as in build_stadium.py"""
    P = []; cx, cz = A - R, B - R
    def seg(p0, p1, n):
        k = max(1, round(math.dist(p0, p1) / step))
        for i in range(k): P.append((p0[0] + (p1[0] - p0[0]) * i / k, p0[1] + (p1[1] - p0[1]) * i / k, *n))
    def arc(c, a0):
        for i in range(n_corner): a = a0 + math.pi / 2 * i / n_corner; P.append((c[0] + R * math.cos(a), c[1] + R * math.sin(a), math.cos(a), math.sin(a)))
    seg((A, -cz), (A, cz), (1, 0)); arc((cx, cz), 0); seg((cx, B), (-cx, B), (0, 1)); arc((-cx, cz), math.pi / 2)
    seg((-A, cz), (-A, -cz), (-1, 0)); arc((-cx, -cz), math.pi); seg((-cx, -B), (cx, -B), (0, -1)); arc((cx, -cz), 1.5 * math.pi)
    return P + P[:1]


PATH = path()
ring = lambda d: [(x + nx * d, z + nz * d) for x, z, nx, nz in PATH]
def octagon(e):
    """the straight sides, seen from the points of the path"""
    P = []
    for x, z, nx, nz in PATH:
        f = (math.degrees(math.atan2(nz, nx)) + 22.5) % 45 - 22.5; k = (R + e) / math.cos(math.radians(f)) - R; P.append((x + nx * k, z + nz * k))
    return P


def ring_len(d): return 4 * (A - R + B - R) + 2 * math.pi * (R + d)
def ring_at(d, s):
    """ringPoint() of src/render/stadium.ts"""
    cx, cz, r = A - R, B - R, R + d; q = math.pi / 2 * r; s %= ring_len(d)
    def arc(x, z, k): return lambda s: (x + r * math.cos((k + s / q) * math.pi / 2), z + r * math.sin((k + s / q) * math.pi / 2), math.cos((k + s / q) * math.pi / 2), math.sin((k + s / q) * math.pi / 2))
    for l, f in ((2 * cz, lambda s: (cx + r, -cz + s, 1, 0)), (q, arc(cx, cz, 0)), (2 * cx, lambda s: (cx - s, cz + r, 0, 1)), (q, arc(-cx, cz, 1)), (2 * cz, lambda s: (-cx - r, cz - s, -1, 0)), (q, arc(-cx, -cz, 2)), (2 * cx, lambda s: (-cx + s, -cz - r, 0, -1)), (q, arc(cx, -cz, 3))):
        if s < l: return f(s)
        s -= l
    return (cx + r, -cz, 1, 0)


class Mesh:
    def __init__(self): self.v, self.f, self.uv = [], [], []
    def skin(self, rows, uv, look):
        """a grid of points with common corners. `look` = the way its first field faces, and with it all of them"""
        b, c = len(self.v), len(rows[0])
        for p, u in zip(rows, uv): self.v += [tuple(float(v) for v in q) for q in p]; self.uv += [(float(s), float(w)) for s, w in u]
        q = [(b + i * c + j, b + i * c + j + 1, b + (i + 1) * c + j + 1, b + (i + 1) * c + j) for i in range(len(rows) - 1) for j in range(c - 1)]
        p = [np.array(self.v[i]) for i in q[0]]
        self.f += [f[::-1] for f in q] if np.dot(np.cross(p[2] - p[0], p[3] - p[1]), look) < 0 else q
    def quad(self, p, u, look): self.skin([[p[0], p[1]], [p[3], p[2]]], [[u[0], u[1]], [u[3], u[2]]], look)
    def sweep(self, S, prof, code, more=0.0):
        """the profile [(e, y), ..] along a whole side. Going out it faces up, going up it faces the pitch"""
        L = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(prof[:-1], prof[1:])])]); L /= L[-1]; T = [S.cut(e, more) for e, _ in prof]
        self.skin([[S.at(t, e, y) for t in w] for w, (e, y) in zip(T, prof)], [[(t, tag(code, l)) for t in w] for w, l in zip(T, L)], S.look(prof[0][1] - prof[1][1], prof[1][0] - prof[0][0]))
    def loop(self, inner, h0, outer, h1, code):
        """one step of the profile all the way round behind the first row"""
        s = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(inner[:-1], inner[1:])])])
        self.skin([[(x, h0, z) for x, z in inner], [(x, h1, z) for x, z in outer]], [[(t, tag(code, w)) for t in s] for w in (0, 1)], (h0 - h1, outer[0][0] - inner[0][0], 0))
    def block(self, S, t, e, y, code):
        """masonry: from..to along the side, outwards and up"""
        P = lambda i, j, k: S.at(t[i], e[j], y[k]); w = tag(code)
        for j, out in ((0, -1), (1, 1)): self.quad([P(0, j, 0), P(1, j, 0), P(1, j, 1), P(0, j, 1)], [(t[0], w), (t[1], w), (t[1], w), (t[0], w)], S.look(out, 0))
        for i, s in ((0, -1), (1, 1)): self.quad([P(i, 0, 0), P(i, 1, 0), P(i, 1, 1), P(i, 0, 1)], [(e[0], w), (e[1], w), (e[1], w), (e[0], w)], S.way(s))
        for k, up in ((0, -1), (1, 1)): self.quad([P(0, 0, k), P(1, 0, k), P(1, 1, k), P(0, 1, k)], [(t[0], w), (t[1], w), (t[1], w), (t[0], w)], (0, up, 0))
    def beam(self, a, b, w, h=None, code=0, ends=False):
        """from a to b, w wide and h high. Its ends are mostly inside something else"""
        a, b = np.array(a, float), np.array(b, float); h = h or w; d = (b - a) / np.linalg.norm(b - a); up = np.array((0, 1, 0.)) if abs(d[1]) < .95 else np.array((1., 0, 0)); s = np.cross(d, up); s /= np.linalg.norm(s); u = np.cross(s, d)
        P = lambda t, x, y: a + (b - a) * t + s * w * x / 2 + u * h * y / 2; c = tag(code)
        for x0, y0, x1, y1, look in ((-1, -1, 1, -1, -u), (1, -1, 1, 1, s), (1, 1, -1, 1, u), (-1, 1, -1, -1, -s)): self.quad([P(0, x0, y0), P(0, x1, y1), P(1, x1, y1), P(1, x0, y0)], [(0, c), (1, c), (1, c), (0, c)], look)
        if ends:
            for t, look in ((0, -d), (1, d)): self.quad([P(t, -1, -1), P(t, 1, -1), P(t, 1, 1), P(t, -1, 1)], [(0, c), (1, c), (1, c), (0, c)], look)
    def make(self, name, col):
        me = bpy.data.meshes.new(name); me.from_pydata([(x, -z, y) for x, y, z in self.v], [], self.f); me.update()
        me.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color_index = 0
        m = bpy.data.materials.new(name); m.use_nodes = True; s = m.node_tree.nodes['Principled BSDF'].inputs; s['Base Color'].default_value = (*col, 1); s['Roughness'].default_value = .8; me.materials.append(m)
        o = bpy.data.objects.new(name, me); SC.collection.objects.link(o); return o


bowl, glass, ribbon, roof, steel, dark = (Mesh() for _ in range(6))

# ------------------------------------------------------------------ what it shares with the big one: front wall and first rows, here with a brick front and real seats
bowl.loop(ring(-.9), 0, ring(-.9), 1.45, BRICK); bowl.loop(ring(-.9), 1.45, ring(-.7), 1.45, STONE); bowl.loop(ring(-.7), 1.45, ring(-.7), 1.05, STONE); bowl.loop(ring(-.7), 1.05, ring(0), LOW[0][1], STEP)
for (d0, h0), (d1, h1) in zip(LOW[:-1], LOW[1:]): bowl.loop(ring(d0), h0, ring(d1), h0, STEP); bowl.loop(ring(d1), h0, ring(d1), h1, STEP)
bowl.loop(ring(LOW[-1][0]), FLOOR, octagon(FRONT + .04), FLOOR, STEP)          # the walkway takes up the round of the rows and gives it to the straight walls


def seats(line, h, shape):
    """a row of them along [(x, z, nx, nz, metres), ..]: pan and back, one skin"""
    bowl.skin([[(x + nx * o, h + y, z + nz * o) for x, z, nx, nz, _ in line] for o, y in shape], [[(s, tag(SEAT, w)) for *_, s in line] for w in (0, .4, 1)], (0, 1, 0))


for i, (d, h) in enumerate(LOW[:-1]):          # gaps where crowd.ts leaves its aisles, at the doorways and for the dugouts
    L = ring_len(d); n = round(L / 15.5); own = .56 / (L / int(L / .56)); run = []
    def free(s):
        x, z, nx, nz = ring_at(d, s)
        if (s / L * n) % 1 < 1.3 / 15.5 or (i >= 8 and any(math.hypot(x - v[0] - v[2] * d, z - v[1] - v[3] * d) < 2.1 for v in G['vom'])): return False
        return not (z < 0 and d < 2.4 and abs(abs(x) - 8.5) < 4.15)
    for s in list(np.arange(0, L, .14)) + [L]:
        if s < L and free(s): run.append(s); continue
        if len(run) > 5: seats([(*ring_at(d, t), t * own) for t in np.linspace(run[0], run[-1], max(2, math.ceil((run[-1] - run[0]) / 3.2) + 1))], h, ((.46, .42), (.68, .40), (.78, .80)))
        run = []

# ------------------------------------------------------------------ the wall behind the walkway: brick, the LED ribbon, coping
for S in SIDES: bowl.sweep(S, [(FRONT, FLOOR), (FRONT, SILL)], BRICK); bowl.sweep(S, [(FRONT, LID), (FRONT, CAP)], STONE)
WIDE = [2 * S.half(FRONT) for S in SIDES]; OFF = [sum(WIDE[:k]) for k in range(8)]; ROUND = sum(WIDE); DOORS = []
for x, z, nx, nz in G['vom']:
    S = SIDES[{(1, 0): 0, (0, 1): 2, (-1, 0): 4, (0, -1): 6}[(round(nx), round(nz))]]; t = (x - S.c[0]) * S.t[0] + (z - S.c[1]) * S.t[1]; DOORS.append(OFF[S.k] + S.half(FRONT) + t)
    for q in ((t - 1.5, t - 1.2), (t + 1.2, t + 1.5)): bowl.block(S, q, (FRONT - .38, FRONT + .02), (FLOOR, 6.95), STONE)
    bowl.block(S, (t - 1.5, t + 1.5), (FRONT - .38, FRONT + .4), (6.95, 7.25), STONE); bowl.quad([S.at(t + q, FRONT, y) for q, y in ((-1.5, SILL), (1.5, SILL), (1.5, LID), (-1.5, LID))], [(t + q, tag(BRICK)) for q in (-1.5, 1.5, 1.5, -1.5)], S.look(-1, 0))
    dark.quad([S.at(t + q, FRONT - .27, y) for q, y in ((-1.2, FLOOR + .02), (1.2, FLOOR + .02), (1.2, 6.95), (-1.2, 6.95))], [(0, 0), (1, 0), (1, 1), (0, 1)], S.look(-1, 0))
# from doorway to doorway only whole panes: no sponsor is ever cut. One pane of the texture is BAND metres long for the shader, whatever it is here
BAND = ring_len(G['upp'][0][0] - 1); BAND /= round(BAND / 5.76); DOORS.sort(); pane = 0
for a, b in zip(DOORS, DOORS[1:] + [DOORS[0] + ROUND]):
    a += 1.45; b -= 1.45; n = max(1, round((b - a) / 4.8)); u = lambda s: (pane + (s - a) / (b - a) * n) * BAND
    for lap in (0, 1):
        for S in SIDES:
            o = OFF[S.k] + lap * ROUND; s0, s1 = max(a, o), min(b, o + WIDE[S.k])
            if s1 - s0 > .01: T = np.linspace(s0, s1, max(2, math.ceil((s1 - s0) / 3.2) + 1)); ribbon.skin([[S.at(s - o - WIDE[S.k] / 2, FRONT, y) for s in T] for y in (SILL, LID)], [[(u(s), w) for s in T] for w in (0, 1)], S.look(-1, 0))
    pane += n + 1

# ------------------------------------------------------------------ four steep stands
def between(lo, hi, gaps):
    for a, b in sorted(gaps):
        if a - lo > .6: yield lo, a
        lo = max(lo, b)
    if hi - lo > .6: yield lo, hi


def lattice(S, e, lo, hi, w, thin, posts):
    """a girder along the stand"""
    W = S.half(e) - .3; n = int(W / (BAY / 4)); T = [-W] + [i * BAY / 4 for i in range(-n, n + 1)] + [W]
    for i, (a, b) in enumerate(zip(T[:-1], T[1:])):
        for y in (lo, hi): steel.beam(S.at(a, e, y), S.at(b, e, y), w)
        p, q = (lo, hi) if i % 2 else (hi, lo); steel.beam(S.at(a, e, p), S.at(b, e, q), thin)
        if posts: steel.beam(S.at(b, e, lo), S.at(b, e, hi), thin)


BACK, EDGE, REAR = D['back'], ROOF['front'], ROOF['back']; DEEP = [REAR, 19.4, 13.9, 8.4, EDGE + .3]
CHORD = [(24.0, 18.75), (19.0, 18.45), (COL['out'], 18.0), (9.0, 18.75), (4.2, 20.0)]
for S in STANDS:
    bowl.sweep(S, [(FRONT, CAP), (FRONT + .25, CAP)], STONE); bowl.sweep(S, [(FRONT + .25, CAP), (FRONT + .25, UPP[0][1])], STONE)
    for j, ((e0, h0), (e1, h1)) in enumerate(zip(UPP[:-1], UPP[1:])):
        bowl.sweep(S, [(e0 if j else FRONT + .25, h0), (e1, h0)], STEP); bowl.sweep(S, [(e1, h0), (e1, h1)], STEP)
        gaps = [(a - AISLE, a + AISLE) for a in S.aisles()] + ([(c - .6, c + .6) for c in S.columns()] if j == COL['row'] else []); W = S.half(e0) - .5
        for a, b in between(-W, W, gaps): seats([(*S.at(t, e0, 0)[::2], *S.n, t) for t in np.linspace(a, b, max(2, math.ceil((b - a) / 3.2) + 1))], h0, ((.44, .42), (.64, .40), (.74, .82)))
        for a in S.aisles(): m = (e0 + e1) / 2; bowl.skin([[S.at(a + q, e, y) for q in (-AISLE + .03, AISLE - .03)] for e, y in ((m, h0), (m, (h0 + h1) / 2), (e1, (h0 + h1) / 2))], [[(a + q, tag(STAIR, w)) for q in (-AISLE, AISLE)] for w in (0, .5, 1)], S.look(-1, 0))
    e, h = UPP[-1]; bowl.sweep(S, [(e, h), (BACK, h)], STEP); bowl.sweep(S, [(BACK, h), (BACK, 17.9), (BACK, under(BACK))], SHEET)
    bowl.sweep(S, [(REAR, over(REAR)), (REAR, 10), (REAR, 0)], BRICK)          # the street side
    # the roof: a light coloured soffit falling to the back, a deep board in the colour of the club along its front edge, sheets on top
    X = .4; roof.sweep(S, [(e, under(e)) for e in DEEP], SOFFIT, X)
    lip = under(EDGE + .3); roof.sweep(S, [(EDGE + .3, lip), (EDGE + .3, 21.25)], TRIM, X); roof.sweep(S, [(EDGE + .3, 21.25), (EDGE, 21.25)], TRIM, X); roof.sweep(S, [(EDGE, 21.25), (EDGE, ROOF['top'])], FASCIA, X)
    roof.sweep(S, [(EDGE, ROOF['top']), (EDGE + .2, ROOF['top'])], TRIM, X); roof.sweep(S, [(EDGE + .2, ROOF['top']), (EDGE + .2, over(EDGE + .2))], TRIM, X); roof.sweep(S, [(e, over(e)) for e in (EDGE + .2, 8.6, 14, 19.4, REAR)], TOP, X)
    for s in (-1, 1):
        # the ends of a stand are closed: sheets inside and outside, a brick pier in front, a board under the edge of the roof
        G0 = lambda e, y, o=0.0: S.at(s * (S.half(e) + o), e, y); deck = lambda e: UPP[0][1] + max(0, e - UPP[0][0]) * .795 - .7
        E = [FRONT + .25, 11, 13.5, 16, 18.5, 21, 22.46, BACK]; bowl.skin([[G0(e, deck(e) + (under(e) - deck(e)) * w) for e in E] for w in (0, .25, .5, .75, 1)], [[(e, tag(SHEET, w)) for e in E] for w in (0, .25, .5, .75, 1)], S.way(-s))
        E = [FRONT, 11, 13.5, 16, 18.5, 21, REAR]; bowl.skin([[G0(e, 14 + (over(e) - .1 - 14) * w, .38) for e in E] for w in (0, .33, .66, 1)], [[(e, tag(SHEET, w)) for e in E] for w in (0, .33, .66, 1)], S.way(s))
        m = S.half(FRONT) + .19; t = sorted((s * (m - .42), s * (m + .42))); bowl.block(S, t, (FRONT - .18, FRONT + .5), (CAP, under(FRONT + .5) - .02), BRICK); bowl.block(S, (t[0] - .1, t[1] + .1), (FRONT - .28, FRONT + .5), (CAP, CAP + .5), STONE)
        E = [EDGE, 8.4, 13.9, 19.4, REAR]; roof.skin([[G0(e, y(e), X + .02) for e in E] for y in (lambda e: under(e) - .3, lambda e: over(e) + .06)], [[(e, tag(TRIM, w)) for e in E] for w in (0, 1)], S.way(s))
    # columns, a deep girder over them, frames across, a second girder with the lamps along the front
    for c in S.columns():
        o = COL['out']; steel.beam(S.at(c, o, UPP[COL['row']][1]), S.at(c, o, 18.0), .34); bowl.block(S, (c - .28, c + .28), (o - .27, o + .27), (UPP[COL['row']][1], UPP[COL['row']][1] + .32), STONE)
        for s in (-1, 1): steel.beam(S.at(c + .1 * s, o, 16.3), S.at(c + 1.9 * s, o, 18.05), .16)
    lattice(S, COL['out'], 18.0, under(COL['out']) - .15, .26, .15, True); lattice(S, 4.0, 19.95, under(4) - .14, .2, .12, False)
    n = int((S.half(4) - .6) / (BAY / 2))
    for t in (i * BAY / 2 for i in range(-n, n + 1)):
        P = [(e, y, under(e) - .11) for e, y in CHORD]
        for (e0, y0, z0), (e1, y1, z1) in zip(P[:-1], P[1:]): steel.beam(S.at(t, e0, y0), S.at(t, e1, y1), .2, .26); steel.beam(S.at(t, e0, z0), S.at(t, e1, z1), .18); steel.beam(S.at(t, e0, z0), S.at(t, e1, y1), .12)
        for e, y, z in P: steel.beam(S.at(t, e, y), S.at(t, e, z), .14)
    T = S.cut(FRONT + .12)
    for i, (a, b) in enumerate(zip(T[1:-2], T[2:-1])):          # hand rail
        steel.beam(S.at(a, FRONT + .12, 7.0), S.at(b, FRONT + .12, 7.0), .06, code=WHITE); steel.beam(S.at(a, FRONT + .12, CAP), S.at(a, FRONT + .12, 7.0), .05, code=WHITE)
# the stand across from the cameras has a gable of its own in the middle of its roof
S = SIDES[6]; W, H, E = 8.0, 26.2, 14.0; f = tag(FASCIA)
roof.quad([S.at(-W, EDGE, ROOF['top']), S.at(W, EDGE, ROOF['top']), S.at(0, EDGE, H), S.at(0, EDGE, H)], [(-W, f), (W, f), (0, f), (0, f)], S.look(-1, 0)); roof.quad([S.at(-W, E, over(E)), S.at(W, E, over(E)), S.at(0, E, H), S.at(0, E, H)], [(-W, tag(TOP)), (W, tag(TOP)), (0, tag(TOP)), (0, tag(TOP))], S.look(1, 0))
for s in (-1, 1): roof.quad([S.at(s * W, EDGE, over(EDGE)), S.at(s * W, E, over(E)), S.at(0, E, H), S.at(0, EDGE, H)], [(q, tag(TOP)) for q in (0, 11, 11, 0)], (S.t[0] * s, 1, S.t[1] * s)); roof.beam(S.at(s * (W + .5), EDGE - .08, ROOF['top'] - .15), S.at(0, EDGE - .08, H + .1), .3, .36, TRIM)
steel.beam(S.at(0, EDGE + .4, H - .3), S.at(0, EDGE + .4, H + 4.2), .09, code=WHITE)

# ------------------------------------------------------------------ the houses in the corners
box = 0
for S in CORNERS:
    W = S.half(FRONT); T = [-W] + [c + q for c in (-6.6, -3.3, 0, 3.3, 6.6) for q in (-.85, .85)] + [W]; Y = [CAP, 7.5, 9.9, 11.3, 13.7, 15.5, D['house']]; wall = S.look(-1, 0); f = tag(BRICK)
    for i, (a, b) in enumerate(zip(T[:-1], T[1:])):
        for k, (y0, y1) in enumerate(zip(Y[:-1], Y[1:])):
            if i % 2 == 0 or k not in (1, 3): n = 3 if b - a > 1.8 else 2; X = np.linspace(a, b, n); bowl.skin([[S.at(t, FRONT, y) for t in X] for y in (y0, y1)], [[(t, f) for t in X] for _ in (0, 1)], wall); continue
            # a window: a room behind it (the glass shader), deep reveals, sill and lintel. Those upstairs end in an arch
            c, box = (a + b) / 2, box + 1; IN = FRONT + .35; g = tag(STONE); top = y1 if k == 1 else y1 - .85
            glass.quad([S.at(a, IN, y0), S.at(b, IN, y0), S.at(b, IN, y1), S.at(a, IN, y1)], [(box * 4.2 + u, w) for u, w in ((1.25, 0), (2.95, 0), (2.95, 1), (1.25, 1))], wall)
            for t, s in ((a, 1), (b, -1)): bowl.quad([S.at(t, FRONT, y0), S.at(t, IN, y0), S.at(t, IN, top), S.at(t, FRONT, top)], [(q, g) for q in (0, .35, .35, 0)], S.way(s))
            bowl.quad([S.at(a, FRONT, y0), S.at(b, FRONT, y0), S.at(b, IN, y0), S.at(a, IN, y0)], [(t, g) for t in (a, b, b, a)], (0, 1, 0)); bowl.block(S, (a - .15, b + .15), (FRONT - .16, FRONT + .02), (y0 - .18, y0), STONE)
            if k == 1: bowl.quad([S.at(a, FRONT, y1), S.at(b, FRONT, y1), S.at(b, IN, y1), S.at(a, IN, y1)], [(t, g) for t in (a, b, b, a)], (0, -1, 0)); bowl.block(S, (a - .2, b + .2), (FRONT - .1, FRONT + .02), (y1, y1 + .34), STONE); continue
            Q = [(c - .85 * math.cos(math.pi * q / 8), top + .85 * math.sin(math.pi * q / 8)) for q in range(9)]; bowl.skin([[S.at(t, FRONT, y) for t, y in Q], [S.at(t, FRONT, y1) for t, _ in Q]], [[(t, f) for t, _ in Q]] * 2, wall)
            bowl.skin([[S.at(t, FRONT, y) for t, y in Q], [S.at(t, IN, y) for t, y in Q]], [[(t, g) for t, _ in Q]] * 2, S.way(1)); bowl.block(S, (c - .15, c + .15), (FRONT - .14, FRONT + .02), (y1 - .12, y1 + .34), STONE)
    for t in (-8.25, -4.95, -1.65, 1.65, 4.95, 8.25): bowl.block(S, (t - .3, t + .3), (FRONT - .22, FRONT + .02), (CAP, 15.0), BRICK); bowl.block(S, (t - .38, t + .38), (FRONT - .3, FRONT + .02), (15.0, 15.3), STONE)
    w = W - .7; bowl.block(S, (-w, w), (FRONT - .12, FRONT + .02), (10.45, 10.7), STONE); bowl.block(S, (-w, w), (FRONT - .34, FRONT + .02), (15.3, 15.52), STONE); bowl.block(S, (-w, w), (FRONT - .55, FRONT + .02), (15.52, 15.85), STONE); bowl.block(S, (-w, w), (FRONT - .1, FRONT + .4), (D['house'], D['house'] + .16), STONE)
    bowl.sweep(S, [(FRONT + .35, D['house']), (FRONT + .35, 16.0)], BRICK)
    for e, s in ((FRONT, -1), (FRONT + .35, 1)): bowl.quad([S.at(t, e, y) for t, y in ((-2.9, 16.7), (2.9, 16.7), (0, 17.75), (0, 17.75))], [(t, f) for t in (-2.9, 2.9, 0, 0)], S.look(s, 0))
    for s in (-1, 1): bowl.beam(S.at(3.05 * s, FRONT + .17, 16.72), S.at(0, FRONT + .17, 17.86), .55, .16, STONE)
    roof.block(S, (-.42, .42), (FRONT - .1, FRONT + .01), (16.85, 17.45), FASCIA)
    roof.sweep(S, [(FRONT + .35, 16.1), (12.2, 17.65), (15.5, 19.2)], SLATE); roof.sweep(S, [(15.5, 19.2), (20, 17.9), (REAR, 16.6)], SLATE); bowl.sweep(S, [(REAR, 16.6), (REAR, 8), (REAR, 0)], BRICK)
    for t in (-7.5, 7.5):
        bowl.block(S, (t - .55, t + .55), (13.2, 14.1), (17.4, 20.9), BRICK); bowl.block(S, (t - .65, t + .65), (13.1, 14.2), (20.9, 21.15), STONE)
        for q in (-.35, 0, .35): bowl.block(S, (t + q - .12, t + q + .12), (13.53, 13.77), (21.15, 21.65), BRICK)
    # the pylon behind it: four legs drawn in towards the top, a frame of lamps
    leg = lambda y: .95 - .45 * (y - 17.5) / 16.7; Q = np.linspace(17.5, 34.2, 7); C4 = ((-1, -1), (1, -1), (1, 1), (-1, 1))
    for k, (y0, y1) in enumerate(zip(Q[:-1], Q[1:])):
        for i in range(4):
            (a, b), (c, d) = C4[i], C4[(i + 1) % 4]; p, q = leg(y0), leg(y1); steel.beam(S.at(a * p, 17 + b * p, y0), S.at(a * q, 17 + b * q, y1), .17, code=ZINC); steel.beam(S.at(a * q, 17 + b * q, y1), S.at(c * q, 17 + d * q, y1), .09, code=ZINC)
            if (i + k) % 2: a, b, c, d = c, d, a, b
            steel.beam(S.at(a * p, 17 + b * p, y0), S.at(c * q, 17 + d * q, y1), .09, code=ZINC)
    for y in (33.7, 36.2, 38.7): steel.beam(S.at(-3.2, 16.75, y), S.at(3.2, 16.75, y), .16, code=ZINC, ends=True)
    for t in (-3.2, -1.1, 1.1, 3.2): steel.beam(S.at(t, 16.75, 33.7), S.at(t, 16.75, 38.7), .14, code=ZINC, ends=True)
    for t in (-.5, .5): steel.beam(S.at(t, 17.5, 34.2), S.at(t, 16.75, 38.5), .12, code=ZINC)
    if S.n[1] < 0:          # the two across from the cameras carry the big screens, stadium.ts hangs them there
        for t in (-3.6, 3.6): steel.beam(S.at(t, 12.25, 17.4), S.at(t, 12.25, 24.4), .3, ends=True); steel.beam(S.at(t, 12.25, 23), S.at(t, 15.3, 19.0), .18)
        for y in (18.7, 23.9): steel.beam(S.at(-5.4, 12.0, y), S.at(5.4, 12.0, y), .2, ends=True)

# ------------------------------------------------------------------ lamps: place, where they look to, size. As in stadium.ts
aim = lambda p: np.array((p[0] * .25, 0, p[2] * .2)); LIGHTS = []
for S in STANDS:
    for t in LAMP['side'] if S.core > 40 else LAMP['end']: LIGHTS.append((np.array(S.at(t, LAMP['out'], LAMP['y'])), LAMP['size'], 30000)); steel.beam(S.at(t, 4.0, 19.95), S.at(t, LAMP['out'] + .3, LAMP['y'] + .1), .1)
for S in CORNERS:
    for y in MAST['y']: LIGHTS.append((np.array((math.copysign(MAST['x'], S.n[0]), y, math.copysign(MAST['z'], S.n[1]))), MAST['size'], 130000))
for p, k, _ in LIGHTS: q = aim(p) - p; q /= np.linalg.norm(q); steel.beam(p - q * .06, p - q * (.12 + .2 * k), 4.6 * k + .2, 1.9 * k + .16, code=ZINC, ends=True)

objs = dict(bowl=(bowl, (.30, .27, .24)), glass=(glass, (.05, .06, .08)), ribbon=(ribbon, (.02, .02, .02)), roof=(roof, (.42, .45, .42)), steel=(steel, (.09, .16, .12)), dark=(dark, (.05, .055, .07)))
made = {k: (m, m.make(k, c)) for k, (m, c) in objs.items()}
assert made['bowl'][1].data.polygons[0].normal.x < -.9, 'the front wall has to face the pitch'
log({k: (len(m.v), len(m.f) * 2) for k, (m, _) in made.items()})
me = bpy.data.meshes.new('pitch'); me.from_pydata([(-59, -40, 0), (59, -40, 0), (59, 40, 0), (-59, 40, 0)], [], [(0, 1, 2, 3)])          # bounce card
g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.09, .19, .045, 1); me.materials.append(g)
SC.collection.objects.link(bpy.data.objects.new('pitch', me))


def light(kind, p, power, colour, soft, to=None):
    L = bpy.data.lights.new('f', kind); L.energy = power; L.color = colour; L.shadow_soft_size = soft; o = bpy.data.objects.new('f', L); o.location = (p[0], -p[2], p[1]); SC.collection.objects.link(o)
    if to is not None: L.spot_size = math.radians(150); L.spot_blend = .8; o.rotation_euler = (Vector((to[0], -to[2], to[1])) - o.location).to_track_quat('-Z', 'Y').to_euler()


for p, k, power in LIGHTS: q = aim(p) - p; light('SPOT', p + q / np.linalg.norm(q) * .15, power, (.93, .96, 1), .8 * k, aim(p))
for S in STANDS:          # warm lamps under the roofs: the last rows, the back wall and the steel have a light of their own
    for t in S.aisles(): light('POINT', S.at(t, 19.5, 16.7), 520, (1, .84, .62), .3)
w = bpy.data.worlds.new('w'); SC.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.10, .13, .24, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .35
SC.render.engine = 'CYCLES'
pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'OPTIX'; pr.get_devices()
for dv in pr.devices: dv.use = dv.type == 'OPTIX'
SC.cycles.device = 'GPU'; SC.cycles.samples = 220; SC.cycles.max_bounces = 4; SC.render.bake.target = 'VERTEX_COLORS'

# ------------------------------------------------------------------ bake and write, as build_stadium.py does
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
json.dump(meta, open(os.path.join(OUT, 'stadium-compact.json'), 'w'), separators=(',', ':'))
open(os.path.join(OUT, 'stadium-compact.bin'), 'wb').write(buf)
log('bytes', len(buf), 'lamps', len(LIGHTS), 'doors', len(DOORS))
