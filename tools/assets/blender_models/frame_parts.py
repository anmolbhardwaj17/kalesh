# Shared parts of the frame landmark models (P2-558; game/world/landmarks/frame_marks.gd): wall faces with real arch
# recesses, prisms on a plan ring, lathes about any axis point, small chhatris. Each face is wound so its normal
# points the way the caller says (the frame marks draw one sided). Blender space: +Z up, +X east, +Y north.
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common  # noqa: E402


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _dot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def poly(b, pts, col, normal, smooth=False):
    """One flat face, wound so its normal points along `normal`."""
    if len(pts) < 3:
        return
    n = _cross(_sub(pts[1], pts[0]), _sub(pts[2], pts[0]))
    if abs(_dot(n, n)) < 1e-12 and len(pts) > 3:
        n = _cross(_sub(pts[2], pts[0]), _sub(pts[3], pts[0]))
    if _dot(n, normal) < 0:
        pts = list(reversed(pts))
    b.add(list(pts), [tuple(range(len(pts)))], "stone", col, smooth)


def ccw(pts):
    a = sum(pts[i][0] * pts[(i + 1) % len(pts)][1] - pts[(i + 1) % len(pts)][0] * pts[i][1] for i in range(len(pts)))
    return list(pts) if a > 0 else list(reversed(pts))


def prism(b, ring, z0, z1, wall, top=None, bottom=False):
    """Walls on a plan ring [(x, y)] from z0 to z1, the top cap (a fan from the middle: the ring must be star shaped
    round its mean) in `top` when given."""
    r = ccw(ring)
    n = len(r)
    for i in range(n):
        p, q = r[i], r[(i + 1) % n]
        out = (q[1] - p[1], -(q[0] - p[0]), 0.0)
        poly(b, [(p[0], p[1], z0), (q[0], q[1], z0), (q[0], q[1], z1), (p[0], p[1], z1)], wall, out)
    if top is not None:
        cx = sum(p[0] for p in r) / n
        cy = sum(p[1] for p in r) / n
        for i in range(n):
            p, q = r[i], r[(i + 1) % n]
            poly(b, [(cx, cy, z1), (p[0], p[1], z1), (q[0], q[1], z1)], top, (0, 0, 1))
    if bottom:
        cx = sum(p[0] for p in r) / n
        cy = sum(p[1] for p in r) / n
        for i in range(n):
            p, q = r[i], r[(i + 1) % n]
            poly(b, [(cx, cy, z0), (p[0], p[1], z0), (q[0], q[1], z0)], wall, (0, 0, -1))


def lathe_at(b, cx, cy, prof, seg, col, phase=0.0, ribs=0, rib=0.0, cap=True):
    """A surface of revolution round (cx, cy): prof [(r, z)] bottom up; `ribs` bulges the radius in that many ribs by
    `rib` of r; the top closes to a point when the last radius is 0."""
    verts = []
    for r, z in prof:
        for j in range(seg):
            a = phase + 2.0 * math.pi * j / seg
            rr = r * (1.0 + rib * abs(math.cos(ribs * a / 2.0))) if ribs else r
            verts.append((cx + rr * math.cos(a), cy + rr * math.sin(a), z))
    faces = []
    for k in range(len(prof) - 1):
        a0, b0 = k * seg, (k + 1) * seg
        for j in range(seg):
            j2 = (j + 1) % seg
            faces.append((a0 + j, a0 + j2, b0 + j2, b0 + j))
    b.add(verts, faces, "stone", col, True)


def box_rot(b, cx, cy, hx, hy, z0, z1, ang, col, top=None):
    """A box of half sizes hx, hy round (cx, cy), turned by ang (rad) about +Z."""
    c, s = math.cos(ang), math.sin(ang)
    ring = [(cx + c * x - s * y, cy + s * x + c * y) for x, y in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]
    prism(b, ring, z0, z1, col, top if top is not None else col)


def _arch_half(aw, ah, spring, k):
    """The left half of a pointed arch outline from its foot (-aw/2, 0) up to the apex (0, ah): face coords (s, t)."""
    pts = [(-aw / 2.0, 0.0)]
    rise = max(0.01, ah - spring)
    # two arcs meeting at the apex: radius from the half width and the rise
    r = (aw * aw / 4.0 + rise * rise) / aw
    cx = -aw / 2.0 + r
    a1 = math.atan2(rise, -cx) if cx != 0 else math.pi / 2
    for i in range(k + 1):
        a = math.pi + (a1 - math.pi) * i / k
        pts.append((cx + r * math.cos(a), spring + r * math.sin(a)))
    pts[-1] = (0.0, ah)
    return pts


