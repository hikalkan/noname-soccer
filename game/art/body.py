"""Sculpts every body / kit part of the footballer as signed distance fields."""
import numpy as np
from sdf import *

# ---------------------------------------------------------------- skeleton
S = np.array([0.187, 1.438, -0.015], F)            # left shoulder
ARM = 0.7071
UP, FO = 0.285, 0.255                              # arm segment lengths
J = {
    'hips': (0, 0.97, 0), 'spine': (0, 1.09, 0.0), 'chest': (0, 1.25, -0.008),
    'neck': (0, 1.505, -0.022), 'head': (0, 1.595, -0.004),
    'clavL': (0.03, 1.45, -0.005), 'armL': tuple(S),
    'foreL': (S[0] + UP * ARM, S[1] - UP * ARM, S[2]),
    'handL': (S[0] + (UP + FO) * ARM, S[1] - (UP + FO) * ARM, S[2]),
    'thighL': (0.094, 0.945, 0.0), 'shinL': (0.108, 0.515, 0.006),
    'footL': (0.112, 0.088, -0.022), 'toeL': (0.122, 0.022, 0.105),
}
PARENT = {'hips': None, 'spine': 'hips', 'chest': 'spine', 'neck': 'chest', 'head': 'neck',
          'clavL': 'chest', 'armL': 'clavL', 'foreL': 'armL', 'handL': 'foreL',
          'thighL': 'hips', 'shinL': 'thighL', 'footL': 'shinL', 'toeL': 'footL'}
for k in [k for k in J if k.endswith('L')]:
    x, y, z = J[k]
    J[k[:-1] + 'R'] = (-x, y, z)
    p = PARENT[k]
    PARENT[k[:-1] + 'R'] = p[:-1] + 'R' if p.endswith('L') else p
BONES = ['hips', 'spine', 'chest', 'neck', 'head',
         'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR',
         'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR']

A_REST = rotm('z', 45)     # hanging frame -> A-pose (left arm)


def hang_to_rest(p):
    """left arm vertices authored hanging from S -> A-pose"""
    q = p - S
    return (q @ A_REST.T.astype(q.dtype)) + S


# ---------------------------------------------------------------- head
HO = np.array([0, 1.705, 0.004], F)                 # head sculpt origin (eye line)
EYE = np.array([0.0318, 0.0, 0.0672], F)
EYE_R = 0.0125
GAP = 0.0042                                        # the lips are sculpted this far apart: the vertex shader closes them, or drops the jaw for a shout
HINGE = np.array([0, -0.020, -0.004], F)            # jaw joint, relative to HO


def jaw_drop(y, z, g=GAP):
    """where a point of the closed jaw goes in the sculpt (y, z relative to HO)"""
    a = -g / 0.094
    c, s_ = np.cos(a), np.sin(a)
    dy, dz = y - HINGE[1], z - HINGE[2]
    return HINGE[1] + dy * c + dz * s_, HINGE[2] + dz * c - dy * s_


FACE = [  # y, half-width, front z, back z: the mask from brow to chin, without nose and lips
    (0.075, 0.0560, 0.0780, -0.030), (0.050, 0.0630, 0.0860, -0.030), (0.028, 0.0675, 0.0890, -0.030), (0.008, 0.0690, 0.0840, -0.030),
    (-0.014, 0.0695, 0.0800, -0.028), (-0.034, 0.0670, 0.0805, -0.026), (-0.052, 0.0630, 0.0820, -0.024), (-0.070, 0.0585, 0.0825, -0.022),
    (-0.086, 0.0530, 0.0805, -0.018), (-0.100, 0.0455, 0.0800, -0.012), (-0.112, 0.0350, 0.0765, 0.000), (-0.1235, 0.0190, 0.0660, 0.020)]


def jaw_edge(z):
    """height of the lower edge of the jaw, from the chin up to the ear"""
    return -0.1235 + (0.080 - z) * 0.60 - 0.225 * np.maximum(0.030 - z, 0)


def skull(f):
    """cranium and the mask of the face: the base of both the skin and the hair"""
    H = lambda x, y, z: (HO[0] + x, HO[1] + y, HO[2] + z)
    f.ell(H(0, 0.037, -0.013), (0.0765, 0.0790, 0.0985), 0)
    f.ell(H(0, 0.052, 0.018), (0.0640, 0.0560, 0.0660), 0.03)
    f.ell(H(0, -0.006, -0.058), (0.0560, 0.0480, 0.0420), 0.03)      # occiput
    M = loft([(y, w, (a - b) / 2, (a + b) / 2) for y, w, a, b in FACE])     # the mask: a loft, cut along the jaw line

    def mask(x, y, z):
        X, Y, Z = x - HO[0], y - HO[1], z - HO[2]
        d = M(X, Y, Z, 2.25)
        return smax(d, jaw_edge(Z) - Y, 0.018)
    f.apply(mask, H(-0.09, -0.15, -0.05), H(0.09, 0.09, 0.11), 0.022)
    for s in (1, -1):
        f.ell(H(s * 0.1085, 0.0330, 0.0440), (0.0350, 0.0400, 0.0440), 0.028, 'sub')          # temple: flat, not pinched


EAR = np.array([0.0745, -0.0110, -0.0140], F)       # middle of the left ear, relative to HO


def ear_frame(s):
    """axes of an ear as columns: out of its bowl, up, to the front. The front edge lies on the cheek, the back edge stands off the skull"""
    return rotm('z', -6 * s) @ rotm('y', -21 * s) @ rotm('x', -12)


def ear_zone(x, y, z):
    """true on the ear itself, bowl included, but not on the skull behind it"""
    u, v, w = ((np.stack([np.abs(x), y, z], 1) - HO - EAR) @ ear_frame(1)).T
    floor = -0.0045 + 0.0014 * sstep(0.014, 0.024, v) - 0.0060 * np.exp(-((v + 0.0040) / 0.0095)**2 - ((w - 0.0025) / 0.0085)**2)      # higher at the top, where hair grows right behind the rim
    return (u > floor) & ((v / 0.0315)**2 + ((w + 0.0015) / 0.0185)**2 < 1)


def spline(rows, n=4):
    """the smooth curve through rows of numbers, n steps from one to the next"""
    p = np.array(rows, F)
    m = np.gradient(p, axis=0)
    t = (np.arange(n) / n)[:, None]
    q = ((2 * t**3 - 3 * t**2 + 1) * p[:-1, None] + (t**3 - 2 * t**2 + t) * m[:-1, None]
         + (3 * t**2 - 2 * t**3) * p[1:, None] + (t**3 - t**2) * m[1:, None])
    return np.concatenate([q.reshape(-1, p.shape[1]), p[-1:]]).astype(F)


def tube(f, rows, k, op='add'):
    """a bent capsule through rows of (x, y, z, radius), added or cut out in one piece: its joints do not swell"""
    q = np.array(rows, F)

    def fn(x, y, z):
        d = 1.0
        for a, b in zip(q[:-1], q[1:]):
            e = b[:3] - a[:3]
            px, py, pz = x - a[0], y - a[1], z - a[2]
            t = np.clip((px * e[0] + py * e[1] + pz * e[2]) / (e @ e), 0, 1)
            d = np.minimum(d, np.sqrt((px - e[0] * t)**2 + (py - e[1] * t)**2 + (pz - e[2] * t)**2) - (a[3] + (b[3] - a[3]) * t))
        return d
    r = q[:, 3].max()
    f.apply(fn, q[:, :3].min(0) - r, q[:, :3].max(0) + r, k, op)


