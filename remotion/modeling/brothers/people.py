# The four characters. y up, facing +z, metres; rest pose = A-pose. usage: python people.py <outdir> [names]
import sys, numpy as np
from sdf import *

HB = 1.62  # head origin (between the eyes, about the centre of the skull)
def skeleton(k=1.0, sh=0.19, hip=0.095):
    B = [("hips", None, (0, .95, 0), (0, 1.04, 0)), ("spine", "hips", (0, 1.06, 0), (0, 1.2, 0)), ("chest", "spine", (0, 1.22, 0), (0, 1.4, 0)),
         ("neck", "chest", (0, 1.45, -.015), (0, 1.5, -.01)), ("head", "neck", (0, 1.52, -.01), (0, 1.72, 0))]
    for s, n in ((1, "L"), (-1, "R")):
        B += [("arm" + n, "chest", (s * sh, 1.395, -.01), (s * (sh + .125), 1.16, -.01)), ("fore" + n, "arm" + n, (s * (sh + .125), 1.16, -.01), (s * (sh + .215), .935, .015)),
              ("hand" + n, "fore" + n, (s * (sh + .22), .92, .017), (s * (sh + .25), .82, .025)),
              ("leg" + n, "hips", (s * hip, .93, 0), (s * (hip + .01), .51, .005)), ("shin" + n, "leg" + n, (s * (hip + .01), .5, .005), (s * (hip + .015), .1, -.015)),
              ("foot" + n, "shin" + n, (s * (hip + .015), .075, -.01), (s * (hip + .03), .04, .13))]
    return [(n, p, tuple(np.array(a) * k), tuple(np.array(b) * k)) for n, p, a, b in B]
bone = lambda B, n: next(b for b in B if b[0] == n)
ARMS = ["chest", "spine", "hips", "armL", "foreL", "armR", "foreR"]; LEGS = ["hips", "legL", "shinL", "legR", "shinR"]

def H(p): return (p[0], p[1] - HB, p[2])
def face(c):
    """head + neck in head-local coordinates"""
    w, jw, jy, ns = c.get("w", 1), c.get("jaw", 1), c.get("jy", 0), c.get("nose", 1)
    def f(p):
        p = H(p); x = np.abs(p[0]); q = (x, p[1], p[2])
        d = ell(p, (0, .062, -.012), (.116 * w, .124, .126))
        d = smin(d, ell(p, (0, -.05 + jy, .018), (.088 * w * jw, .088, .092)), .075)
        d = smin(d, sph(q, (.054 * w, -.026, .066), .043), .06)           # cheeks
        d = smin(d, cap(q, (0, .058, .098), (.055 * w, .056, .08), .022), .03)  # brow
        d = smin(d, sph(p, (0, -.112 + jy * 1.5, .068), .034 * jw), .035)          # chin
        d = smin(d, ell(p, (0, -.07 + jy, .088), (.042, .028, .028)), .03)        # muzzle
        d = smax(d, -sph(q, (.0455, .02, .134), .0265), .02)                # eye sockets
        d = smin(d, cap(p, (0, .034, .112), (0, -.012, .134 + .008 * (ns - 1)), .0105 * ns, .0165 * ns), .016)
        d = smin(d, sph(p, (0, -.02, .142 + .01 * (ns - 1)), .0205 * ns), .012); d = smin(d, sph(q, (.0175 * ns, -.0265, .13), .0125 * ns), .01)
        d = smax(d, -sph(q, (.009 * ns, -.0405, .137), .0055), .004)
        er = rot(q, (.118 * w, .005, -.008), "y", -22)
        ear = ell(er, (.122 * w, .004, -.01), (.012, .033, .023)); ear = smax(ear, -ell(er, (.1345 * w, .007, -.004), (.010, .021, .0125)), .006)
        d = smin(d, ear, .012)
        d = smin(d, cap(p, (0, -.06, -.025), (0, -.2, -.035), .056 * c.get("neck", 1), .062 * c.get("neck", 1)), .03)
        for g in c.get("lines", []): d = smax(d, -cap(q, g[0], g[1], g[2]), .006)
        return d
    return f
def skincolor(c):
    base = A(*c["skin"]); red = A(*c.get("blush", (.82, .36, .25)))
    def f(v):
        x, y, z = np.abs(v[:, 0]), v[:, 1] - HB, v[:, 2]; col = np.tile(base, (len(v), 1))
        t = .38 * np.exp(-(((x - .066) / .03)**2 + ((y + .022) / .024)**2)) * (z > .03) + .34 * np.exp(-((x / .022)**2 + ((y + .02) / .018)**2)) * (z > .12) + .4 * sst(.118, .13, x) * (y > -.05)
        col = col + (red - col) * np.clip(t, 0, 1)[:, None]
        if "fade" in c:  # short clipped sides fading into the skin
            m = sst(-.01, .05, y - .25 * np.maximum(z - .02, 0)) * (1 - sst(.062, .098, z + .25 * np.maximum(.07 - y, 0))) * (x < .117) * (y > -.06); m = np.maximum(m, sst(-.055, .05, y) * (z < -.03))
            m = np.maximum(m, sst(.103, .109, x) * sst(.012, .022, z) * (1 - sst(.052, .066, z)) * (y > -.06) * (y < .09) * (x < .12)); col = col + (A(*c["fade"]) - col) * (.97 * np.clip(m * 1.5, 0, 1))[:, None]
        if "lip" in c: pass
        return col
    return f

