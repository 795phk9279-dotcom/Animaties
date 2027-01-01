# Two cars for the brothers clip: a white open sports car and an old silver hatchback. Nose = +z, metres, y = 0 road.
import sys, numpy as np
from sdf import *
from scipy.ndimage import gaussian_filter
def P(*a): a = np.array(a, float); o = np.argsort(a[:, 0]); return a[o, 0], a[o, 1]
def ln(pts, z): return np.interp(z, *P(*pts)).astype(np.float32)
def smooth(pts, z, k=.05): return (ln(pts, z - 2 * k) + 2 * ln(pts, z - k) + 3 * ln(pts, z) + 2 * ln(pts, z + k) + ln(pts, z + 2 * k)) / 9
def poly(a, b, pts, r=.0):  # signed distance to a polygon in the (a, b) plane, corners rounded by r
    d = None; inside = None
    for i in range(len(pts)):
        (x0, y0), (x1, y1) = pts[i], pts[(i + 1) % len(pts)]; ex, ey = x1 - x0, y1 - y0; wx, wy = a - x0, b - y0; t = np.clip((wx * ex + wy * ey) / (ex * ex + ey * ey), 0, 1); q = (wx - t * ex)**2 + (wy - t * ey)**2; d = q if d is None else np.minimum(d, q)
        c = ((b >= y0) != (b >= y1)) & ((ex * (b - y0) - ey * (a - x0) < 0) != (ey < 0)) if ey else np.zeros(np.broadcast(a, b).shape, bool); inside = c if inside is None else inside ^ c
    return np.where(inside, -1, 1) * np.sqrt(d) - r
def redist(F):  # turn the sketchy field into a real distance near the surface
    g = np.gradient(F.d, F.res); n = np.sqrt(g[0]**2 + g[1]**2 + g[2]**2); F.d = gaussian_filter(np.clip(F.d / np.clip(n, .35, 3), -.1, .1), 1.1); return F
t_ = lambda *c: (lambda v: np.tile(A(*c), (len(v), 1)))