def ear(f, s):
    """one ear, in its own frame (out, up, front): 58 mm high, 32 mm wide. Cartilage under skin: every fold runs out into the next one, only the bowl has some depth"""
    R, c = ear_frame(s), HO + EAR * np.array((s, 1, 1), F)
    P = lambda u, v, w: c + R @ np.array((s * u, v, w), F)
    fold = lambda rows, k: tube(f, [(*P(*r[:3]), r[3]) for r in spline(rows)], k)
    f.ell(P(-0.0075, -0.0030, 0.0030), (0.0095, 0.0175, 0.0125), 0.011, rot=R)                 # root: the back of the bowl grows out of the skull
    f.ell(P(-0.0002, 0.0045, -0.0015), (0.0026, 0.0225, 0.0150), 0.005, rot=R)                 # leaf
    f.ell(P(-0.0016, -0.0200, 0.0010), (0.0036, 0.0092, 0.0086), 0.006, rot=R)                 # lobe
    fold([(-0.0030, -0.0165, 0.0060, 0.0034), (-0.0058, -0.0215, 0.0058, 0.0038), (-0.0098, -0.0265, 0.0050, 0.0044)], 0.007)      # its front end grows into the cheek, it does not hang there like an earring
    f.ell(P(0.0032, -0.0060, 0.0030), (0.0074, 0.0084, 0.0080), 0.0042, 'sub', rot=R)          # bowl: open and shallow, 6 mm below the leaf
    f.ell(P(0.0032, 0.0048, 0.0012), (0.0054, 0.0058, 0.0078), 0.0038, 'sub', rot=R)           # its flatter upper half, above the root of the rim
    f.ell(P(-0.0030, -0.0050, 0.0064), (0.0040, 0.0031, 0.0031), 0.0032, 'sub', rot=R)         # ear hole: a small dip that runs in under the tragus
    fold([(-0.0028, -0.0012, -0.0004, 0.0011), (-0.0032, -0.0004, 0.0036, 0.0015), (-0.0018, 0.0020, 0.0076, 0.0019), (-0.0001, 0.0064, 0.0108, 0.0021), (0.0012, 0.0130, 0.0122, 0.0023),
          (0.0022, 0.0212, 0.0085, 0.0026), (0.0027, 0.0258, 0.0005, 0.0028), (0.0028, 0.0238, -0.0085, 0.0028), (0.0025, 0.0160, -0.0141, 0.0027),
          (0.0018, 0.0045, -0.0151, 0.0025), (0.0009, -0.0070, -0.0127, 0.0023), (-0.0002, -0.0170, -0.0078, 0.0023), (-0.0011, -0.0230, -0.0030, 0.0025)], 0.0036)      # rolled rim: out of the bowl, over the top, down into the lobe
    fold([(0.0006, -0.0135, -0.0030, 0.0017), (0.0015, -0.0090, -0.0058, 0.0020), (0.0020, -0.0030, -0.0070, 0.0022), (0.0020, 0.0035, -0.0064, 0.0021),
          (0.0014, 0.0092, -0.0032, 0.0018), (0.0006, 0.0124, 0.0022, 0.0014), (-0.0003, 0.0140, 0.0072, 0.0011)], 0.0042)         # inner fold along the bowl, a shallow groove between it and the rim
    fold([(0.0018, 0.0045, -0.0064, 0.0018), (0.0012, 0.0120, -0.0066, 0.0016), (0.0002, 0.0185, -0.0042, 0.0012)], 0.0042)       # its upper branch
    f.ell(P(0.0010, -0.0060, 0.0114), (0.0027, 0.0054, 0.0042), 0.0046, rot=R)                 # tragus: half a lid over the ear hole
    f.ell(P(0.0009, -0.0142, -0.0002), (0.0025, 0.0036, 0.0042), 0.0044, rot=R)                # and the bump across from it, a notch between the two


CORNER = 0.88


def opening(u):
    """the almond between the lids: height of the upper and of the lower rim, u: outwards from the middle of the eye, 1 is 14.6 mm. It runs to a point in both corners, the upper rim
    is highest towards the nose, the lower one hangs lowest towards the temple. opening() in visage.ts paints lashes and lids along the rims of the finished mesh: the same curve, its upper rim
    up to 0.3 mm higher. After a change here run tools/headform.ts, it measures how far the two are apart"""
    v = u / CORNER
    a = np.clip(1 - v * v, 0, 1)**0.55
    return 0.0040 * a * (1 - 0.12 * v) + 0.0013 * u, -0.0045 * a * (1 + 0.14 * v) + 0.0013 * u


def build_head(res=0.0013):
    f = Field((-0.20, 1.40, -0.16), (0.20, 1.84, 0.15), res)
    H = lambda x, y, z: (HO[0] + x, HO[1] + y, HO[2] + z)

    def HJ(x, y, z):                                 # a point on the jaw, dropped by the sculpting gap
        yy, zz = jaw_drop(y, z)
        return (HO[0] + x, HO[1] + yy, HO[2] + zz)
    skull(f)
    for s in (1, -1):
        # build() in visage.ts still fills the cheeks by 6 mm and takes 2.5 mm off the cheekbones: these are sculpted that much too lean.
        # Bone lies under muscle and fat, so each of them runs out over two or three centimetres: no part of a cheek has an edge
        f.cone(H(s * 0.0495, -0.0280, -0.002), H(s * 0.0448, -0.0660, 0.006), 0.0095, 0.0095, 0.024)      # chewing muscle, from below the ear to the jaw angle
        f.cone(H(s * 0.0462, -0.0680, 0.008), H(s * 0.0236, -0.1070, 0.062), 0.0090, 0.0105, 0.022)       # body of the jaw
        f.ell(H(s * 0.0450, -0.0175, 0.0505), (0.0170, 0.0135, 0.0190), 0.028, rot=rotm('y', s * 28))     # cheekbone
        f.cone(H(s * 0.0520, -0.0155, 0.0380), H(s * 0.0590, -0.0115, 0.0040), 0.0050, 0.0042, 0.022)     # arch towards the ear, never wider than the skull
        f.ell(H(s * 0.0905, -0.0500, 0.0470), (0.0240, 0.0300, 0.0360), 0.030, 'sub')                     # hollow of the cheek
        f.ell(H(s * 0.0400, -0.0420, -0.0090), (0.0110, 0.0250, 0.0170), 0.022)                           # the gland behind the jaw: cheek, lobe and neck pass into each other, there is no ditch under the ear
        # brow ridge
        f.cone(H(s * 0.0100, 0.0150, 0.0820), H(s * 0.0330, 0.0207, 0.0772), 0.0068, 0.0073, 0.014)
        f.cone(H(s * 0.0330, 0.0207, 0.0772), H(s * 0.0530, 0.0130, 0.0555), 0.0073, 0.0064, 0.014)
    f.ell(H(0, -0.1080, 0.0688), (0.0210, 0.0140, 0.0158), 0.015)     # chin: closing the mouth turns it 4 mm forward and 3 mm up, so it is sculpted low and behind the lips
    # sockets
    for s in (1, -1):
        f.ell(H(s * 0.0310, -0.0015, 0.0905), (0.0200, 0.0130, 0.0165), 0.012, 'sub')
    # nose: a solid core first, so that the sockets cannot tunnel behind the bridge. Bridge, tip and wings are one skin, only the wing has a crease behind it
    f.cone(H(0, 0.0160, 0.0680), H(0, -0.0390, 0.0800), 0.0095, 0.0135, 0.010)
    f.cone(H(0, 0.0130, 0.0813), H(0, -0.0290, 0.1015), 0.0064, 0.0078, 0.012)
    f.ell(H(0, -0.0355, 0.1030), (0.0102, 0.0088, 0.0096), 0.010)
    for s in (1, -1):
        f.ell(H(s * 0.0122, -0.0400, 0.0912), (0.0073, 0.0070, 0.0104), 0.0075)                            # wings
        f.cone(H(s * 0.0205, -0.0440, 0.0840), H(s * 0.0325, -0.0680, 0.0762), 0.0020, 0.0022, 0.011, 'sub')     # fold beside the mouth: along the skin, no tunnel under it
    f.ell(H(0, -0.0425, 0.0900), (0.0085, 0.0052, 0.0130), 0.007)
    for s in (1, -1):
        f.ell(H(s * 0.0062, -0.0472, 0.0935), (0.0032, 0.0032, 0.0052), 0.003, 'sub')
    # muzzle, then the two lips a few millimetres apart
    f.ell(H(0, -0.0630, 0.0600), (0.0290, 0.0190, 0.0265), 0.014)
    f.ell(HJ(0, -0.0800, 0.0590), (0.0270, 0.0160, 0.0255), 0.014)
    f.cone(H(0, -0.0500, 0.0905), H(0, -0.0600, 0.0895), 0.0016, 0.0022, 0.004, 'sub')                   # philtrum
    for s in (1, -1):
        f.cone(H(s * 0.0052, -0.0653, 0.0878), H(s * 0.0170, -0.0675, 0.0836), 0.0036, 0.0029, 0.0035)    # a flat arc: lips that bulge in the middle whistle
        f.cone(H(s * 0.0170, -0.0675, 0.0836), H(s * 0.0250, -0.0700, 0.0765), 0.0029, 0.0018, 0.0035)
        f.cone(HJ(s * 0.0010, -0.0748, 0.0861), HJ(s * 0.0150, -0.0736, 0.0828), 0.0044, 0.0035, 0.0035)
        f.cone(HJ(s * 0.0150, -0.0736, 0.0828), HJ(s * 0.0245, -0.0708, 0.0765), 0.0035, 0.0018, 0.0035)
        f.ell(H(s * 0.0285, -0.0725, 0.0775), (0.0035, 0.0050, 0.0040), 0.007, 'sub')                    # corner
    f.ell(H(0, -0.0670, 0.0888), (0.0048, 0.0031, 0.0035), 0.004)
    f.cone(HJ(-0.0110, -0.0880, 0.0884), HJ(0.0110, -0.0880, 0.0884), 0.0030, 0.0030, 0.009, 'sub')      # fold above the chin
    # the slit and the hollow of the mouth
    def slit(x, y, z):
        X, Y, Z = x - HO[0], y - HO[1], z - HO[2]
        mid = -0.0702 - GAP * 0.5 * np.clip((Z + 0.004) / 0.092, 0, 1.2) + 0.0010 * np.exp(-(X / 0.006)**2) * -1
        half = GAP * 0.42 * np.sqrt(np.clip(1 - (X / 0.0262)**2, 0, 1))
        return np.maximum(np.maximum(np.abs(Y - mid) - half, np.abs(X) - 0.0255), 0.058 - Z)
    f.apply(slit, H(-0.03, -0.080, 0.055), H(0.03, -0.062, 0.110), 0.0010, 'sub')
    f.ell(H(0, -0.0722, 0.0540), (0.0255, 0.0140, 0.0285), 0.0030, 'sub')
    # eyelids: a shell around the eyeball with an almond opening; the upper lid covers the top of the iris
    for s in (1, -1):
        c = np.array(H(s * EYE[0], EYE[1], EYE[2]), F)

        def slot(x, y, z, c=c, s=s):
            """below 0 between the lids, from the ball straight out to the front. A mesh with a point per voxel wears a thin rim down by a quarter of a voxel: it is sculpted that much further in"""
            px, py, pz = (x - c[0]) * s, y - c[1], z - c[2]
            u = px / 0.0146
            up, lo = opening(u)
            return np.maximum(np.maximum(py - up, lo - py), 0.003 - pz) + 0.02 * np.maximum(np.abs(u) - CORNER, 0) + 0.0003       # beyond the corners the lids are one skin

        def lid(x, y, z, c=c, slot=slot):
            ball = np.sqrt((x - c[0])**2 + (y - c[1])**2 + (z - c[2])**2) - (EYE_R + 0.0021)
            return smax(ball, -slot(x, y, z), 0.0010)
        r = np.full(3, EYE_R + 0.004)
        f.ell(H(s * 0.0300, 0.0102, 0.0700), (0.0180, 0.0080, 0.0105), 0.004)                                  # flesh between lid and brow: it hangs over the lid, so only 3 mm of that are seen and the eye is awake
        f.apply(lid, c - r, c + r, 0.0040)
        f.apply(slot, c - r, c + r, 0.0008, 'sub')                                                             # once more, through everything: towards the nose the socket lies in front of the ball, and the soft joint of lid and socket had grown over the inner corner of the eye
        tube(f, [(*(c + np.array((s * px, py, pz), F)), rr) for px, py, pz, rr in spline([(-0.0110, 0.0049, 0.0092, 0.0007), (-0.0080, 0.0060, 0.0117, 0.0011), (0.0000, 0.0076, 0.0138, 0.0013),
              (0.0080, 0.0068, 0.0111, 0.0012), (0.0115, 0.0060, 0.0076, 0.0008)])], 0.0016, 'sub')            # the crease where the two meet: an arc along the rim of the lid
        f.cone(H(s * 0.0195, -0.0090, 0.0798), H(s * 0.0340, -0.0158, 0.0785), 0.0013, 0.0007, 0.0060, 'sub')  # from the inner corner down into the cheek, soft: a groove right along the lid would be a bag
        f.ell(H(s * EYE[0], EYE[1], EYE[2]), np.full(3, EYE_R + 0.0002), 0.0006, 'sub')
    # neck: leans forward, the back of the skull stands out over it
    f.cone((0, 1.40, -0.028), (0, 1.625, -0.010), 0.0620, 0.0525, 0.022)
    f.ell((0, 1.640, -0.040), (0.0450, 0.0420, 0.0340), 0.030)
    for s in (1, -1):
        tube(f, [(s * a, b, c, r) for a, b, c, r in spline([(0.0450, 1.672, -0.030, 0.0105), (0.0420, 1.640, -0.018, 0.0105), (0.0410, 1.600, 0.003, 0.0105),
              (0.0306, 1.550, 0.018, 0.0100), (0.0183, 1.500, 0.025, 0.0095), (0.0123, 1.462, 0.026, 0.0090)])], 0.011)      # sternomastoid: out of the skull behind the ear, below the hair, around the neck to the breastbone, never more than a soft ridge
        f.cone((s * 0.0210, 1.590, -0.046), (s * 0.1200, 1.440, -0.044), 0.0240, 0.0220, 0.030)    # trapezius
        f.cone((s * 0.0150, 1.452, 0.036), (s * 0.1400, 1.476, 0.010), 0.0095, 0.0100, 0.016)      # clavicle
    f.ell((0, 1.562, 0.0320), (0.0090, 0.0130, 0.0100), 0.014)                                    # adam's apple
    f.ell((0, 1.430, -0.010), (0.165, 0.060, 0.085), 0.03)                                       # upper chest
    for s in (1, -1): ear(f, s)                                                                  # last, so that nothing soft flows over their folds
    n = Noise(3)
    f.displace(lambda x, y, z: 0.00018 * n(x * 300, y * 300, z * 300) + 0.0004 * n(x * 45, y * 45, z * 45), 0.01)
    # keep only what can peek out of the collar
    f.full(lambda x, y, z: 1.418 - y, 0, 'int')
    f.full(lambda x, y, z: np.sqrt(x * x + ((z + 0.01) * 1.15)**2) - sstep(1.60, 1.50, y) * 0.02 - 0.135, 0.004, 'int')
    return f