def head(m, c, res=.0032):
    F = Field((-.17, HB - .225, -.17), (.17, HB + .215, .19), res, face(c)); m.add("head", "skin", F, ["neck", "head", "chest"], 46000, skincolor(c), .012)
    # height map of the face for placing the mouth (and lashes); filled later with the beard if there is one
    return F
def facemap(m, Fs):
    xs, ys = np.linspace(-.07, .07, 29), np.linspace(-.14, -.02, 25); zs = np.linspace(.02, .19, 400); Z = np.zeros((25, 29))
    for j, y in enumerate(ys):
        for i, x in enumerate(xs):
            v = np.stack([np.full(400, x), np.full(400, y + HB), zs], 1).astype(np.float32); d = np.min([F.at(v) for F in Fs], 0); k = np.flatnonzero(d < 0); Z[j, i] = zs[k[-1]] if len(k) else .02
    from scipy.ndimage import gaussian_filter
    m.extra["facemap"] = dict(x0=-.07, x1=.07, y0=-.14, y1=-.02, nx=29, ny=25, z=[round(float(a), 5) for a in gaussian_filter(Z, 1.2).ravel()])
def beard(m, c, Fh, res=.0026):
    f = face(c); rg = np.random.default_rng(3); ph = rg.uniform(0, 6.28, 6)
    def g(p):
        q = H(p); x, y, z = np.abs(q[0]), q[1], q[2]
        top = np.where(x > .05, -.047 + 1.05 * (x - .05) + 8 * np.maximum(x - .085, 0) * .35, -.047)     # cheek line, up to the sideburns
        top = np.where(x > .1, .07, top); R = sst(0, .012, top - y) * sst(.119, .113, x) * np.where(y > -.05, sst(.016, .026, z), 1) * (1 - .97 * sst(-.03, .068, y)) * sst(-.045, -.01, z) * sst(-.165, -.14, y)
        mouth = sst(1.25, .85, np.sqrt((x / .034)**2 + ((y + .0735 - .006 * (x / .03)**2) / .0115)**2))     # bare lips
        R = R * (1 - mouth) * (1 - .9 * sst(.014, .004, x) * sst(-.052, -.046, y))
        hair = .0011 * np.sin(x * 900 + 260 * y + ph[0]) * np.sin(y * 520 + 300 * z + ph[1])
        return f(p) - (-.011 + .0225 * R**.6 + hair * R + .004 * R * sst(-.09, -.13, y))
    F = Field((-.14, HB - .18, -.06), (.14, HB + .05, .17), res, g); m.add("beard", "hair", F, ["head"], 26000, lambda v: np.tile(A(*c["hair"]), (len(v), 1))); return F
def brows(m, c, t=.0085, arch=.012, res=.0022):
    for s, n in ((1, "browL"), (-1, "browR")):
        F = Field((min(s * .012, s * .098), HB + .04, .07), (max(s * .012, s * .098), HB + .1, .15), res)
        pts = [A(s * (.018 + .066 * u), HB + .066 + arch * np.sin(min(1, u * 1.25) * 2.2) - .006 * u, .1235 - .034 * u**1.8) for u in np.linspace(0, 1, 8)]
        F.strand(pts, t * 1.05, t * .45, .004); m.add(n, "hair", F, ["head"], 2500, lambda v: np.tile(A(*c["hair"]), (len(v), 1)), occ=False)

def scalp(c, th):  # point on the head shell along a direction
    f = face(dict(c, lines=[])); O = A(0, HB + .05, -.012); t = np.linspace(.05, .2, 200)
    def g(d):
        d = d / np.linalg.norm(d); P = O + t[:, None] * d; x = np.abs(P[:, 0]); v = f(tuple(P.T)); v = np.where(x > .121, 1, v); k = np.flatnonzero(v < th); return P[k[-1]] if len(k) else P[0]
    return g
def slerp(a, b, t):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); w = np.arccos(np.clip(a @ b, -1, 1)); return (np.sin((1 - t) * w) * a + np.sin(t * w) * b) / np.sin(w)
def paint(c, k=.25, f=300):  # slightly different tone per lock
    g0 = A(*c["hair"]); return lambda v: g0 * (1 + k * np.sin(v[:, :1] * f + 50 * v[:, 1:2]) * np.sin(v[:, 2:] * f * .7 + 30 * v[:, :1]))
def crop(F, c, off, line):  # thin cap of hair on the scalp, cut at the hairline
    F.d[:] = np.broadcast_to(smax(face(dict(c, lines=[]))(F.p) - off, line(*H(F.p)), .012), F.d.shape)
