"""Tiny numpy SDF sculpting kit. Frame: X = character's left, Y = up, Z = forward (metres)."""
import numpy as np
import openvdb as vdb

F = np.float32


def smin(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


def smax(a, b, k):
    return -smin(-a, -b, k)


def lerp(a, b, t):
    return a + (b - a) * t


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


class Noise:
    """Periodic value noise with quintic interpolation."""

    def __init__(self, seed=1, n=32):
        self.n = n
        self.t = np.random.default_rng(seed).random((n, n, n)).astype(F) * 2 - 1

    def __call__(self, x, y, z):
        n = self.n
        x, y, z = np.broadcast_arrays(x, y, z)
        xi, yi, zi = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32), np.floor(z).astype(np.int32)
        fx, fy, fz = x - xi, y - yi, z - zi
        q = lambda t: t * t * t * (t * (t * 6 - 15) + 10)
        fx, fy, fz = q(fx), q(fy), q(fz)
        xi, yi, zi = xi % n, yi % n, zi % n
        x1, y1, z1 = (xi + 1) % n, (yi + 1) % n, (zi + 1) % n
        t = self.t
        c00 = t[xi, yi, zi] * (1 - fx) + t[x1, yi, zi] * fx
        c10 = t[xi, y1, zi] * (1 - fx) + t[x1, y1, zi] * fx
        c01 = t[xi, yi, z1] * (1 - fx) + t[x1, yi, z1] * fx
        c11 = t[xi, y1, z1] * (1 - fx) + t[x1, y1, z1] * fx
        return ((c00 * (1 - fy) + c10 * fy) * (1 - fz) + (c01 * (1 - fy) + c11 * fy) * fz).astype(F)