def teeth():
    """two curved rows: (points, quads); the lower one hangs on the jaw"""
    P, Q = [], []
    for row, (y0, y1, w, z0) in enumerate(((-0.0600, -0.0742, 0.0232, 0.0800), (-0.0880, -0.0792, 0.0208, 0.0765))):
        base, n = len(P), 14
        for i in range(n + 1):
            a = np.radians(-82 + 164 * i / n)
            for y, k in ((y0, 0.0), (y1, 0.0008)):
                P.append((HO[0] + w * np.sin(a), HO[1] + y, HO[2] + z0 - 0.030 * (1 - np.cos(a)) - k))
        for i in range(n):
            q = (base + 2 * i, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2)
            Q.append(q if row == 0 else q[::-1])
    return np.array(P, np.float32), np.array(Q)


def lip_line(x):
    """borders of the red of the lips in the sculpt (gap included): upper edge, lower edge"""
    t = np.clip(x / 0.0262, 0, 1)
    up = -0.0610 - 0.0012 * np.exp(-(x / 0.0032)**2) - 0.0092 * t**1.9
    lo = -0.0846 + 0.0123 * t**2.6
    return up, lo


def head_paint(p):
    """mask colour per high-res vertex: R lips, G brows/lashes, B beard zone, A scalp"""
    q = p - HO
    x, y, z = np.abs(q[:, 0]), q[:, 1], q[:, 2]
    n = Noise(9)
    up, lo = lip_line(x)
    soft = 0.0011
    lips = sstep(up + soft, up - soft, y) * sstep(lo - soft, lo + soft, y) * (z > 0.064) * sstep(0.0275, 0.0250, x)
    # brows: strong at the nose, an arch, a thin tail
    t = np.clip((x - 0.0120) / 0.0410, 0, 1.08)
    by = 0.0168 + 0.0078 * np.sin(np.clip(t * 1.12, 0, 1.3) * 1.9) - 0.0075 * t**3.2
    th = 0.0043 * (1 - 0.66 * t**1.6) * sstep(-0.03, 0.16, t)
    hair = n(q[:, 0] * 1000 + y * 700, y * 420, z * 200) * 0.0013
    brow = (1 - sstep(0.55, 1.25, np.abs(y - by + hair) / (th + 1e-5))) * (z > 0.03) * (x > 0.0100) * (x < 0.0565)
    # lash line: skin close to the eyeball along the opening, dark above, faint below
    e = np.stack([x - EYE[0], y - EYE[1], z - EYE[2]], 1)
    r = np.linalg.norm(e, axis=1)
    lash = (1 - sstep(EYE_R + 0.0008, EYE_R + 0.0024, r)) * (e[:, 2] > 0.002) * (np.abs(e[:, 1]) < 0.0066) * np.where(e[:, 1] > 0.0004, 1.0, 0.30)
    brow = np.maximum(brow, lash * 0.95)
    # beard: below a line from the sideburn to the corner of the mouth, down to the throat; moustache on top
    line = np.interp(z, [-0.004, 0.010, 0.026, 0.042, 0.058, 0.072], [0.012, -0.012, -0.037, -0.052, -0.060, -0.066]).astype(F)
    grain = n(q[:, 0] * 110, y * 110, z * 110) * 0.0045 + n(q[:, 0] * 420, y * 420, z * 420) * 0.0022
    cheek = sstep(0.0055, -0.0065, y - line + grain) * sstep(-0.012, 0.002, z)
    throat = sstep(1.560, 1.590, p[:, 1] + 0.30 * (z - 0.05) + grain)
    mt = np.interp(x, [0.0, 0.006, 0.020, 0.030], [-0.0520, -0.0500, -0.0530, -0.0600]).astype(F)
    mous = sstep(0.0020, -0.0020, y - mt + grain * 0.5) * (y > up - 0.001) * (z > 0.055) * (1 - sstep(0.029, 0.036, x)) * (0.55 + 0.45 * sstep(0.0, 0.004, x))
    bare = sstep(0.0165, 0.0095, x) * sstep(-0.099, -0.093, y) * sstep(-0.0850, -0.0875, y) * (z > 0.05)       # beside the soul patch the skin shows a little
    chin = np.maximum(sstep(-0.0835, -0.0885, y), sstep(0.0262, 0.0325, x))                                      # nothing between the lip and the soul patch
    beard = np.maximum(cheek * chin, mous)
    beard = beard * throat * (1 - lips) * (1 - 0.35 * bare * sstep(0.002, 0.006, x))
    # and how close the hairs stand: dense on chin, lip and along the jaw, thin on the upper cheek, on the sideburn and under the jaw, in patches where it is thin. The shader turns less into fewer hairs, not into a paler colour
    under = sstep(0.002, -0.016, y - jaw_edge(z)) * sstep(0.070, 0.050, z)
    thick = (0.46 + 0.54 * sstep(0.002, -0.021, y - line)) * (1 - 0.42 * under) * (1 - 0.22 * sstep(0.020, 0.004, z))
    thick = lerp(thick, 1.0, sstep(0.040, 0.026, x) * sstep(0.044, 0.062, z) * (1 - 0.6 * under))
    patchy = 1 + 0.55 * n(q[:, 0] * 75, y * 75, z * 75) * (1 - thick)
    beard = np.clip(beard * thick * patchy, 0, 1)
    hl = hairline(p[:, 0], p[:, 1], p[:, 2])
    sc = sstep(-0.006, 0.007, hl + n(q[:, 0] * 260, y * 260, z * 260) * 0.0035) * sstep(1.615, 1.635, p[:, 1])
    return np.stack([lips, brow, beard, np.where(ear_zone(*p.T), 0, sc)], 1)


