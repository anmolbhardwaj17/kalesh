# The Blender half of the old city trim sheet (P2-746, tools/assets/trim_bake.mjs runs it headless:
#   blender -b --factory-startup -P tools/assets/trim_bake_blender.py -- <job.json>
# The job names the sheet (size in px, width and height in metres) and its rows (id, top and height in metres). For
# each row this builds the high-detail strip: the row's profile (a cross section, height up the row against how far it
# stands out of the wall) swept along the sheet's width, with the row's own parts (the cornice's brackets, the plinth's
# and the lintel's stone joints, the pipe's collars, the shutter box's seams and rivets) and a fine surface relief
# (chips, worn arrises, grain). Every pattern along the width repeats over the sheet's width, so the sheet tiles
# left to right. The rows stand on one wall plane; the low mesh is a flat plane over the whole sheet, and Cycles bakes
# the high build onto it (selected to active, on the CPU, a fixed seed and sample count: the same job bakes the same
# floats): the tangent space normal (OpenGL, +Y up the sheet) and the ambient occlusion (the row's own hollows and
# the wall it stands on, within `ao_m`). Both are written as raw float32 RGBA (Blender's pixel order: the bottom row
# first) for the Node half, which works out the curvature and the albedo and writes the PNGs.
import bmesh
import bpy
import json
import math
import sys

import numpy as np

ARGS = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
JOB = json.load(open(ARGS[0]))
W = float(JOB["width_m"])
H = float(JOB["height_m"])
SIZE = int(JOB["size"])
# the step along the width (metres): 4 mm, about two texels at 512 px a metre
DX = float(JOB.get("dx", 0.004))
# the strip runs past the sheet's ends so the rays at its left and right edges find it
OVER = 0.12


def h32(*k):
    """A deterministic hash of integers to 0..1."""
    x = 0x811C9DC5
    for v in k:
        x ^= (int(v) & 0xFFFFFFFF)
        x = (x * 0x01000193) & 0xFFFFFFFF
        x ^= x >> 15
        x = (x * 0x2C1B3C6D) & 0xFFFFFFFF
        x ^= x >> 12
    return (x & 0xFFFFFF) / float(0xFFFFFF)


def vnoise(x, t, cell, seed):
    """Value noise in metres, `cell` metres a lattice step, periodic over the sheet's width W along x."""
    n = max(1, int(round(W / cell)))
    c = W / n
    fx = x / c
    fy = t / cell
    ix = math.floor(fx)
    iy = math.floor(fy)
    ux = fx - ix
    uy = fy - iy
    ux = ux * ux * (3 - 2 * ux)
    uy = uy * uy * (3 - 2 * uy)
    a = h32(ix % n, iy, seed)
    b = h32((ix + 1) % n, iy, seed)
    cc = h32(ix % n, iy + 1, seed)
    d = h32((ix + 1) % n, iy + 1, seed)
    return (a * (1 - ux) + b * ux) * (1 - uy) + (cc * (1 - ux) + d * ux) * uy


def fbm(x, t, cell, seed, octaves=3):
    s = 0.0
    a = 0.5
    for o in range(octaves):
        s += a * (vnoise(x, t, cell, seed + o * 17) - 0.5)
        cell *= 0.5
        a *= 0.5
    return s


def joint(x, period, width):
    """1 in a joint (every `period` metres along x, `width` wide), 0 between; soft edged."""
    d = abs(((x + period * 0.5) % period) - period * 0.5)
    return max(0.0, 1.0 - d / width) ** 0.7


# ---------------------------------------------------------------- the profiles (t up the row from its foot, z out)
# Each is a list of (t, z) from the foot (t 0) to the head (t h); both ends at z 0 (the wall).

def p_cornice(h):
    # the old city's lime cornice over a shop front: a fascia band, a cyma, the drip slab standing 0.26 m out, its
    # soffit, the brackets under it (added as parts), a fillet over it
    return [(0.0, 0.0), (0.0, 0.03), (0.08, 0.03), (0.09, 0.05), (0.15, 0.05), (0.18, 0.08), (0.21, 0.12),
            (0.24, 0.18), (0.30, 0.18), (0.30, 0.26), (0.40, 0.26), (0.42, 0.25), (0.44, 0.20), (0.47, 0.14),
            (0.50, 0.10), (0.52, 0.06), (0.54, 0.04), (h, 0.03), (h, 0.0)]