def car(name, c):
    m = Model(name, [("body", None, (0, 0, 0), (0, .1, 0))]); W, L0, L1 = c["W"], c["back"], c["front"]; lo, hi = (-W - .1, .08, L0 - .08), (W + .1, c["H"] + .08, L1 + .08); R = .0125
    def low(p):  # lower body
        x, y, z = np.abs(p[0]), p[1], p[2]; w = smooth(c["plan"], z) + c.get("hips", lambda z: 0)(z) * np.exp(-((y - .62) / .22)**2); w = w - .22 * np.maximum(.34 - y, 0) - c.get("tuck", .28) * np.maximum(y - .66, 0)**1.25 * 1.0
        d = smax(y - smooth(c["top"], z, .035) + c.get("crown", .05) * (x / W)**2, x - w, c.get("rk", .09)); d = smax(d, smooth(c["under"], z) - y, .03)
        d = smax(d, np.abs(z - (L0 + L1) / 2) - (L1 - L0) / 2 + .55 * (x / W)**4 * c.get("round", .3) + .10 * ((y - .5) / .4)**2, .07)
        for b in c.get("bumps", []): d = smin(d, ell((x, y, z), b[0], b[1]), b[2])
        for zz in c["wz"]: d = smax(d, -np.maximum(np.sqrt((y - c["wr"])**2 + (z - zz)**2) - c["wr"] * 1.13, W - .30 - x), .012)
        for k in c.get("cuts", []): d = smax(d, -k((x, y, z)), .02)
        return d
    def cab(p, low=True):  # greenhouse, leaning inwards
        x, y, z = np.abs(p[0]), p[1], p[2]; d = smax(y - smooth(c["roof"], z, .04) + .05 * (x / W)**2, x - (c["cw"] - .30 * np.maximum(y - .9, 0) - .05 * ((z + .5) / 1.3)**2), .07); return smax(d, .84 - y, .01) if low else d
    B = Field(lo, hi, R)
    if c["open"]:
        d = low(B.p); tub = smax(box(B.p, (0, .95, c["tub"][0]), (c["tub"][2], .55, c["tub"][1]), .12), .30 - B.p[1], .03); B.d = smax(d, -tub, .02).astype(np.float32)
    else:
        d = smin(low(B.p), cab(B.p), .025); x, y, z = np.abs(B.p[0]), B.p[1], B.p[2]
        room = smax(smax(cab(B.p, False) + .045, -y + .32, .03), np.maximum(z - .92 + .0 * y, c["roomback"] - z), .05); room = np.maximum(room, x - c["cw"] + .07); d = smax(d, -room, .012)
        for q in c["side"]: d = smax(d, -np.maximum(poly(z, y, q, .025), .4 - x), .006)
        d = smax(d, -np.maximum(poly(x, y, c["ws"], .03), .1 - z), .006); d = smax(d, -np.maximum(poly(x, y, c["rw"], .03), z + 1.1), .006); B.d = np.broadcast_to(d, B.d.shape).astype(np.float32)
    redist(B); m.add("body", "paint", B, ["body"], 150000, t_(*c["color"]))
    O = Field(lo, hi, R, lambda p: np.broadcast_to(low(p) if c["open"] else smin(low(p), cab(p), .025), B.d.shape)); redist(O)  # closed outer skin, for the patches
    def patch(nm, mat, col, f, out=.006, thick=.014, tris=9000, occ=False):
        G = Field(lo, hi, R); G.d = smax(smax(O.d - out, -(O.d + .03), .002), np.broadcast_to(f(tuple([np.abs(B.p[0]), B.p[1], B.p[2]])), B.d.shape), .004).astype(np.float32); m.add(nm, mat, G, ["body"], tris * 2, t_(*col), occ=occ); q = m.parts[-1]; n = O.grad(q["v"], .03); k = (n * q["n"]).sum(1) > .2; q["n"][k] = n[k]
    for q in c["patches"]: patch(*q)
    for nm, mat, col, box_, f, res in c["solids"]: m.add(nm, mat, Field(box_[0], box_[1], res, f), ["body"], 16000, t_(*col), occ=nm in ("seats",))
    # one wheel, axle along x, outside = +x, centred on the origin
    r, n = c["wr"], c["spokes"]; tw = c["tw"]
    def tyre(p): q = np.sqrt(p[1]**2 + p[2]**2); return smax(smax(np.abs(p[0]) - tw, np.abs(q - r * .84) - r * .16, .03), -(np.abs(np.abs(p[0]) - tw * .35) - .006 + 40 * np.maximum(r * .985 - q, 0)), .002)
    def rim(p):
        q = np.sqrt(p[1]**2 + p[2]**2); d = smax(np.abs(p[0]) - tw * .92, np.abs(q - r * .69) - .011, .008); a = np.arctan2(p[2], p[1]); s = 2 * np.pi / n; a = (a + s / 2) % s - s / 2; u, v = q * np.cos(a), q * np.sin(a)
        if c["open"]: v = np.abs(np.abs(v) - .012 - .05 * np.clip(u / r - .25, 0, 1))
        sp = smax(np.sqrt((np.maximum(np.abs(u - r * .36) - r * .33, 0))**2 + v**2) - (.009 if c["open"] else .030 + .03 * (u / r)), np.abs(p[0] - tw * .62 + .07 * (q / r - .3)**2) - .014, .008); d = smin(d, sp, .012); return smin(d, smax(q - r * .15, np.abs(p[0] - tw * .6) - .02, .01), .015)
    b = ((-tw - .02, -r - .02, -r - .02), (tw + .02, r + .02, r + .02)); m.add("tyre", "rubber", Field(*b, .0075, tyre), ["body"], 14000, t_(.018, .018, .02), occ=False); m.add("rim", "rim", Field(*b, .0065, rim), ["body"], 26000, t_(*c["rimc"]), occ=False)
    m.add("disc", "metal", Field(*b, .009, lambda p: smax(np.sqrt(p[1]**2 + p[2]**2) - r * .6, np.abs(p[0]) - .012, .004)), ["body"], 1500, t_(.25, .25, .26), occ=False)
    if c["open"]: m.add("caliper", "gloss", Field(*b, .008, lambda p: smax(smax(np.abs(np.sqrt(p[1]**2 + p[2]**2) - r * .48) - r * .12, np.abs(p[0]) - .045, .01), np.abs(p[1]) - .09 + 10 * np.maximum(-p[2], 0), .01)), ["body"], 1500, t_(.9, .5, .01), occ=False)
    m.extra = dict(wz=c["wz"], wr=r, wx=c["wx"]); m.save(sys.argv[1])

