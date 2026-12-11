# The parked two-wheelers from sourced CC-BY models (P2-850, harness/design/BLENDER_TASKS.md B8; node wrapper
# tools/assets/two_wheelers_model.mjs). Both sources are on Sketchfab under CC BY 4.0 and already in the project for the
# traffic vehicles (game/data/credits.json veh_royal_enfield_b and veh_ola_scooter; raw files in the owner's
# assets_inbox/vehicles_raw, gitignored, pinned below by sha256):
#   parked_moto     "Royal enfield classic 350" by Mansoor (royal_enfield_classic_350.glb, 732,884 triangles): the
#                   350 cc single most seen on a Delhi kerb after the 100 cc commuters, parked on its side stand,
#                   leaning 7 degrees to its left (owner Street View 03 of Netaji Subhash Marg, 2025-10).
#   parked_scooter  "OLA Electric Activa" by nijjar creative (ola_electric_activa.glb, 340,208 triangles): an
#                   Activa-shape scooter, parked upright on its centre stand (the same photo).
# Two halves from one normalised source, so the high always sits on the low:
#   high  the source itself, scaled to the real size, levelled on its tyres and turned nose +Y, leaned on its stand,
#         with every part repainted in a measured colour (the source's textures carry the maker's names and the
#         modeller's tag: none of them is used), plus the parts the source lacks: the stand, the number plates, the
#         side stand's foot pad. tools/assets/blender_bake.mjs bakes it onto the low with --high (albedo from these
#         colours, normal, occlusion, curvature and position from its shapes).
#   low   the game mesh: the source's parts welded, cut to a few thousand triangles each, joined, every face no ray
#         from outside can reach removed (engine insides, the backs of panels), then decimated to the kind's budget
#         (asset_library.json parked_vehicle 8,000, 3,200, 800); wire spokes rebuilt as thin tubes (a decimated spoke
#         mesh collapses), the stand and the plates modelled at game density; the paint in the vertex colours.
# Blender space: +Z up, the nose +Y (the game's -Z), a game point (x, y, z) is Blender (x, -z, y). Its left is -X.
# Sources searched 2026-12-11 (the two used are the project's own CC-BY traffic sources; see the report):
#   Poly Haven models (api.polyhaven.com/assets?t=models): no motorcycle or scooter (vehicles: none).
#   ambientCG (type 3DModel): materials and a few HDRIs only, no vehicle.
#   Sketchfab (downloadable, CC0 and CC-BY): many motorcycles and scooters; the two here were downloaded by the owner
#     for the traffic set (2026-11-15) and are in the credits; a Hero Splendor (the commuter of the photo) is the
#     owner's card model_veh_splendor, still open, so the Classic 350 stands in for the motorcycle row.
import json
import math
import os
import sys

sys.dont_write_bytecode = True

# The colours each source part is repainted in (sRGB), by the source's material (and object name where one material
# covers parts of two colours). From owner Street View 03 (Netaji Subhash Marg, 2025-10): black commuter bikes with
# their chrome gone dull, black, white and grey scooters, tyres a dusty black. The paint slot's colour is the one each
# kind bakes; the game repaints it per instance (prop_baked.gdshader vary paint, the kind's VARY paints).
PAINT_MOTO = "#3b3c3f"
PAINT_SCOOTER = "#7f8286"
BLACK_PAINT = "#303133"
RUBBER = "#2f2e2c"
SEAT = "#2c2b2b"
CHROME = "#9b9ea0"
ALLOY = "#86857f"
DISC = "#8a8b8c"
FINS = "#353536"
LENS = "#bfc2bf"
AMBER = "#b8742c"
TAIL = "#7e1d1a"
DARK_PLASTIC = "#333436"
PLATE_FRAME = "#2e2e2e"
# the plate's white where no print covers it (its edges and back; blender_bake.mjs PRINTS prints its face)
PLATE_WHITE = "#d6d4ce"

# Each rule: (source material, object name prefix or None, slot, colour, role). Roles: "" a part; "spokes" its low is
# rebuilt as tubes (the high keeps the source's); "tyre" and "disc" (a tread of loose blocks, a drilled disc: both
# hundreds of loose pieces a collapse cannot cut) rebuilt on the low as a lathed tyre and a plain ring; "split" a wheel whose faces split by radius into tyre and rim
# (split: [r fraction, slot, colour] for the outer part); "nolow" baked into its neighbours, not in the low; "keep" a
# thin piece (a mirror on its stalk) cut on its own to KEEP_TRIS and added after the budget cut, never thinned away.
KINDS = {
    "parked_moto": {
        "src": "royal_enfield_classic_350.glb",
        "sha256": "04781076994978cd767b38500fd7b1b13e74a5d2fdc01c4b3853246d1f12ac97",
        "title": "Royal enfield classic 350", "author": "Mansoor (https://sketchfab.com/mansoorman)",
        "url": "https://sketchfab.com/3d-models/royal-enfield-classic-350-f6495bfbffe443e89c499a2ba8766c88",
        # the source's nose is +Y; 2.14 m long (Royal Enfield's Classic 350 sheet) over the source's 3.762
        "turn_deg": 0.0, "length_m": 2.14, "lean_deg": 7.0, "stand": "side",
        "paint": PAINT_MOTO,
        "rules": [
            ("texture", None, "metal_painted", PAINT_MOTO, ""),
            ("body", None, "metal_painted_dark", BLACK_PAINT, ""),
            ("SEAT", "Plane.006", "plastic_moulded", RUBBER, "tyre"),
            ("SEAT", "Plane.009", "plastic_moulded", RUBBER, "tyre"),
            # the mirrors (head and stalk in one piece: the budget cut thins the 6 mm stalk away and leaves the head
            # floating), each cut on its own
            ("SEAT", "Circle.013", "plastic_moulded", SEAT, "keep"),
            ("SEAT", "Circle.014", "plastic_moulded", SEAT, "keep"),
            ("SEAT", None, "plastic_moulded", SEAT, ""),
            ("STEEL", "NurbsPath.021", "metal_galvanised", CHROME, "spokes"),
            ("STEEL", "NurbsPath.002", "metal_galvanised", CHROME, "spokes"),
            ("STEEL", None, "metal_galvanised", CHROME, ""),
            ("ENGINE", None, "metal_galvanised", ALLOY, ""),
            ("engine_fins", None, "metal_painted_dark", FINS, ""),
            ("Disk", "Plane.005", "metal_galvanised", DISC, "disc"),
            ("Disk", "Plane.008", "metal_galvanised", DISC, "disc"),
            ("Disk", None, "metal_galvanised", DISC, ""),
            ("Material.004", None, "plastic_moulded", LENS, ""),
            ("Material.005", "Sphere.002", "plastic_moulded", TAIL, ""),
            ("Material.005", None, "plastic_moulded", AMBER, ""),
            ("SPEEDOMETER", None, "plastic_moulded", DARK_PLASTIC, ""),
            ("material_0", None, "plastic_moulded", DARK_PLASTIC, ""),
        ],
    },
    "parked_scooter": {
        "src": "ola_electric_activa.glb",
        "sha256": "685424a9db1e3235c41c83f0f917a792716ba1f3d61c600b4415ce70b0bba314",
        "title": "OLA Electric Activa", "author": "nijjar creative (https://sketchfab.com/nijjarcreative)",
        "url": "https://sketchfab.com/3d-models/ola-electric-activa-e1f193f3097344df851db30d07332257",
        # the source's nose is -Y: a half turn; it is modelled at real size (1.83 m, an Activa's 1.833)
        "turn_deg": 180.0, "length_m": None, "lean_deg": 0.0, "stand": "centre",
        "paint": PAINT_SCOOTER,
        "rules": [
            ("Base", None, "metal_painted", PAINT_SCOOTER, ""),
            ("Material_19", None, "metal_painted", PAINT_SCOOTER, ""),
            ("Material_21", None, "metal_painted", PAINT_SCOOTER, ""),
            ("Second", None, "plastic_moulded", DARK_PLASTIC, ""),
            ("Material_8", "Object003", "metal_galvanised", ALLOY, "split"),
            ("Material_8", "Object004", "metal_galvanised", ALLOY, "split"),
            ("Material_8", None, "plastic_moulded", DARK_PLASTIC, ""),
            ("Material_9", None, "plastic_moulded", LENS, ""),
            ("Material_20", None, "plastic_moulded", TAIL, ""),
            ("Material_15", None, "plastic_moulded", TAIL, ""),
            ("Material_277", None, "plastic_moulded", DARK_PLASTIC, ""),
        ],
        # a wheel's tyre: the faces past 0.74 of its radius from the axle
        "split": [0.74, "plastic_moulded", RUBBER],
    },
}