def hair_quiff(m, c):
    """short fade, longer on top, swept up and over to one side"""
    S = scalp(c, .006); rg = np.random.default_rng(5); O = A(0, HB + .05, -.012)
    F = Field((-.17, HB + .02, -.17), (.19, HB + .28, .19), .0027); crop(F, c, .011, lambda x, y, z: np.where(z > 0, .098, .098 - .35 * -z) + .35 * np.maximum(np.abs(x) - .07, 0) - y)
    for el in np.linspace(.12, 1, 17):
        for i in range(24):
            a = (i + .5 * (int(el * 100) % 2) + rg.uniform(-.25, .25)) / 24 * 2 * np.pi; r = np.sqrt(1 - el * el); d = A(r * np.sin(a), el, r * np.cos(a) * 1.05); p = S(d); y = p[1] - HB
            if y < .108 + .25 * max(0, abs(p[0]) - .07) - .2 * max(0, -p[2]): continue
            n = d / np.linalg.norm(d); fr = sst(-.03, .1, p[2]); fl = A(.75, .1 + .55 * fr, -.25 + .1 * fr); fl = fl - n * (fl @ n) * .8; fl /= np.linalg.norm(fl); L = .042 + .026 * fr + rg.uniform(0, .01); lift = .008 + .026 * fr * sst(.1, .0, abs(p[0]) - .03) + rg.uniform(0, .004)
            pts = [p - n * .004 + fl * L * t + n * lift * np.sin(t * 2.5) + A(0, 0, .010 * fr * np.sin(t * 3)) for t in np.linspace(0, 1, 6)]; F.strand(pts, .0105, .0028, .003)
    m.add("hair", "hair", F, ["head"], 60000, paint(c))
def hair_curls(m, c):
    S = scalp(c, .012); rg = np.random.default_rng(11)
    F = Field((-.19, HB + .0, -.19), (.19, HB + .28, .2), .0029); crop(F, c, .017, lambda x, y, z: np.where(z > 0, .098, .098 - .4 * -z) + .3 * np.maximum(np.abs(x) - .07, 0) - y)
    n = 430
    for i in range(n):
        u, a = 1 - .86 * (i + .5) / n, i * 2.39996; d = A(np.sqrt(1 - u * u) * np.cos(a), u, np.sqrt(1 - u * u) * np.sin(a)); p = S(d)
        if p[1] - HB < .108 - .25 * max(0, -p[2]): continue
        p = p + d * rg.uniform(.004, .03) * (.5 + .5 * sst(.1, .17, p[1] - HB)); e1 = np.cross(d, rg.normal(size=3)); e1 /= np.linalg.norm(e1); e2 = np.cross(d, e1); R = rg.uniform(.009, .014); ph = rg.uniform(0, 6.28); up = d * rg.uniform(.008, .018)
        pts = [p + (e1 * np.cos(ph + t * 8.5) + e2 * np.sin(ph + t * 8.5)) * R * (1 - .45 * t) + up * t for t in np.linspace(0, 1, 11)]; F.strand(pts, .0066, .0035, .0035)   # a little corkscrew
    for x in np.linspace(-.078, .08, 15):  # loose curls over the forehead
        p = A(x, HB + .122 - 1.3 * x * x + rg.uniform(-.008, .008), .123 - 4.6 * x * x); ph = rg.uniform(0, 6.28); F.strand([p + A(np.cos(ph + t * 7) * .011, np.sin(ph + t * 7) * .011 - .012 * t, .005 * t) for t in np.linspace(0, 1, 10)], .0062, .0032, .003)
    m.add("hair", "hair", F, ["head"], 80000, paint(c))
def hair_slick(m, c):
    S = scalp(c, .004); rg = np.random.default_rng(7)
    F = Field((-.16, HB - .1, -.18), (.16, HB + .26, .17), .0027); crop(F, c, .007, lambda x, y, z: np.where(z > .0, .112 + .1 * np.maximum(np.abs(x) - .06, 0) - .9 * np.maximum(.055 - z, 0), .062 - 2.6 * -z * (z > -.06) - .156 * (z <= -.06)) - y)
    nape = A(0, -.5, -1)
    for lay, off in ((0, .0), (1, .006)):
        for a in np.linspace(-100, 100, 54 - 10 * lay):
            a1 = np.deg2rad(a + rg.uniform(-1.5, 1.5)); w = np.cos(a1 * .9); d0 = A(np.sin(a1), .50 + .22 * max(0, w) - .12 * (abs(a) > 75), .95 * np.cos(a1) + .12); top = max(0, np.cos(a1)); end = nape + A(.75 * np.sin(a1), .35 * lay, 0); pts = []
            for t in np.linspace(0, 1 - .12 * lay, 15):
                d = slerp(d0, end, t); pts.append(S(d) + d * (.002 + off * np.sin(np.pi * min(1, t * 1.1 + .05)) + .012 * top * np.sin(np.pi * min(1, t * 1.15 + .06)) * (1 - .3 * t) + rg.uniform(-.0006, .0006)))
            F.strand(pts, .0078 + .002 * top + rg.uniform(-.001, .0012), .0066, .0045)
    m.add("hair", "hair", F, ["head"], 70000, paint(c, .3, 420))
