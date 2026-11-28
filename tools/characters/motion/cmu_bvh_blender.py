# P2-727: one CMU BVH (cgspeed MotionBuilder-friendly 2010 release) to an FBX the game imports like a Mixamo clip.
# Run by tools/characters/motion/cmu_build.mjs with headless Blender (never by the game):
#   blender -b --factory-startup --python-exit-code 1 --python cmu_bvh_blender.py -- <in.bvh> <out.fbx> <from s> <to s> [fps]
# The BVH's frame 1 is the converter's T-pose. A copy of the armature takes that pose as its rest, keeps the bones the
# game's profile has (renamed to Mixamo's names so rig/mixamo_bone_map.tres maps them), and copies every kept bone's
# world rotation (and the hips' place) from the capture over [from, to] seconds of motion (120 fps; 0 is the first
# frame after the T-pose). Bones it drops (LHipJoint, RHipJoint, the lower neck, the finger stubs with no data) pass
# their turn to their children through the world copy. Reads only the BVH; writes only out.fbx.
import sys

import bpy

argv = sys.argv[sys.argv.index('--') + 1:]
SRC, OUT = argv[0], argv[1]
T0, T1 = float(argv[2]), float(argv[3])
# the capture's true rate: the converter writes 120 fps into every file, but CMU subjects 141 and 143 (and others of
# the later sessions) were captured at 60 Hz and play twice as fast at 120 (P2-727: a 2.2 m/s walk, a 4.8 m/s jog)
FPS = int(argv[4]) if len(argv) > 4 else 120
# CMU (cgspeed names) -> Mixamo names (the game's profile through mixamo_bone_map.tres)
KEEP = {
    'Hips': 'Hips', 'LowerBack': 'Spine', 'Spine': 'Spine1', 'Spine1': 'Spine2', 'Neck1': 'Neck', 'Head': 'Head',
    'LeftShoulder': 'LeftShoulder', 'LeftArm': 'LeftArm', 'LeftForeArm': 'LeftForeArm', 'LeftHand': 'LeftHand',
    'RightShoulder': 'RightShoulder', 'RightArm': 'RightArm', 'RightForeArm': 'RightForeArm', 'RightHand': 'RightHand',
    'LeftUpLeg': 'LeftUpLeg', 'LeftLeg': 'LeftLeg', 'LeftFoot': 'LeftFoot', 'LeftToeBase': 'LeftToeBase',
    'RightUpLeg': 'RightUpLeg', 'RightLeg': 'RightLeg', 'RightFoot': 'RightFoot', 'RightToeBase': 'RightToeBase',
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_anim.bvh(filepath=SRC, global_scale=0.056444, frame_start=1, use_fps_scale=False,
                        update_scene_fps=True, update_scene_duration=True, rotate_mode='NATIVE',
                        axis_forward='-Z', axis_up='Y')
A = bpy.context.view_layer.objects.active
scene.render.fps = FPS
scene.render.fps_base = 1.0
src_names = {b.name for b in A.data.bones}
missing = [n for n in KEEP if n not in src_names]
if missing:
    raise SystemExit('cmu_bvh_blender: the BVH lacks %s' % missing)
end = int(A.animation_data.action.frame_range[1])
f0 = 2 + int(round(T0 * FPS))
f1 = min(end, 2 + int(round(T1 * FPS)))
if f1 - f0 < 8:
    raise SystemExit('cmu_bvh_blender: cut %s..%s s is outside the clip (%d frames)' % (T0, T1, end))
scene.frame_set(1)

# B: the armature in its T-pose as rest
B = A.copy()
B.data = A.data.copy()
B.animation_data_clear()
B.name = 'Armature'
B.data.name = 'Armature'
scene.collection.objects.link(B)
for pb in B.pose.bones:
    pb.matrix_basis = A.pose.bones[pb.name].matrix_basis.copy()
bpy.ops.object.mode_set(mode='OBJECT')
for o in bpy.context.view_layer.objects:
    o.select_set(False)
B.select_set(True)
bpy.context.view_layer.objects.active = B
bpy.ops.object.mode_set(mode='POSE')
bpy.ops.pose.armature_apply(selected=False)
bpy.ops.object.mode_set(mode='EDIT')
eb = B.data.edit_bones


def kept_parent(b):
    p = b.parent
    while p is not None and p.name not in KEEP:
        p = p.parent
    return p


for b in list(eb):
    if b.name in KEEP:
        b.use_connect = False
        b.parent = kept_parent(b)
for b in list(eb):
    if b.name not in KEEP:
        eb.remove(b)
bpy.ops.object.mode_set(mode='POSE')
for pb in B.pose.bones:
    pb.matrix_basis.identity()
    c = pb.constraints.new('COPY_ROTATION')
    c.target = A
    c.subtarget = pb.name
    c.owner_space = 'WORLD'
    c.target_space = 'WORLD'
    if pb.name == 'Hips':
        c2 = pb.constraints.new('COPY_LOCATION')
        c2.target = A
        c2.subtarget = 'Hips'
        c2.owner_space = 'WORLD'
        c2.target_space = 'WORLD'
bpy.ops.pose.select_all(action='SELECT')
bpy.ops.nla.bake(frame_start=f0, frame_end=f1, step=1, only_selected=False, visual_keying=True,
                 clear_constraints=True, use_current_action=False, bake_types={'POSE'})
act = B.animation_data.action
# the motion starts at frame 1 of the export
for fc in getattr(act, 'fcurves', []):
    for k in fc.keyframe_points:
        k.co.x -= f0 - 1
        k.handle_left.x -= f0 - 1
        k.handle_right.x -= f0 - 1
scene.frame_start = 1
scene.frame_end = f1 - f0 + 1
bpy.ops.object.mode_set(mode='OBJECT')
for b in B.data.bones:
    b.name = 'mixamorig:' + KEEP[b.name]
bpy.data.objects.remove(A, do_unlink=True)
bpy.ops.object.select_all(action='DESELECT')
B.select_set(True)
bpy.context.view_layer.objects.active = B
bpy.ops.export_scene.fbx(filepath=OUT, use_selection=True, object_types={'ARMATURE'}, add_leaf_bones=False,
                         bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False,
                         bake_anim_force_startend_keying=True, bake_anim_simplify_factor=0.0, bake_anim_step=1.0,
                         armature_nodetype='NULL', primary_bone_axis='Y', secondary_bone_axis='X')
print('cmu_bvh_blender: ok %s frames %d..%d (%d keys at %d fps)' % (OUT, f0, f1, f1 - f0 + 1, FPS))