SLOTS = ["metal_painted", "metal_painted_dark", "plastic_moulded", "metal_galvanised", "print_sign"]
# LOD0's triangles: the decimated source, then the parts built here; under the kind's 8,000
BUDGET = {"parked_moto": [7000, 2900, 760], "parked_scooter": [7200, 2900, 760]}
# a "keep" part's triangles on LOD0 and LOD1 (none on LOD2)
KEEP_TRIS = (220, 140)
# a source part smaller than this (metres, its longest side) is left to the bake: bolts, switches, spark plug caps
DROP_M = 0.018
# each part decimated to at most this before the join and the hidden face pass
PART_CAP = 3000
# loose pieces of the joined low smaller than this are dropped (the bake keeps them on the high)
ISLAND_M = 0.03


def hex_lin(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out


def hex_srgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]


def rule_for(rules, mat, obj):
    for r in rules:
        if r[0] != mat:
            continue
        if r[1] is not None and not obj.startswith(r[1]):
            continue
        return r
    return None


def import_source(bpy, path):
    """Imports the glb and bakes every node transform into its mesh (single user data), no parents left."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    obs = [o for o in bpy.data.objects if o not in before]
    meshes = []
    for o in obs:
        if o.type != "MESH":
            continue
        if o.data.users > 1:
            o.data = o.data.copy()
        mw = o.matrix_world.copy()
        o.data.transform(mw)
        meshes.append(o)
    for o in meshes:
        o.parent = None
        o.matrix_world.identity()
    for o in obs:
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)
    return meshes


def all_verts(np, obs):
    arrs = []
    for o in obs:
        n = len(o.data.vertices)
        a = np.empty(n * 3, dtype=np.float64)
        o.data.vertices.foreach_get("co", a)
        arrs.append(a.reshape(-1, 3))
    return np.concatenate(arrs)


def transform_all(obs, m):
    for o in obs:
        o.data.transform(m)
        o.data.update()


def contacts(np, obs):
    """The lowest point of the front half and of the rear half (the tyres' contact patches): (front, rear) as xyz."""
    v = all_verts(np, obs)
    cy = (v[:, 1].min() + v[:, 1].max()) * 0.5
    f = v[v[:, 1] > cy]
    r = v[v[:, 1] <= cy]
    return f[np.argmin(f[:, 2])], r[np.argmin(r[:, 2])]


def normalise(bpy, np, obs, cfg):
    """Turns the nose to +Y, scales to the real length, levels the tyres on z 0 and puts the origin between the
    contact patches. Returns the info dict (scale, pitch, length)."""
    from mathutils import Matrix
    transform_all(obs, Matrix.Rotation(math.radians(cfg["turn_deg"]), 4, "Z"))
    v = all_verts(np, obs)
    length = float(v[:, 1].max() - v[:, 1].min())
    s = (cfg["length_m"] / length) if cfg.get("length_m") else 1.0
    transform_all(obs, Matrix.Scale(s, 4))
    f, r = contacts(np, obs)
    pitch = math.atan2(f[2] - r[2], f[1] - r[1])
    transform_all(obs, Matrix.Rotation(-pitch, 4, "X"))
    f, r = contacts(np, obs)
    mid = (f + r) * 0.5
    transform_all(obs, Matrix.Translation((-mid[0], -mid[1], -min(f[2], r[2]))))
    v = all_verts(np, obs)
    return {"scale": round(s, 5), "pitch_deg": round(math.degrees(pitch), 3), "length_m": round(float(v[:, 1].max() - v[:, 1].min()), 4),
            "width_m": round(float(v[:, 0].max() - v[:, 0].min()), 4), "height_m": round(float(v[:, 2].max()), 4)}


def make_material(bpy, name, hexc, slot):
    m = bpy.data.materials.get(name)
    if m is not None:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    c = hex_lin(hexc)
    b.inputs["Base Color"].default_value = (c[0], c[1], c[2], 1.0)
    b.inputs["Metallic"].default_value = 0.0
    b.inputs["Roughness"].default_value = 0.6
    m["slot"] = slot
    m["hex"] = hexc
    return m


def classify(bpy, np, obs, cfg):
    """Repaints every part by the kind's rules: one material per (slot, colour), named high_<slot>_<hex>. Returns
    [(object, slot, hex, role)]. A part no rule names refuses the build (a new source must be mapped part by part)."""
    out = []
    for o in obs:
        src = o.data.materials[0].name if len(o.data.materials) and o.data.materials[0] else ""
        r = rule_for(cfg["rules"], src, o.name)
        if r is None:
            raise ValueError("no colour rule for %s (material %s)" % (o.name, src))
        _, _, slot, hexc, role = r
        mat = make_material(bpy, "high_%s_%s" % (slot, hexc.lstrip("#")), hexc, slot)
        o.data.materials.clear()
        o.data.materials.append(mat)
        for p in o.data.polygons:
            p.material_index = 0
        if role == "split":
            fr, s2, h2 = cfg["split"]
            m2 = make_material(bpy, "high_%s_%s" % (s2, h2.lstrip("#")), h2, s2)
            o.data.materials.append(m2)
            n = len(o.data.vertices)
            co = np.empty(n * 3)
            o.data.vertices.foreach_get("co", co)
            co = co.reshape(-1, 3)
            lo, hi = co.min(axis=0), co.max(axis=0)
            cy, cz = (lo[1] + hi[1]) * 0.5, (lo[2] + hi[2]) * 0.5
            rad = max(hi[1] - lo[1], hi[2] - lo[2]) * 0.5
            cen = np.empty(len(o.data.polygons) * 3)
            o.data.polygons.foreach_get("center", cen)
            cen = cen.reshape(-1, 3)
            d = np.hypot(cen[:, 1] - cy, cen[:, 2] - cz)
            idx = (d > fr * rad).astype(np.int32)
            o.data.polygons.foreach_set("material_index", idx)
        out.append((o, slot, hexc, role))
    return out


# ---- parts the sources lack ------------------------------------------------------------------------------------

def tube(bm, a, b, r0, r1, sides, cap=True):
    """A tapered tube from a to b (mathutils Vectors) on a bmesh: its faces."""
    from mathutils import Vector
    d = (b - a)
    ln = d.length
    z = d.normalized()
    x = z.orthogonal().normalized()
    y = z.cross(x)
    ra, rb = [], []
    for k in range(sides):
        t = 2.0 * math.pi * k / sides
        off = x * math.cos(t) + y * math.sin(t)
        ra.append(bm.verts.new(a + off * r0))
        rb.append(bm.verts.new(b + off * r1))
    faces = []
    for k in range(sides):
        k2 = (k + 1) % sides
        faces.append(bm.faces.new((ra[k], ra[k2], rb[k2], rb[k])))
    if cap:
        faces.append(bm.faces.new(list(reversed(ra))))
        faces.append(bm.faces.new(rb))
    return faces


def box(bm, centre, size, rot=None):
    """A box (mathutils Vector centre and size, an optional Matrix rotation): its faces, outward wound."""
    from mathutils import Vector, Matrix
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    m = rot if rot is not None else Matrix.Identity(3)
    vs = []
    for sx, sy, sz in [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1), (-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)]:
        vs.append(bm.verts.new(centre + m @ Vector((sx * hx, sy * hy, sz * hz))))
    idx = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6), (1, 2, 6, 5), (3, 0, 4, 7)]
    return [bm.faces.new([vs[i] for i in f]) for f in idx]