def hair_long(m, c):
    """long blonde waves with a side parting"""
    S = scalp(c, .006); rg = np.random.default_rng(21)
    F = Field((-.27, HB - .36, -.21), (.27, HB + .26, .19), .0037); crop(F, c, .012, lambda x, y, z: np.where(z > 0, .158 - 7 * x * x - 1.2 * np.maximum(.04 - z, 0), .0) - y)
    for side in (1, -1):
        for lay in range(3):
            n = 15 - lay * 2
            for i in range(n):
                u = (i + rg.uniform(-.2, .2)) / (n - 1); d0 = slerp(A(.2, .62, .80), A(.1, .72, -.7), np.clip(u, 0, 1)); d1 = A(side * 1, -.05 + .18 * (u < .3), .42 - 1.25 * u); bulge = (.005 + .012 * lay); pts = []; ph = .9 * lay + u * 2.2 + (side < 0) * .6
                for t in np.linspace(0, 1, 9): d = slerp(d0, d1, t); pts.append(S(d) + d * (.004 + bulge * np.sin(np.pi * .5 * min(1, t * 1.8)) + .006 * np.sin(np.pi * min(1, t * 1.3)) * (u < .6) + .012 * t))
                q = pts[-1]; L = .33 + rg.uniform(-.04, .05) - .05 * u
                for t in np.linspace(.07, 1, 18):
                    amp = .020 * sst(0, .35, t); pts.append(q + A(side * (.022 * np.sin(np.pi * min(1, t * 1.15)) + amp * np.sin(t * 14 + ph) - .035 * t * t), -L * t, amp * .8 * np.cos(t * 14 + ph) + (.055 * t * (1 - u) if u < .45 else -.01 * t)))
                F.strand(pts[:10], .0108, .0145, .004); F.strand(pts[9:], .0145, .0098, .006)
    for x in np.linspace(-.11, .11, 12):
        pts = [A(x * (1 + .35 * t) + .012 * np.sin(t * 13 + x * 30), HB + .10 - .42 * t, -.135 + 3.5 * x * x - .022 * np.sin(t * 3) + .01 * np.sin(t * 13 + x * 20)) for t in np.linspace(0, 1, 16)]; F.strand(pts, .022, .011, .008)
    m.add("hair", "hair", F, ["head", "chest"], 110000, paint(c, .22, 240), .05); return F

def hands(m, c, B, k=1.0):
    for s, n in ((1, "L"), (-1, "R")):
        h = A(*bone(B, "hand" + n)[2]); d = A(*bone(B, "hand" + n)[3]) - h; d /= np.linalg.norm(d); fw = A(0, 0, 1) - d * d[2]; fw /= np.linalg.norm(fw); sd = np.cross(d, fw) * s * -1  # sd = back of hand
        P = lambda a, b, e: h + d * a * k + fw * b * k + sd * e * k
        F = Field(h - .15, h + .15, .0032)
        F.d[:] = cap(F.p, h - d * .05, P(.03, 0, 0), .026 * k, .028 * k); F.stamp(lambda q: cap(q, P(.045, .018, 0), P(.045, -.02, 0), .024 * k, .022 * k), h - .15, h + .15, .02)
        for i, (b, L) in enumerate(((.03, .062), (.011, .07), (-.008, .066), (-.026, .052))):
            a0 = P(.065, b, .002); a1 = P(.065 + L * .5, b * 1.08, -.006); a2 = P(.065 + L * .93, b * 1.0, -.024)
            F.strand([a0, a1, a2], .0118 * k, .0092 * k, .006)
        F.strand([P(.01, .026, -.004), P(.04, .05, -.014), P(.072, .054, -.022)], .0145 * k, .0102 * k, .012)
        m.add("hand" + n, "skin", F, ["fore" + n, "hand" + n], 7000, lambda v: np.tile(A(*c["skin"]), (len(v), 1)), .01)

def arms(p, B, r=(.074, .058, .047), k=.03):
    d = None
    for n in "LR":
        a, e = bone(B, "arm" + n), bone(B, "fore" + n); q = smin(cap(p, a[2], a[3], r[0], r[1]), cap(p, e[2], e[3], r[1], r[2]), .02); d = q if d is None else np.minimum(d, q)
    return d
def folds(p, amp, B):  # soft cloth wrinkles at the elbows and the waist
    x, y, z = np.abs(p[0]), p[1], p[2]; e = bone(B, "foreL")[2]
    w = np.exp(-((y - e[1]) / .07)**2) * (x > .2) + .8 * np.exp(-((y - 1.01) / .05)**2) * (x < .22) + .45 * np.exp(-((y - 1.33) / .05)**2) * (x > .09) * (x < .2)
    return amp * w * np.sin(95 * y + 34 * x + 5 * np.sin(18 * z + 9 * x)) * (1 + .5 * np.sin(40 * z + 20 * p[0]))
def hoodie(m, c, B):
    col = lambda v: np.tile(A(*c["cloth"]), (len(v), 1))
    def f(p):
        d = smin(ell(p, (0, 1.275, -.005), (.205, .195, .132)), ell(p, (0, 1.06, .002), (.178, .17, .124)), .09); d = smin(d, cap((np.abs(p[0]), p[1], p[2]), (.06, 1.42, -.015), (.17, 1.395, -.012), .062), .05)
        d = smin(d, arms(p, B), .045) + folds(p, .0042, B)
        d = smax(d, .935 - p[1], .012); d = smin(d, ring(p, (0, .93, 0), .166, .117, .026, .012, .01) + .0012 * np.sin(210 * np.arctan2(p[2], p[0]) * .6), .008)
        for n in "LR":
            w = A(*bone(B, "fore" + n)[3]); a = A(*bone(B, "fore" + n)[2]); u = (w - a) / np.linalg.norm(w - a); d = smin(d, cap(p, w - u * .02, w + u * .018, .041, .039), .006)
        ph = rot(p, (0, 1.47, -.03), "x", 17)
        hd = torus((ph[0] * .95, ph[1], ph[2]), (0, 1.475, -.022), (0, 1, 0), .096, .034); hd = smin(hd, ell(p, (0, 1.43, -.135), (.115, .085, .05)), .04); hd = smax(hd, -cap(p, (0, 1.42, .0), (0, 1.62, -.015), .072, .088), .012)
        hd = smax(hd, -cap(p, (0, 1.38, .2), (0, 1.5, .13), .012, .03), .02)
        return smin(d, hd, .012)
    F = Field((-.5, .88, -.22), (.5, 1.58, .2), .0052, f); m.add("hoodie", "fabric", F, ARMS, 70000, col, .03)
    G = Field((-.07, 1.2, .05), (.07, 1.46, .19), .0022)
    for s in (1, -1):
        y = np.linspace(1.425, 1.245 - .012 * s, 8); pts = []
        for yy in y:
            z = np.linspace(.0, .18, 200); d = F.at(np.stack([np.full(200, s * (.034 + .004 * np.sin(yy * 40))), np.full(200, yy), z], 1).astype(np.float32)); pts.append(A(s * (.034 + .004 * np.sin(yy * 40)), yy, z[np.flatnonzero(d < 0)[-1]] + .003))
        G.strand(pts, .0042, .0042, .001); G.strand([pts[-1], pts[-1] - A(0, .018, 0)], .006, .006, .001)
    m.add("cords", "fabric", G, ["chest", "spine"], 4000, lambda v: np.tile(A(*c["cloth"]) * 1.8, (len(v), 1)), occ=False)
    return F
def pants(m, c, B, r=(.096, .07, .05), jogger=True, mat="fabric", hipw=1.0, top=.96):
    bl, bs = bone(B, "legL"), bone(B, "shinL")
    def f(p):
        q = (np.abs(p[0]), p[1], p[2]); a, b, e = bl[2], bl[3], bs[3]; ank = (e[0], .115 if jogger else .07, e[2])
        d = smin(cap(q, (a[0] - .004, a[1] - .03, a[2] - .006), b, r[0], r[1]), cap(q, b, ank, r[1], r[2]), .03)
        d = smin(d, ell(p, (0, .945, -.008), (.168 * hipw, .1, .12)), .05); d = smax(d, p[1] - top, .01)
        x, y, z = q
        w = np.exp(-((y - .5) / .06)**2) + .6 * np.exp(-((y - .85) / .05)**2) + (1.5 if jogger else .7) * np.exp(-((y - .17) / .05)**2)
        d = d + (.0042 if jogger else .002) * w * np.sin(88 * y + 30 * x + 4 * np.sin(22 * z))
        if jogger: d = smin(d, cap(q, (e[0], .125, e[2]), (e[0], .088, e[2]), .043, .041), .006)
        else: d = smax(d, .055 - y, .004) - .0035 * np.exp(-((x - a[0] - .01) / .006)**2) * (z > 0) * (y < .8)
        return d
    F = Field((-.24, .04, -.17), (.24, 1.0, .17), .005, f); m.add("pants", mat, F, LEGS, 46000, lambda v: np.tile(A(*c.get("pants", c["cloth"])), (len(v), 1)), .03); return F