def seats(rows, hoops=False):
    def f(p):
        d = None
        for xs, z, w in rows:
            for x in xs:
                q = (p[0] - x, p[1], p[2] - z); s = smin(box(q, (0, .40, .0), (w, .09, .25), .07), box(rot(q, (0, .42, -.22), "x", -14), (0, .72, -.24), (w, .32, .065), .06), .04)
                s = smin(s, box(rot(q, (0, .42, -.22), "x", -14), (0, 1.12, -.235), (.13, .085, .05), .045), .015); d = s if d is None else np.minimum(d, s)
        return d
    return f
def wheelring(x, y, z): return lambda p: smin(torus(p, (x, y, z), (0, .42, -1), .17, .016), smax(np.minimum(cap(p, (x - .17, y, z), (x + .17, y, z), .014), cap(p, (x, y, z), (x, y - .05, z + .2), .03)), -1, .0), .01)
def mirror(x, y, z, h=.06): return lambda p: smin(ell((np.abs(p[0]), p[1], p[2]), (x, y, z), (.095, h, .06)), cap((np.abs(p[0]), p[1], p[2]), (x - .18, y - .05, z + .02), (x - .05, y - .02, z), .02), .02)

def sport():
    top = [(-2.3, .80), (-2.24, .985), (-2.0, .985), (-1.35, .985), (-.85, .96), (-.2, .90), (.55, .90), (.95, .895), (1.5, .83), (1.95, .71), (2.15, .58), (2.3, .42)]; W = .97
    front = lambda p: p[2] > 1.7
    car("sport", dict(W=W, back=-2.25, front=2.25, H=1.35, open=True, color=(.86, .86, .85), top=top, rk=.16, round=.55, crown=.07,
        plan=[(-2.3, .86), (-1.9, .93), (-1.3, .965), (-.7, .90), (.2, .885), (.8, .92), (1.35, .955), (1.8, .90), (2.25, .74)], hips=lambda z: .035 * np.exp(-((z + 1.35) / .45)**2) + .025 * np.exp(-((z - 1.38) / .4)**2),
        under=[(-2.3, .42), (-1.9, .24), (-1.0, .17), (1.5, .16), (2.0, .17), (2.3, .24)], bumps=[((.76, .70, 1.38), (.15, .20, .55), .12), ((.80, .76, -1.35), (.14, .22, .6), .14)], tub=(-.22, .66, .73),
        cuts=[lambda p: box(p, (.99, .60, .78), (.075, .085, .16), .04)], wz=[1.38, -1.35], wr=.355, tw=.135, wx=.79, spokes=10, rimc=(.045, .045, .05),
        patches=[("grille", "trim", (.012, .012, .013), lambda p: np.maximum(poly(p[0], p[1], [(-.1, .24), (.52, .24), (.44, .47), (.3, .53), (-.1, .54)], .01), 1.6 - p[2]), .003, .02),
                 ("splitter", "trim", (.015, .015, .017), lambda p: np.maximum(p[1] - .215, .0 - p[2] - 3), .006, .012, 14000),
                 ("heads", "lamp", (.9, .92, .95), lambda p: np.maximum(poly(p[2], p[1], [(2.2, .56), (1.72, .735), (1.62, .70), (2.06, .55)], .012), .42 - p[0]), .006, .01),
                 ("tail", "tail", (.55, .012, .01), lambda p: np.maximum(np.abs(p[1] - .875 - .05 * (p[0] / .9)**2) - .014, p[2] + 1.95), .006, .01),
                 ("tailtrim", "trim", (.012, .012, .013), lambda p: np.maximum(np.abs(p[1] - .87 - .05 * (p[0] / .9)**2) - .042, p[2] + 1.9), .003, .01),
                 ("diffuser", "trim", (.015, .015, .017), lambda p: np.maximum(poly(p[0], p[1], [(-.1, .1), (.86, .1), (.80, .42), (.55, .47), (.45, .50), (-.1, .50)], .01), p[2] + 1.9), .004, .02)],
        solids=[("seats", "leather", (.05, .05, .055), ((-.75, .25, -.95), (.75, 1.2, .3)), seats([((-.37, .37), -.2, .24)]), .014),
                ("hoops", "gloss", (.015, .015, .017), ((-.65, .85, -1.0), (.65, 1.3, -.6)), lambda p: smax(torus((np.abs(p[0]), (p[1] - 1.02) * .9, p[2]), (.37, 0, -.80), (0, .2, 1), .15, .03), .88 - p[1], .01), .01),
                ("dash", "leather", (.03, .03, .033), ((-.85, .6, .1), (.85, 1.0, .9)), lambda p: smax(ell(p, (0, .74, .62), (.84, .19, .32)), -(p[1] - .6), .02), .014),
                ("steer", "gloss", (.015, .015, .017), ((.1, .5, .1), (.65, 1.05, .6)), wheelring(.37, .80, .26), .008),
                ("wsframe", "gloss", (.015, .015, .017), ((-.9, .8, .1), (.9, 1.32, 1.0)), lambda p: np.minimum(cap((np.abs(p[0]), p[1], p[2]), (.76, .88, .78), (.62, 1.235, .20), .026, .022), cap((np.abs(p[0]), p[1], p[2] + .09 * (p[0] / .6)**2), (0, 1.25, .27), (.62, 1.235, .28), .024)), .009),
                ("glass", "glass", (.7, .8, .85), ((-.85, .8, .1), (.85, 1.3, 1.0)), lambda p: smax(np.abs((p[2] - .84 + .12 * (p[0] / .7)**2) * .53 + (p[1] - .88) * .85 * 1.02) - .006, np.maximum(np.maximum(np.abs(p[0]) - .76 + .38 * (p[1] - .88), p[1] - 1.24), .86 - p[1]), .003), .009),
                ("mirrors", "paintw", (.86, .86, .85), ((-1.15, .8, .4), (1.15, 1.1, .75)), mirror(.99, .965, .56), .01),
                ("plateR", "plate", (.95, .95, .95), ((-.3, .5, -2.33), (.3, .7, -2.2)), lambda p: box(p, (0, .60, -2.262), (.255, .058, .008), .004), .006),
                ("pipes", "metal", (.5, .5, .5), ((-.5, .2, -2.4), (.5, .45, -2.0)), lambda p: smax(cap((np.abs(p[0]), p[1], p[2]), (.27, .30, -2.05), (.27, .30, -2.25), .055), -cap((np.abs(p[0]), p[1], p[2]), (.27, .30, -2.15), (.27, .30, -2.5), .044), .003), .007)]))