# Where the plates and stands sit on each normalised source (Blender metres, upright, before the lean). A plate is
# found by a ray from outside along y at its height (z): it stands PLATE_GAP off the first surface the ray meets, its
# face tilted back by `tilt` radians (a mudguard's slope). Delhi private plates: black letters on white, 200 by 100 mm
# (Motor Vehicles rules; the front one of a two-wheeler often 160 by 75). The side stand: from the frame's left under
# the foot peg to the ground beside it; the centre stand: two legs under the floor just ahead of the rear wheel.
PLATES = {
    # (z of the ray, side: -1 rear, +1 front, height, width, tilt)
    "parked_moto": [(0.60, -1.0, 0.10, 0.20, 0.15), (0.46, 1.0, 0.075, 0.16, 0.35)],
    # the scooter's rear plate over the source's own blank plate (0.17 by 0.09 m, 0.31 to 0.38 m up, its top 30 degrees
    # forward), not a second plate on the tail
    "parked_scooter": [(0.345, -1.0, 0.10, 0.20, 0.52), (0.66, 1.0, 0.075, 0.16, -0.12)],
}
PLATE_GAP = 0.012
# the plates' print: a Delhi two-wheeler series (front one line, rear two), black on the white, the blue IND strip
PLATE_TEXT = ("DL 3S BK 4127", "DL 3S BK\n4127")
PLATE_INK = "#242424"
PLATE_BLUE = "#2c3f86"
# the helmets (VARY add-ons a and b): radius, the clearance to the bike, the shells' colours and the visor
HELMET_R = 0.125
HELMET_CLEAR = 0.015
# the grips the helmets hang from: the left grip's plan point (x, y) on the upright model, the strap's length
HOOKS = {"parked_moto": (-0.27, 0.225), "parked_scooter": (-0.33, 0.265)}
HELMET_STRAP = 0.06
# the box VARY collapses a helmet in, about its centre (Blender axes: its shell 0.92 r wide, its visor out to 1.01 r in
# front, its neck cut at 0.55 r), 1 cm round it
HELMET_LO = (-0.125, -0.14, -0.08)
HELMET_HI = (0.125, 0.14, 0.13)
HELMETS = ("#2b2b2d", "#c4c0b6")
VISOR = "#1f2326"
STANDS = {
    # the pivot on the frame (upright), the foot's offset from the leaned pivot's plan point, the tube radius
    "parked_moto": {"pivot": (-0.13, -0.06, 0.30), "foot": (-0.22, 0.10), "r": 0.013},
    "parked_scooter": {"pivot_y": -0.40, "pivot_z": 0.20, "foot_y": -0.47, "half_w": 0.12, "r": 0.012},
}


def bvh_of(obs):
    """One BVH over the given objects' meshes (their data is in world space)."""
    from mathutils.bvhtree import BVHTree
    import bmesh
    bm = bmesh.new()
    for o in obs:
        bm.from_mesh(o.data)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    return tree


def plates(bpy, cfg, tree):
    """The number plates found on the upright model: [(object, slot, hex, role)]. Each is a closed slab 6 mm thick (a
    thin sheet bakes as one convex arris, P2-852) in a dark frame 8 mm wider all round with a bracket to the body."""
    import bmesh
    from mathutils import Vector, Matrix
    out = []
    for (z, side, h, w, tilt) in PLATES[cfg["key"]]:
        hit = tree.ray_cast(Vector((0.0, side * 3.0, z)), Vector((0.0, -side, 0.0)), 6.0)
        if hit[0] is None:
            raise ValueError("no body behind the %s plate at z %.2f" % ("front" if side > 0 else "rear", z))
        c = hit[0] + Vector((0.0, side * (PLATE_GAP + 0.003), 0.0))
        rot = Matrix.Rotation(tilt * side, 3, "X")
        bm = bmesh.new()
        box(bm, c, (w, 0.006, h), rot)
        me = bpy.data.meshes.new("plate")
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new("part_plate", me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(make_material(bpy, "high_print_sign_plate", PLATE_WHITE, "print_sign"))
        out.append((ob, "print_sign", PLATE_WHITE, "plate"))
        out.append((lettering(bpy, c, rot, side, w, h), "print_sign", PLATE_INK, "nolow"))
        bm = bmesh.new()
        box(bm, c - rot @ Vector((0.0, side * 0.006, 0.0)), (w + 0.016, 0.006, h + 0.016), rot)
        box(bm, c - rot @ Vector((0.0, side * (PLATE_GAP * 0.5 + 0.006), 0.0)), (0.05, PLATE_GAP + 0.004, 0.03), rot)
        me = bpy.data.meshes.new("plate_frame")
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new("part_plate_frame", me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(make_material(bpy, "high_plastic_moulded_%s" % PLATE_FRAME.lstrip("#"), PLATE_FRAME, "plastic_moulded"))
        out.append((ob, "plastic_moulded", PLATE_FRAME, ""))
    return out


def lettering(bpy, c, rot, side, w, h):
    """A Delhi registration in raised black letters on a plate's face (high only: the bake prints it into the albedo
    and the normal map): DL 3S, the two-wheeler series, on one line on a narrow front plate, two lines on the rear; a
    blue IND strip at its left end. The text reads from outside (no mirror: its x is the viewer's right)."""
    from mathutils import Matrix, Vector
    cu = bpy.data.curves.new("reg", "FONT")
    cu.body = PLATE_TEXT[0] if side > 0 else PLATE_TEXT[1]
    cu.align_x = "CENTER"
    cu.align_y = "CENTER"
    cu.size = h * (0.5 if side > 0 else 0.4)
    cu.space_line = 0.95
    cu.extrude = 0.0006
    tob = bpy.data.objects.new("reg", cu)
    bpy.context.scene.collection.objects.link(tob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tob.evaluated_get(dg))
    bpy.data.objects.remove(tob, do_unlink=True)
    bpy.data.curves.remove(cu)
    # fit the line into the plate's face past the strip (92 percent of the room)
    import numpy as np
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    room = w - 0.03
    k = min(1.0, 0.92 * room / max(1e-6, co[:, 0].max() - co[:, 0].min()), 0.86 * h / max(1e-6, co[:, 1].max() - co[:, 1].min()))
    xt = Vector((-side, 0.0, 0.0))
    yt = rot @ Vector((0.0, 0.0, 1.0))
    zt = rot @ Vector((0.0, side, 0.0))
    face = c + zt * 0.0036
    m = Matrix(((xt.x, yt.x, zt.x, 0.0), (xt.y, yt.y, zt.y, 0.0), (xt.z, yt.z, zt.z, 0.0), (0.0, 0.0, 0.0, 1.0)))
    off = Vector((0.0075, 0.0, 0.0))
    me.transform(Matrix.Translation(face) @ m @ Matrix.Translation(off) @ Matrix.Scale(k, 4))
    # the IND strip: a blue band at the plate's left end
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(me)
    for f in bm.faces:
        f.material_index = 0
    strip = face + xt * (-(w * 0.5) + 0.009)
    box(bm, strip, (0.012, 0.0012, h * 0.84), rot)
    n0 = len(me.polygons)
    bm.faces.ensure_lookup_table()
    for f in bm.faces[n0:]:
        f.material_index = 1
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("part_plate_text", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(make_material(bpy, "high_print_sign_%s" % PLATE_INK.lstrip("#"), PLATE_INK, "print_sign"))
    me.materials.append(make_material(bpy, "high_print_sign_%s" % PLATE_BLUE.lstrip("#"), PLATE_BLUE, "print_sign"))
    return ob


def helmet_mesh(bpy, spot, r, hexc, lowres, name):
    """A full face helmet hung by its chin strap from a grip: a shell (an egg 0.23 m wide, 0.26 long, 0.24 high) open
    at the neck, the dark visor across its front (+Y), the strap's two sides up to the hook 12 mm under the grip."""
    import bmesh
    from mathutils import Vector, Matrix
    centre = Vector(spot["c"])
    hook = Vector(spot["hook"])
    bm = bmesh.new()
    seg, rings = (8, 5) if lowres else (14, 8)
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bmesh.ops.scale(bm, vec=Vector((0.92, 1.04, 0.96)), verts=bm.verts)
    low = [v for v in bm.verts if v.co.z < -0.55 * r]
    bmesh.ops.delete(bm, geom=low, context="VERTS")
    bmesh.ops.translate(bm, vec=centre, verts=bm.verts)
    for f in bm.faces:
        f.material_index = 0
    n0 = len(bm.faces)
    box(bm, centre + Vector((0.0, r * 0.93, r * 0.08)), (r * 1.3, r * 0.16, r * 0.62), Matrix.Rotation(-0.2, 3, "X"))
    for dx in (-0.035, 0.035):
        tube(bm, centre + Vector((dx, 0.0, r * 0.9)), hook + Vector((dx * 0.2, 0.0, -0.012)), 0.006, 0.006, 3 if lowres else 4)
    bm.faces.ensure_lookup_table()
    for f in bm.faces[n0:]:
        f.material_index = 1
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(make_material(bpy, "high_plastic_moulded_%s" % hexc.lstrip("#"), hexc, "plastic_moulded"))
    me.materials.append(make_material(bpy, "high_plastic_moulded_%s" % VISOR.lstrip("#"), VISOR, "plastic_moulded"))
    return ob


def helmet_spots(bpy, np, cfg, obs, lean):
    """Where the two helmets hang (the add-on pair of VARY: one or the other or none per instance): each by its strap
    from a grip (HOOKS: the grip's plan point on the upright model, the left one; the right is its mirror), the hook under
    the grip's lowest point near it after the lean; the shell under it, moved out sideways (the strap slanting)
    until its collapse box clears the bike by HELMET_CLEAR. Per helmet {c, hook, lo, hi} (Blender space)."""
    from mathutils import Vector
    v = all_verts(np, obs)
    hx, hy = HOOKS[cfg["key"]]
    out = []
    for side in (-1.0, 1.0):
        p = lean.to_3x3() @ Vector((side * abs(hx), hy, 1.0))
        # the grip: the bike's points over 0.85 m within 6 cm of the hook's plan point (after the lean); the hook is
        # under its lowest
        g = v[(np.abs(v[:, 0] - p.x) < 0.06) & (np.abs(v[:, 1] - p.y) < 0.06) & (v[:, 2] > 0.85)]
        if not len(g):
            raise ValueError("no grip at the %s hook (%.2f, %.2f)" % ("left" if side < 0 else "right", p.x, p.y))
        hook = np.array([float(g[:, 0].mean()), float(g[:, 1].mean()), float(g[:, 2].min())])
        c = np.array([hook[0], hook[1], hook[2] - 0.012 - HELMET_STRAP - HELMET_HI[2]])
        for _ in range(12):
            lo = np.minimum(c + np.array(HELMET_LO), hook - 0.012)
            hi = np.maximum(c + np.array(HELMET_HI), hook + 0.012)
            hi[2] = hook[2] - 0.005
            near = np.all((v > lo - HELMET_CLEAR) & (v < hi + HELMET_CLEAR), axis=1) & (v[:, 2] < hi[2])
            if not np.any(near):
                break
            c[0] += side * 0.02
        else:
            raise ValueError("no clear place for the %s helmet" % ("left" if side < 0 else "right"))
        out.append({"c": [float(x) for x in c], "hook": [float(x) for x in hook], "lo": [float(x) for x in lo], "hi": [float(x) for x in hi]})
    return out


def stand(bpy, cfg, lean, lowres=False):
    """The stand, built after the lean (its foot pads on the ground): [(object, slot, hex, role)]."""
    import bmesh
    from mathutils import Vector
    sides = 6 if lowres else 16
    bm = bmesh.new()
    st = STANDS[cfg["key"]]
    if cfg["stand"] == "side":
        top = lean.to_3x3() @ Vector(st["pivot"])
        foot = Vector((top.x + st["foot"][0], top.y + st["foot"][1], 0.010))
        tube(bm, top, foot, st["r"], st["r"] * 0.8, sides)
        box(bm, Vector((foot.x, foot.y, 0.005)), (0.05, 0.035, 0.010))
    else:
        for sx in (-1.0, 1.0):
            a = Vector((sx * st["half_w"], st["pivot_y"], st["pivot_z"]))
            b = Vector((sx * st["half_w"] * 1.12, st["foot_y"], 0.012))
            tube(bm, a, b, st["r"], st["r"], sides)
            box(bm, Vector((b.x, b.y, 0.006)), (0.04, 0.05, 0.012))
        tube(bm, Vector((-st["half_w"], st["pivot_y"], st["pivot_z"])), Vector((st["half_w"], st["pivot_y"], st["pivot_z"])), st["r"], st["r"], sides)
    me = bpy.data.meshes.new("stand")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("part_stand", me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(make_material(bpy, "high_metal_painted_dark_%s" % BLACK_PAINT.lstrip("#"), BLACK_PAINT, "metal_painted_dark"))
    return [(ob, "metal_painted_dark", BLACK_PAINT, "")]


# ---- the low ---------------------------------------------------------------------------------------------------

def decimated_copy(bpy, ob, ratio, name):
    """A new object: `ob`'s mesh welded (0.1 mm) and decimated by collapse to `ratio` of its triangles."""
    import bmesh
    me = ob.data.copy()
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
    bm.to_mesh(me)
    bm.free()
    cp = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(cp)
    if ratio < 0.999:
        md = cp.modifiers.new("dec", "DECIMATE")
        md.decimate_type = "COLLAPSE"
        md.ratio = max(ratio, 0.0005)
        md.use_collapse_triangulate = True
        dg = bpy.context.evaluated_depsgraph_get()
        new = bpy.data.meshes.new_from_object(cp.evaluated_get(dg))
        cp.modifiers.clear()
        cp.data = new
    return cp


SHARP_DEG = 40.0


def tidy_level(ob):
    """A game level made ready for the bake unwrap: welded (0.1 mm), degenerate faces dissolved, and shaded smooth with
    edges over SHARP_DEG marked sharp. A flat shaded mesh exports every triangle with its own vertices, and the bake's
    smart project then gives each triangle its own UV island (4800 on the moto's LOD0: the atlas was all margin, 12 px/m)."""
    import bmesh
    me = ob.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0001)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0001)
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_area() < 1e-8], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 3])
    lim = math.radians(SHARP_DEG)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        e.smooth = not (len(e.link_faces) != 2 or e.calc_face_angle(math.pi) > lim
                        or e.link_faces[0].material_index != e.link_faces[1].material_index)
    bm.to_mesh(me)
    bm.free()
    me.update()


def islands(ob):
    """The linked face groups of `ob`'s mesh: a list of (face indices, extent in metres)."""
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    bm.verts.ensure_lookup_table()
    seen = [False] * len(bm.faces)
    out = []
    for f0 in bm.faces:
        if seen[f0.index]:
            continue
        stack = [f0]
        seen[f0.index] = True
        group = []
        lo = [1e9, 1e9, 1e9]
        hi = [-1e9, -1e9, -1e9]
        while stack:
            f = stack.pop()
            group.append(f.index)
            for v in f.verts:
                for k in range(3):
                    lo[k] = min(lo[k], v.co[k])
                    hi[k] = max(hi[k], v.co[k])
                for g in v.link_faces:
                    if not seen[g.index]:
                        seen[g.index] = True
                        stack.append(g)
        out.append((group, max(hi[k] - lo[k] for k in range(3))))
    bm.free()
    return out


def tris_of(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def size_of(np, ob):
    n = len(ob.data.vertices)
    if n == 0:
        return 0.0
    co = np.empty(n * 3)
    ob.data.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    return float((co.max(axis=0) - co.min(axis=0)).max())


def paint(np, ob, colours):
    """Writes each face's colour (sRGB 0..1 per material slot index) into a face corner colour attribute."""
    me = ob.data
    if "paint" in me.color_attributes:
        me.color_attributes.remove(me.color_attributes["paint"])
    at = me.color_attributes.new("paint", "BYTE_COLOR", "CORNER")
    mi = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("material_index", mi)
    lt = np.empty(len(me.polygons), dtype=np.int32)
    me.polygons.foreach_get("loop_total", lt)
    per_loop = np.repeat(mi, lt)
    cols = np.array([list(colours[i]) + [1.0] for i in range(len(colours))], dtype=np.float32)
    at.data.foreach_set("color", cols[per_loop].reshape(-1))


def join_into(bpy, obs, name, slot_mats):
    """Joins objects (each with its own materials) into one mesh whose material slots are the library slots in
    `slot_mats` order, each face keeping its slot; returns the object and the per-slot colour table of its faces."""
    import bmesh
    bm = bmesh.new()
    colours = {}
    face_slot = []
    face_hex = []
    for ob, slot_of in obs:
        me = ob.data
        tmp = bmesh.new()
        tmp.from_mesh(me)
        nf = len(bm.faces)
        bmesh.ops.transform(tmp, matrix=ob.matrix_world, verts=tmp.verts)
        me2 = bpy.data.meshes.new("t")
        tmp.to_mesh(me2)
        tmp.free()
        bm.from_mesh(me2)
        bm.faces.ensure_lookup_table()
        for p in me2.polygons:
            s, h = slot_of(p.material_index)
            face_slot.append(s)
            face_hex.append(h)
        bpy.data.meshes.remove(me2)
    me = bpy.data.meshes.new(name)
    bm.faces.ensure_lookup_table()
    for i, f in enumerate(bm.faces):
        f.material_index = slot_mats.index(face_slot[i])
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    for s in slot_mats:
        ob.data.materials.append(bpy.data.materials[s])
    return ob, face_hex


def visible_faces(np, ob, dirs=48):
    """Which faces a ray from outside can reach: from each face's centre, a fan of directions over its normal's
    hemisphere; a face is seen when any ray leaves the model unhit. Returns a bool array."""
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    tree = BVHTree.FromBMesh(bm)
    gold = math.pi * (3.0 - math.sqrt(5.0))
    fan = []
    for k in range(dirs):
        z = 1.0 - 2.0 * (k + 0.5) / dirs
        r = math.sqrt(max(0.0, 1.0 - z * z))
        fan.append(Vector((math.cos(gold * k) * r, math.sin(gold * k) * r, z)))
    seen = np.zeros(len(bm.faces), dtype=bool)
    for i, f in enumerate(bm.faces):
        n = f.normal
        c = f.calc_center_median()
        # a face's own two sides: a panel seen from behind still shows (the source has single sided shells)
        for d in fan:
            if abs(d.dot(n)) < 0.05:
                continue
            # a coincident copy of the face (the sources double some shells: a tyre's two halves, a tank's skin) is
            # stepped through: a hit within 5 mm of the centre is passed and the ray goes on from it
            o = c + d * 0.0015
            free = False
            for _ in range(4):
                hit = tree.ray_cast(o, d, 8.0)
                if hit[0] is None:
                    free = True
                    break
                if (hit[0] - c).length > 0.005:
                    break
                o = hit[0] + d * 0.0015
            if free:
                seen[i] = True
                break
    bm.free()
    return seen


def coincident_faces(np, ob, tol=0.0015):
    """The faces that repeat an earlier face (every corner within `tol` of one of its corners, either winding): the
    sources' doubled shells. Returns a bool array (True: a repeat, to delete)."""
    from mathutils.kdtree import KDTree
    me = ob.data
    n = len(me.polygons)
    cen = np.empty(n * 3)
    me.polygons.foreach_get("center", cen)
    cen = cen.reshape(-1, 3)
    kd = KDTree(n)
    for i in range(n):
        kd.insert(cen[i], i)
    kd.balance()
    co = np.empty(len(me.vertices) * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    corners = [co[list(p.vertices)] for p in me.polygons]
    rep = np.zeros(n, dtype=bool)
    for i in range(n):
        if rep[i]:
            continue
        for (_, j, dist) in kd.find_range(cen[i], tol):
            if j <= i or rep[j] or len(corners[j]) != len(corners[i]):
                continue
            a, b = corners[i], corners[j]
            d = np.linalg.norm(a[:, None, :] - b[None, :, :], axis=2).min(axis=1)
            if d.max() < tol:
                rep[j] = True
    return rep


def delete_faces(np, ob, keep):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bm.faces.ensure_lookup_table()
    gone = [f for i, f in enumerate(bm.faces) if not keep[i]]
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    bm.to_mesh(ob.data)
    bm.free()


def face_areas(np, ob):
    a = np.empty(len(ob.data.polygons))
    ob.data.polygons.foreach_get("area", a)
    return a


def meshopt_cut(bpy, np, base, target, name, far=False):
    """`base` cut to `target` triangles by tools/assets/meshopt_cut.mjs (meshoptimizer: the attribute aware simplify,
    small loose pieces pruned while the error allows, the slot borders kept): a new object with the base's slots."""
    import subprocess
    import tempfile
    me = base.data
    me.calc_loop_triangles()
    t = len(me.loop_triangles)
    tv = np.empty(t * 3, dtype=np.int64)
    me.loop_triangles.foreach_get("vertices", tv)
    tm = np.empty(t, dtype=np.int64)
    me.loop_triangles.foreach_get("material_index", tm)
    keys = tv * 8 + np.repeat(tm, 3)
    uniq, inv = np.unique(keys, return_inverse=True)
    vi = uniq // 8
    sl = uniq % 8
    co = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    nr = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get("normal", nr)
    nr = nr.reshape(-1, 3)
    k = 3 + len(SLOTS)
    attrs = np.zeros((len(uniq), k), dtype=np.float32)
    attrs[:, :3] = nr[vi]
    attrs[np.arange(len(uniq)), 3 + sl] = 1.0
    d = tempfile.mkdtemp(prefix="tw_cut_")
    src, dst = os.path.join(d, "in.bin"), os.path.join(d, "out.bin")
    with open(src, "wb") as f:
        f.write(np.array([len(uniq), t, k], dtype=np.int32).tobytes())
        f.write(co[vi].astype(np.float32).tobytes())
        f.write(attrs.tobytes())
        f.write(inv.astype(np.int32).tobytes())
    r = subprocess.run([JOB["node"], CUT_SCRIPT, src, dst, str(int(target))] + (["--far"] if far else []),
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError("meshopt_cut: %s" % r.stderr[-800:])
    CUTS.append([name, json.loads(r.stdout.strip().splitlines()[-1])])
    idx = np.fromfile(dst, dtype=np.int32).reshape(-1, 3)
    os.remove(src)
    os.remove(dst)
    os.rmdir(d)
    used, tri = np.unique(idx, return_inverse=True)
    tri = tri.reshape(-1, 3)
    new = bpy.data.meshes.new(name)
    new.from_pydata([tuple(c) for c in co[vi[used]].tolist()], [], [tuple(x) for x in tri.tolist()])
    new.polygons.foreach_set("material_index", sl[used][tri[:, 0]].astype(np.int32))
    for m in me.materials:
        new.materials.append(m)
    new.update()
    ob = bpy.data.objects.new(name, new)
    bpy.context.scene.collection.objects.link(ob)
    return ob


CUT_SCRIPT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "meshopt_cut.mjs")
CUTS = []
JOB = {}


REBUILT = ("spokes", "tyre", "disc")


def spoke_wheels(np, parts):
    """The parts whose low is rebuilt (spokes, tyres, discs): per part its role, slot, centre, outer and inner radius
    about the axle (the model's x), and width."""
    out = []
    for ob, slot, hexc, role in parts:
        if role not in REBUILT:
            continue
        n = len(ob.data.vertices)
        co = np.empty(n * 3)
        ob.data.vertices.foreach_get("co", co)
        co = co.reshape(-1, 3)
        lo, hi = co.min(axis=0), co.max(axis=0)
        c = (lo + hi) * 0.5
        rad = np.hypot(co[:, 1] - c[1], co[:, 2] - c[2])
        # a tyre or disc is rebuilt from its round piece only (a source may hold a tread arc as its own object; the
        # high keeps it)
        if role != "spokes" and abs((hi[1] - lo[1]) - (hi[2] - lo[2])) > 0.05 * max(hi[1] - lo[1], hi[2] - lo[2]):
            continue
        out.append({"role": role, "slot": slot, "c": c, "r": float(max(hi[1] - lo[1], hi[2] - lo[2]) * 0.5),
                    "rin": float(np.percentile(rad, 1.0)), "w": float(hi[0] - lo[0]), "axis": None})
    return out


def lathe_mesh(bpy, items, segs, prof, name):
    """The rebuilt tyres and discs: a tyre is a ring of rounded section (outer radius r, inner rin, width w), a disc a
    flat ring 4 mm thick from its hub hole to its rim; `segs` round the axle, `prof` points round a tyre's section."""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    for it in items:
        c = Vector(it["c"])
        ax = Vector(it.get("axis") or (1.0, 0.0, 0.0)).normalized()
        u = Vector((0.0, 1.0, 0.0))
        u = (u - ax * u.dot(ax)).normalized()
        v = ax.cross(u)
        if it["role"] == "tyre":
            mid = (it["r"] + it["rin"]) * 0.5
            hh = (it["r"] - it["rin"]) * 0.5
            hw = it["w"] * 0.5
            # a squared oval: the tread flat across, the walls round
            sec = []
            for k in range(prof):
                t = 2.0 * math.pi * k / prof
                ct, st = math.cos(t), math.sin(t)
                sec.append((mid + hh * math.copysign(abs(ct) ** 0.6, ct), hw * math.copysign(abs(st) ** 0.6, st)))
        else:
            hw = 0.002
            sec = [(it["r"], -hw), (it["r"], hw), (it["rin"], hw), (it["rin"], -hw)]
        rings = []
        for j in range(segs):
            a = 2.0 * math.pi * j / segs
            dirv = u * math.cos(a) + v * math.sin(a)
            rings.append([bm.verts.new(c + dirv * rr + ax * xx) for rr, xx in sec])
        m = len(sec)
        for j in range(segs):
            r0, r1 = rings[j], rings[(j + 1) % segs]
            for k in range(m):
                bm.faces.new((r0[k], r0[(k + 1) % m], r1[(k + 1) % m], r1[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def spokes_mesh(bpy, wheels, count, sides, name):
    """Thin tubes from the hub to the rim of each spoked wheel, alternately to the hub's two flanges (the laced
    pattern's two cones); 2.2 mm round."""
    import bmesh
    from mathutils import Vector
    bm = bmesh.new()
    for w in [w for w in wheels if w["role"] == "spokes"]:
        c = Vector(w["c"])
        # the wheel's plane: the axle along the model's x (the leaned wheel's axle is turned by the lean)
        ax = Vector(w.get("axis") or (1.0, 0.0, 0.0)).normalized()
        u = Vector((0.0, 1.0, 0.0))
        u = (u - ax * u.dot(ax)).normalized()
        v = ax.cross(u)
        for k in range(count):
            t = 2.0 * math.pi * (k + 0.5) / count
            side = -1.0 if k % 2 else 1.0
            hub = c + ax * side * w["w"] * 0.18 + (u * math.cos(t + 0.35) + v * math.sin(t + 0.35)) * 0.045
            rim = c + (u * math.cos(t) + v * math.sin(t)) * (w["r"] * 0.97)
            tube(bm, hub, rim, 0.0022, 0.0022, sides, cap=False)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def build(bpy, np, kind, job):
    """The normalised, repainted high (written to job['high']) and the three levels of the low (job['out'])."""
    from mathutils import Vector, Matrix
    cfg = dict(KINDS[kind])
    cfg["key"] = kind
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    obs = import_source(bpy, job["src"])
    info = normalise(bpy, np, obs, cfg)
    parts = classify(bpy, np, obs, cfg)
    wheels = spoke_wheels(np, parts)
    # the plates on the upright body (they lean with it)
    parts += plates(bpy, cfg, bvh_of([p[0] for p in parts]))
    # the lean on the side stand: the bike turns about the line of its contact patches (the y axis), its top to its
    # left (-X); then it is grounded again (the tyres' shoulders take the ground)
    lean = Matrix.Rotation(-math.radians(cfg["lean_deg"]), 4, "Y")
    if cfg["lean_deg"]:
        transform_all([p[0] for p in parts], lean)
        for w in wheels:
            w["c"] = list(lean.to_3x3() @ Vector(w["c"]))
            w["axis"] = list(lean.to_3x3() @ Vector((1.0, 0.0, 0.0)))
        v = all_verts(np, [p[0] for p in parts])
        drop = float(v[:, 2].min())
        transform_all([p[0] for p in parts], Matrix.Translation((0, 0, -drop)))
        for w in wheels:
            w["c"][2] -= drop
    if not cfg["lean_deg"]:
        lean = Matrix.Identity(4)
    extra = stand(bpy, cfg, lean)
    spots = helmet_spots(bpy, np, cfg, [p[0] for p in parts + extra], lean)
    for i, c in enumerate(spots):
        extra.append((helmet_mesh(bpy, c, HELMET_R, HELMETS[i], False, "part_helmet_%d" % i), "plastic_moulded", HELMETS[i], "helmet"))
    high_parts = parts + extra
    # the high: every part with its colour material, exported for blender_bake.mjs --high
    for o in sc.collection.objects:
        o.select_set(False)
    for p in high_parts:
        p[0].select_set(True)
    export(bpy, job["high"], selection=True, colours=False)
    v = all_verts(np, [p[0] for p in high_parts])
    lo, hi = v.min(axis=0), v.max(axis=0)
    high_tris = sum(tris_of(p[0]) for p in high_parts)

    # the low's slot materials
    for s in SLOTS:
        if s not in bpy.data.materials:
            m = bpy.data.materials.new(s)
            m.use_nodes = True
    colours_by_hex = {}
    levels = []
    stats = {}
    # LOD0's base: every source part welded and cut to PART_CAP, joined, its hidden faces removed (before the budget
    # cut, so the budget is spent where it shows), then decimated to the budget less the parts built here
    keep = []
    for ob, slot, hexc, role in parts:
        if role in REBUILT + ("nolow", "helmet", "keep") or size_of(np, ob) < DROP_M:
            continue
        t = tris_of(ob)
        cp = decimated_copy(bpy, ob, min(1.0, PART_CAP / float(max(t, 1))), "lowpart")
        mats = [(m["slot"], m["hex"]) for m in ob.data.materials]
        keep.append((cp, (lambda mats: (lambda i: mats[min(i, len(mats) - 1)]))(mats)))
    base, _ = join_into(bpy, keep, "%s_base" % kind, SLOTS)
    for cp, _ in keep:
        bpy.data.objects.remove(cp, do_unlink=True)
    stats["joined"] = tris_of(base)
    # whole loose pieces only are dropped, never single faces (a face cut leaves open shards the collapse cannot
    # reduce): pieces under ISLAND_M (bolts, nuts, the speedometer's figures; the bake keeps them from the high), the
    # second of two coincident shells (the sources double some skins), and pieces no ray from outside reaches (the
    # engine's insides, the inner faces of the tank)
    twin = coincident_faces(np, base)
    seen = visible_faces(np, base)
    area = face_areas(np, base)
    keep = np.ones(len(base.data.polygons), dtype=bool)
    drops = {"small": 0, "twin": 0, "hidden": 0}
    for g, e in islands(base):
        g = np.array(g)
        why = None
        if e < ISLAND_M:
            why = "small"
        elif twin[g].mean() > 0.8:
            why = "twin"
        elif area[g][seen[g]].sum() < 0.03 * area[g].sum():
            why = "hidden"
        if why:
            keep[g] = False
            drops[why] += 1
    delete_faces(np, base, keep)
    stats["dropped_pieces"] = drops
    stats["kept"] = tris_of(base)
    for lod in range(3):
        target = BUDGET[kind][lod]
        add = []
        if lod == 0 and any(w["role"] == "spokes" for w in wheels):
            add.append((spokes_mesh(bpy, wheels, 40, 3, "spokes"), "metal_galvanised"))
        if lod < 2:
            for i, c in enumerate(spots):
                add.append((helmet_mesh(bpy, c, HELMET_R, HELMETS[i], lod == 1, "helmet"), "plastic_moulded"))
        for role, slot in (("tyre", "plastic_moulded"), ("disc", "metal_galvanised")):
            items = [w for w in wheels if w["role"] == role]
            if items and (role == "tyre" or lod < 2):
                add.append((lathe_mesh(bpy, items, (24, 16, 10)[lod], (8, 6, 4)[lod], role), slot))
        for ob, slot, hexc, role in stand(bpy, cfg, lean, lowres=True) if lod < 2 else []:
            add.append((ob, slot))
        for ob, slot, hexc, role in parts if lod < 2 else []:
            if role == "keep":
                add.append((decimated_copy(bpy, ob, min(1.0, KEEP_TRIS[lod] / float(max(tris_of(ob), 1))), "keep"), slot))
        add_tris = sum(tris_of(a[0]) for a in add)
        if lod < 2:
            # LOD1 is LOD0's base cut further (the same parts, so it never pops to another shape)
            ob = meshopt_cut(bpy, np, base, max(200, target - add_tris), "%s_cut%d" % (kind, lod))
        else:
            # LOD2 (past 70 m, a silhouette): a voxel remesh of the base, closed and joined, cut to the budget; each face
            # takes the slot of the nearest face of the base
            ob = meshopt_cut(bpy, np, base, max(200, target - add_tris), "%s_cut%d" % (kind, lod), far=True)
        if add:
            more, _ = join_into(bpy, [(ob, lambda i, mats=[m.name for m in ob.data.materials]: (mats[i], None))] + [(a[0], (lambda s: (lambda i: (s, None)))(a[1])) for a in add], "%s_LOD%d_x" % (kind, lod), SLOTS)
            for a in add:
                bpy.data.objects.remove(a[0], do_unlink=True)
            bpy.data.objects.remove(ob, do_unlink=True)
            ob = more
        ob.name = "%s_LOD%d" % (kind, lod)
        ob.data.name = ob.name
        tidy_level(ob)
        levels.append(ob)
    bpy.data.objects.remove(base, do_unlink=True)
    # the paint per slot (the low's vertex colours: the look of the slot before the bake; the bake's albedo comes from
    # the high's materials)
    slot_hex = {"metal_painted": cfg["paint"], "metal_painted_dark": BLACK_PAINT, "plastic_moulded": DARK_PLASTIC,
                "metal_galvanised": CHROME, "print_sign": "#d6d4ce"}
    for ob in levels:
        paint(np, ob, [hex_srgb(slot_hex[s]) for s in SLOTS])
    # the high's source parts leave the scene before the low is written
    for p in high_parts:
        bpy.data.objects.remove(p[0], do_unlink=True)
    root = bpy.data.objects.new(kind, None)
    sc.collection.objects.link(root)
    for ob in levels:
        ob.parent = root
    # the collision box round the body (mirrors and bar ends left out: 92 percent of the width), and the front marker
    v = all_verts(np, levels[:1])
    # the helmets (each on a share of the instances only) stay out of the collision box
    hb = [(np.array(sp["lo"]), np.array(sp["hi"])) for sp in spots]
    for a, b in hb:
        v = v[~np.all((v > a) & (v < b), axis=1)]
    lo0, hi0 = v.min(axis=0), v.max(axis=0)
    size = [float((hi0[0] - lo0[0]) * 0.92), float(hi0[2] - lo0[2]), float(hi0[1] - lo0[1])]
    centre = [float((hi0[0] + lo0[0]) * 0.5), float((hi0[2] + lo0[2]) * 0.5), -float((hi0[1] + lo0[1]) * 0.5)]
    body = bpy.data.objects.new("%s_body" % kind, None)
    sc.collection.objects.link(body)
    body.parent = root
    shape = bpy.data.objects.new("%s_shape" % kind, None)
    sc.collection.objects.link(shape)
    shape.parent = body
    # (Blender space for the empty: the game's centre (x, y, z) is Blender (x, -z, y))
    shape.location = (centre[0], -centre[2], centre[1])
    front = bpy.data.objects.new("front", None)
    sc.collection.objects.link(front)
    front.parent = root
    front.location = (0.0, float(hi0[1]), float(hi0[2]) * 0.6)
    for o in sc.collection.objects:
        o.select_set(True)
    export(bpy, job["out"], selection=True, colours=True)
    tris = [tris_of(o) for o in levels]
    areas = {}
    for p in levels[0].data.polygons:
        s = SLOTS[p.material_index]
        areas[s] = round(areas.get(s, 0.0) + p.area, 4)
    return {"glb": job["out"], "high": job["high"], "tris": tris, "highTris": high_tris, "blender": bpy.app.version_string,
            "lod0_area_by_slot": areas, "box": {"size": size, "centre": centre}, "norm": info, "stats": stats, "cuts": CUTS,
            # VARY's add-on boxes in the game's model space (x, height, -depth): min x, y, z, max x, y, z
            "addons": [[round(float(a[0]), 3), round(float(a[2]), 3), round(float(-b[1]), 3), round(float(b[0]), 3), round(float(b[2]), 3), round(float(-a[1]), 3)] for a, b in hb],
            "bounds": {"min": [round(float(x), 4) for x in lo], "max": [round(float(x), 4) for x in hi]}}


def export(bpy, path, selection=True, colours=False):
    op = bpy.ops.export_scene.gltf
    names = {p.identifier for p in op.get_rna_type().properties}
    kw = dict(filepath=path, export_format="GLB", use_selection=selection, export_yup=True, export_apply=False,
              export_texcoords=True, export_normals=True, export_materials="EXPORT", export_extras=False,
              export_animations=False, export_lights=False, export_cameras=False)
    if colours:
        if "export_vertex_color" in names:
            vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
            kw["export_vertex_color"] = "ACTIVE" if "ACTIVE" in vals else vals[0]
        if "export_colors" in names:
            kw["export_colors"] = True
    else:
        if "export_vertex_color" in names:
            vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
            if "NONE" in vals:
                kw["export_vertex_color"] = "NONE"
    op(**{k: v for k, v in kw.items() if k in names})


if __name__ == "__main__":
    import bpy  # noqa: E402
    import numpy as np  # noqa: E402
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    job = json.load(open(argv[0]))
    JOB.update(job)
    try:
        res = build(bpy, np, job["kind"], job)
    except Exception as e:  # the wrapper reads the reason
        import traceback
        res = {"error": "%s: %s\n%s" % (type(e).__name__, e, traceback.format_exc()[-2500:])}
    with open(job["done"], "w") as f:
        json.dump(res, f)