def shoes(m, c, B, kind):
    for s, n in ((1, "L"), (-1, "R")):
        o = A(*bone(B, "foot" + n)[2]); o[1] = 0; T = lambda p: rot((p[0] - o[0], p[1], p[2] - o[2]), (0, 0, 0), "y", s * 9); lo, hi = o + A(-.09, -.01, -.11), o + A(.1, .16, .23); tile = lambda col: (lambda v: np.tile(A(*col), (len(v), 1)))
        if kind == "sneaker":
            up = lambda p: smin(smin(ell(T(p), (0, .045, .1), (.049, .042, .088)), ell(T(p), (0, .055, -.005), (.043, .05, .06)), .03), cap(T(p), (0, .06, -.008), (0, .1, -.014), .042, .043), .025)
            F = Field(lo, hi, .0034, lambda p: smax(smax(up(p), .02 - p[1], .004), -cap(T(p), (0, .1, -.012), (0, .17, -.018), .036), .006)); m.add("shoe" + n, "leather", F, ["foot" + n], 12000, tile((.9, .88, .84)))
            def sole(p): q = T(p); k = np.minimum(1, 1 - .0 * q[2]); d2 = smin(np.sqrt((q[0] / .053)**2 + ((q[2] - .09) / .1)**2) - 1, np.sqrt((q[0] / .046)**2 + ((q[2] + .012) / .062)**2) - 1, .5) * .05; return smax(d2, np.abs(p[1] - .014) - .013, .008)
            G = Field(lo, hi, .0034, sole); m.add("sole" + n, "rubber", G, ["foot" + n], 5000, tile((.93, .91, .87)))
            L = Field(lo, hi, .0026)
            for i in range(5):
                zz = .04 + i * .019; yy = .101 - i * .0105
                for e in (1, -1): a, b = A(-.024 * e, yy - .006, zz), A(.024 * e, yy - .006 - .002, zz + .012); R = lambda a: A(a[0] * np.cos(np.deg2rad(s * 9)) + a[2] * np.sin(np.deg2rad(s * 9)), a[1], a[2] * np.cos(np.deg2rad(s * 9)) - a[0] * np.sin(np.deg2rad(s * 9))) + o; mid = (a + b) / 2 + A(0, .007, 0); L.strand([R(a), R(mid), R(b)], .0036, .0036, .001)
            m.add("lace" + n, "fabric", L, ["foot" + n], 5000, tile((.95, .93, .9)), occ=False)
        elif kind == "loafer":
            F = Field(lo, hi, .0034, lambda p: smax(smax(smin(ell(T(p), (0, .036, .105), (.044, .036, .1)), ell(T(p), (0, .045, -.01), (.039, .045, .058)), .03), .012 - p[1], .004), -ell(T(p), (0, .1, -.0), (.033, .045, .062)), .006) - .002 * (np.abs(T(p)[2] - .085) < .012)); m.add("shoe" + n, "leather", F, ["foot" + n], 12000, tile((.36, .15, .07)))
            G = Field(lo, hi, .0034, lambda p: smax(smin(np.sqrt((T(p)[0] / .047)**2 + ((T(p)[2] - .1) / .108)**2) - 1, np.sqrt((T(p)[0] / .041)**2 + ((T(p)[2] + .012) / .06)**2) - 1, .5) * .045, np.abs(p[1] - .007) - .0075, .004)); m.add("sole" + n, "leather", G, ["foot" + n], 4000, tile((.1, .05, .03)))
        else:  # pointed heel
            hl = lambda p: smin(smax(smin(cap(T(p), (0, .022, .15), (0, .03, .07), .012, .032), cap(T(p), (0, .035, .06), (0, .078, -.03), .032, .03), .03), -cap(T(p), (0, .07, .075), (0, .135, -.03), .027, .03), .006), cap(T(p), (0, .065, -.045), (0, .006, -.04), .016, .0065), .012)
            F = Field(lo, hi, .0032, hl); m.add("shoe" + n, "leather", F, ["foot" + n], 12000, tile((.66, .5, .36)))
            G = Field(lo, hi, .0034, lambda p: smin(cap(T(p), (0, .03, .12), (0, .062, .01), .014, .026), cap(T(p), (0, .062, .0), (0, .18, -.006), .028, .034), .02)); m.add("foot" + n, "skin", G, ["foot" + n, "shin" + n], 6000, lambda v: np.tile(A(*c["skin"]), (len(v), 1)))

