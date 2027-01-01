# Small sculpting kit: signed distance fields on local grids -> smooth, skinned meshes with baked occlusion.
import json, numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import map_coordinates
import fast_simplification

def A(*v): return np.array(v, np.float32)
def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6
def smax(a, b, k): return -smin(-a, -b, k)
def sst(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
# primitives: p = (x, y, z) tuple of arrays
def ell(p, c, r):
    q = [(p[i] - c[i]) / r[i] for i in range(3)]; k0 = np.sqrt(q[0]**2 + q[1]**2 + q[2]**2)
    k1 = np.sqrt((q[0] / r[0])**2 + (q[1] / r[1])**2 + (q[2] / r[2])**2)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)
def sph(p, c, r): return np.sqrt(sum((p[i] - c[i])**2 for i in range(3))) - r
def cap(p, a, b, ra, rb=None):
    rb = ra if rb is None else rb; d = [b[i] - a[i] for i in range(3)]; L = sum(x * x for x in d) + 1e-9
    t = np.clip(sum((p[i] - a[i]) * d[i] for i in range(3)) / L, 0, 1)
    return np.sqrt(sum((p[i] - a[i] - t * d[i])**2 for i in range(3))) - (ra + (rb - ra) * t)
def box(p, c, h, r=0.0):
    q = [np.abs(p[i] - c[i]) - h[i] + r for i in range(3)]
    return np.sqrt(sum(np.maximum(x, 0)**2 for x in q)) + np.minimum(np.maximum(np.maximum(q[0], q[1]), q[2]), 0) - r
def rot(p, c, ax, deg):  # rotate the space round c, so a primitive drawn in p' appears turned by +deg
    a = -np.deg2rad(deg); s, co = np.sin(a), np.cos(a); q = [p[i] - c[i] for i in range(3)]; i, j = {"x": (1, 2), "y": (2, 0), "z": (0, 1)}[ax]
    q[i], q[j] = co * q[i] - s * q[j], s * q[i] + co * q[j]; return tuple(q[k] + c[k] for k in range(3))
def torus(p, c, n, R, r):
    n = np.asarray(n, float); n = n / np.linalg.norm(n); d = [p[i] - c[i] for i in range(3)]; h = sum(d[i] * n[i] for i in range(3))
    return np.sqrt((np.sqrt(np.maximum(sum(x * x for x in d) - h * h, 0)) - R)**2 + h * h) - r
def ring(p, c, rx, rz, h, t, r=0.006):  # elliptic band round the y axis
    k = np.sqrt(((p[0] - c[0]) / rx)**2 + ((p[2] - c[2]) / rz)**2); d = (k - 1) * min(rx, rz)
    a, b = np.abs(d) - t + r, np.abs(p[1] - c[1]) - h + r
    return np.sqrt(np.maximum(a, 0)**2 + np.maximum(b, 0)**2) + np.minimum(np.maximum(a, b), 0) - r

class Field:
    """distance field on a grid; `stamp` adds many small primitives cheaply (only their own neighbourhood)"""
    def __init__(s, lo, hi, res, f=None):
        s.lo, s.res = np.array(lo, np.float32), res; n = np.ceil((np.array(hi) - s.lo) / res).astype(int) + 1
        s.ax = [s.lo[i] + res * np.arange(n[i], dtype=np.float32) for i in range(3)]; s.p = tuple(np.meshgrid(*s.ax, indexing="ij", sparse=True))
        s.d = np.full(n, 1.0, np.float32) if f is None else np.broadcast_to(f(s.p), n).astype(np.float32).copy()
    def stamp(s, f, lo, hi, k, pad=0.02):
        sl = tuple(slice(max(0, int((lo[i] - pad - s.lo[i]) / s.res)), max(0, int((hi[i] + pad - s.lo[i]) / s.res) + 2)) for i in range(3))
        if min(s.d[sl].shape) == 0: return
        q = tuple(np.take(s.p[i], range(*sl[i].indices(len(s.ax[i]))), axis=i) for i in range(3)); s.d[sl] = smin(s.d[sl], f(q), k)
    def strand(s, pts, r0, r1, k):  # tapered polyline
        n = len(pts) - 1
        for i in range(n):
            a, b = pts[i], pts[i + 1]; ra, rb = r0 + (r1 - r0) * i / n, r0 + (r1 - r0) * (i + 1) / n; m = max(ra, rb)
            s.stamp(lambda q: cap(q, a, b, ra, rb), np.minimum(a, b) - m, np.maximum(a, b) + m, k)
    def at(s, v):
        c = ((v - s.lo) / s.res).T; o = map_coordinates(s.d, c, order=1, mode="nearest")
        return o + np.linalg.norm(c - np.clip(c, 0, np.array(s.d.shape)[:, None] - 1), axis=0) * s.res
    def grad(s, v, e=None):
        e = e or s.res * 1.2; g = np.stack([s.at(v + e * np.eye(3, dtype=np.float32)[i]) - s.at(v - e * np.eye(3, dtype=np.float32)[i]) for i in range(3)], 1)
        return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)