def p_string(h):
    # a string course: a torus between two fillets
    pts = [(0.0, 0.0), (0.0, 0.02), (0.03, 0.02)]
    for k in range(9):
        a = math.pi * k / 8
        pts.append((0.09 - 0.05 * math.cos(a), 0.03 + 0.035 * math.sin(a)))
    pts += [(0.15, 0.02), (h, 0.02), (h, 0.0)]
    return pts


def p_sill(h):
    # a stone sill: the drip groove under the nose, the nose, the top falling to the front (weathering)
    return [(0.0, 0.0), (0.0, 0.065), (0.012, 0.07), (0.02, 0.07), (0.022, 0.058), (0.03, 0.058), (0.032, 0.07),
            (0.07, 0.072), (0.085, 0.07), (0.09, 0.065), (0.12, 0.03), (h, 0.022), (h, 0.0)]


def p_lintel(h):
    # a stone lintel band: chamfered at its foot, a flat face, a fillet at its head
    return [(0.0, 0.0), (0.0, 0.015), (0.025, 0.04), (0.2, 0.04), (0.21, 0.045), (0.225, 0.045), (h, 0.02), (h, 0.0)]


def p_plinth(h):
    # the plinth (kursi): a chamfered top, a flat face of stone courses, a slight batter to the foot
    return [(0.0, 0.0), (0.0, 0.075), (0.02, 0.075), (0.5, 0.065), (0.53, 0.06), (0.56, 0.03), (h, 0.022), (h, 0.0)]


def p_door(h):
    # a door frame (chaukhat) in section across its face: an outer bead, the flat, a sunk groove, the inner rebate
    pts = [(0.0, 0.0), (0.0, 0.03)]
    for k in range(7):
        a = math.pi * k / 6
        pts.append((0.025 - 0.018 * math.cos(a), 0.05 + 0.014 * math.sin(a)))
    pts += [(0.045, 0.05), (0.09, 0.05), (0.095, 0.042), (0.11, 0.042), (0.115, 0.05), (0.17, 0.05), (0.175, 0.03),
            (h, 0.03), (h, 0.0)]
    return pts


def p_window(h):
    # a window frame in section: a rounded outer arris, the flat, a small bead at the glass side
    return [(0.0, 0.0), (0.0, 0.025), (0.006, 0.033), (0.015, 0.036), (0.07, 0.036), (0.075, 0.03), (0.085, 0.03),
            (0.088, 0.036), (0.095, 0.03), (h, 0.02), (h, 0.0)]


def p_shutter_box(h):
    # a rolling shutter's housing: a sheet steel box with a rolled front, its lip and a bottom slot for the shutter
    pts = [(0.0, 0.0), (0.0, 0.16), (0.012, 0.17), (0.03, 0.17), (0.035, 0.16), (0.04, 0.16)]
    for k in range(1, 12):
        a = math.pi * 0.5 * k / 11
        pts.append((0.04 + 0.33 * math.sin(a) * 0.5, 0.16 + 0.07 * math.sin(a)))
    pts += [(0.24, 0.235), (0.34, 0.23), (0.37, 0.22), (0.39, 0.2), (0.40, 0.17), (h, 0.03), (h, 0.0)]
    return pts


def p_coping(h):
    # a parapet coping in cement: drip edges either side, the top weathered both ways (seen from the street, the front
    # drip, the face and the falling top)
    return [(0.0, 0.0), (0.0, 0.05), (0.012, 0.055), (0.03, 0.06), (0.12, 0.06), (0.16, 0.075), (0.2, 0.06),
            (h, 0.03), (h, 0.0)]


def p_pipe(h):
    # a 110 mm rain water pipe on the wall, standing 3 cm off it on its clamps
    r = 0.055
    c = h * 0.5
    pts = [(0.0, 0.0), (c - r - 0.001, 0.0)]
    for k in range(1, 16):
        a = math.pi * k / 16
        pts.append((c - r * math.cos(a), 0.03 + r * math.sin(a)))
    pts += [(c + r + 0.001, 0.0), (h, 0.0)]
    return pts


PROFILES = {
    "cornice": p_cornice, "string_course": p_string, "sill": p_sill, "lintel": p_lintel, "plinth": p_plinth,
    "door_frame": p_door, "window_frame": p_window, "shutter_box": p_shutter_box, "parapet_coping": p_coping,
    "drain_pipe": p_pipe,
}

