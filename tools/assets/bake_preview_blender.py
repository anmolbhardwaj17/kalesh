# Side by side preview of a bake (P2-823; tools/assets/blender_bake.mjs --preview runs it):
#   blender -b --factory-startup -P tools/assets/bake_preview_blender.py -- <job.json>   {kind, code, baked, out}
# The game mesh as the code made it (LOD0, its paint from the vertex colours, no maps) on the left and the baked model
# (LOD0 with its albedo and normal map) on the right, on a grey footpath under a raking noon-to-afternoon sun and an open
# sky, framed from 3 m and from 1.5 m at standing eye height. Cycles, so the relief reads as the real light would show
# it; the game's own library surface is not in this view (the look-dev stage, P2-830, judges that).
import bpy
import json
import math
import sys

ARGS = sys.argv[sys.argv.index("--") + 1:]
JOB = json.load(open(ARGS[0]))


def lod0_of(path, dx, name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    keep = None
    for o in new:
        if o.type == "MESH" and o.name.lower().endswith("_lod0") and keep is None:
            keep = o
    for o in new:
        if o is not keep and o.type == "MESH":
            o.hide_render = True
    mw = keep.matrix_world.copy()
    keep.parent = None
    keep.matrix_world = mw
    keep.location.x += dx
    keep.name = name
    return keep


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 96
    try:
        sc.cycles.use_denoising = True
    except Exception:
        pass
    sc.render.resolution_x = 1600
    sc.render.resolution_y = 1000
    sc.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items] else "Standard"

    code = lod0_of(JOB["code"], -0.2, "code_mesh")
    mat = bpy.data.materials.new("code_paint")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    if len(code.data.color_attributes):
        ca = nt.nodes.new("ShaderNodeVertexColor")
        ca.layer_name = code.data.color_attributes[0].name
        nt.links.new(ca.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.8
    for s in code.material_slots:
        s.material = mat
    for p in code.data.polygons:
        p.use_smooth = True
    baked = lod0_of(JOB["baked"], 0.2, "baked_mesh")
    for s in baked.material_slots:
        b = next((n for n in s.material.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
        if b:
            b.inputs["Roughness"].default_value = 0.8

    gm = bpy.data.meshes.new("ground")
    gm.from_pydata([(-6, -6, 0), (6, -6, 0), (6, 6, 0), (-6, 6, 0)], [], [(0, 1, 2, 3)])
    g = bpy.data.objects.new("ground", gm)
    sc.collection.objects.link(g)
    gmat = bpy.data.materials.new("footpath")
    gmat.use_nodes = True
    gb = next(n for n in gmat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    gb.inputs["Base Color"].default_value = (0.22, 0.21, 0.2, 1)
    gb.inputs["Roughness"].default_value = 0.95
    gm.materials.append(gmat)

    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 4.0
    sun.angle = math.radians(0.6)
    so = bpy.data.objects.new("sun", sun)
    sc.collection.objects.link(so)
    # 32 degrees up, from the front left: raking enough to show relief, as a mid-afternoon Delhi sun does
    so.rotation_euler = (math.radians(58), 0, math.radians(-40))
    world = bpy.data.worlds.new("sky")
    sc.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs["Color"].default_value = (0.55, 0.62, 0.75, 1)
    bg.inputs["Strength"].default_value = 0.6

    cam = bpy.data.cameras.new("cam")
    cam.lens = 50
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    for dist, f in ((3.0, "preview_3m.png"), (1.5, "preview_1m5.png")):
        eye = 1.6 if dist > 2 else 1.3
        co.location = (0.0, -dist, eye)
        dz = 0.4 - eye
        pitch = math.atan2(-dz, dist)
        co.rotation_euler = (math.radians(90) - pitch, 0, 0)
        sc.render.filepath = JOB["out"] + "/" + f
        bpy.ops.render.render(write_still=True)


main()