class Model:
    def __init__(s, name, bones): s.name, s.bones, s.parts, s.fields, s.extra = name, bones, [], [], {}; s.rad = dict(hips=.15, spine=.14, chest=.14, arm=.06, fore=.045, leg=.07, shin=.05)
    def add(s, name, mat, F, bones, tris=20000, color=None, tau=0.035, occ=True):
        v, f, _, _ = marching_cubes(F.d, 0.0, spacing=(F.res,) * 3); v = (v + F.lo).astype(np.float32); f = f[:, ::-1].astype(np.int32)
        if len(f) > tris: v, f = fast_simplification.simplify(v, f, target_count=tris)
        n = F.grad(v)
        # make the winding agree with the outward normals
        fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        if (fn * n[f[:, 0]]).sum() < 0: f = f[:, ::-1]
        s.parts.append(dict(name=name, mat=mat, v=v.astype(np.float32), n=n.astype(np.float32), f=f.astype(np.uint32), bones=bones, tau=tau, color=color))
        if occ: s.fields.append(F)
    def save(s, out):
        names = [b[0] for b in s.bones]; blob, meta, off = [], [], 0
        def put(a):
            nonlocal off
            b = np.ascontiguousarray(a).tobytes(); b += b"\0" * (-len(b) % 4); o = off; off += len(b); blob.append(b); return o
        for q in s.parts:
            v, n = q["v"], q["n"]; ao = np.zeros(len(v), np.float32)
            for h, w in ((0.012, 1.0), (0.03, 0.8), (0.07, 0.6), (0.14, 0.35)):  # open distance along the normal versus what the fields leave
                d = np.min([F.at(v + n * h) for F in s.fields], axis=0); ao += w * np.clip(1 - d / h, 0, 1)
            ao = np.clip(1 - 0.42 * ao, 0.22, 1)
            col = np.ones((len(v), 3), np.float32) if q["color"] is None else np.clip(q["color"](v), 0, 1).astype(np.float32)
            idx = [names.index(b) for b in q["bones"]]; D = []
            for i in idx:
                a, b = np.array(s.bones[i][2], np.float32), np.array(s.bones[i][3], np.float32); D.append(cap(tuple(v.T), a, b, s.rad.get(names[i].rstrip('LR') if names[i][-1] in 'LR' else names[i], 0.0) if len(idx) > 4 else 0.0))
            D = np.array(D).T; W = np.exp(-(D - D.min(1, keepdims=True)) / q["tau"]); o = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, o, 1)
            si = np.array(idx)[o]
            if si.shape[1] < 4: k = 4 - si.shape[1]; si = np.pad(si, ((0, 0), (0, k))); w = np.pad(w, ((0, 0), (0, k)))
            w = w / w.sum(1, keepdims=True)
            meta.append(dict(name=q["name"], mat=q["mat"], nv=len(v), ni=q["f"].size, pos=put(v), nor=put(n), col=put(np.concatenate([col, ao[:, None]], 1)), si=put(si.astype(np.uint16)), sw=put(w.astype(np.float32)), idx=put(q["f"])))
        json.dump(dict(bones=[dict(name=b[0], parent=b[1], head=list(map(float, b[2]))) for b in s.bones], parts=meta, **s.extra), open(f"{out}/{s.name}.json", "w"))
        open(f"{out}/{s.name}.bin", "wb").write(b"".join(blob)); print(s.name, sum(m["ni"] for m in meta) // 3, "tris", off // 1024, "KB")