# ---------------------------------------------------------------- arms (hanging frame, left)
FINGERS = (  # across the hand, where it begins (m from the wrist), length, half width, curl: from the first finger to the little one. Their joints lie where src/player/fingers.ts bends them
    (0.0325, 0.0875, 0.0730, 0.0088, 0.85), (0.0110, 0.0895, 0.0790, 0.0091, 1.00), (-0.0105, 0.0872, 0.0745, 0.0087, 1.10), (-0.0310, 0.0800, 0.0655, 0.0081, 1.20))
WIDER, LONGER, FOAM = 1.065, 1.06, 0.0011            # what a glove adds: the fingers stand further apart, are longer and wider. The air between them stays 2.5 voxels wide, or they melt into a mitten


def finger_bones(row, gk):
    """[from, to, angle out of the plane of the palm] of the three parts of a finger, seen from the wrist"""
    z, base, l, _, c = row
    if gk:
        z, l = z * WIDER, l * LONGER
    p, ang, out = np.array((-0.001 if gk else 0.001, -base, z), F), 0.14 * c, []
    for part in (0.38, 0.33, 0.29):
        q = p + np.array((-np.sin(ang), -np.cos(ang), z * 0.5), F) * F(l * part)
        out.append((p, q, ang))
        p, ang = q, ang + 0.34 * c
    return out


def along(x, y, z, a, b):
    """a place seen from the bone a-b: how far along it, out of the back of the hand, across; and how long the bone is"""
    ab = np.asarray(b, F) - np.asarray(a, F)
    L = float(np.linalg.norm(ab))
    u = ab / L
    n = np.array((-u[1], u[0], 0), F) / float(np.hypot(u[0], u[1]))
    v = np.cross(u, n)
    px, py, pz = x - a[0], y - a[1], z - a[2]
    return px * u[0] + py * u[1] + pz * u[2], px * n[0] + py * n[1], px * v[0] + py * v[1] + pz * v[2], L


def digit(at, r0, r1, deep=1.0, pw=2.0):
    """a limb around the bone of `at` (see along), r0 to r1 wide: round, or squarer for pw > 2, and `deep` times as thick as it is wide"""
    s, h, v, L = at
    t = np.clip(s / L, 0, 1)
    e, h, v = np.abs(s - t * L), np.abs(h) / deep, np.abs(v)
    q = np.sqrt(e * e + h * h + v * v) if pw == 2 else (e**pw + h**pw + v**pw)**(1 / pw)
    return q - (r0 + (r1 - r0) * t)


def hand_sdf(f, W, gk=False):
    """relaxed hand hanging from wrist W, bare or in a glove. palm faces -X, thumb forward (+Z)"""
    w = np.array(W, F)
    a = lambda x, y, z: w + np.array((x, y, z), F)
    g = 0.0062 if gk else 0.0014

    def palm(x, y, z):                                                        # narrow at the wrist, wide and thin at the knuckles
        px, py, pz = x - w[0], y - w[1], z - w[2]
        t = np.clip(-py / 0.092, 0, 1)
        hx = np.interp(t, [0, 0.5, 1], [0.0150, 0.0135, 0.0095 if gk else 0.0112]).astype(F) + g
        hz = np.interp(t, [0, 0.35, 1], [0.0270, 0.0335, 0.0385]).astype(F) + min(g, 0.0045)
        r = 0.0110
        qx, qy, qz = np.abs(px) - hx + r, np.abs(py + 0.044) - 0.048 - g * 0.5 + r, np.abs(pz - 0.0015 * t) - hz + r
        return np.sqrt(np.maximum(qx, 0)**2 + np.maximum(qy, 0)**2 + np.maximum(qz, 0)**2) + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - r
    f.apply(palm, a(-0.022, -0.100, -0.046), a(0.022, 0.008, 0.048), 0.014)
    f.ell(a(-0.006, -0.040, 0.026), (0.014 + g, 0.030, 0.017 + g), 0.012)      # ball of the thumb
    f.ell(a(-0.005, -0.050, -0.018), (0.012 + g, 0.032, 0.014 + g), 0.012)     # edge of the hand
    if gk:
        f.ell(a(0.008, -0.052, 0.002), (0.0120, 0.040, 0.037), 0.006)
    else:
        f.ell(a(-0.030, -0.057, 0.003), (0.0160, 0.022, 0.0140), 0.010, 'sub')  # hollow of the palm
        for z, base, _, _, _ in FINGERS:
            f.cone(a(0.0100, -0.024, z * 0.45), a(0.0112, 0.006 - base, z), 0.0030, 0.0026, 0.007)      # tendon and knuckle
            f.ell(a(0.0085, 0.001 - base, z), (0.0065, 0.0095, 0.0078), 0.007)

    bones = [finger_bones(row, gk) for row in FINGERS]

    def fingers(x, y, z):
        px, py, pz = x - w[0], y - w[1], z - w[2]
        hand = None
        for row, B in zip(FINGERS, bones):
            r, one = row[3] + (FOAM if gk else 0), None
            for i, (p, q, _) in enumerate(B):
                at = along(px, py, pz, p, q)
                d = digit(at, r - i * 0.0006, r - (i + 1) * 0.0006, *((1.2, 2.6) if gk else (0.97, 2.0)))
                if gk:                                                        # a block of foam on the back of each part
                    s, h, v, L = at
                    d = d - 0.0026 * sstep(0.0008, 0.0026, s) * sstep(0.0008, 0.0026, L + (0.003 if i == 2 else 0) - s) * sstep(0.15, 0.55, h / r) * sstep(0.95, 0.70, np.abs(v) / r)
                one = d if one is None else smin(one, d, 0.0015)
            for (_, p, a0), (_, _, a1) in zip(B, B[1:]):                      # joints: the bone is thick there, the skin has a crease
                m = (a0 + a1) / 2
                s = (px - p[0]) * -np.sin(m) + (py - p[1]) * -np.cos(m)
                one = one + (0.0009 * np.exp(-(s / 0.0016)**2) if gk else 0.0010 * np.exp(-(s / 0.0013)**2) - 0.0007 * np.exp(-(s / 0.0050)**2))
            hand = one if hand is None else smin(hand, one, 0.0010)
        return hand.astype(F)
    f.apply(fingers, a(-0.055, -0.176, -0.046), a(0.016, -0.075, 0.048), 0.004)

    # thumb: a wide root in the ball of the hand, then two parts free of the first finger
    off = 0.0015 if gk else 0.0
    T = [np.array(p, F) for p in ((-0.004, -0.022, 0.030), (-0.012, -0.052, 0.0525 + off), (-0.0150, -0.0725, 0.0585 + off), (-0.0175, -0.0870, 0.0602 + off))]
    R = ((0.0160, 0.0138), (0.0134, 0.0126), (0.0128, 0.0112)) if gk else ((0.0135, 0.0108), (0.0104, 0.0096), (0.0098, 0.0080))
    part = lambda i, x, y, z: digit(along(x - w[0], y - w[1], z - w[2], T[i], T[i + 1]), *R[i], 1.0, 2.4 if gk else 2.0)
    f.apply(lambda x, y, z: part(0, x, y, z), a(-0.028, -0.066, 0.014), a(0.012, -0.006, 0.068), 0.009)
    f.apply(lambda x, y, z: smin(part(1, x, y, z), part(2, x, y, z), 0.0025), a(-0.031, -0.100, 0.038), a(0.002, -0.038, 0.074), 0.0025)
    if not gk:                                                                # nails
        for row, B in zip(FINGERS, bones):
            _, q, ang = B[2]
            r = row[3] - 0.0018
            c = q + np.array((np.cos(ang) * (r - 0.0009) + np.sin(ang) * 0.0012, -np.sin(ang) * (r - 0.0009) + np.cos(ang) * 0.0012, 0), F)
            f.ell(w + c, (0.0016, 0.0060, r * 0.72), 0.0010, 'add', rotm('z', -np.degrees(ang)))


def glove_foam(h, a, z):
    """how far the foam stands out on the back of a glove: a shield over the middle of the hand, a row of blocks over the knuckles. h out of the back of the hand, a along it from the wrist, z towards the thumb.
    The grooves between them lie at a - z / 10 = 0.0675 and 0.0985: tailor() in src/player/cloth.ts sews there"""
    aa = a - 0.10 * z
    half = np.interp(aa, [0.018, 0.045, 0.068], [0.020, 0.030, 0.034]).astype(F)
    shield = sstep(0.0, 0.0030, half - np.abs(z - 0.001)) * sstep(0.0190, 0.0220, aa) * sstep(0.0665, 0.0640, aa)
    row = 0
    for f in FINGERS:
        row = np.maximum(row, sstep(0.0, 0.0022, 0.0100 - np.abs(z - f[0] * WIDER)))
    return 0.0030 * sstep(0.006, 0.012, h) * np.maximum(shield, row * sstep(0.0690, 0.0715, aa) * sstep(0.0975, 0.0950, aa))


# where the arm begins, m from the shoulder, bare and with a glove. Further up it would lie in the solid part of the shirt and only cost triangles: build_shirt() hollows a sleeve up to 0.105, that of a keeper not at all (it ends at
# 0.198). src/player/view.ts pulls hidden skin 0.027 inwards, the flat end of a bare arm goes that much towards the hand and still has to stay behind 0.105
ARM_FROM = {False: 0.065, True: 0.130}


def build_arm(gk=False, res=0.0011):
    E_ = S + np.array((0, -UP, 0), F)
    W_ = S + np.array((0, -UP - FO, 0), F)
    f = Field((S[0] - 0.10, S[1] - 0.78, S[2] - 0.10), (S[0] + 0.10, S[1] + 0.03, S[2] + 0.12), res)
    if not gk:
        f.cone(S, S + (E_ - S) * 0.5, 0.054, 0.048, 0)
        f.cone(S + (E_ - S) * 0.5, E_, 0.048, 0.0370, 0.015)
        f.ell(S + (0.0, -0.150, 0.016), (0.040, 0.082, 0.037), 0.02)          # biceps
        f.ell(S + (0.004, -0.160, -0.020), (0.039, 0.092, 0.036), 0.02)       # triceps
        f.cone(E_, W_, 0.0375, 0.0265, 0.012)
        f.ell(E_ + (0.010, -0.060, 0.008), (0.036, 0.074, 0.038), 0.02)       # extensors, behind the wide side of the forearm
        f.ell(E_ + (-0.010, -0.070, -0.006), (0.032, 0.076, 0.035), 0.02)     # flexors
        f.ell(E_ + (0.018, -0.030, 0.020), (0.0190, 0.070, 0.0200), 0.014)    # the muscle that runs from over the elbow to the thumb
        f.ell(E_ + (0.0, 0.010, -0.0300), (0.0125, 0.0190, 0.0125), 0.010)    # point of the elbow, and the two knobs beside it
        f.ell(E_ + (-0.0320, 0.012, -0.006), (0.0100, 0.0140, 0.0120), 0.010)
        f.ell(E_ + (0.0310, 0.014, -0.006), (0.0090, 0.0140, 0.0110), 0.010)
        f.ell(E_ + (-0.002, 0.004, 0.0480), (0.0200, 0.0110, 0.0110), 0.012, 'sub')      # its bend in front
        f.ell(W_ + (0.0, 0.004, 0.0), (0.0215, 0.024, 0.0290), 0.012)
        f.ell(W_ + (0.0110, 0.016, -0.0185), (0.0090, 0.0110, 0.0090), 0.008)  # head of the ulna
        hand_sdf(f, W_)
        n = Noise(5)
        f.displace(lambda x, y, z: 0.0008 * sstep(W_[1] - 0.02, W_[1] + 0.05, y) * n(x * 40, y * 18, z * 40), 0.01)
    else:
        n1, n2 = Noise(11), Noise(12)
        f.cone(S, E_, 0.062, 0.0480, 0)
        f.cone(E_, W_ + (0, 0.02, 0), 0.0480, 0.0315, 0.02)

        def folds(x, y, z):
            e = np.exp(-((y - E_[1]) / 0.075)**2)
            a = n1(x * 9 + 3, y * 34 + z * 14, z * 9) * (0.0020 + 0.0036 * e)
            b = np.abs(n2(x * 7, y * 20 - z * 16 + x * 9, z * 7)) * 0.003
            return (a - b) * sstep(W_[1] + 0.030, W_[1] + 0.075, y)           # it runs smooth into the glove
        f.displace(folds, 0.03)
        # glove: a cuff that is oval like a wrist and opens a little over the sleeve, then the hand
        cuff = loft([(-0.040, 0.0180, 0.0330, 0.002), (-0.022, 0.0238, 0.0340, 0.001), (-0.006, 0.0280, 0.0335, 0), (0.006, 0.0300, 0.0335, 0), (0.018, 0.0318, 0.0350, 0), (0.030, 0.0345, 0.0375, 0), (0.0352, 0.0350, 0.0380, 0)])
        f.apply(lambda x, y, z: cuff(x - W_[0], y - W_[1], z - W_[2], 2.2), W_ + (-0.04, -0.04, -0.04), W_ + (0.04, 0.036, 0.04), 0.0015)
        hand_sdf(f, W_, True)

        def trim(x, y, z):
            h, a, t = x - W_[0], W_[1] - y, z - W_[2]
            on = np.abs(a + 0.018)                                            # the strap, 25 mm wide, and its end that closes on the back of the wrist
            strap = 0.0018 * sstep(0.0132, 0.0118, on) + 0.0014 * sstep(0.004, 0.010, h) * sstep(0.0212, 0.0196, np.abs(t - 0.004)) * sstep(0.0102, 0.0088, on)
            return strap + glove_foam(h, a, t)
        f.displace(trim, 0.012)
    f.full(lambda x, y, z: y - (S[1] - ARM_FROM[gk]), 0, 'int')
    return f


# ---------------------------------------------------------------- legs
def build_leg(res=0.0025):
    f = Field((-0.02, 0.38, -0.13), (0.23, 0.80, 0.13), res)
    K = np.array(J['shinL'], F)
    T = np.array(J['thighL'], F)
    f.cone(T, K + (0, 0.05, 0), 0.090, 0.0530, 0)
    f.cone(K + (0, 0.05, 0), K + (0, -0.12, -0.010), 0.0515, 0.0440, 0.02)
    f.ell((0.128, 0.680, 0.034), (0.052, 0.130, 0.044), 0.025)       # vastus lateralis / rectus
    f.ell((0.074, 0.602, 0.036), (0.034, 0.062, 0.034), 0.016)       # vastus medialis (teardrop), it ends beside the kneecap
    f.ell((0.140, 0.628, 0.024), (0.034, 0.076, 0.034), 0.018)
    f.ell((0.100, 0.690, -0.040), (0.052, 0.130, 0.042), 0.025)      # hamstrings
    f.ell(K + (0, 0.046, 0.0660), (0.0200, 0.0110, 0.0100), 0.012, 'sub')       # dip over the kneecap
    for s in (1, -1):
        f.ell(K + (s * 0.0290, -0.012, 0.0530), (0.0105, 0.0170, 0.0105), 0.012, 'sub')      # and a hollow on either side of its tendon
        f.cone(K + (s * 0.036, 0.085, -0.030), K + (s * 0.032, -0.020, -0.034), 0.0110, 0.0100, 0.014)
    f.ell(K + (0, 0.006, 0.0450), (0.0225, 0.0265, 0.0165), 0.008)   # patella
    f.cone(K + (0, -0.018, 0.0470), K + (0, -0.044, 0.0400), 0.0085, 0.0085, 0.010)          # its tendon
    f.ell(K + (0, -0.044, 0.036), (0.0150, 0.0200, 0.0120), 0.012)   # tibial tuberosity
    n = Noise(6)
    f.displace(lambda x, y, z: 0.0008 * n(x * 30, y * 14, z * 30), 0.01)
    f.full(lambda x, y, z: y - 0.795, 0, 'int')
    f.full(lambda x, y, z: 0.415 - y, 0, 'int')
    return f


