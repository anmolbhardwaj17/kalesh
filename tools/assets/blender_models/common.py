# Shared helpers of the Blender model scripts (P2-836, tools/assets/blender_model.mjs runs a kind's script):
#   blender -b --factory-startup -P tools/assets/blender_models/<kind>.py -- <out.glb>
# A script builds the game mesh of a kind in Blender: <kind>_LOD0.. meshes (one material slot per library material,
# named after its game/data/materials.json id), a <kind>-convcolonly collision hull and an empty `front` on the model's
# front, then exports one glb with +Y up. Blender space here: +Z up, the model's front toward +Y (the glTF export
# turns +Y into -Z, the game's front). Vertex colours hold the paint as raw sRGB values (the bake's convention:
# tools/assets/bake_blender.py colour_attribute_material reads them back with a gamma of 2.2).
import math
import os
import sys

import bpy


def out_path():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    if not args:
        raise SystemExit("usage: blender -b --factory-startup -P <script> -- <out.glb>")
    return args[0]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def hex_srgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4))


class Builder:
    """Collects vertices, faces, a material slot and a raw sRGB colour per face for one mesh."""

    def __init__(self):
        self.v = []
        self.f = []
        self.fmat = []
        self.fcol = []
        self.fsmooth = []
        self.mats = []

    def slot(self, name):
        if name not in self.mats:
            self.mats.append(name)
        return self.mats.index(name)

    def add(self, verts, faces, mat, col, smooth):
        base = len(self.v)
        self.v.extend(verts)
        s = self.slot(mat)
        for fc in faces:
            self.f.append(tuple(base + i for i in fc))
            self.fmat.append(s)
            self.fcol.append(col)
            self.fsmooth.append(smooth)

    def lathe(self, prof, seg, mat, col, phase=0.0):
        """A surface of revolution about +Z: prof is [(radius, z)] from the bottom up; open at both ends."""
        verts = []
        for r, z in prof:
            for j in range(seg):
                a = phase + 2.0 * math.pi * j / seg
                verts.append((r * math.cos(a), r * math.sin(a), z))
        faces = []
        for k in range(len(prof) - 1):
            a0 = k * seg
            b0 = (k + 1) * seg
            for j in range(seg):
                j2 = (j + 1) % seg
                faces.append((a0 + j, a0 + j2, b0 + j2, b0 + j))
        self.add(verts, faces, mat, col, True)

    def box(self, x0, x1, y0, y1, z0, z1, mat, col, skip=()):
        """An axis box; skip names faces left out where another part covers them: 'bottom', 'top', '-x', '+x', '-y', '+y'."""
        v = [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0), (x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)]
        faces = {"bottom": (0, 3, 2, 1), "top": (4, 5, 6, 7), "-y": (0, 1, 5, 4), "+x": (1, 2, 6, 5),
                 "+y": (2, 3, 7, 6), "-x": (3, 0, 4, 7)}
        self.add(v, [fc for k, fc in faces.items() if k not in skip], mat, col, False)

    def quad(self, p0, p1, p2, p3, mat, col):
        self.add([p0, p1, p2, p3], [(0, 1, 2, 3)], mat, col, False)

    def make(self, name, mats):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        me.update()
        for n in self.mats:
            me.materials.append(mats[n])
        me.polygons.foreach_set("material_index", self.fmat)
        me.polygons.foreach_set("use_smooth", self.fsmooth)
        attr = me.color_attributes.new("paint", "FLOAT_COLOR", "CORNER")
        cols = []
        for p in me.polygons:
            c = self.fcol[p.index]
            for _ in p.loop_indices:
                cols.extend((c[0], c[1], c[2], 1.0))
        attr.data.foreach_set("color", cols)
        me.color_attributes.active_color = attr
        if hasattr(me, "set_sharp_from_angle"):
            me.set_sharp_from_angle(angle=math.radians(40))
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        return ob


def materials(names):
    out = {}
    for n in names:
        m = bpy.data.materials.new(n)
        m.use_nodes = True
        out[n] = m
    return out


def hull(name, pts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata(pts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def front(at):
    e = bpy.data.objects.new("front", None)
    e.location = at
    bpy.context.scene.collection.objects.link(e)
    return e


def export(path):
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    op = bpy.ops.export_scene.gltf
    names = {p.identifier for p in op.get_rna_type().properties}
    kw = dict(filepath=path, export_format="GLB", use_selection=False, export_yup=True, export_apply=True,
              export_texcoords=True, export_normals=True, export_materials="EXPORT", export_extras=False,
              export_animations=False, export_lights=False, export_cameras=False)
    # the paint goes out as COLOR_0 (the option's name and values changed across Blender 4 and 5)
    if "export_vertex_color" in names:
        vals = [i.identifier for i in op.get_rna_type().properties["export_vertex_color"].enum_items]
        kw["export_vertex_color"] = "ACTIVE" if "ACTIVE" in vals else vals[0]
    if "export_colors" in names:
        kw["export_colors"] = True
    op(**{k: v for k, v in kw.items() if k in names})
