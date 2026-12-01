# Our pipeline, one step at a time, grey render after each (P2-707 round 4 control).
import json, sys, os, math
import bpy
from mathutils import Vector
src = open('/Users/apple/Desktop/code/kalesh/tools/characters/mh_dress_blender.py').read()
src = src[:src.rstrip().rfind('main()')]
ns = {'__name__': 'mhd'}
exec(compile(src, 'mh_dress_blender.py', 'exec'), ns)
ctl = {}
exec(compile(open(os.path.join(os.path.dirname(__file__), 'control_render.py')).read().replace('\nmain()\n', '\n'), 'c', 'exec'), ctl)
job = json.load(open(sys.argv[sys.argv.index('--') + 1]))
HS = ns['HumanService']
for row in job['rows']:
    gs = []
    for g in row['garments']:
        g = dict(g)
        if g.get('tris') or g.get('drop'):
            g = ns['decimate_part'](g, job['dir'])
        gs.append(g)
    for stage in row['stages']:
        human, rig = ns['recreate'](row['settings'])
        human.data.materials.clear(); human.data.materials.append(ctl['grey']('skin', (0.32, 0.18, 0.11)))
        clothes = []
        for g in gs:
            c = HS.add_mhclo_asset(g['mhclo'], human, asset_type='Clothes', subdiv_levels=0, material_type='NONE', set_up_rigging=False, import_subrig=False, import_weights=False)
            c['kalesh_slot'] = g['slot']; c['kalesh_id'] = g['id']
            if 'layer' in g: c['kalesh_layer'] = g['layer']
            if 'hems' in stage: ns['smooth_hems'](c)
            if 'push' in stage: ns['push'](c, g['slot'], human)
            c.data.materials.clear(); c.data.materials.append(ctl['grey']('cloth', (0.6, 0.6, 0.6)))
            clothes.append(c)
        if 'tuck' in stage: ns['tuck'](clothes)
        if 'flare' in stage: ns['flare'](clothes)
        ctl['stage'](os.path.join(job['dir'], '%s_%s.png' % (row['id'], '+'.join(stage) or 'fit')))
        print('STAGE_DONE', row['id'], stage, flush=True)