def build_sock(res=0.0025):
    f = Field((0.02, 0.05, -0.11), (0.21, 0.475, 0.09), res)
    K = np.array(J['shinL'], F)
    A = np.array(J['footL'], F)
    f.cone(K + (0, -0.02, -0.002), A + (0, 0.03, 0.006), 0.0565, 0.0385, 0)
    f.cone(A + (0, 0.05, 0.004), A + (0, -0.03, 0.012), 0.0375, 0.0400, 0.02)
    f.ell((0.132, 0.360, -0.034), (0.036, 0.095, 0.036), 0.025)      # gastrocnemius lateral
    f.ell((0.092, 0.345, -0.036), (0.035, 0.105, 0.037), 0.025)      # medial
    f.cone((0.111, 0.25, -0.040), (0.112, 0.12, -0.052), 0.0200, 0.0120, 0.022)   # achilles
    f.ell((0.108, 0.285, 0.026), (0.0320, 0.105, 0.0215), 0.014)     # shin pad
    n1, n2 = Noise(21), Noise(22)

    def det(x, y, z):
        a = np.arctan2(z + 0.004, x - 0.11)
        ribs = np.sin(a * 46) * 0.0006 * sstep(0.445, 0.425, y)
        ank = np.exp(-((y - 0.115) / 0.035)**2) * n1(x * 12, y * 62 + z * 12, z * 12) * 0.0034
        gen = n2(x * 10, y * 30, z * 10) * 0.0010
        return ribs + ank + gen
    f.displace(det, 0.02)
    # turned-over cuff
    f.apply(lambda x, y, z: np.sqrt(np.maximum(np.abs(np.sqrt((x - 0.109)**2 + (z - 0.001)**2) - 0.0560) - 0.0034, 0)**2
                                    + np.maximum(np.abs(y - 0.437) - 0.014, 0)**2) - 0.0028,
            (0.04, 0.42, -0.08), (0.18, 0.455, 0.07), 0.004)
    f.full(lambda x, y, z: y - 0.4555, 0.002, 'int')
    f.full(lambda x, y, z: 0.060 - y, 0, 'int')
    return f


def lace_line(y, z):
    """metres along the lacing, from its uppermost pair of eyelets towards the toes"""
    return (0.1045 - y) * 0.4930 + (z - 0.024) * 0.8700


LACE_ROW, LACE_OUT = 0.0138, 0.0150                  # six pairs of eyelets: from one to the next, and from the middle to where a lace turns


def boot_laces(x, y, z):
    """how far laces and eyelets stand out: from every eyelet a lace runs to the next one on the other side, in turns over and under the one it meets. laces() in src/player/cloth.ts paints the same ones"""
    m, s = x - 0.1155, lace_line(y, z)
    row = s / LACE_ROW
    i = np.floor(row)
    way = (1 - 2 * (row - i)) * LACE_OUT
    lace = lambda d: np.sqrt(np.clip(1 - (d * 0.418 / 0.0024)**2, 0, 1))      # 0.418: they run aslant, this is the distance across them
    over = (np.mod(i, 2) * 2 - 1) * np.exp(-(m / 0.006)**2) * 0.0007
    cross = np.maximum(lace(m - way) * (0.0019 + over), lace(m + way) * (0.0019 - over)) * sstep(0.0185, 0.0165, np.abs(m))
    ring = np.sqrt((np.abs(m) - 0.0172)**2 + (s - np.clip(np.round(row), 0, 5) * LACE_ROW)**2)
    eyelet = 0.0011 * np.exp(-((ring - 0.0032) / 0.0010)**2) - 0.0014 * sstep(0.0024, 0.0012, ring)
    return (cross * sstep(0.0012, 0.0026, ring) + eyelet) * sstep(-0.0045, -0.0030, s) * sstep(0.0745, 0.0725, s) * (y > 0.055)


def build_boot(res=0.0012):
    f = Field((0.04, -0.004, -0.10), (0.21, 0.15, 0.22), res)
    # upper: a round heel, a waist under the ankle, the ball of the foot, a low toe
    f.ell((0.112, 0.050, -0.054), (0.0320, 0.0400, 0.0385), 0)
    f.cone((0.112, 0.060, -0.030), (0.117, 0.048, 0.056), 0.0345, 0.0295, 0.02)
    f.ell((0.123, 0.037, 0.100), (0.0430, 0.0285, 0.0700), 0.020)
    f.ell((0.118, 0.033, 0.143), (0.0335, 0.0225, 0.0440), 0.016)
    f.cone((0.112, 0.082, -0.026), (0.112, 0.108, -0.030), 0.0425, 0.0425, 0.012)       # collar
    f.apply(lambda x, y, z: digit(along(x, y, z, (0.1135, 0.0985, 0.012), (0.1175, 0.0675, 0.066)), 0.0178, 0.0165, 1.15), (0.09, 0.05, -0.01), (0.14, 0.12, 0.09), 0.010)       # instep, wide enough for the lacing
    n = Noise(31)

    def layers(x, y, z):
        """what is sewn onto the upper: a counter around the heel, a cap over the toes, a panel for the eyelets on either side of the tongue. Their edges are the seams of tailor() in src/player/cloth.ts"""
        mid, s = np.abs(x - 0.1155), lace_line(y, z)
        heel = sstep(0.0009, -0.0009, z + 0.018 - (y - 0.05) * 0.55)
        toe = sstep(-0.0009, 0.0009, z - 0.112 + mid * 0.7)
        stay = sstep(0.0255, 0.0240, mid) * sstep(0.0105, 0.0120, mid) * sstep(-0.0080, -0.0065, s) * sstep(0.0790, 0.0775, s) * (y > 0.050)
        quilt = 0
        for c in (0.1335, 0.1455, 0.1575):                                    # rows of stitches over the toes
            quilt = quilt + np.exp(-((z + mid * 0.55 - c) / 0.0013)**2)
        return (0.0011 * sstep(0.0240, 0.0256, y) * np.maximum(np.maximum(heel, toe), stay) - 0.0008 * quilt * sstep(0.028, 0.034, y)
                - 0.0011 * np.exp(-((y - 0.0230) / 0.0013)**2) + 0.0004 * n(x * 50, y * 50, z * 50) + boot_laces(x, y, z))
    f.displace(layers, 0.01)
    # flat bottom
    f.full(lambda x, y, z: 0.0165 - y, 0.004, 'int')

    # sole plate, thinner and narrower between heel and ball
    def sole(x, y, z):
        w = np.interp(z, [-0.095, -0.075, -0.03, 0.022, 0.09, 0.14, 0.175, 0.19], [0.010, 0.029, 0.033, 0.0275, 0.0425, 0.036, 0.021, 0.006]).astype(F)
        cx = np.interp(z, [-0.09, 0.0, 0.1, 0.19], [0.112, 0.113, 0.122, 0.116]).astype(F)
        d = np.maximum(np.abs(x - cx) - w, np.maximum(z - 0.188, -0.094 - z))
        return np.maximum(d, np.maximum(y - 0.0200, 0.0110 + 0.0035 * np.exp(-((z - 0.014) / 0.024)**2) - y))
    f.apply(sole, (0.06, 0.01, -0.095), (0.17, 0.02, 0.19), 0.002)

    def studs(x, y, z):
        """a flat tip on the ground at y = 0, wider towards the plate, each on a collar of its own"""
        d = None
        for sx, sz, r in ((0.093, -0.066, 0.0046), (0.131, -0.066, 0.0046), (0.092, -0.030, 0.0046), (0.132, -0.030, 0.0046), (0.090, 0.060, 0.0042), (0.152, 0.060, 0.0042),
                          (0.088, 0.100, 0.0042), (0.156, 0.100, 0.0042), (0.100, 0.145, 0.0042), (0.140, 0.145, 0.0042), (0.121, 0.085, 0.0038)):
            q = np.sqrt((x - sx)**2 + (z - sz)**2)
            stud = np.maximum((q - r - 0.0026 * np.clip(y / 0.011, 0, 1)) * 0.96, np.maximum(-y, y - 0.0140))
            stud = np.minimum(stud, np.maximum(q - 0.0096, np.abs(y - 0.0112) - 0.0014))
            d = stud if d is None else np.minimum(d, stud)
        return d
    f.apply(studs, (0.07, 0.0, -0.08), (0.17, 0.014, 0.16), 0.0008)
    f.cone((0.112, 0.085, -0.028), (0.112, 0.150, -0.030), 0.0365, 0.0400, 0.002, 'sub')
    f.full(lambda x, y, z: y - (0.112 + 0.16 * np.clip(-(z + 0.045), 0, 1)), 0.003, 'int')
    return f


# ---------------------------------------------------------------- kit
TORSO = [  # y, half-width, half-depth, centre z
    (0.835, 0.202, 0.151, -0.005), (0.90, 0.199, 0.148, -0.005), (0.98, 0.189, 0.137, -0.002), (1.07, 0.179, 0.124, 0.004),
    (1.17, 0.177, 0.121, 0.004), (1.27, 0.189, 0.129, 0.000), (1.35, 0.196, 0.133, -0.004), (1.42, 0.178, 0.118, -0.012),
    (1.475, 0.130, 0.093, -0.020), (1.53, 0.080, 0.078, -0.024), (1.58, 0.070, 0.072, -0.026)]