# the fine relief of each row's stuff (metres): [noise amplitude, noise cell, chip amplitude on the arrises]
RELIEF = {
    "cornice": [0.004, 0.09, 0.012], "string_course": [0.003, 0.07, 0.008], "sill": [0.0025, 0.06, 0.008],
    "lintel": [0.0025, 0.08, 0.008], "plinth": [0.004, 0.08, 0.012], "door_frame": [0.0008, 0.04, 0.002],
    "window_frame": [0.0008, 0.04, 0.002], "shutter_box": [0.0006, 0.12, 0.001], "parapet_coping": [0.003, 0.07, 0.01],
    "drain_pipe": [0.0005, 0.1, 0.0005],
}


def along(rid, x, t, h):
    """The row's own pattern along the width: metres added to z at (x, t) (stone joints, seams, collars, grain)."""
    dz = 0.0
    if rid == "plinth":
        # 1 m blocks in two courses, the joints set off by half a block; 8 mm sunk joints
        upper = t > 0.29
        dz -= 0.008 * joint(x + (0.5 if upper else 0.0), 1.0, 0.008)
        dz -= 0.008 * max(0.0, 1.0 - abs(t - 0.29) / 0.008)
    elif rid == "lintel":
        dz -= 0.006 * joint(x, 0.8, 0.006)
    elif rid == "sill":
        dz -= 0.005 * joint(x, 1.0, 0.005)
    elif rid == "parapet_coping":
        # cast in 0.5 m lengths, cracked here and there
        dz -= 0.004 * joint(x, 0.5, 0.006)
    elif rid == "shutter_box":
        # sheet joins every metre with a lap, a rivet line along the lip
        dz += 0.0015 * joint(x, 1.0, 0.012)
        rv = joint(x + 0.05, 0.1, 0.006) * max(0.0, 1.0 - abs(t - 0.22) / 0.008)
        dz += 0.003 * rv
    elif rid == "drain_pipe":
        # a socket every 2 m, a clamp every metre between
        col = max(0.0, 1.0 - abs(((x + 1.0) % 2.0) - 1.0) / 0.05)
        dz += 0.008 * min(1.0, col * 3.0)
        dz += 0.003 * max(0.0, 1.0 - abs(((x + 0.5) % 1.0) - 0.5) / 0.02)
    elif rid in ("door_frame", "window_frame"):
        # the wood's grain runs along the frame
        dz += 0.0006 * (vnoise(x, t, 0.5, 91) - 0.5) + 0.0004 * (vnoise(x * 0.1, t * 8.0, 0.01, 93) - 0.5)
    return dz


def strip(rid, h, y_top):
    """The swept profile of a row: vertices and quads. y runs up the sheet (Blender), the row's foot at y_top - h."""
    prof = PROFILES[rid](h)
    # subdivide the profile so no segment is longer than 6 mm (the relief needs the vertices)
    dense = [prof[0]]
    for (t0, z0), (t1, z1) in zip(prof, prof[1:]):
        n = max(1, int(math.ceil(math.hypot(t1 - t0, z1 - z0) / 0.006)))
        for k in range(1, n + 1):
            dense.append((t0 + (t1 - t0) * k / n, z0 + (z1 - z0) * k / n))
    # how sharp the section turns at each point (a convex arris chips, a concave corner does not)
    turn = [0.0] * len(dense)
    for i in range(1, len(dense) - 1):
        a = (dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1])
        b = (dense[i + 1][0] - dense[i][0], dense[i + 1][1] - dense[i][1])
        cr = a[0] * b[1] - a[1] * b[0]
        la = math.hypot(*a) * math.hypot(*b)
        turn[i] = -cr / la if la > 1e-12 else 0.0
    amp, cell, chip_a = RELIEF[rid]
    seed = sum(ord(c) for c in rid)
    nx = int(round((W + 2 * OVER) / DX)) + 1
    verts = []
    y0 = y_top - h
    for i in range(nx):
        x = -OVER + i * DX
        for j, (t, z) in enumerate(dense):
            dz = 0.0
            if z > 0.0005:
                dz += amp * fbm(x, t, cell, seed) * 2.0
                dz += along(rid, x, t, h)
                # chips knocked out of the convex arrises (soft: a worn, rounded loss, not a step)
                if turn[j] < -0.2:
                    c = vnoise(x, t, 0.05, seed + 5)
                    dz -= chip_a * max(0.0, c - 0.55) * 2.2
            verts.append((x, y0 + t, max(0.0, z + dz) if z > 0.0005 else z))
    m = len(dense)
    faces = []
    for i in range(nx - 1):
        for j in range(m - 1):
            a = i * m + j
            faces.append((a, a + m, a + m + 1, a + 1))
    return verts, faces