def suit(m, c, B, lady=False):
    """shirt, belt, and a blazer with lapels, open in a V down to one button"""
    W = (.15, .112, .152) if lady else (.19, .165, .168); by = 1.13 if lady else 1.1; tile = lambda col: (lambda v: np.tile(A(*col), (len(v), 1)))
    def torso(p):
        d = smin(ell(p, (0, 1.285, 0), (W[0], .17, .108 if lady else .122)), ell(p, (0, 1.08, 0), (W[1], .15, .092 if lady else .116)), .09)
        if lady: d = smin(d, sph((np.abs(p[0]), p[1], p[2]), (.062, 1.28, .058), .062), .05)
        d = smin(d, ell(p, (0, .93, -.008), (W[2], .1, .112 if lady else .116)), .07)
        return smin(d, cap((np.abs(p[0]), p[1], p[2]), (.05, 1.425, -.015), (bone(B, "armL")[2][0] - .03, 1.395, -.012), .046 if lady else .056), .05)
    sh = (.95, .95, .94)
    def shirt(p):
        d = smax(torso(p) + .002, p[1] - 1.5, .01); d = smax(d, .955 - p[1], .01)
        col = ring(rot(p, (0, 1.465, -.015), "x", 14), (0, 1.47, -.018), .067 if not lady else .06, .069 if not lady else .062, .026, .006, .005); op = .9 * (p[1] - (1.30 if lady else 1.36))
        V = np.maximum(np.abs(p[0]) - np.maximum(op, 0) * (.55 if lady else .42), -p[2] + .02)
        return smax(smin(d, col, .006), -V, .004)
    F = Field((-.24, .93, -.17), (.24, 1.52, .18), .0044, shirt); m.add("shirt", "shirt", F, ["chest", "spine", "hips", "neck"], 30000, tile(sh), .03)
    # bare chest in the open collar
    Fc = Field((-.1, 1.24, -.1), (.1, 1.5, .16), .0045, lambda p: smax(torso(p) + .008, -p[2] - .03, .01)); m.add("neckline", "skin", Fc, ["chest"], 6000, tile(c["skin"]), occ=False)
    hem = .80 if not lady else .83
    def blazer(p):
        x, y, z = np.abs(p[0]), p[1], p[2]; t = torso(p); flare = .016 * sst(1.02, .84, y)
        d = smax(t - .013 - flare, y - 1.475, .012); d = smax(d, hem - y + .25 * np.maximum(.06 - x, 0) * (z > 0), .006)
        d = smin(d, arms(p, B, (.066, .052, .046) if not lady else (.053, .043, .037)), .035) + folds(p, .0028, B)
        v = np.where(y > by, (y - by) * (.27 if not lady else .24) + .0 , (by - y) * .22)            # half width of the front opening
        lap = (z > 0) * sst(0, .004, x - v) * sst(0, .004, v + np.clip((y - by) * .32, 0, .058) * np.where(y > 1.36, .72, 1) - x) * (y > by + .015) * sst(1.475, 1.45, y)
        d = d - .0075 * lap
        pk = (z > 0) * (np.abs(y - .985) < .016) * (np.abs(x - .115 * (.9 if lady else 1)) < .048); d = d - .005 * pk
        if not lady: d = d - .003 * ((z > 0) * (np.abs(y - 1.305) < .006) * (np.abs(p[0] - .105) < .04))
        op = np.maximum(x - v, .0 - z); d = smax(d, -op * 1.0, .003)
        d = smax(d, -(cap(p, (0, 1.40, -.0), (0, 1.56, -.01), .064, .085)), .006)
        col = ring(rot(p, (0, 1.455, -.02), "x", 20), (0, 1.462, -.03), .078 if not lady else .07, .076 if not lady else .068, .022, .007, .006); return smin(d, smax(col, z - .012 - .6 * (1.5 - y) * 0, .01), .008)
    F2 = Field((-.48, .77, -.2), (.48, 1.53, .2), .0045, blazer); m.add("blazer", "suit", F2, ARMS, 80000, tile(c["cloth"]), .03)
    def onsurf(FF, x, y, dz=.0): z = np.linspace(0, .2, 240); d = FF.at(np.stack([np.full(240, x), np.full(240, y), z], 1).astype(np.float32)); k = np.flatnonzero(d < 0); return A(x, y, (z[k[-1]] if len(k) else .1) + dz)
    b = Field((-.13, .9, .02), (.13, 1.45, .2), .0026); pts = [(.012, by - .008)]; 
    for x, y in pts: q = onsurf(F2, x, y); b.stamp(lambda p: ell(p, q, (.0125, .0125, .005)), q - .015, q + .015, 0)
    m.add("button", "leather", b, ["chest", "spine"], 1500, tile((.35, .22, .13)), occ=False)
    if not lady:
        b = Field((-.03, .95, .05), (.03, 1.4, .18), .0026)
        for y in np.arange(1.0, 1.35, .06): q = onsurf(F, 0, y); b.stamp(lambda p: ell(p, q, (.0065, .0065, .003)), q - .01, q + .01, 0)
        m.add("sbuttons", "shirt", b, ["chest", "spine"], 1500, tile((.8, .8, .78)), occ=False)
        q = onsurf(F2, .105, 1.312); s = Field(q - .05, q + .05, .0024)
        for dx, h in ((-.02, .024), (.0, .032), (.02, .02)): s.strand([q + A(dx * 1.2, -.006, -.003), q + A(dx * .7, h, .003)], .0125, .0025, .002)
        m.add("square", "shirt", s, ["chest"], 2500, tile((.97, .97, .96)), occ=False)
    be = Field((-.2, .91, -.15), (.2, .99, .15), .0036, lambda p: ring(p, (0, .952, -.006), W[2] + .004, .121 if not lady else .114, .018, .005, .003)); m.add("belt", "leather", be, ["hips"], 6000, tile((.27, .12, .06)), occ=False)
    bu = Field((-.04, .92, .08), (.04, .985, .15), .0024, lambda p: smax(box(p, (0, .952, .121), (.024, .021, .006), .004), -box(p, (0, .952, .121), (.016, .013, .02), .002), .002)); m.add("buckle", "gold", bu, ["hips"], 2500, tile((1, .72, .3)), occ=False)
    for n, s in (("L", 1), ("R", -1)):  # shirt cuffs, watch or bracelet
        e = bone(B, "fore" + n); w, a = A(*e[3]), A(*e[2]); u = (w - a) / np.linalg.norm(w - a); r = .037 if not lady else .031
        if not lady:
            g = Field(w - .07, w + .07, .0036, lambda p: cap(p, w - u * .012, w + u * .006, r + .002)); m.add("cuff" + n, "shirt", g, ["fore" + n, "hand" + n], 3000, tile(sh), .01, occ=False)
        if s > 0:
            g = Field(w - .07, w + .07, .0024, lambda p: smin(torus(p, w + u * .024, u, .029 if not lady else .024, .0062), ell(p, w + u * .024 + A(.03 if not lady else .024, .0, .008), (.009, .017, .017)), .003)); m.add("watch", "gold", g, ["hand" + n], 5000, tile((1, .74, .32)), occ=False)