def hem_rise(x):
    """the lower edge of the shirt is cut higher at the sides, metres. The seam in tailor() follows it"""
    return 0.010 * sstep(0.06, 0.19, np.abs(x))


roll = lambda n: np.sqrt(n * n + 0.02) - 0.35        # loose cloth: round folds with a narrow valley between them


def build_shirt(gk=False, res=0.0024):
    f = Field((-0.47, 0.84, -0.18), (0.47, 1.57, 0.18), res)
    T = loft(TORSO)
    f.full(lambda x, y, z: T(x, y, z, 2.25), 0.0)
    for s in (1, -1):
        f.ell((s * 0.080, 1.335, 0.066), (0.082, 0.066, 0.052), 0.05)      # pecs
        f.ell((s * 0.085, 1.330, -0.085), (0.080, 0.095, 0.048), 0.05)     # lats / scapula
        sh = np.array((s * S[0], S[1], S[2]), F)
        d = np.array((s * ARM, -ARM, 0), F)
        f.cone((s * 0.045, 1.508, -0.046), (s * 0.140, 1.470, -0.030), 0.040, 0.046, 0.03)
        f.cone((s * 0.070, 1.468, -0.020), sh, 0.050, 0.0680, 0.035)
        f.ell(sh + (s * 0.004, 0.004, 0), (0.0720, 0.0700, 0.0680), 0.03)
        f.cone(sh, sh + d * 0.215, 0.0660, 0.0598, 0.022)
    n1, n2, n3, n4 = Noise(41), Noise(42), Noise(43), Noise(44)

    def folds(x, y, z):
        ax = np.abs(x)
        # sleeve coordinates
        u = (ax - S[0]) * ARM - (y - S[1]) * ARM
        slv = sstep(0.02, 0.09, u) * sstep(0.16, 0.20, ax) * sstep(1.05, 1.20, y)
        # diagonal pulls that radiate out of the armpit
        px, py = ax - 0.200, y - 1.335
        ang = np.arctan2(py, -px)
        rad = np.sqrt(px * px + py * py)
        pit = np.exp(-(rad / 0.16)**2) * sstep(0.01, 0.05, rad)
        pull = np.sin(ang * 11 + n1(x * 7, y * 7, z * 7) * 3.0) * pit * 0.0034
        # the cloth sinks into the furrow between shoulder and chest
        furrow = np.exp(-(((ax - 0.152 - (1.42 - y) * 0.12) / 0.020)**2 + ((y - 1.400) / 0.055)**2)) * sstep(0.02, 0.06, z) * 0.0034
        # it piles up over the waist, more so at the sides and in the back
        w = np.exp(-((y - 1.045) / 0.085)**2) * (0.7 + 0.5 * sstep(0.05, -0.05, z))
        waist = roll(n2(x * 4.5 + 2, y * 19 + ax * 12, z * 5)) * w * 0.0095
        # and hangs from there down to the hem, straight and quiet
        hem = sstep(1.02, 0.90, y)
        th = np.arctan2(x / 0.19, z / 0.13)
        drape = roll(np.sin(th * 4.5 + n3(x * 3, y * 3, z * 3) * 2.4)) * hem * 0.0070
        # large soft folds everywhere
        q = n4(x * 8 + y * 5, y * 11 - ax * 8, z * 8)
        big = -np.sqrt(q * q + 0.012) * 0.0066 * (1 - slv * 0.5) * (1 - 0.6 * hem) + 0.0016
        sl = n3(x * 10, y * 10 + 5, z * 10) * 0.0026 + np.sin(u * 95 + n1(x * 9, y * 9, z * 14) * 4.5) * 0.0018 * slv * sstep(0.176, 0.150, u)
        # turned-up edges, each behind a seam
        end = 0.0010 * sstep(0.1735, 0.1765, u) * (ax > 0.24) - 0.0010 * np.exp(-((u - 0.1745) / 0.0024)**2) * (ax > 0.24)
        edge = y - 0.898 - hem_rise(x)
        end = end + 0.0008 * sstep(0.0015, -0.0015, edge) * (y < 0.93) - 0.0010 * np.exp(-(edge / 0.0024)**2)
        return pull * (1 - slv) + waist * (1 - slv) - furrow + drape + big + sl * slv + end
    f.displace(folds, 0.03)
    cloth = f.d.copy()                                # its inside is cut parallel to this folded outside: one thickness everywhere, no bell with a thick rim, no holes
    # collar band
    nc = np.array((0, 1.505, -0.020), F)

    def collar(x, y, z):
        q = np.sqrt((x / 0.080)**2 + ((z - nc[2]) / 0.078)**2)
        yy = 1.507 - 0.30 * (z - nc[2]) * 0.8 - 0.05 * np.maximum(z, 0) + 0.10 * np.abs(x)
        return np.sqrt(np.maximum(np.abs((q - 1) * 0.079) - 0.0022, 0)**2 + np.maximum(np.abs(y - yy) - 0.0095, 0)**2) - 0.0030
    f.apply(collar, (-0.1, 1.44, -0.12), (0.1, 1.56, 0.08), 0.003)
    # hollow neck
    f.apply(lambda x, y, z: np.maximum((np.sqrt((x / 0.0760)**2 + ((z - nc[2]) / 0.0740)**2) - 1) * 0.075, 1.40 - y),
            (-0.08, 1.40, -0.10), (0.08, 1.60, 0.06), 0.002, 'sub')
    f.full(lambda x, y, z: y - (1.518 - 0.28 * (z - nc[2]) + 0.10 * np.abs(x)), 0.002, 'int')
    # sleeves: cut + hollow
    down = lambda x, y: (np.abs(x) - S[0]) * ARM - (y - S[1]) * ARM
    f.full(lambda x, y, z: np.where(np.abs(x) > 0.236, down(x, y) - 0.198, -0.1), 0.0, 'int')
    if not gk:
        f.full(lambda x, y, z: np.where(np.abs(x) > 0.222, np.maximum(cloth + 0.0045, 0.105 - down(x, y)), 0.1), 0.0, 'sub')
    # hem: cut + hollow
    f.full(lambda x, y, z: 0.872 - y + hem_rise(x), 0.0, 'int')
    f.full(lambda x, y, z: np.where(np.abs(x) < 0.222, np.maximum(cloth + 0.0075, y - 0.965), 0.1), 0.0, 'sub')
    return f


def build_shorts(res=0.0024):
    f = Field((-0.27, 0.57, -0.19), (0.27, 1.03, 0.19), res)
    P = loft([(0.80, 0.172, 0.126, -0.004), (0.86, 0.174, 0.127, -0.004), (0.93, 0.168, 0.120, -0.002), (1.00, 0.166, 0.114, 0.002), (1.03, 0.162, 0.112, 0.004)])
    f.full(lambda x, y, z: P(x, y, z, 2.3), 0)
    for s in (1, -1):
        f.cone((s * 0.084, 0.900, -0.004), (s * 0.117, 0.590, 0.002), 0.0920, 0.1000, 0.030)
        f.ell((s * 0.080, 0.905, -0.062), (0.076, 0.080, 0.064), 0.03)      # glutes
    n1, n2, n3 = Noise(51), Noise(52), Noise(53)

    def folds(x, y, z):
        ax = np.abs(x)
        th = np.arctan2(ax - 0.115, z)
        low = sstep(0.86, 0.62, y)
        drape = roll(np.sin(th * 3.5 + 0.7 + n1(x * 4, y * 3, z * 4) * 2.2)) * low * 0.0062
        # tension folds running out of the crotch
        cy, cx = y - 0.80, ax - 0.01
        r = np.sqrt(cy**2 + cx**2)
        a = np.arctan2(cy, cx + 1e-4)
        cro = np.sin(a * 9 + n2(x * 8, y * 8, z * 8) * 2.4) * np.exp(-(r / 0.13)**2) * sstep(0.02, 0.07, r) * 0.0028
        q = n3(x * 9 + z * 3, y * 8 + ax * 6, z * 9)
        big = -np.sqrt(q * q + 0.012) * 0.0064 + 0.0016
        edge = y - 0.6395                                                     # turned-up hem behind its seam
        return drape + cro + big + 0.0008 * sstep(0.0015, -0.0015, edge) - 0.0010 * np.exp(-(edge / 0.0024)**2)
    f.displace(folds, 0.03)
    # legs apart under a round arch: a narrow slit up there is nothing but a black line
    f.apply(lambda x, y, z: np.maximum(np.abs(x) - 0.030 * np.sqrt(np.clip((0.785 - y) / 0.17, 0, 1)), y - 0.785), (-0.03, 0.57, -0.19), (0.03, 0.785, 0.19), 0.012, 'sub')
    # hem: cut + hollow, everywhere as thick as cloth
    cloth = f.d.copy()
    f.full(lambda x, y, z: (0.612 + 0.10 * (0.12 - np.abs(x)) * -0.25) - y, 0.0, 'int')
    f.full(lambda x, y, z: np.maximum(cloth + 0.0060, y - 0.745), 0.0, 'sub')
    f.full(lambda x, y, z: y - 1.02, 0, 'int')
    return f


