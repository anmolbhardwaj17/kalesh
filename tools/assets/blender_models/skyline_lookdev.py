# The look-dev renders of the far skyline marks (P2-1032; tools/assets/blender_models/lotus_temple.py and
# pitampura_tv_tower.py): a fixed sun (40 degrees up, from the south-south-east) and sky, the 18 percent grey ball and a
# six patch colour strip beside the model, Cycles at 24 samples, 960 by 540; one PNG per view into out_dir.
import math
import os

import bpy
import mathutils


def render(out_dir, ob, views, chart_at):
    """views: {name: (camera position, target, field of view in degrees)}; chart_at: the grey ball's (x, y)."""
    sc = bpy.context.scene
    try:
        sc.render.engine = "CYCLES"
        sc.cycles.samples = 24
        sc.cycles.device = "CPU"
    except (TypeError, AttributeError):
        pass
    sc.render.resolution_x, sc.render.resolution_y = 960, 540
    sc.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("w")
    sc.world = world
    world.use_nodes = True
    bg = next(n for n in world.node_tree.nodes if n.type == "BACKGROUND")
    bg.inputs[0].default_value = (0.62, 0.68, 0.78, 1.0)
    bg.inputs[1].default_value = 0.9
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 4.0
    so = bpy.data.objects.new("sun", sun)
    so.rotation_euler = (math.radians(40), 0, math.radians(150))
    sc.collection.objects.link(so)
    # the paint as the material's base colour (the vertex colour attribute)
    for m in ob.data.materials:
        nt = m.node_tree
        bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
        ca = nt.nodes.new("ShaderNodeVertexColor")
        ca.layer_name = "paint"
        gam = nt.nodes.new("ShaderNodeGamma")
        gam.inputs[1].default_value = 2.2
        nt.links.new(ca.outputs[0], gam.inputs[0])
        nt.links.new(gam.outputs[0], bsdf.inputs["Base Color"])
        bsdf.inputs["Roughness"].default_value = 0.6
    # ground, grey ball, colour strip
    bpy.ops.mesh.primitive_plane_add(size=4000, location=(0, 0, -0.5))
    gm = bpy.data.materials.new("ground")
    gm.use_nodes = True
    next(n for n in gm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.16, 0.2, 0.09, 1)
    bpy.context.object.data.materials.append(gm)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=2.0, location=(chart_at[0], chart_at[1], 1.5))
    bm = bpy.data.materials.new("grey18")
    bm.use_nodes = True
    next(n for n in bm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (0.18, 0.18, 0.18, 1)
    bpy.context.object.data.materials.append(bm)
    for i, c in enumerate([(0.9, 0.9, 0.9), (0.45, 0.45, 0.45), (0.05, 0.05, 0.05), (0.6, 0.1, 0.08), (0.1, 0.35, 0.1), (0.1, 0.15, 0.5)]):
        bpy.ops.mesh.primitive_cube_add(size=1.4, location=(chart_at[0] + 4 + i * 1.6, chart_at[1] - 2, 0.2))
        cm = bpy.data.materials.new(f"chart{i}")
        cm.use_nodes = True
        next(n for n in cm.node_tree.nodes if n.type == "BSDF_PRINCIPLED").inputs["Base Color"].default_value = (*c, 1)
        bpy.context.object.data.materials.append(cm)
    cam = bpy.data.cameras.new("cam")
    co = bpy.data.objects.new("cam", cam)
    sc.collection.objects.link(co)
    sc.camera = co
    os.makedirs(out_dir, exist_ok=True)
    for name, (pos, tgt, fov) in views.items():
        co.location = pos
        dvec = mathutils.Vector(tgt) - mathutils.Vector(pos)
        co.rotation_euler = dvec.to_track_quat("-Z", "Y").to_euler()
        cam.angle = math.radians(fov)
        cam.clip_end = 10000
        sc.render.filepath = os.path.join(out_dir, f"{name}.png")
        bpy.ops.render.render(write_still=True)
        print(f"lookdev {name}: {sc.render.filepath}")