def shades(m, c, up=False, cat=False):
    """sunglasses; up = pushed into the hair"""
    hw = .131 if not cat else .122
    def lens(x, y, g):  # 2D distance of one lens: a rounded box, for the cat eye with the outer corner pulled up
        x = np.abs(x); u = np.clip((x - .05) / .042, -1, 1.3); y = y - (.016 * np.maximum(u, 0)**1.6 if cat else -.0 * u); hh = .024 + .003 * u - (.004 if cat else 0); r = .015 if not cat else .016
        a, b = np.abs(x - .05) - .042 + r, np.abs(y + .002) - hh + r; return np.sqrt(np.maximum(a, 0)**2 + np.maximum(b, 0)**2) + np.minimum(np.maximum(a, b), 0) - r - g
    c0 = (0, HB + .02, .1)
    def tr(p):
        if up: p = rot((p[0], p[1] - .112, p[2] + .018), c0, "x", -30)
        return np.abs(p[0]), p[1] - HB - .022, p[2] - (.158 - 2.6 * p[0]**2)
    def fr(p):
        x, y, z = tr(p); L = lens(x, y, .007); d = smax(smax(L, -lens(x, y, -.0015), .002), np.abs(z) - .0045, .003); d = smin(d, smax(np.maximum(np.abs(x) - .014, np.abs(y - .007) - .004), np.abs(z) - .004, .002), .004)
        if up: p = rot((p[0], p[1] - .112, p[2] + .018), c0, "x", -30)
        return np.minimum(d, cap((np.abs(p[0]), p[1], p[2]), (.098, HB + .033, .134), (hw, HB + .028, -.02), .0045))
    F = Field((-.16, HB - .06, -.07), (.16, HB + .22, .22), .0025, fr); m.add("frame", "gloss", F, ["head"], 16000, lambda v: np.full((len(v), 3), .012), occ=False)
    G = Field((-.16, HB - .06, .0), (.16, HB + .22, .22), .0027, lambda p: smax(lens(*tr(p)[:2], .0005), np.abs(tr(p)[2]) - .0025, .001)); m.add("lens", "gloss", G, ["head"], 7000, lambda v: np.full((len(v), 3), .02), occ=False)

DARK = (.018, .012, .010)
def fade():
    B = skeleton(); m = Model("fade", B); c = dict(skin=(.60, .30, .165), hair=DARK, fade=(.06, .035, .026), cloth=(.022, .017, .015), nose=1.06, neck=1.05)
    Fh = head(m, c); Fb = beard(m, c, Fh); brows(m, c, .0095, .009); hair_quiff(m, c); hoodie(m, c, B); pants(m, c, B); shoes(m, c, B, "sneaker"); hands(m, c, B); facemap(m, [Fh, Fb]); return m
def curly():
    B = skeleton(); m = Model("curly", B); c = dict(skin=(.56, .275, .15), hair=DARK, fade=(.06, .035, .026), cloth=(.022, .017, .015), nose=1.1, neck=1.0, w=.97, jaw=.95, jy=-.005)
    Fh = head(m, c); Fb = beard(m, c, Fh); brows(m, c, .0095, .01); hair_curls(m, c); hoodie(m, c, B); pants(m, c, B); shoes(m, c, B, "sneaker"); hands(m, c, B); facemap(m, [Fh, Fb]); return m
def rich():
    B = skeleton(sh=.195); m = Model("rich", B); q = [((.036, -.03, .125), (.05, -.072, .102), .0042), ((.03, .098, .117), (.0, .1, .125), .003), ((.028, .113, .111), (.0, .115, .118), .0028)]
    c = dict(skin=(.66, .36, .215), hair=(.25, .235, .215), cloth=(.50, .365, .235), nose=1.12, w=.95, jaw=.93, jy=-.012, lines=q, neck=.98)
    Fh = head(m, c); c2 = dict(c, hair=(.09, .065, .05)); brows(m, c2, .0078, .007); hair_slick(m, c); shades(m, c, up=True); suit(m, c, B); pants(m, dict(c, pants=(.5, .365, .235)), B, (.094, .074, .066), False, "suit"); shoes(m, c, B, "loafer"); hands(m, c, B); facemap(m, [Fh]); return m
def lady():
    B = skeleton(sh=.155, hip=.08); m = Model("lady", B); c = dict(skin=(.72, .41, .27), blush=(.85, .33, .25), hair=(.62, .36, .12), cloth=(.53, .385, .25), nose=.72, w=.90, jaw=.80, jy=.006, neck=.8)
    Fh = head(m, c); brows(m, dict(c, hair=(.25, .13, .06)), .0052, .016); hair_long(m, c); shades(m, c, cat=True); suit(m, c, B, True); pants(m, dict(c, pants=(.53, .385, .25)), B, (.09, .062, .042), False, "suit", .92); shoes(m, c, B, "heel"); hands(m, c, B, .84)
    G = Field((-.16, HB - .12, -.06), (.16, HB + .0, .07), .0024, lambda p: torus((np.abs(p[0]), p[1], p[2]), (.123, HB - .068, .004), (.25, 0, 1), .029, .0036)); m.add("hoops", "gold", G, ["head"], 5000, lambda v: np.tile(A(1, .74, .32), (len(v), 1)), occ=False)
    facemap(m, [Fh]); return m
if __name__ == "__main__":
    for n in sys.argv[2:] or ["fade", "curly", "rich", "lady"]: globals()[n]().save(sys.argv[1])