def hatch():
    silver = (.42, .45, .48); blk = (.022, .022, .024)
    ws = [(-.1, .985), (.60, .965), (.515, 1.36), (-.1, 1.385)]; rw = [(-.1, 1.0), (.55, .99), (.48, 1.33), (-.1, 1.345)]
    car("hatch", dict(W=.85, back=-1.92, front=1.92, H=1.50, open=False, color=silver, rk=.10, round=.5, crown=.05, tuck=.2,
        top=[(-1.95, .93), (-1.6, .95), (1.0, .955), (1.1, .945), (1.62, .80), (1.80, .70), (1.95, .55)], roof=[(-1.98, .5), (-1.86, .98), (-1.60, 1.38), (-1.3, 1.455), (-.5, 1.495), (.1, 1.465), (.38, 1.39), (1.12, .93), (1.4, .7), (2, .3)], cw=.775,
        plan=[(-1.95, .72), (-1.6, .80), (-1.2, .835), (.9, .835), (1.4, .81), (1.75, .74), (1.95, .62)], under=[(-1.95, .30), (-1.5, .22), (1.5, .2), (1.95, .24)], bumps=[((.72, .58, 1.2), (.11, .16, .45), .07), ((.72, .60, -1.24), (.11, .18, .45), .07)],
        wz=[1.2, -1.24], wr=.295, tw=.10, wx=.735, spokes=8, rimc=(.62, .63, .65), roomback=-1.62, ws=ws, rw=rw,
        side=[[(.80, .985), (.34, 1.32), (.02, 1.365), (-.10, 1.37), (-.10, .985)], [(-.20, .985), (-.20, 1.37), (-.72, 1.365), (-.98, 1.33), (-1.02, .99)], [(-1.13, 1.0), (-1.10, 1.32), (-1.33, 1.27), (-1.50, 1.02)]],
        patches=[("glass", "glass", (.55, .68, .72), lambda p: np.minimum(np.minimum(np.maximum(np.minimum(np.minimum(poly(p[2], p[1], [(.82, .98), (.34, 1.33), (-.10, 1.38), (-.10, .98)], .03), poly(p[2], p[1], [(-.20, .98), (-.20, 1.38), (-.72, 1.375), (-1.0, 1.34), (-1.04, .98)], .03)), poly(p[2], p[1], [(-1.13, 1.0), (-1.10, 1.32), (-1.33, 1.27), (-1.50, 1.02)], .03)), .5 - p[0]), np.maximum(poly(p[0], p[1], ws, .03), .1 - p[2])), np.maximum(poly(p[0], p[1], rw, .03), p[2] + 1.1)), -.018, .012, 9000),
                 ("heads", "lamp", (.9, .92, .95), lambda p: np.maximum(poly(p[2], p[1], [(1.90, .58), (1.86, .74), (1.42, .86), (1.50, .70), (1.78, .58)], .012), .36 - p[0] + 0 * p[2]), .006, .01),
                 ("grille", "trim", blk, lambda p: np.maximum(poly(p[0], p[1], [(-.1, .655), (.40, .655), (.40, .735), (-.1, .745)], .008), 1.5 - p[2]), .004, .01),
                 ("intake", "trim", blk, lambda p: np.maximum(poly(p[0], p[1], [(-.1, .27), (.62, .29), (.58, .385), (-.1, .385)], .012), 1.5 - p[2]), .004, .01),
                 ("strip", "trim", (.035, .035, .038), lambda p: np.minimum(np.maximum(np.abs(p[1] - .525 + 0 * p[0]) - .05, 1.52 - p[2]), np.maximum(np.maximum(np.abs(p[1] - .60) - .026, np.abs(p[2] + .05) - .78), .6 - p[0])), .010, .01, 9000),
                 ("arch", "trim", (.04, .04, .043), lambda p: np.minimum(*[np.abs(np.sqrt((p[1] - .295)**2 + (p[2] - z)**2) - .365) - .03 for z in (1.2, -1.24)]) + 9 * np.maximum(.6 - p[0], 0), .009, .012, 12000),
                 ("tail", "tail", (.5, .012, .01), lambda p: np.maximum(np.maximum(poly(p[2], p[1], [(-2, .74), (-2, 1.16), (-1.72, 1.20), (-1.66, .78)], .012), .50 - p[0]), p[2] + 1.55), .007, .01),
                 ("bumperR", "trim", (.035, .035, .038), lambda p: np.maximum(np.abs(p[1] - .53) - .05, p[2] + 1.60), .010, .01)],
        solids=[("seats", "fabric", (.10, .105, .12), ((-.72, .25, -1.35), (.72, 1.3, .55)), seats([((-.34, .34), .12, .22), ((-.36, 0, .36), -.78, .20)]), .014),
                ("dash", "trim", (.03, .03, .033), ((-.75, .6, .5), (.75, 1.05, 1.1)), lambda p: ell(p, (0, .80, .86), (.72, .17, .25)), .014),
                ("steer", "gloss", (.02, .02, .022), ((.1, .5, .3), (.65, 1.1, .8)), wheelring(.34, .87, .50), .008),
                ("mirrors", "paintw", silver, ((-1.0, .88, .5), (1.0, 1.16, .9)), mirror(.895, 1.02, .70, .065), .01),
                ("antenna", "trim", blk, ((-.05, 1.4, -.1), (.05, 1.95, .35)), lambda p: cap(p, (0, 1.46, .15), (0, 1.90, -.05), .006, .004), .005),
                ("plateF", "plate", (.95, .95, .95), ((-.3, .4, 1.85), (.3, .6, 2.02)), lambda p: box(p, (0, .50, 1.935), (.26, .056, .008), .004), .006),
                ("plateR", "plate", (.95, .95, .95), ((-.3, .5, -2.02), (.3, .85, -1.85)), lambda p: box(p, (0, .70, -1.925), (.26, .056, .01), .004), .006)]))
if __name__ == "__main__": [globals()[n]() for n in sys.argv[2:] or ["sport", "hatch"]]
