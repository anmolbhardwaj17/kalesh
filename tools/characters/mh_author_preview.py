# P2-712 preview of authored garments at rest (Workbench, no game): blender -b -P tools/characters/mh_author_preview.py -- <job.json> <out prefix>
# job: {bodies: [manifest settings], garments: [.mhclo paths]}; renders front, side and back three quarter per body.
import bpy, sys, json, math
from mathutils import Vector
from bl_ext.blender_org.mpfb.services.humanservice import HumanService
from bl_ext.blender_org.mpfb.services.targetservice import TargetService
argv = sys.argv[sys.argv.index('--') + 1:]
job = json.load(open(argv[0])); out = argv[1]
for bi, st in enumerate(job['bodies']):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    m = TargetService.get_default_macro_info_dict()
    for k in ('gender','age','muscle','weight','height','proportions'):
        if k in st: m[k] = float(st[k])
    h = HumanService.create_human(mask_helpers=True, detailed_helpers=True, extra_vertex_groups=True, feet_on_ground=True, scale=0.1, macro_detail_dict=m)
    cols = [(0.85,0.82,0.74,1),(0.45,0.44,0.42,1)]
    for i, p in enumerate(job['garments']):
        c = HumanService.add_mhclo_asset(p, h, asset_type='Clothes', subdiv_levels=0, material_type='NONE', set_up_rigging=False, interpolate_weights=False, import_subrig=False, import_weights=False)
        mat = bpy.data.materials.new('g%d'%i); mat.diffuse_color = cols[i]; c.data.materials.clear(); c.data.materials.append(mat)
    sk = bpy.data.materials.new('skin'); sk.diffuse_color=(0.55,0.36,0.25,1); h.data.materials.clear(); h.data.materials.append(sk)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'; sc.display.shading.light='STUDIO'; sc.display.shading.color_type='MATERIAL'
    sc.display.shading.show_cavity = True
    sc.render.resolution_x = 700; sc.render.resolution_y = 1100
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam
    cam.data.lens = 50
    for vi, (az, name) in enumerate([(0,'front'),(90,'side'),(200,'back3q')]):
        a = math.radians(az); d = 3.4
        cam.location = Vector((math.sin(a)*d, -math.cos(a)*d, 0.95))
        cam.rotation_euler = (math.radians(90), 0, a)
        sc.render.filepath = '%s_%d_%s.png' % (out, bi, name)
        bpy.ops.render.render(write_still=True)
