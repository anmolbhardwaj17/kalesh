# The wear states of a bake at 3 m (P2-826; tools/assets/blender_bake.mjs --wear --preview runs it):
#   blender -b --factory-startup -P tools/assets/wear_preview_blender.py -- <job.json>   {kind, baked, out, states, normal}
# The baked LOD0 with one state's albedo and roughness and the baked normal map, on a grey footpath under a raking
# mid-afternoon sun and an open sky, seen from 3 m at standing eye height (1.6 m) from the side that faces the road
# (glTF -Z, Blender +Y). One render a state: <out>/wear_<state>_3m.png (the Node side puts them on one sheet). Cycles.
import bpy
import json
import math
import sys

ARGS = sys.argv[sys.argv.index("--") + 1:]
JOB = json.load(open(ARGS[0]))


def lod0(path):
    bpy.ops.import_scene.gltf(filepath=path)
    keep = None
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o.name.lower().endswith("_lod0") and keep is None:
            keep = o
    for o in list(bpy.data.objects):
        if o.type == "MESH" and o is not keep:
            o.hide_render = True
    mw = keep.matrix_world.copy()
    keep.parent = None
    keep.matrix_world = mw
    return keep


def state_material(name, albedo, rough, normal, uv_name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    uv = nt.nodes.new("ShaderNodeUVMap")
    uv.uv_map = uv_name

    def tex(path, colour):
        t = nt.nodes.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(path, check_existing=True)
        t.image.colorspace_settings.name = "sRGB" if colour else "Non-Color"
        nt.links.new(uv.outputs["UV"], t.inputs["Vector"])
        return t

    nt.links.new(tex(albedo, True).outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(tex(rough, False).outputs["Color"], bsdf.inputs["Roughness"])
    nm = nt.nodes.new("ShaderNodeNormalMap")
    nm.uv_map = uv_name
    nt.links.new(tex(normal, False).outputs["Color"], nm.inputs["Color"])
    nt.links.new(nm.outputs["Normal"], bsdf.inputs["Normal"])
    bsdf.inputs["Metallic"].default_value = 0.0
    return m


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 64
    try:
        sc.cycles.use_denoising = True
    except Exception:
        pass
    sc.render.resolution_x = 1200
    sc.render.resolution_y = 900
    vt = [i.identifier for i in sc.view_settings.bl_rna.properties["view_transform"].enum_items]
    sc.view_settings.view_transform = "AgX" if "AgX" in vt else "Standard"

    ob = lod0(JOB["baked"])
    for p in ob.data.polygons:
        p.use_smooth = True
    bb = [ob.matrix_world @ v.co for v in ob.data.vertices]
    lo = [min(v[k] for v in bb) for k in range(3)]
    hi = [max(v[k] for v in bb) for k in range(3)]
    cx, cy = (lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2
    width = hi[0] - lo[0]
    tall = hi[2] - lo[2]

    gm = bpy.data.meshes.new("ground")
    gm.from_pydata([(-8, -8, 0), (8, -8, 0), (8, 8, 0), (-8, 8, 0)], [], [(0, 1, 2, 3)])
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
    # 32 degrees up, from the camera's front left (the camera stands on +Y looking to -Y)
    so.rotation_euler = (math.radians(58), 0, math.radians(180 - 40))
    world = bpy.data.worlds.new("sky")
    sc.world = world
    if world.node_tree is None:
        world.use_nodes = True
    bgn = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bgn.inputs["Color"].default_value = (0.55, 0.62, 0.75, 1)
    bgn.inputs["Strength"].default_value = 0.6

    dist = 3.0
    eye = 1.6
    cam = bpy.data.cameras.new("cam")
    # the lens that fits the prop's width with a margin at 3 m (50 mm at most: a bollard fills the frame the way it
    # does at 3 m in the game, a 2.8 m handcart needs a wider one)
    half = math.atan(max(width, tall * 1.33) * 0.65 / dist)
    cam.lens = min(50.0, 18.0 / math.tan(half))
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    look_z = lo[2] + tall * 0.45
    co.location = (cx, cy + dist, eye)
    pitch = math.atan2(eye - look_z, dist)
    co.rotation_euler = (math.radians(90) - pitch, 0, math.radians(180))

    for state, files in JOB["states"].items():
        # the atlas is the first UV map (`bake` in the bake; a glTF round trip renames it UVMap)
        m = state_material("wear_" + state, files["albedo"], files["roughness"], JOB["normal"], ob.data.uv_layers[0].name)
        for s in ob.material_slots:
            s.material = m
        sc.render.filepath = "%s/wear_%s_3m.png" % (JOB["out"], state)
        bpy.ops.render.render(write_still=True)


main()
