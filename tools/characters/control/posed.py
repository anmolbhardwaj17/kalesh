# arms-down control: raw pack with MPFB's own rigging vs our FBX, the upper arms turned 40 deg down (the game's idle)
import sys, os, math, json, bpy
from mathutils import Matrix, Vector
ctl = {}
exec(compile(open(os.path.join(os.path.dirname(__file__), 'control_render.py')).read().replace('\nmain()\n', '\n'), 'c', 'exec'), ctl)
HS = ctl['HumanService']
ANG = math.radians(float(os.environ.get('ARM_DEG', '40')))

def arms_down(arm):
    bpy.context.view_layer.update()
    for pb in arm.pose.bones:
        n = pb.name.lower()
        if not (n.startswith('upperarm') or n in ('leftupperarm', 'rightupperarm')):
            continue
        h = arm.matrix_world @ pb.head
        a = ANG if h.x > 0 else -ANG
        R = Matrix.Translation(h) @ Matrix.Rotation(a, 4, 'Y') @ Matrix.Translation(-h)
        pb.matrix = arm.matrix_world.inverted() @ R @ arm.matrix_world @ pb.matrix
        bpy.context.view_layer.update()

job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
for row in job['rows']:
    if row['id'] not in job.get('only', [row['id']]):
        continue
    ctl['clear']()
    human = HS.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=ctl['macro'](row['settings']))
    rig = HS.add_builtin_rig(human, 'game_engine')
    human.data.materials.clear(); human.data.materials.append(ctl['grey']('skin', (0.32, 0.18, 0.11)))
    for g in row['garments']:
        c = HS.add_mhclo_asset(g, human, asset_type='Clothes', subdiv_levels=0, material_type='NONE', set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=True)
        c.data.materials.clear(); c.data.materials.append(ctl['grey']('cloth', (0.6, 0.6, 0.6)))
    arms_down(rig)
    ctl['stage'](row['out_grey'].replace('_raw_grey', '_raw_posed'))
    if row.get('fbx'):
        ctl['clear']()
        bpy.ops.import_scene.fbx(filepath=row['fbx'])
        for o in bpy.data.objects:
            if o.type == 'MESH':
                o.data.materials.clear(); o.data.materials.append(ctl['grey']('g', (0.6, 0.6, 0.6)))
        arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
        arms_down(arm)
        ctl['stage'](row['out_grey'].replace('_raw_grey', '_ours_posed'))
    print('POSED_DONE', row['id'], flush=True)
