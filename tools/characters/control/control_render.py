# P2-707 round 4 control: raw pack garments on the plain MPFB body, MPFB's own fit (add_mhclo_asset, subdiv 0, no
# decimate, no sink, push, drop or shader of ours), MPFB's MAKESKIN material from the .mhmat. Also renders our dressed
# FBX (game/characters/mh_src) with a neutral grey material, so mesh faults and shader faults separate.
# blender -b -P control_render.py -- <job.json>
import json
import math
import sys

import bpy
from mathutils import Vector

from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def macro(settings):
    m = TargetService.get_default_macro_info_dict()
    for k in ('gender', 'age', 'muscle', 'weight', 'height', 'proportions', 'cupsize', 'firmness'):
        if k in settings:
            m[k] = float(settings[k])
    return m


def grey(name, rgb):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    b = mat.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (rgb[0], rgb[1], rgb[2], 1.0)
    b.inputs['Roughness'].default_value = 0.8
    return mat


def stage(out, size=(1600, 900)):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.film_transparent = False
    world = bpy.data.worlds.new('w')
    world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1)
    world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    sc.world = world
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy = 3.5
    sun.data.color = (1.0, 0.95, 0.88)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-35))
    sc.collection.objects.link(sun)
    ground = bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(grey('ground', (0.35, 0.33, 0.31)))
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    cam.data.sensor_fit = 'VERTICAL'
    cam.data.angle = math.radians(62)
    cam.location = (0, -1.5, 0.9)
    d = Vector((0, 0, 0.86)) - cam.location
    cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.collection.objects.link(cam)
    sc.camera = cam
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)


def raw(job, row, textured):
    clear()
    human = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True,
                                      feet_on_ground=True, scale=0.1, macro_detail_dict=macro(row['settings']))
    human.data.materials.clear()
    human.data.materials.append(grey('skin', (0.32, 0.18, 0.11)))
    for g in row['garments']:
        c = HumanService.add_mhclo_asset(g, human, asset_type='Clothes', subdiv_levels=0,
                                         material_type='MAKESKIN' if textured else 'NONE',
                                         set_up_rigging=False, import_subrig=False, import_weights=False)
        if not textured:
            c.data.materials.clear()
            c.data.materials.append(grey('cloth', (0.6, 0.6, 0.6)))
    stage(row['out_' + ('tex' if textured else 'grey')])


def ours(row):
    clear()
    bpy.ops.import_scene.fbx(filepath=row['fbx'])
    for o in bpy.data.objects:
        if o.type == 'MESH':
            # slot rides in the colour's red as slot/16: skin 0
            me = o.data
            skin = grey('skin', (0.32, 0.18, 0.11))
            cloth = grey('cloth', (0.6, 0.6, 0.6))
            names = [m.name if m else '' for m in me.materials]
            me.materials.clear()
            me.materials.append(skin)
            me.materials.append(cloth)
            for p in me.polygons:
                p.material_index = 0 if 'skin' in (names[p.material_index] if p.material_index < len(names) else '') or p.material_index >= len(names) else 1
    stage(row['out_ours'])


def main():
    job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
    for row in job['rows']:
        if row.get('garments'):
            raw(job, row, True)
            raw(job, row, False)
        if row.get('fbx'):
            ours(row)
        print('CONTROL_DONE', row['id'], flush=True)


main()
