# High mesh recipe of cp_colonnade_lamp (P2-1011; tools/assets/bake_blender.py loads it and calls build(bpy, np, lod0s)).
# The game mesh is tools/assets/blender_models/cp_colonnade_lamp.py (built in Blender); this builds the same fitting from
# the same profile in full detail (cp_kit_25 and cp_kit_27, 2021-03-09): the cast canopy with its rounded arrises and
# two fixing screws into the ceiling slab, the stem with a hex lock nut, the housing's four cast ribs, the guard ring's
# three screws and the clear prismatic glass of the dome (24 flutes, 1.5 mm relief). Every relief is modelled geometry
# under 5 mm deep or a real part; where the dirt sits comes from the baked maps (tools/assets/wear_blender.py).
# Sources searched 2026-12-08 (none fits): Poly Haven models: Lantern_01, wooden_lantern_01, industrial_wall_lamp,
# ceiling lamps of the interior sets (pendant shades, chandeliers): no well glass bulkhead; ambientCG: no 3D model of a
# lamp (materials only); Sketchfab CC0 and CC-BY "well glass light", "bulkhead ceiling light": western caged jelly jar
# fittings (a wire guard over the glass), none the CP fitting's plain flared housing and dome.
import importlib.util
import math
import os

_HERE = os.path.dirname(os.path.abspath(__file__))


def _load(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def build(bpy, np, lod0s):
    from mathutils import Matrix, Vector
    lamps = _load("lamps_blender", os.path.join(os.path.dirname(_HERE), "lamps_blender.py"))
    low = _load("cp_colonnade_lamp_low", os.path.join(os.path.dirname(_HERE), "blender_models", "cp_colonnade_lamp.py"))
    M = low.METAL
    parts = []

    def part(name, fn, width=0.0, segments=2):
        m = lamps.Mesh(Matrix, Vector)
        fn(m)
        parts.append(lamps._bevelled(bpy, m, name, width, segments))

    # the canopy, the stem (round) and the housing to the guard ring, each arris rounded a little
    part("canopy", lambda m: m.lathe(list(reversed(lamps.round_prof(M[0:4], 0.003))), 64))
    part("stem", lambda m: m.lathe([(0.016, -0.038), (0.016, -0.098)], 32))
    part("nut", lambda m: m.prism(6, 0.027, 0.027, -0.104, -0.094, top=True, bottom=True), 0.0015)
    part("housing", lambda m: m.lathe(list(reversed(lamps.round_prof([(0.016, -0.104)] + M[7:], 0.004))), 64))

    def screws(m):
        # two fixing screws through the canopy's rim into the slab; three on the guard ring holding the glass
        for k in range(2):
            a = math.pi * k + math.pi / 2
            d = Vector((math.cos(a), math.sin(a), 0.0))
            c = Vector((0.0, 0.0, -0.02)) + d * 0.058
            m.tube([tuple(c), tuple(c + d * 0.004)], 0.0045, 10, end_cap=True)
        for k in range(3):
            a = 2 * math.pi * k / 3 + 0.4
            d = Vector((math.cos(a), math.sin(a), 0.0))
            c = Vector((0.0, 0.0, -0.18)) + d * 0.168
            m.tube([tuple(c), tuple(c + d * 0.004)], 0.004, 10, end_cap=True)
    part("screws", screws)

    def ribs(m):
        # four cast ribs from the stem's foot down the housing's flare
        for k in range(4):
            m.push(Matrix.Rotation(math.pi / 2 * k + math.pi / 4, 4, "Z"))
            m.slab([(0.02, -0.104), (0.12, -0.14), (0.12, -0.132), (0.03, -0.1)], -0.004, 0.004)
            m.pop()
    part("ribs", ribs, 0.0015)

    def dome(m):
        # the prismatic glass: 24 shallow flutes round the dome, fading out toward its foot
        n = 24 * 6
        prof = low.DOME
        rings = []
        for i in range(len(prof) - 1):
            r0, z0 = prof[i]
            r1, z1 = prof[i + 1]
            for s in range(4):
                t = s / 4
                r = r0 + (r1 - r0) * t
                z = z0 + (z1 - z0) * t
                amp = 0.0015 * min(1.0, r / 0.1)
                rings.append([m._v(((r - amp * (0.5 - 0.5 * math.cos(2 * math.pi * k * 24 / n))) * math.cos(2 * math.pi * k / n),
                                    (r - amp * (0.5 - 0.5 * math.cos(2 * math.pi * k * 24 / n))) * math.sin(2 * math.pi * k / n), z)) for k in range(n)])
        tip = m._v((0.0, 0.0, prof[-1][1]))
        for a, b in zip(rings, rings[1:]):
            for k in range(n):
                k2 = (k + 1) % n
                m.faces.append([a[k], b[k], b[k2], a[k2]])
                m.mats.append(1)
        last = rings[-1]
        for k in range(n):
            m.faces.append([last[k], tip, last[(k + 1) % n]])
            m.mats.append(1)
    part("dome", dome)

    ob = parts[0]
    with bpy.context.temp_override(active_object=ob, selected_editable_objects=parts, selected_objects=parts):
        bpy.ops.object.join()
    ob.name = "cp_colonnade_lamp_high"
    return ob