def brackets(h, y_top):
    """The cornice's brackets: a scrolled corbel every half metre under the drip slab."""
    verts = []
    faces = []
    y0 = y_top - h
    # the corbel's side outline (t up from the row's foot, z out), closed
    side = [(0.06, 0.03), (0.06, 0.06), (0.10, 0.08), (0.16, 0.12), (0.22, 0.17), (0.27, 0.22), (0.30, 0.24),
            (0.30, 0.03)]
    for k in range(8):
        xc = 0.25 + 0.5 * k
        for x0, x1 in [(xc - 0.05, xc + 0.05)]:
            base = len(verts)
            for (t, z) in side:
                verts.append((x0, y0 + t, z))
            for (t, z) in side:
                verts.append((x1, y0 + t, z))
            n = len(side)
            faces.append(tuple(base + i for i in range(n))[::-1])
            faces.append(tuple(base + n + i for i in range(n)))
            for i in range(n):
                j = (i + 1) % n
                faces.append((base + i, base + j, base + n + j, base + n + i))
    return verts, faces


def mesh_object(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = int(JOB.get("samples", 64))
    sc.cycles.seed = 0
    sc.cycles.use_denoising = False
    sc.cycles.use_adaptive_sampling = False
    sc.render.threads_mode = "FIXED"
    sc.render.threads = int(JOB.get("threads", 8))
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.light_settings.distance = float(JOB.get("ao_m", 0.3))

    highs = []
    for r in JOB["rows"]:
        y_top = H - float(r["top_m"])
        v, f = strip(r["id"], float(r["h_m"]), y_top)
        highs.append(mesh_object("hi_" + r["id"], v, f))
        if r["id"] == "cornice":
            v, f = brackets(float(r["h_m"]), y_top)
            ob = mesh_object("hi_brackets", v, f)
            # closed solids: every face turned outward (the side outline's winding is not known to be either way)
            bm = bmesh.new()
            bm.from_mesh(ob.data)
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bm.to_mesh(ob.data)
            bm.free()
            for p in ob.data.polygons:
                p.use_smooth = False
            highs.append(ob)
    # the wall the rows stand on (just under them: the rays between the rows end on it)
    highs.append(mesh_object("hi_wall", [(-1, -1, -0.0005), (W + 1, -1, -0.0005), (W + 1, H + 1, -0.0005),
                                         (-1, H + 1, -0.0005)], [(0, 1, 2, 3)]))

    # the low mesh: the sheet, one quad, u across the width and v up it
    low = mesh_object("low", [(0, 0, 0), (W, 0, 0), (W, H, 0), (0, H, 0)], [(0, 1, 2, 3)])
    uv = low.data.uv_layers.new(name="UVMap")
    for loop, co in zip(low.data.loops, [(0, 0), (1, 0), (1, 1), (0, 1)]):
        uv.data[loop.index].uv = co
    mat = bpy.data.materials.new("bake")
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    tex = nodes.new("ShaderNodeTexImage")
    low.data.materials.append(mat)
    for ob in highs:
        mb = bpy.data.materials.new("hi")
        mb.use_nodes = True
        ob.data.materials.append(mb)

    out = {}
    for kind in ("NORMAL", "AO"):
        img = bpy.data.images.new(kind, SIZE, SIZE, alpha=True, float_buffer=True)
        img.colorspace_settings.name = "Non-Color"
        tex.image = img
        nodes.active = tex
        bpy.ops.object.select_all(action="DESELECT")
        for ob in highs:
            ob.select_set(True)
        low.select_set(True)
        bpy.context.view_layer.objects.active = low
        kw = dict(type=kind, use_selected_to_active=True, cage_extrusion=0.4, max_ray_distance=0.8, margin=0,
                  use_clear=True)
        if kind == "NORMAL":
            kw.update(normal_space="TANGENT", normal_r="POS_X", normal_g="POS_Y", normal_b="POS_Z")
        bpy.ops.object.bake(**kw)
        arr = np.empty(SIZE * SIZE * 4, dtype=np.float32)
        img.pixels.foreach_get(arr)
        path = JOB["out"] + "/" + kind.lower() + ".f32"
        arr.tofile(path)
        out[kind.lower()] = path
    with open(JOB["out"] + "/done.json", "w") as f:
        json.dump({"maps": out, "tris": sum(len(o.data.polygons) for o in highs)}, f)


main()