# ---------------------------------------------------------------- hair
LINE = np.array([  # azimuth from the front (degrees), height of the hairline over the eyes: a low point in the middle, a bay over each temple, the corner beside the brow, then a sideburn that the paint on the skin lets run out
    (0, 0.0635), (12, 0.0655), (24, 0.0710), (33, 0.0745), (40, 0.0715), (46, 0.0610), (52, 0.0480), (58, 0.0310), (63, 0.0080), (66.5, -0.0060), (73, -0.0095), (77, -0.0040),
    (82, 0.0030), (87, 0.0080), (93, 0.0100), (100, 0.0085), (106, 0.0000), (111, -0.0140), (118, -0.0310), (126, -0.0430), (136, -0.0500), (180, -0.0560)], F)      # 77 to 111: close around the ear, whose top is at 0.0165. The shells start 5 to 11 mm behind this line


def hairline(x, y, z, dy=0.0):
    """>0 inside the hair-bearing area (soft signed distance)"""
    X, Y, Z = np.abs(x - HO[0]), y - HO[1], z - HO[2]
    a = np.degrees(np.arctan2(X, Z + 0.013))
    return (Y - np.interp(a, LINE[:, 0], LINE[:, 1]).astype(F) - dy).astype(F)


def build_hair(kind, res=0.0017):
    n1, n2, n3 = Noise(61), Noise(62), Noise(63)
    lo, hi = (-0.16, 1.56, -0.22), (0.16, 1.95, 0.17)
    f = Field(lo, hi, res)
    skull(f)
    x, y, z = f.P()
    X, Y, Z = x - HO[0], y - HO[1], z - HO[2]
    skin = f.d.copy()
    aX = np.abs(X)
    hl = hairline(x, y, z)
    top = sstep(0.056, 0.098, Y - 0.10 * np.maximum(-Z - 0.03, 0))        # 0 at the sides, 1 on the flat of the head
    ang, rad = np.arctan2(X, Z + 0.040), np.sqrt(X * X + (Z + 0.040)**2)   # around the whirl on the crown

    def comb(u, v, w, k, l):
        """tufts: sharp ridges across u, long along v"""
        a = 1 - np.abs(n1(u * k, v * l, w * l)) * 2.0
        b = 1 - np.abs(n2(u * k * 2.3 + 5, v * l * 1.6, w * l * 1.6 + 3)) * 2.0
        return a * 0.65 + b * 0.35

    def up(lift, back=0.0):
        """the skull pushed upwards by `lift` (a field): hair that stands instead of a slab that sticks out"""
        g = np.broadcast_to(np.asarray(lift, F) / res, skin.shape)
        j = np.arange(skin.shape[1], dtype=F)[None, :, None] - g
        j0 = np.clip(np.floor(j).astype(np.int32), 0, skin.shape[1] - 2)
        t = np.clip(j - j0, 0, 1)
        return np.take_along_axis(skin, j0, 1) * (1 - t) + np.take_along_axis(skin, j0 + 1, 1) * t

    def cut(d, h, ramp=0.016):
        """hair of field d inside the hairline h; thin hair is left to the paint on the skin"""
        g = sstep(-0.001, ramp, h + n3(X * 130, Y * 130, Z * 130) * 0.0030)
        f.d = lerp(skin + 0.0055, d, g).astype(F)

    front = sstep(-0.050, 0.070, Z)
    if kind == 'crop':                      # short, brushed forward from the whirl
        t = comb(ang, rad, Y, 7.5, 16) * sstep(0.004, 0.022, rad)
        cut(smin(skin - 0.0016 - 0.0010 * t, up(0.0125 * top) - 0.0016 - t * 0.0032 * top, 0.006), hl)
    elif kind == 'quiff':                   # up and back at the front, short sides
        t = comb(X * (1 + 0.8 * front), Z + 0.5 * Y, Y, 58, 11)
        cut(smin(skin - 0.0012, up((0.010 + 0.026 * front) * top) - 0.0012 - t * 0.0050 * top, 0.008), hl, 0.012)
    elif kind == 'side':                    # parting on his left, combed over
        part = np.exp(-((X - 0.036) / 0.0045)**2) * top
        t = comb(Z + 0.55 * X, X, Y, 55, 10)
        cut(smin(skin - 0.0022 - 0.0010 * t, up((0.0205 * (0.62 + 0.38 * np.tanh((0.036 - X) * 40)) + 0.006 * front) * top) - 0.0020 - t * 0.0044 * top + 0.009 * part, 0.007), hl, 0.012)
    elif kind == 'afro':
        f.ell((HO[0], HO[1] + 0.054, HO[2] - 0.020), (0.100, 0.093, 0.112), 0.02)
        c = (1 - np.abs(n1(X * 120, Y * 120, Z * 120)) * 2) * 0.0036 + n2(X * 260, Y * 260, Z * 260) * 0.0018
        cut(f.d - c, hl, 0.030)
    elif kind == 'curlytop':                # tight curls over a high fade
        u = sstep(0.054, 0.084, Y)
        c = (1 - np.abs(n1(X * 105, Y * 105, Z * 105)) * 2) * 0.0046 + n2(X * 220, Y * 220, Z * 220) * 0.0018
        cut(smin(skin + 0.0010, up(0.0215 * u) - 0.0010 - c * u, 0.006), hl, 0.012)
    elif kind == 'mohawk':                  # a ridge over shaved sides
        w = 0.026 + 0.006 * sstep(0.02, -0.08, Z)
        ridge = np.exp(-(X / w)**4) * sstep(0.010, 0.060, Y + 0.7 * np.clip(-Z - 0.02, 0, 0.1))
        t = comb(X, Z * 0.8 + Y * 0.4, Y, 75, 15)
        cut(smin(skin + 0.0030, up(0.0270 * ridge * top) - (0.0035 + t * 0.0045) * ridge + 0.0030 * (1 - ridge), 0.004), hl, 0.010)
    elif kind == 'bun':                     # pulled back tight into a knot
        t = comb(np.arctan2(X, Y - 0.02), Z, Y, 11, 7)
        cut(skin - 0.0052 - 0.0030 * top - t * 0.0016, hl, 0.010)
        f.ell((HO[0], HO[1] + 0.082, HO[2] - 0.112), (0.030, 0.028, 0.028), 0.008)
        f.displace(lambda a, b, c: (1 - 2 * np.abs(n3(a * 70 + b * 40, b * 60, c * 70))) * 0.0026 * sstep(HO[2] - 0.085, HO[2] - 0.100, c), 0.02)
    elif kind == 'long':                    # to the shoulders, behind the ears, with a band
        t = comb(ang, Y, rad, 9, 6)
        cut(smin(skin - 0.0062 - 0.0035 * t, up(0.0130 * top) - 0.0030 - t * 0.0035, 0.008), hl, 0.012)
        for sx in (1, -1):
            f.cone((sx * 0.066, HO[1] - 0.004, HO[2] - 0.050), (sx * 0.064, HO[1] - 0.112, HO[2] - 0.054), 0.0200, 0.0125, 0.018)
        f.cone((0, HO[1] - 0.010, HO[2] - 0.080), (0, HO[1] - 0.128, HO[2] - 0.072), 0.0420, 0.0240, 0.030)
        low = lambda b: sstep(HO[1] + 0.005, HO[1] - 0.030, b)
        f.displace(lambda a, b, c: (1 - 2 * np.abs(n3(np.arctan2(a, c + 0.03) * 8, b * 9, 3 + a * 4))) * 0.0050 * low(b), 0.02)
        f.displace(lambda a, b, c: -0.0045 * np.exp(-((b - HO[1] - 0.064 - (c - HO[2]) * 0.10) / 0.0075)**2), 0.03)
    # only a shell: trim the inside, nothing on the face or over the ears
    f.d = smax(f.d, -(skin + 0.010), 0.0).astype(F)
    f.d = np.where((hl < -0.014) & ((Z > -0.026) | (kind not in ('long', 'bun'))), np.maximum(f.d, 0.004), f.d).astype(F)
    for sx in (1, -1):
        ear = (np.sqrt(((X - sx * 0.086) / 0.0165)**2 + ((Y + 0.012) / 0.034)**2 + ((Z + 0.0145) / 0.0225)**2) - 1) * 0.0165
        f.d = smax(f.d, -ear, 0.004).astype(F)
    f.skin = skin
    return f


def lift_over_skin(f, p):
    """how far hair vertices stand off the skull (trilinear)"""
    q = (p - f.lo) / f.res
    i = np.clip(np.floor(q).astype(int), 0, np.array(f.skin.shape) - 2)
    t = np.clip(q - i, 0, 1)
    v = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (t[:, 0] if a else 1 - t[:, 0]) * (t[:, 1] if b else 1 - t[:, 1]) * (t[:, 2] if c else 1 - t[:, 2])
                v = v + w * f.skin[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c]
    return v


HAIR = ['crop', 'quiff', 'side', 'afro', 'curlytop', 'mohawk', 'bun', 'long']