class Field:
    def __init__(self, lo, hi, res):
        self.lo = np.array(lo, F)
        self.res = res
        self.n = np.ceil((np.array(hi) - np.array(lo)) / res).astype(int) + 1
        self.ax = [(self.lo[i] + np.arange(self.n[i], dtype=F) * F(res)) for i in range(3)]
        self.d = np.full(self.n, 0.25, F)

    # -- region helpers ----------------------------------------------------
    def _slice(self, lo, hi, pad):
        s = []
        for i in range(3):
            a = int(np.floor((lo[i] - pad - self.lo[i]) / self.res))
            b = int(np.ceil((hi[i] + pad - self.lo[i]) / self.res)) + 1
            a, b = max(0, a), min(self.n[i], b)
            if a >= b:
                return None
            s.append(slice(a, b))
        return tuple(s)

    def P(self, s=None):
        ax = self.ax if s is None else [self.ax[i][s[i]] for i in range(3)]
        return np.meshgrid(*ax, indexing='ij', sparse=True)

    def apply(self, fn, lo, hi, k=0.0, op='add'):
        pad = max(0.03, k * 1.5 + 0.012)
        s = self._slice(lo, hi, pad)
        if s is None:
            return self
        x, y, z = self.P(s)
        v = fn(x, y, z)
        if op == 'add':
            self.d[s] = smin(self.d[s], v, k)
        elif op == 'sub':
            self.d[s] = smax(self.d[s], -v, k)
        elif op == 'int':
            self.d[s] = smax(self.d[s], v, k)
        return self

    # -- primitives ----------------------------------------------------------
    def ell(self, c, r, k=0.01, op='add', rot=None):
        c, r = np.array(c, F), np.array(r, F)
        m = r.max()

        def fn(x, y, z):
            px, py, pz = x - c[0], y - c[1], z - c[2]
            if rot is not None:
                R = rot
                px, py, pz = (R[0, 0] * px + R[1, 0] * py + R[2, 0] * pz,
                              R[0, 1] * px + R[1, 1] * py + R[2, 1] * pz,
                              R[0, 2] * px + R[1, 2] * py + R[2, 2] * pz)
            k0 = np.sqrt((px / r[0]) ** 2 + (py / r[1]) ** 2 + (pz / r[2]) ** 2)
            k1 = np.sqrt((px / r[0] ** 2) ** 2 + (py / r[1] ** 2) ** 2 + (pz / r[2] ** 2) ** 2)
            return np.where(k1 > 1e-6, k0 * (k0 - 1) / np.maximum(k1, 1e-6), -r.min())
        e = r if rot is None else np.array([m, m, m])
        return self.apply(fn, c - e, c + e, k, op)

    def cone(self, a, b, r1, r2, k=0.01, op='add'):
        """capsule with linearly varying radius"""
        a, b = np.array(a, F), np.array(b, F)
        ab = b - a
        L2 = float(ab @ ab)

        def fn(x, y, z):
            px, py, pz = x - a[0], y - a[1], z - a[2]
            t = np.clip((px * ab[0] + py * ab[1] + pz * ab[2]) / L2, 0, 1)
            return np.sqrt((px - ab[0] * t) ** 2 + (py - ab[1] * t) ** 2 + (pz - ab[2] * t) ** 2) - (r1 + (r2 - r1) * t)
        r = max(r1, r2)
        return self.apply(fn, np.minimum(a, b) - r, np.maximum(a, b) + r, k, op)

    def box(self, c, h, rad, k=0.0, op='add', rot=None):
        c, h = np.array(c, F), np.array(h, F)

        def fn(x, y, z):
            px, py, pz = x - c[0], y - c[1], z - c[2]
            if rot is not None:
                R = rot
                px, py, pz = (R[0, 0] * px + R[1, 0] * py + R[2, 0] * pz,
                              R[0, 1] * px + R[1, 1] * py + R[2, 1] * pz,
                              R[0, 2] * px + R[1, 2] * py + R[2, 2] * pz)
            qx, qy, qz = np.abs(px) - h[0] + rad, np.abs(py) - h[1] + rad, np.abs(pz) - h[2] + rad
            o = np.sqrt(np.maximum(qx, 0) ** 2 + np.maximum(qy, 0) ** 2 + np.maximum(qz, 0) ** 2)
            return o + np.minimum(np.maximum(qx, np.maximum(qy, qz)), 0) - rad
        e = h if rot is None else np.full(3, np.linalg.norm(h))
        return self.apply(fn, c - e, c + e, k, op)

    def full(self, fn, k=0.0, op='add'):
        x, y, z = self.P()
        v = fn(x, y, z)
        if op == 'add':
            self.d = smin(self.d, v, k)
        elif op == 'sub':
            self.d = smax(self.d, -v, k)
        else:
            self.d = smax(self.d, v, k)
        self.d = self.d.astype(F)
        return self

    def displace(self, fn, band=0.03):
        """d -= fn(p) only near the surface"""
        m = np.abs(self.d) < band
        i, j, k = np.nonzero(m)
        self.d[i, j, k] -= fn(self.ax[0][i], self.ax[1][j], self.ax[2][k]).astype(F)
        return self

    def mesh(self, iso=0.0):
        g = vdb.FloatGrid(background=0.25)
        g.copyFromArray(np.clip(self.d, -0.05, 0.05))
        pts, quads = g.convertToQuads(isovalue=iso)
        pts = np.asarray(pts, np.float32) * self.res + self.lo
        return pts, np.asarray(quads, np.int64)


def rotm(ax, deg):
    a = np.radians(deg)
    c, s = np.cos(a), np.sin(a)
    if ax == 'x':
        return np.array([[1, 0, 0], [0, c, -s], [0, s, c]], F)
    if ax == 'y':
        return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]], F)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]], F)


def loft(profile):
    """returns SDF-ish fn for stacked ellipses: rows of (y, a, b, cz)"""
    pr = np.array(profile, F)
    pr = pr[np.argsort(pr[:, 0])]

    def cub(y, col):
        # catmull-rom through the profile, evaluated on the (1D) y axis
        ys, v = pr[:, 0], pr[:, col]
        i = np.clip(np.searchsorted(ys, y) - 1, 0, len(ys) - 2)
        t = np.clip((y - ys[i]) / (ys[i + 1] - ys[i]), 0, 1)
        m = np.gradient(v, ys)
        h = ys[i + 1] - ys[i]
        return ((2 * t**3 - 3 * t**2 + 1) * v[i] + (t**3 - 2 * t**2 + t) * h * m[i]
                + (-2 * t**3 + 3 * t**2) * v[i + 1] + (t**3 - t**2) * h * m[i + 1]).astype(F)

    def fn(x, y, z, pw=2.0):
        a, b, c = cub(y, 1), cub(y, 2), cub(y, 3)
        q = (np.abs(x / a) ** pw + np.abs((z - c) / b) ** pw) ** (1 / pw)
        d = (q - 1) * np.minimum(a, b)
        return np.maximum(d, np.maximum(pr[0, 0] - y, y - pr[-1, 0]))
    return fn