def _len_path(pts):
    out = [0.0]
    for i in range(1, len(pts)):
        out.append(out[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    return out


def _at(pts, cum, d):
    for i in range(1, len(pts)):
        if cum[i] >= d - 1e-9:
            t = (d - cum[i - 1]) / max(1e-9, cum[i] - cum[i - 1])
            return (pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t)
    return pts[-1]


def bay(b, o, u, bw, bh, aw, ah, spring, depth, frame, shade, back=None, k=5):
    """A wall bay with a real pointed arch recess: o the bay's bottom middle on the wall face (x, y, z), u the unit
    along the face (horizontal), the outward normal is u turned -90 degrees about +Z; bw, bh the bay, aw, ah the arch
    and its spring height, depth of the recess. The frame round the arch is `frame`, the reveals and back `shade`."""
    n = (u[1], -u[0], 0.0)
    up = (0.0, 0.0, 1.0)

    def w(s, t, d=0.0):
        return (o[0] + u[0] * s - n[0] * d, o[1] + u[1] * s - n[1] * d, o[2] + t - n[2] * d)

    half = _arch_half(aw, ah, spring, k)
    rect = [(-bw / 2.0, 0.0), (-bw / 2.0, bh), (0.0, bh)]
    ca, cr = _len_path(half), _len_path(rect)
    m = len(half) + 2
    for side in (1.0, -1.0):
        A = [_at(half, ca, ca[-1] * i / (m - 1)) for i in range(m)]
        R = [_at(rect, cr, cr[-1] * i / (m - 1)) for i in range(m)]
        for i in range(m - 1):
            p0, p1 = A[i], A[i + 1]
            q0, q1 = R[i], R[i + 1]
            poly(b, [w(side * p0[0], p0[1]), w(side * q0[0], q0[1]), w(side * q1[0], q1[1]), w(side * p1[0], p1[1])], frame, n)
        # the reveal: the arch's edge run back into the wall
        for i in range(len(half) - 1):
            p0, p1 = half[i], half[i + 1]
            mid = ((p0[0] + p1[0]) / 2.0 * side, (p0[1] + p1[1]) / 2.0)
            inward = (-u[0] * mid[0] / max(1e-6, abs(mid[0]) + 1e-6), -u[1] * mid[0] / max(1e-6, abs(mid[0]) + 1e-6), -1.0 if mid[1] > spring else 0.0)
            poly(b, [w(side * p0[0], p0[1]), w(side * p1[0], p1[1]), w(side * p1[0], p1[1], depth), w(side * p0[0], p0[1], depth)], shade, inward)
    # the back of the recess (the arch is convex: a fan from its middle)
    outline = half + [(-x, y) for x, y in reversed(half[:-1])]
    c = w(0.0, ah * 0.4, depth)
    for i in range(len(outline)):
        p, q = outline[i], outline[(i + 1) % len(outline)]
        poly(b, [c, w(p[0], p[1], depth), w(q[0], q[1], depth)], back if back is not None else shade, n)


def face_bays(b, p, q, z0, bh, count, frame, shade, aw_share=0.62, ah_share=0.78, depth=1.2, back=None, k=5, point=0.55):
    """A row of `count` arch bays along the wall face from plan point p to q (the face looking out of a ccw ring)."""
    dx, dy = q[0] - p[0], q[1] - p[1]
    L = math.hypot(dx, dy)
    u = (dx / L, dy / L)
    bw = L / count
    for i in range(count):
        s = bw * (i + 0.5)
        o = (p[0] + u[0] * s, p[1] + u[1] * s, z0)
        aw = bw * aw_share
        ah = bh * ah_share
        bay(b, o, u, bw, bh, aw, ah, ah - aw * point, depth, frame, shade, back, k)


def chhatri(b, cx, cy, z0, r, col, dome, shade, seg=8, posts=True):
    """A small domed kiosk: a square base, four posts, the chhajja slab and a small dome with its finial."""
    h = r * 1.7
    box_rot(b, cx, cy, r, r, z0, z0 + r * 0.35, 0.0, col)
    if posts:
        for sx in (-1, 1):
            for sy in (-1, 1):
                box_rot(b, cx + sx * r * 0.78, cy + sy * r * 0.78, r * 0.12, r * 0.12, z0 + r * 0.35, z0 + h, 0.0, col)
        box_rot(b, cx, cy, r * 0.55, r * 0.55, z0 + r * 0.35, z0 + h, 0.0, shade)
    else:
        box_rot(b, cx, cy, r * 0.9, r * 0.9, z0 + r * 0.35, z0 + h, 0.0, col)
    box_rot(b, cx, cy, r * 1.15, r * 1.15, z0 + h, z0 + h + r * 0.12, 0.0, col)
    zt = z0 + h + r * 0.12
    lathe_at(b, cx, cy, [(r * 0.9, zt), (r * 0.98, zt + r * 0.35), (r * 0.8, zt + r * 0.8), (r * 0.4, zt + r * 1.1), (0.0, zt + r * 1.25)], seg, dome)
    lathe_at(b, cx, cy, [(r * 0.08, zt + r * 1.2), (0.0, zt + r * 1.7)], 4, shade)


def tris(ob):
    return sum(len(p.vertices) - 2 for p in ob.data.polygons)


def report(ob):
    top = max(v.co.z for v in ob.data.vertices)
    xs = [v.co.x for v in ob.data.vertices]
    ys = [v.co.y for v in ob.data.vertices]
    print("%s: %d triangles, top %.2f m, x %.1f..%.1f, y %.1f..%.1f" % (ob.name, tris(ob), top, min(xs), max(xs), min(ys), max(ys)))


def lookdev(near_ob, far_ob, views, chart_at):
    """After the export: with `--lookdev <dir>` after the out path, renders the near level alone (skyline_lookdev)."""
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if "--lookdev" not in args:
        return
    import bpy
    import skyline_lookdev
    bpy.data.objects.remove(far_ob)
    skyline_lookdev.render(args[args.index("--lookdev") + 1], near_ob, views, chart_at)
