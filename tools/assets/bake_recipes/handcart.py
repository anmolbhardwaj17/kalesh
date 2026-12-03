# High mesh recipe of handcart (P2-826; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh (game/world/props/kinds/handcart.gd) is a thela: a deck of seven planks on two green beams that run on
# as handles, side rails, cross bearers, two iron wheels with spokes, a prop leg and two jute sacks. No CC0 or CC-BY
# model of an Indian thela fits it (searched 2026-12-03: Poly Haven models "cart", "wheel", "trolley": only a tool cart,
# an industrial storage cart, a welding cart and rusted rims, none a flat-deck handcart; ambientCG 3D models "cart":
# none), and a bake needs a high that matches the game mesh, so the high is the game mesh itself with every arris
# rounded the way sawn wood and painted iron wear: welded into closed parts, a 4 mm bevel on every edge sharper than
# 30 degrees (three segments, so the curvature bake sees a rounded arris, not a crease), then one simple subdivision
# for density. No carved relief: the wear (P2-826) comes from the baked curvature, occlusion and position maps
# coloured by CC0 scans (P2-826).
# Blender space (the glTF importer's): +Z up.
WELD_M = 0.0005
BEVEL_M = 0.004
BEVEL_SEGMENTS = 3
BEVEL_ANGLE_DEG = 30.0


def build(bpy, np, lod0s):
    return rounded(bpy, lod0s, "handcart_high", WELD_M, BEVEL_M, BEVEL_SEGMENTS, BEVEL_ANGLE_DEG)


def rounded(bpy, lod0s, name, weld_m, bevel_m, segments, angle_deg):
    """The game mesh welded, every arris over `angle_deg` rounded by `bevel_m` in `segments`, then one simple
    subdivision for density (barricade_water_red.py uses it too)."""
    import bmesh
    import math

    src = lod0s[0]
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=weld_m)
    me = bpy.data.meshes.new(name + "_base")
    bm.to_mesh(me)
    bm.free()
    for p in me.polygons:
        p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    ob.matrix_world = src.matrix_world.copy()
    bev = ob.modifiers.new("bevel", "BEVEL")
    bev.width = bevel_m
    bev.segments = segments
    bev.limit_method = "ANGLE"
    bev.angle_limit = math.radians(angle_deg)
    bev.harden_normals = False
    if hasattr(bev, "clamp_overlap"):
        bev.clamp_overlap = True
    sub = ob.modifiers.new("subd", "SUBSURF")
    sub.subdivision_type = "SIMPLE"
    sub.levels = 1
    sub.render_levels = 1
    dg = bpy.context.evaluated_depsgraph_get()
    high = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = high
    bpy.data.meshes.remove(me)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob
