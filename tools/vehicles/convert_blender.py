# Blender side of the car converter (P2-566, tools/vehicles/convert.mjs runs it; never run by hand).
#   blender --background --factory-startup [model.blend] --python-exit-code 1 --python convert_blender.py -- <job.json>
# job: {input, kind: fbx|obj|blend|gltf, output, report, tex_dirs: [dir], scale: number|null, drop: regex|null, dry}
# Imports the model, finds each image's file (as named, else by its file name in tex_dirs, each relink reported), never
# invents a texture or a scale: a missing image and the measured size go to the report, the node side judges them.
# Exports one GLB with the images embedded, the object hierarchy kept, modifiers applied, Y up, metres.
import json
import os
import re
import sys

import bpy
from mathutils import Matrix, Vector

IMG_EXT = ('.png', '.jpg', '.jpeg', '.tga', '.tif', '.tiff', '.bmp', '.dds', '.exr', '.hdr', '.webp', '.psd')


def job_of():
    argv = sys.argv
    if '--' not in argv:
        raise SystemExit('convert_blender: no job (pass -- <job.json>)')
    with open(argv[argv.index('--') + 1], 'r', encoding='utf8') as f:
        return json.load(f)


def import_model(job):
    kind, src = job['kind'], job['input']
    if kind == 'blend':
        return  # opened by blender on its command line
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if kind == 'fbx':
        # use_image_search off: every image found outside its named path is found and reported by us
        bpy.ops.import_scene.fbx(filepath=src, use_image_search=False)
    elif kind == 'obj':
        bpy.ops.wm.obj_import(filepath=src)
    elif kind == 'gltf':
        bpy.ops.import_scene.gltf(filepath=src)
    else:
        raise SystemExit('convert_blender: unknown kind ' + kind)


def index_dirs(dirs):
    """file name (lower case) -> [paths], and stem (lower case) -> [paths] of the images under the texture dirs."""
    by_name, by_stem, seen = {}, {}, set()
    for d in dirs:
        for root, _sub, files in os.walk(d):
            real = os.path.realpath(root)
            if real in seen:
                continue
            seen.add(real)
            if '__MACOSX' in root:
                continue
            for fn in files:
                low = fn.lower()
                if not low.endswith(IMG_EXT):
                    continue
                p = os.path.join(root, fn)
                by_name.setdefault(low, []).append(p)
                by_stem.setdefault(os.path.splitext(low)[0], []).append(p)
    return by_name, by_stem


def users_of(img):
    mats = []
    for m in bpy.data.materials:
        if m.node_tree and any(n.type == 'TEX_IMAGE' and n.image == img for n in m.node_tree.nodes):
            mats.append(m.name)
    return mats


def resolve_images(job):
    by_name, by_stem = index_dirs(job.get('tex_dirs', []))
    out = {'ok': [], 'packed': [], 'relinked': [], 'missing': [], 'unused': []}
    for img in bpy.data.images:
        if img.source not in ('FILE', 'SEQUENCE', 'TILED'):
            continue
        mats = users_of(img)
        if not mats:
            out['unused'].append(img.name)
            continue
        if img.packed_file:
            out['packed'].append(img.name)
            continue
        raw = img.filepath
        path = bpy.path.abspath(raw) if raw else ''
        base = os.path.basename(raw.replace('\\', '/')) if raw else img.name
        if path and os.path.isfile(path):
            out['ok'].append(img.name)
            continue
        hits = by_name.get(base.lower())
        how = 'name'
        if not hits:
            hits = by_stem.get(os.path.splitext(base.lower())[0])
            how = 'stem'
        if hits:
            hits = sorted(hits, key=lambda p: (len(p), p))
            img.filepath = hits[0]
            img.reload()
            out['relinked'].append({'image': img.name, 'was': raw, 'now': hits[0], 'by': how, 'choices': len(hits), 'materials': mats})
        else:
            out['missing'].append({'image': img.name, 'file': base, 'was': raw, 'materials': mats})
    # an image that names a file but gives no pixels (a bad or unreadable file) is missing too
    for img in bpy.data.images:
        if img.source == 'FILE' and img.name not in out['unused'] and not img.packed_file:
            try:
                ok = img.has_data or (img.size[0] > 0)
            except Exception:
                ok = False
            if not ok and not any(m['image'] == img.name for m in out['missing']):
                out['missing'].append({'image': img.name, 'file': os.path.basename(img.filepath), 'was': img.filepath, 'materials': users_of(img), 'unreadable': True})
    return out


def unexportable(objs):
    """Materials on the exported meshes whose surface is not a Principled BSDF (Glass, Mix, Emission trees): the glTF
    exporter keeps only a plain colour for them, so glass turns opaque. Named in the report, not changed."""
    used = {s.material for o in objs if o.type == 'MESH' for s in o.material_slots if s.material}
    out = []
    for m in sorted(used, key=lambda m: m.name):
        if not m.use_nodes or not m.node_tree:
            continue
        outs = [n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output] or [n for n in m.node_tree.nodes if n.type == 'OUTPUT_MATERIAL']
        if not outs or not outs[0].inputs['Surface'].is_linked:
            continue
        src = outs[0].inputs['Surface'].links[0].from_node
        if src.type != 'BSDF_PRINCIPLED':
            out.append({'material': m.name, 'shader': src.type})
    return out


def scene_objects():
    sc = bpy.context.scene
    return [o for o in sc.objects if not o.hide_render]


def bounds(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    lo = Vector((1e18, 1e18, 1e18))
    hi = Vector((-1e18, -1e18, -1e18))
    n = 0
    for o in objs:
        if o.type != 'MESH':
            continue
        ev = o.evaluated_get(dg)
        for c in ev.bound_box:
            w = ev.matrix_world @ Vector(c)
            for i in range(3):
                lo[i] = min(lo[i], w[i])
                hi[i] = max(hi[i], w[i])
            n += 1
    if not n:
        return None
    return [list(lo), list(hi)]


def biggest(objs, n=6):
    """The mesh objects with the largest extent (a ground plane, a backdrop or a stray part shows here)."""
    rows = []
    for o in objs:
        if o.type != 'MESH':
            continue
        b = bounds([o])
        if b:
            d = [b[1][i] - b[0][i] for i in range(3)]
            rows.append({'name': o.name, 'size': [round(x, 3) for x in d], 'faces': len(o.data.polygons)})
    rows.sort(key=lambda r: -max(r['size']))
    return rows[:n]


def apply_scale(objs, s):
    m = Matrix.Scale(s, 4)
    for o in objs:
        if o.parent is None:
            o.matrix_world = m @ o.matrix_world


def main():
    job = job_of()
    import_model(job)
    sc = bpy.context.scene
    dropped = []
    if job.get('drop'):
        pat = re.compile(job['drop'], re.I)
        for o in list(sc.objects):
            if pat.search(o.name):
                dropped.append(o.name)
                bpy.data.objects.remove(o, do_unlink=True)
    objs = scene_objects()
    skipped = [o.name for o in sc.objects if o.hide_render]
    report = {'blender': bpy.app.version_string, 'scene': sc.name, 'scenes': len(bpy.data.scenes),
              'unit_scale': sc.unit_settings.scale_length, 'unit_system': sc.unit_settings.system,
              'objects': len(objs), 'meshes': len([o for o in objs if o.type == 'MESH']),
              'roots': [o.name for o in objs if o.parent is None][:40], 'root_count': len([o for o in objs if o.parent is None]),
              'skipped_hidden': skipped[:40], 'skipped_count': len(skipped), 'dropped': dropped, 'materials': len(bpy.data.materials)}
    report['images'] = resolve_images(job)
    bpy.context.view_layer.update()
    report['bounds_before'] = bounds(objs)
    if job.get('scale'):
        apply_scale(objs, float(job['scale']))
        bpy.context.view_layer.update()
        report['scaled_by'] = float(job['scale'])
    report['bounds'] = bounds(objs)  # Blender frame: Z up
    report['biggest'] = biggest(objs)
    report['plain_shaders'] = unexportable(objs)
    if not job.get('dry'):
        bpy.ops.export_scene.gltf(filepath=job['output'], export_format='GLB', export_image_format='AUTO',
                                  export_apply=True, export_yup=True, use_renderable=True, use_active_scene=True,
                                  export_cameras=False, export_lights=False, export_extras=True, export_animations=False,
                                  export_materials='EXPORT')
        report['written'] = os.path.isfile(job['output'])
    with open(job['report'], 'w', encoding='utf8') as f:
        json.dump(report, f, indent=1)


main()
