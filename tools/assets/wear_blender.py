# Baked wear of a prop (P2-826, BLENDER_TASKS.md A2; tools/assets/bake_blender.py calls bake_wear after its maps when
# the job carries "wear", set by tools/assets/blender_bake.mjs --wear new|used|old).
# Three masks, each from a baked map of the prop's own shape and broken up by a CC0 scan (ambientCG), never by a
# procedural texture:
#   edge  convex curvature (an arris, a rim, a seam) gated by the chip scan: paint chipped back to what is under it
#   dirt  occlusion and concave curvature (grooves, joints, under the deck): grime, the dust scan darkened
#   foot  height above the ground from the baked position map: dust and splash up from the footpath
# The scans are box projected in the prop's own object space at a fixed size a tile in metres, so the breakup keeps
# its real scale on every island and never stops at a UV seam. Per state (new, used, old) the masks open further
# (job.wear.states). Writes <out>/<kind>_albedo_<state>.png (sRGB) and <kind>_roughness_<state>.png (linear) on the
# same `bake` UV atlas as the other maps.
import os


def _srgb_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def _hex_lin(h):
    h = h.lstrip("#")
    return [_srgb_lin(int(h[i:i + 2], 16) / 255.0) for i in (0, 2, 4)] + [1.0]


class Graph:
    """A small builder over a material node tree: sockets or plain numbers in, sockets out."""

    def __init__(self, nt):
        self.nt = nt
        self.x = -1600

    def node(self, kind):
        n = self.nt.nodes.new(kind)
        n.location = (self.x, 0)
        self.x += 40
        return n

    def feed(self, sock, v):
        if isinstance(v, (int, float)):
            sock.default_value = float(v)
        elif isinstance(v, (list, tuple)):
            sock.default_value = list(v)
        else:
            self.nt.links.new(v, sock)

    def math(self, op, a, b=0.0, c=None, clamp=False):
        n = self.node("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        self.feed(n.inputs[0], a)
        self.feed(n.inputs[1], b)
        if c is not None:
            self.feed(n.inputs[2], c)
        return n.outputs[0]

    def mix(self, a, b, fac, blend="MIX"):
        n = self.node("ShaderNodeMix")
        n.data_type = "RGBA"
        n.blend_type = blend
        n.clamp_factor = True
        self.feed(n.inputs[0], fac)
        self.feed(n.inputs[6], a)
        self.feed(n.inputs[7], b)
        return n.outputs[2]

    def mixf(self, a, b, fac):
        n = self.node("ShaderNodeMix")
        n.data_type = "FLOAT"
        n.clamp_factor = True
        self.feed(n.inputs[0], fac)
        self.feed(n.inputs[2], a)
        self.feed(n.inputs[3], b)
        return n.outputs[0]

    def baked(self, img, uv):
        t = self.node("ShaderNodeTexImage")
        t.image = img
        t.interpolation = "Linear"
        self.nt.links.new(uv, t.inputs["Vector"])
        return t.outputs["Color"]

    def scan(self, img, tile_m, stretch=1.0):
        """A scan box projected in object space, one tile every tile_m metres (stretch: that many times longer along
        the two horizontal axes, for marks that run sideways like a tyre's rub)."""
        tc = self.node("ShaderNodeTexCoord")
        mp = self.node("ShaderNodeMapping")
        mp.vector_type = "POINT"
        mp.inputs["Scale"].default_value = [1.0 / (tile_m * stretch), 1.0 / (tile_m * stretch), 1.0 / tile_m]
        self.nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
        t = self.node("ShaderNodeTexImage")
        t.image = img
        t.projection = "BOX"
        t.projection_blend = 0.3
        t.extension = "REPEAT"
        self.nt.links.new(mp.outputs["Vector"], t.inputs["Vector"])
        return t.outputs["Color"]


def mask(g, base, amount, grunge, breakup, contrast):
    """clamp((base - (1 - amount) + (grunge - 0.5) * breakup) * contrast): the shape decides where, the scan decides
    the outline, the state's amount how far it reaches."""
    s = g.math("SUBTRACT", base, 1.0 - amount)
    s = g.math("MULTIPLY_ADD", g.math("SUBTRACT", grunge, 0.5), breakup, s)
    return g.math("MULTIPLY", s, contrast, clamp=True)


def soft_step(g, v, a, b):
    """0 at v = a, 1 at v = b, a straight ramp between (a > b ramps the other way)."""
    return g.math("MULTIPLY", g.math("SUBTRACT", v, a), 1.0 / (b - a) if b != a else 1e3, clamp=True)


def layer_masks(g, scans, mk, st, height, xpos):
    """(P2-1047) The material's own layers, each a (mask, colour, roughness) to paint over the base; returns the patch
    list (painted under the chips and the dirt) and the region list (painted last):
    patches: a scan read at a big tile ({scan, tile: [x, z] metres, lo, hi, col, cover, rough}) and cut between two
      levels of it, darker than lo full, lighter than hi none: tone drift and repaint patches across a whole face;
    regions: a soft box in the model's x and z ({x: [x0, x1], z: [z0, z1], soft, col, cover, fall, zs, xs, mirror,
      states}) where a cause puts the dirt (run-off under a sill's ends, soot under a chhajja, rust on a grille's foot
      rail), broken by the streak scan drawn zs times taller (long vertical streaks); fall "down" fades it from its top
      to its foot (water running down), "up" from its foot to its top; mirror repeats it at -x; states lists the wear
      states it is in (default all). Every cover scales with the state's layer_k (old 1)."""
    out, reg = [], []
    k = float(st.get("layer_k", 1.0))
    state = st.get("state")
    for p in mk.get("patches") or []:
        tx, tz = float(p["tile"][0]), float(p["tile"][1])
        sc = g.scan(scans[p.get("scan", "edge")]["image"], tz, tx / tz)
        # darker than lo: full; lighter than hi: none
        m = soft_step(g, sc, float(p["hi"]), float(p["lo"]))
        out.append((g.math("MULTIPLY", m, float(p["cover"]) * k, clamp=True), p["col"], p.get("rough")))
    for r in mk.get("regions") or []:
        if state and r.get("states") and state not in r["states"]:
            continue
        if xpos is None:
            continue
        soft = max(0.005, float(r.get("soft", 0.05)))
        x0, x1 = float(r["x"][0]), float(r["x"][1])
        z0, z1 = float(r["z"][0]), float(r["z"][1])

        def box_at(xa, xb_):
            bx = g.math("MULTIPLY", soft_step(g, xpos, xa - soft * 0.5, xa + soft * 0.5), soft_step(g, xpos, xb_ + soft * 0.5, xb_ - soft * 0.5))
            bz = g.math("MULTIPLY", soft_step(g, height, z0 - soft * 0.5, z0 + soft * 0.5), soft_step(g, height, z1 + soft * 0.5, z1 - soft * 0.5))
            return g.math("MULTIPLY", bx, bz)
        m = box_at(x0, x1)
        if r.get("mirror"):
            m = g.math("MAXIMUM", m, box_at(-x1, -x0))
        fall = r.get("fall")
        if fall == "down":
            m = g.math("MULTIPLY", m, soft_step(g, height, z0, z1))
        elif fall == "up":
            m = g.math("MULTIPLY", m, soft_step(g, height, z1, z0))
        if r.get("zs"):
            zs, xs = float(r["zs"]), float(r.get("xs", 1.0))
            sc = g.scan(scans["streak"]["image"], scans["streak"]["tile_m"] * zs, xs / zs)
            m = g.math("MULTIPLY", m, g.math("DIVIDE", sc, max(1e-3, float(st.get("streak_mean", 0.5)))))
        reg.append((g.math("MULTIPLY", m, float(r["cover"]) * k, clamp=True), r["col"], r.get("rough")))
    return out, reg


def wear_material(bpy, name, maps, scans, bounds, st, mk, channel):
    """The emission material of one state and one channel (albedo or roughness) of one library material."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    g = Graph(nt)
    uvn = g.node("ShaderNodeUVMap")
    uvn.uv_map = "bake"
    uv = uvn.outputs["UV"]
    alb = g.baked(maps["albedo"], uv)
    curv = g.baked(maps["curvature"], uv)
    occ = g.baked(maps["occlusion"], uv)
    sep = g.node("ShaderNodeSeparateColor")
    nt.links.new(g.baked(maps["position"], uv), sep.inputs["Color"])
    lo_z, hi_z = bounds[0], bounds[1]
    height = g.math("MULTIPLY_ADD", sep.outputs["Blue"], max(1e-6, hi_z - lo_z), lo_z)
    # (P2-1047) the model's x from the same map, for layers placed where their cause is (bounds carry x when given)
    xpos = g.math("MULTIPLY_ADD", sep.outputs["Red"], max(1e-6, bounds[3] - bounds[2]), bounds[2]) if len(bounds) >= 4 else None
    edge_scan = g.scan(scans["edge"]["image"], scans["edge"]["tile_m"])
    streak_scan = g.scan(scans["streak"]["image"], scans["streak"]["tile_m"])
    dust_col = g.scan(scans["dust"]["image"], scans["dust"]["tile_m"])
    # (P2-1000) the scan keeps its breakup, the photo gives its colour: the scan's mean is divided out and the ground
    # dust measured beside the prop in its dated photo put in (blender_wear.mjs WEAR_CALIBRATION, wear_photo.mjs)
    tint = st.get("dust_tint")
    if tint:
        dust_col = g.mix(dust_col, list(tint) + [1.0], 1.0, blend="MULTIPLY")

    # (P2-1001) the base colour's class from its own hue: red paint, green paint and white (paint or tape), each a
    # 0..1 weight, so a measured photo colour lands on its own paint and leaves the rest (a thela's yellow sleeves)
    hsv = g.node("ShaderNodeSeparateColor")
    hsv.mode = "HSV"
    nt.links.new(alb, hsv.inputs["Color"])
    hue, sat, val = hsv.outputs[0], hsv.outputs[1], hsv.outputs[2]
    w_red = g.math("MULTIPLY", g.math("MULTIPLY", g.math("SUBTRACT", 0.08, g.math("MINIMUM", hue, g.math("SUBTRACT", 1.0, hue))), 30.0, clamp=True),
                   g.math("MULTIPLY", g.math("SUBTRACT", sat, 0.3), 5.0, clamp=True))
    w_green = g.math("MULTIPLY", g.math("MULTIPLY", g.math("SUBTRACT", 0.12, g.math("ABSOLUTE", g.math("SUBTRACT", hue, 0.39))), 20.0, clamp=True),
                     g.math("MULTIPLY", g.math("SUBTRACT", sat, 0.2), 5.0, clamp=True))
    w_light = g.math("MULTIPLY", g.math("MULTIPLY", g.math("SUBTRACT", 0.25, sat), 8.0, clamp=True),
                     g.math("MULTIPLY", g.math("SUBTRACT", val, 0.5), 5.0, clamp=True))
    weights = {"red": w_red, "green": w_green, "light": w_light}
    gains = st.get("gains") or {}
    tint = float(st.get("tint", 0.0))
    tape = st.get("tape")
    w_tape = w_light if tape else 0.0

    gain = float(st.get("curv_gain", 6.0))
    convex = g.math("MULTIPLY", g.math("SUBTRACT", curv, 0.5), gain, clamp=True)
    concave = g.math("MULTIPLY", g.math("SUBTRACT", 0.5, curv), gain, clamp=True)
    cavity = g.math("MAXIMUM", g.math("MULTIPLY", g.math("SUBTRACT", 1.0, occ), float(st.get("ao_gain", 1.6))), concave)
    foot = g.math("SUBTRACT", 1.0, g.math("DIVIDE", height, float(st["foot_m"])), clamp=True)
    # chips: the shape says which arrises can chip, the scan gate says where along them; the state's chip level is the
    # scan value above which paint is gone (a high level keeps a few flakes, a low one bares most of an arris)
    shape = g.math("MULTIPLY", g.math("SUBTRACT", convex, 1.0 - st["edge"]), st.get("contrast", 4.0), clamp=True)
    gate = g.math("MULTIPLY", g.math("SUBTRACT", edge_scan, float(st.get("chip", 0.37))), 12.0, clamp=True)
    m_edge = g.math("MULTIPLY", shape, gate)
    if "edge_k" in mk:
        # (P2-1047) a material whose every part is an arris (a grille's 12 mm bars) chips on a share of them only
        m_edge = g.math("MULTIPLY", m_edge, float(mk["edge_k"]))
    patches, regions = layer_masks(g, scans, mk, st, height, xpos)
    m_dirt = mask(g, cavity, st["dirt"], streak_scan, st.get("breakup", 0.9), st.get("contrast", 4.0))
    m_foot = mask(g, foot, st["foot"], streak_scan, st.get("breakup", 0.9), st.get("contrast", 4.0))
    if tape:
        # (P2-1001) the reflective tape is its own sheet: it does not chip with the moulding
        m_edge = g.math("MULTIPLY", m_edge, g.math("SUBTRACT", 1.0, w_tape))
    # (P2-1001) the dust veil: a film over the whole body, its cover a straight line over height measured on the photo
    # (veil0 at the ground, veil_k a metre), broken up by the streak scan around its own mean so the mean stays measured
    m_veil = 0.0
    if float(st.get("veil0", 0.0)) > 0:
        line = g.math("MULTIPLY_ADD", height, float(st.get("veil_k", 0.0)), float(st["veil0"]), clamp=True)
        brk = g.math("DIVIDE", streak_scan, max(1e-3, float(st.get("streak_mean", 0.5))))
        m_veil = g.math("MULTIPLY", line, brk, clamp=True)
        if tape:
            # the tape's film is even (a flat sheet, no grooves to hold more), at its own measured cover
            m_veil = g.mixf(m_veil, float(tape.get("veil", 0.0)), w_tape)
    # (P2-1001) tyre scuffs: the chip scan stretched sideways, cut at the quantile that leaves the measured share, in
    # the bumper band measured on the photo
    m_scuff = 0.0
    sc = st.get("scuff")
    if sc and float(sc.get("share", 0)) > 0:
        rub = g.scan(scans["edge"]["image"], scans["edge"]["tile_m"], float(sc.get("stretch", 4.0)))
        band = g.math("MULTIPLY", g.math("MULTIPLY", g.math("SUBTRACT", height, float(sc["lo"])), 20.0, clamp=True),
                      g.math("MULTIPLY", g.math("SUBTRACT", float(sc["hi"]), height), 20.0, clamp=True))
        m_scuff = g.math("MULTIPLY", band, g.math("MULTIPLY", g.math("SUBTRACT", rub, float(sc["thr"])), 12.0, clamp=True))
    # (P2-1034) a dark band at a measured height (the road mast's soot and rust at 2 to 2.7 m): soft edged over `soft`
    # metres, broken by the streak scan around its own mean, at the measured cover
    m_band = 0.0
    bd = st.get("band")
    if bd and float(bd.get("cover", 0)) > 0:
        soft = max(0.01, float(bd.get("soft", 0.1)))
        lo = g.math("MULTIPLY", g.math("SUBTRACT", height, float(bd["lo"]) - soft * 0.5), 1.0 / soft, clamp=True)
        hi = g.math("MULTIPLY", g.math("SUBTRACT", float(bd["hi"]) + soft * 0.5, height), 1.0 / soft, clamp=True)
        bscan = streak_scan
        if bd.get("zs"):
            # (P2-966) the band's own streaks: the streak scan drawn zs times taller and xs times wider than its tile,
            # so rain run-off down a facade reads as long vertical streaks, not the scan's loops repeating each 0.7 m
            zs, xs = float(bd["zs"]), float(bd.get("xs", 1.0))
            bscan = g.scan(scans["streak"]["image"], scans["streak"]["tile_m"] * zs, xs / zs)
        brk = g.math("DIVIDE", bscan, max(1e-3, float(st.get("streak_mean", 0.5))))
        m_band = g.math("MULTIPLY", g.math("MULTIPLY", lo, hi), g.math("MULTIPLY", brk, float(bd["cover"])), clamp=True)

    if channel == "albedo":
        col = alb
        # (P2-1001) the photo's paint: a per channel gain from the baked base to the measured photo colour, on the
        # weight of its own class, opened by the state's tint (old 1)
        covered = 0.0
        if tint > 0 and gains:
            gcol = [1.0, 1.0, 1.0, 1.0]
            for cls, gv in gains.items():
                gcol = g.mix(gcol, list(gv) + [1.0], g.math("MULTIPLY", weights[cls], tint))
                covered = weights[cls] if covered == 0.0 else g.math("MAXIMUM", covered, weights[cls])
            col = g.mix(col, gcol, 1.0, blend="MULTIPLY")
        fade = float(st.get("fade", 0.0))
        if fade > 0:
            hs = g.node("ShaderNodeHueSaturation")
            hs.inputs["Saturation"].default_value = 1.0 - 0.6 * fade
            hs.inputs["Value"].default_value = 1.0 + 0.2 * fade
            nt.links.new(col, hs.inputs["Color"])
            # the fade stays off what a photo colour already set, and off the tape (it does not sun-fade like paint)
            off = covered if not tape else (w_tape if covered == 0.0 else g.math("MAXIMUM", covered, w_tape))
            g.feed(hs.inputs["Fac"], g.math("SUBTRACT", 1.0, off) if off != 0.0 else 1.0)
            col = hs.outputs["Color"]
        for (mm, c, _r) in patches:
            col = g.mix(col, _hex_lin(c), mm)
        if m_veil != 0.0:
            col = g.mix(col, dust_col, m_veil)
        col = g.mix(col, _hex_lin(mk.get("bare", "#9a958c")), m_edge)
        grime = g.mix(dust_col, [float(st.get("grime", 0.45))] * 3 + [1.0], 1.0, blend="MULTIPLY")
        col = g.mix(col, grime, g.math("MULTIPLY", m_dirt, float(st.get("dirt_strength", 0.85))))
        col = g.mix(col, dust_col, g.math("MULTIPLY", m_foot, float(st.get("foot_strength", 0.8))))
        if m_scuff != 0.0:
            col = g.mix(col, _hex_lin(sc["col"]), m_scuff)
        if m_band != 0.0:
            col = g.mix(col, _hex_lin(bd["col"]), m_band)
        for (mm, c, _r) in regions:
            col = g.mix(col, _hex_lin(c), mm)
        out = col
    else:
        r = float(mk.get("rough", 0.8))
        for (mm, _c, rr) in patches:
            if rr is not None:
                r = g.mixf(r, float(rr), mm)
        r = g.mixf(r, float(mk.get("bare_rough", 0.85)), m_edge)
        r = g.mixf(r, 0.95, g.math("MAXIMUM", m_dirt, m_foot))
        if m_veil != 0.0:
            r = g.mixf(r, 0.95, m_veil)
        if m_scuff != 0.0:
            # rubber smeared on plastic is a little glossier than the dust round it
            r = g.mixf(r, 0.7, m_scuff)
        if m_band != 0.0:
            r = g.mixf(r, 0.9, m_band)
        for (mm, _c, rr) in regions:
            if rr is not None:
                r = g.mixf(r, float(rr), mm)
        out = r
    em = g.node("ShaderNodeEmission")
    g.feed(em.inputs["Color"], out)
    o = g.node("ShaderNodeOutputMaterial")
    nt.links.new(em.outputs["Emission"], o.inputs["Surface"])
    return m


def bake_wear(bpy, job, lods, disk, bounds, size, bake_into, save_png, out, kind):
    """Bakes every state of job["wear"] onto the atlas; returns {state: {albedo, roughness}} file paths."""
    wear = job["wear"]
    scans = {}
    for role, s in wear["scans"].items():
        img = bpy.data.images.load(s["file"])
        img.colorspace_settings.name = "sRGB" if role == "dust" else "Non-Color"
        scans[role] = {"image": img, "tile_m": float(s["tile_m"])}
    sc = bpy.context.scene
    keep_samples = sc.cycles.samples
    sc.cycles.samples = int(wear.get("samples", 4))
    files = {}
    kinds = wear.get("materials", {})
    for state in wear["order"]:
        st = wear["states"][state]
        files[state] = {}
        for channel in ("albedo", "roughness"):
            colour = channel == "albedo"
            img = bpy.data.images.new("%s_%s" % (channel, state), size, size, alpha=False, float_buffer=not colour)
            img.colorspace_settings.name = "sRGB" if colour else "Non-Color"
            cache = {}

            def make(m, st=st, channel=channel, state=state, cache=cache):
                key = m.name if m else ""
                if key not in cache:
                    cache[key] = wear_material(bpy, "wear_%s_%s_%s" % (state, channel, key), disk, scans, bounds, st,
                                               kinds.get(key, {}), channel)
                return cache[key]

            bake_into(img, "EMIT", False, low_mat_make=make)
            # the save names the image by its file: albedo keeps RGB (no alpha), roughness raw values
            p = os.path.join(out, "%s_%s_%s.png" % (kind, channel, state))
            save_png(img, p, "8")
            files[state][channel] = p
    sc.cycles.samples = keep_samples
    return files
