## Parked motorcycle (P2-156, plan PD-01 no. 30; Street View 03 of Netaji Subhash Marg, 2025-10: the commuter bikes
## parked nose in along the Chowk's kerbs). A code stand-in for the owner's Hero Splendor model (card
## model_veh_splendor, owner_upload): the vehicle class allows a code model until the owner's file arrives, and the
## intake replaces this when it does. A 100 cc commuter bike 1.98 m long and 1.05 m tall on the side stand, leaning 7
## degrees to its left: 18 inch wheels (tyres with a tread band, alloy rims, five spokes, drum hubs), the telescopic
## fork and its covers, the headlamp with its clear plastic lens and the indicators, the handlebar with grips, levers and two
## mirrors, the teardrop tank, the long flat seat, the side panels, the engine (crankcase with its round covers, the
## finned cylinder leaning forward), the frame tubes, the swing arm with two shocks, the chain guard, the exhaust and its
## silencer on the right, the mudguards, the tail light, the grab rail, the foot pegs and the side stand. Its nose
## points -Z (the kerb's bikes park nose in, so the props street turns it to face the road).
## Wear recipe: road dust over everything and heavier on the lower half (splash to 0.45 m), mud on the tyres and the
## mudguards' insides, the tank scratched where knees rub (hand band 0.8 m), the chrome dulled and spotted, the seat
## cover faded.
## (P2-850) Its Blender-made model: the Royal Enfield Classic 350 of the traffic set (Mansoor, Sketchfab, CC BY 4.0,
## credits veh_royal_enfield_b) rebuilt for parking by tools/assets/two_wheelers_model.mjs (repainted, levelled to
## 2.14 m, leaned 7 degrees on a rebuilt side stand, Delhi plates, wear baked in three states) and taken in by the
## intake as parked_moto_baked.glb. This code build stays the fallback until that model is approved
## (game/data/props_baked.json). No two baked bikes in a row alike (VARY, prop_baked.gdshader): the wear state a step
## either way, the tank and panels in the baked black or one of PAINTS (maroon, gunmetal, a dark blue), and a helmet
## hung by its strap from the left grip (black) or the right one (white) on half of them (ADDONS: the model's helmet
## boxes in Godot's space, min x, y, z, max x, y, z; tools/assets/two_wheelers_model.test.mjs checks them).
extends RefCounted

const PM := preload("res://world/props/prop_mesh.gd")
const SOURCE := "code_model"
const LOD_M := [25.0, 70.0, 180.0]
const SHADOW := [true, true, false]
const OPTS := {
	"metal_painted": {"wear": 0.35, "contact": 1, "age": [6.0, 0.45, 0.2, 0.6], "marks": [0.0, 0.0, 0.8, 0.0]},
	"plastic_moulded": {"tone2": Color("#55524c"), "wear": 0.3, "contact": 1, "age": [5.0, 0.45, 0.0, 0.7]},
	"metal_galvanised": {"tone": Color("#a9aaa6"), "wear": 0.35, "contact": 1, "age": [6.0, 0.4, 0.2, 0.5]},
}
const COLLISION := {"shape": "box", "size": [0.75, 1.08, 2.0], "centre": [-0.06, 0.54, 0.0]}
const PAINT := "#3b3c3f"
const PAINTS := ["#5e2024", "#5a5e62", "#23324a"]
const ADDONS := [[-0.571, 0.67, -0.39, -0.321, 0.947, -0.11], [0.104, 0.706, -0.39, 0.361, 0.983, -0.11]]
## the look-dev stack's parking rows (lookdev_stack.gd): bikes 0.95 m apart side by side, rows 2.5 m apart
const STACK_STEP := [0.95, 2.5]
const VARY := {
	"all": {"addons": ADDONS},
	"metal_painted": {"wear": true, "paint": PAINT, "paints": PAINTS},
	"metal_painted_dark": {"wear": true},
	"metal_galvanised": {"wear": true},
	"plastic_moulded": {"wear": true},
	"print_sign": {"wear": true},
}
const LEAN := 0.12
const AXLE_Y := 0.305
const FZ := -0.63
const RZ := 0.62
const RED := Color("#7b1d22")
const BLACK := Color("#1c1c1c")
const TYRE := Color("#202020")
const DARK := Color("#2b2b2b")
const AMBER := Color("#d27a1c")
const TAIL := Color("#8e1a14")


static func build(lod: int) -> PM:
	var m := PM.new()
	m.push(Transform3D(Basis(Vector3.BACK, LEAN), Vector3.ZERO))
	for z: float in [FZ, RZ]:
		_wheel(m, z, lod)
	_fork(m, lod)
	_body(m, lod)
	_engine(m, lod)
	_rear(m, lod)
	if lod < 2:
		_bars(m, lod)
		_exhaust(m, lod)
	m.pop()
	# the side stand, from the frame's left down to the paving (drawn upright, where the lean put the frame)
	m.use("metal_painted", BLACK)
	var top := Basis(Vector3.BACK, LEAN) * Vector3(-0.09, 0.3, 0.06)
	m.tube(PackedVector3Array([top, Vector3(-0.27, 0.012, 0.0)]), 0.012, [5, 3, 3][lod], true)
	return m


## A wheel at z: the tyre (a tube of section round the axle, along X), the alloy rim, five spokes and the drum hub.
static func _wheel(m: PM, z: float, lod: int) -> void:
	var n: int = [28, 14, 8][lod]
	m.push(Transform3D(Basis(Vector3.FORWARD, PI * 0.5), Vector3(0.0, AXLE_Y, z)))
	# (in this frame the axle is +Y, the wheel's plane XZ)
	m.use("plastic_moulded", TYRE)
	var tyre := PackedVector2Array()
	var sec: int = [10, 6, 4][lod]
	for k in sec + 1:
		var a := -PI * 0.5 + PI * 2.0 * float(k) / sec
		tyre.append(Vector2(0.255 + cos(a) * 0.05, sin(a) * 0.042))
	m.lathe(tyre, n, true, 0.0, false)
	if lod == 2:
		m.pop()
		return
	m.use("metal_galvanised", Color("#8d8f8c"))
	m.lathe(PackedVector2Array([Vector2(0.215, -0.022), Vector2(0.232, -0.02), Vector2(0.232, 0.02), Vector2(0.215, 0.022), Vector2(0.21, 0.0), Vector2(0.215, -0.022)]), n, true, 0.0, true)
	m.use("metal_painted", BLACK)
	for k in 5:
		var a := TAU * float(k) / 5.0 + (0.3 if z > 0.0 else 0.0)
		var d := Vector3(cos(a), 0.0, sin(a))
		m.tube(PackedVector3Array([d * 0.06, d * 0.212]), 0.012, 4 if lod == 0 else 3, false)
	m.use("metal_galvanised", Color("#8d8f8c"))
	m.lathe(PackedVector2Array([Vector2(0.0, -0.07), Vector2(0.03, -0.07), Vector2(0.075, -0.05), Vector2(0.08, 0.0), Vector2(0.06, 0.05), Vector2(0.02, 0.06), Vector2(0.0, 0.06)]), 12 if lod == 0 else 6, true, 0.0, true)
	m.pop()


## The fork: two legs from the axle to the head, their covers, the front mudguard over the tyre.
static func _fork(m: PM, lod: int) -> void:
	var head := Vector3(0.0, 0.88, -0.44)
	var axle := Vector3(0.0, AXLE_Y, FZ)
	var sides: int = [8, 5, 3][lod]
	for sx: float in [-1.0, 1.0]:
		var a := axle + Vector3(sx * 0.075, 0.0, 0.0)
		var b := head + Vector3(sx * 0.075, 0.0, 0.0)
		m.use("metal_galvanised", Color("#b4b5b1"))
		m.tube(PackedVector3Array([a, a.lerp(b, 0.55)]), 0.02, sides, true)
		m.use("metal_painted", BLACK)
		m.tube(PackedVector3Array([a.lerp(b, 0.5), b + Vector3(0, 0.06, 0)]), 0.027, sides, true)
	if lod == 2:
		return
	m.use("metal_painted", RED)
	var arc := PackedVector3Array()
	var segs: int = 8 if lod == 0 else 4
	for k in segs + 1:
		var t := lerpf(-2.4, -0.3, float(k) / segs)
		arc.append(Vector3(0.0, AXLE_Y + sin(-t) * 0.33, FZ + cos(t) * 0.33))
	_strip(m, arc, 0.06, Vector3.RIGHT, Vector3(0.0, AXLE_Y, FZ))


## A curved strip (a mudguard) along `pts`, `hw` wide either side along `across`, round the wheel centre `c`: outer
## and inner faces.
static func _strip(m: PM, pts: PackedVector3Array, hw: float, across: Vector3, c: Vector3) -> void:
	for k in pts.size() - 1:
		var a := pts[k]
		var b := pts[k + 1]
		var nrm := (b - a).cross(across).normalized()
		if nrm.dot((a + b) * 0.5 - c) < 0.0:
			nrm = -nrm
		m.face([a - across * hw, b - across * hw, b + across * hw, a + across * hw], nrm)
		m.face([a - across * hw, a + across * hw, b + across * hw, b - across * hw], -nrm)


## The body: the tank, the seat, the side panels, the tail panel; lofted rounded sections along Z.
static func _body(m: PM, lod: int) -> void:
	var n: int = [12, 8, 4][lod]
	# [z, centre y, half width, half height, squareness]
	m.use("metal_painted", RED)
	_loft(m, [[-0.43, 0.9, 0.06, 0.05, 0.8], [-0.36, 0.89, 0.14, 0.09, 0.7], [-0.22, 0.89, 0.17, 0.1, 0.6], [-0.06, 0.86, 0.16, 0.09, 0.6], [0.04, 0.82, 0.1, 0.06, 0.7]], n, lod)
	_loft(m, [[0.06, 0.66, 0.08, 0.1, 0.5], [0.2, 0.66, 0.11, 0.11, 0.45], [0.4, 0.68, 0.1, 0.09, 0.5]], n, lod)
	_loft(m, [[0.42, 0.76, 0.1, 0.05, 0.5], [0.66, 0.77, 0.08, 0.045, 0.55], [0.84, 0.76, 0.045, 0.035, 0.6]], n, lod)
	m.use("plastic_moulded", BLACK)
	_loft(m, [[0.0, 0.82, 0.09, 0.03, 0.5], [0.08, 0.84, 0.13, 0.045, 0.4], [0.4, 0.85, 0.13, 0.045, 0.4], [0.62, 0.84, 0.1, 0.035, 0.5], [0.7, 0.82, 0.06, 0.02, 0.6]], n, lod)
	if lod < 2:
		# the headlamp nacelle and its lens, the indicators
		m.use("metal_painted", BLACK)
		m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5 + 0.35), Vector3(0.0, 0.9, -0.55)))
		m.lathe(PackedVector2Array([Vector2(0.085, -0.03), Vector2(0.09, 0.02), Vector2(0.075, 0.09), Vector2(0.0, 0.1)]), n + 4, true)
		m.use("plastic_moulded", Color("#c9cdc8"))
		m.lathe(PackedVector2Array([Vector2(0.0, -0.05), Vector2(0.05, -0.045), Vector2(0.085, -0.03)]), n + 4, true)
		m.pop()
		m.use("plastic_moulded", AMBER)
		for sx: float in [-1.0, 1.0]:
			m.box(Vector3(sx * 0.14 - 0.025, 0.86, -0.56), Vector3(sx * 0.14 + 0.025, 0.89, -0.5), 0.006 if lod == 0 else 0.0)


## Rounded sections joined along Z: `secs` [z, cy, half width, half height, squareness (1 an ellipse, under 1 squarer)],
## smooth normals round each ring, a cap at each end.
static func _loft(m: PM, secs: Array, n: int, lod: int) -> void:
	var rings: Array[PackedInt32Array] = []
	var pts := []
	for s: Array in secs:
		var ring := PackedInt32Array()
		var rp := []
		for k in n:
			var t := TAU * float(k) / n
			var c := cos(t)
			var sn := sin(t)
			var e: float = s[4]
			var x := float(s[2]) * signf(c) * pow(absf(c), e)
			var y := float(s[1]) + float(s[3]) * signf(sn) * pow(absf(sn), e)
			var nrm := Vector3(signf(c) * pow(absf(c), 2.0 - e) / float(s[2]), signf(sn) * pow(absf(sn), 2.0 - e) / float(s[3]), 0.0).normalized()
			var p := Vector3(x, y, float(s[0]))
			ring.append(m.vert(p, nrm, Vector2(t * 0.1, float(s[0]))))
			rp.append(p)
		rings.append(ring)
		pts.append(rp)
	for j in rings.size() - 1:
		for k in n:
			var k2 := (k + 1) % n
			m.tri_i(rings[j][k], rings[j][k2], rings[j + 1][k2])
			m.tri_i(rings[j][k], rings[j + 1][k2], rings[j + 1][k])
	m.face(pts[0], Vector3.FORWARD)
	m.face(pts[pts.size() - 1], Vector3.BACK)


## The engine: the crankcase with its round side covers and the finned cylinder leaning forward, the frame tubes.
static func _engine(m: PM, lod: int) -> void:
	m.use("metal_galvanised", Color("#9c9e9a"))
	m.box(Vector3(-0.12, 0.2, -0.24), Vector3(0.12, 0.47, 0.08), 0.02 if lod == 0 else 0.0, true)
	if lod < 2:
		for sx: float in [-1.0, 1.0]:
			m.push(Transform3D(Basis(Vector3.FORWARD, sx * PI * 0.5), Vector3(sx * 0.12, 0.33, -0.08)))
			m.lathe(PackedVector2Array([Vector2(0.11, 0.0), Vector2(0.1, 0.03), Vector2(0.06, 0.045), Vector2(0.0, 0.048)]), [14, 8, 6][lod], true)
			m.pop()
	# the cylinder and its fins, leaning forward 15 degrees
	m.push(Transform3D(Basis(Vector3.RIGHT, -0.26), Vector3(0.0, 0.45, -0.2)))
	m.box(Vector3(-0.06, 0.0, -0.06), Vector3(0.06, 0.2, 0.06), 0.0, false)
	if lod == 0:
		for k in 6:
			m.box(Vector3(-0.085, 0.025 + k * 0.03, -0.085), Vector3(0.085, 0.038 + k * 0.03, 0.085), 0.003, true)
	m.pop()
	m.use("metal_painted", BLACK)
	var sides: int = [6, 4, 3][lod]
	m.tube(PackedVector3Array([Vector3(0.0, 0.92, -0.43), Vector3(0.0, 0.62, -0.3), Vector3(0.0, 0.42, -0.26)]), 0.025, sides, true)
	m.tube(PackedVector3Array([Vector3(0.0, 0.93, -0.42), Vector3(0.0, 0.8, -0.1), Vector3(0.0, 0.7, 0.2), Vector3(0.0, 0.74, 0.55)]), 0.025, sides, true)


## The rear: swing arm, shocks, chain guard, rear mudguard, the tail light, the grab rail.
static func _rear(m: PM, lod: int) -> void:
	m.use("metal_painted", BLACK)
	for sx: float in [-1.0, 1.0]:
		m.push(Transform3D(Basis.IDENTITY, Vector3(sx * 0.1, 0.0, 0.0)))
		m.tube(PackedVector3Array([Vector3(0.0, 0.4, 0.06), Vector3(0.0, AXLE_Y, RZ)]), 0.02, [6, 4, 3][lod], true)
		if lod < 2:
			m.use("metal_galvanised", Color("#b6b7b3"))
			var a := Vector3(0.02, 0.33, 0.56)
			var b := Vector3(0.02, 0.72, 0.42)
			m.tube(PackedVector3Array([a, b]), 0.011, 5, true)
			# the spring: a stack of rings round the rod
			if lod == 0:
				for k in 7:
					var c := a.lerp(b, 0.15 + k * 0.1)
					m.push(Transform3D(Basis(Vector3.RIGHT, -0.34), c))
					m.prism(8, 0.026, 0.026, -0.006, 0.006, 0.0, true, 0.0, false)
					m.pop()
			m.use("metal_painted", BLACK)
		m.pop()
	if lod == 2:
		return
	# the chain guard on the left, over the chain run
	m.box(Vector3(-0.14, 0.3, 0.0), Vector3(-0.115, 0.4, 0.6), 0.006 if lod == 0 else 0.0, true)
	m.use("metal_painted", RED)
	var arc := PackedVector3Array()
	var segs: int = 7 if lod == 0 else 4
	for k in segs + 1:
		var t := lerpf(0.4, 2.0, float(k) / segs)
		arc.append(Vector3(0.0, AXLE_Y + sin(t) * 0.34, RZ - cos(t) * 0.34 + 0.08))
	_strip(m, arc, 0.065, Vector3.RIGHT, Vector3(0.0, AXLE_Y, RZ + 0.08))
	m.use("plastic_moulded", TAIL)
	m.box(Vector3(-0.055, 0.73, 0.83), Vector3(0.055, 0.78, 0.875), 0.008 if lod == 0 else 0.0, true)
	m.use("metal_galvanised", Color("#a6a7a3"))
	m.tube(PackedVector3Array([Vector3(-0.12, 0.85, 0.5), Vector3(-0.13, 0.87, 0.68), Vector3(0.0, 0.87, 0.76), Vector3(0.13, 0.87, 0.68), Vector3(0.12, 0.85, 0.5)]), 0.012, 5 if lod == 0 else 3, false)


## The handlebar with grips, levers and mirrors; the foot pegs and the kick lever.
static func _bars(m: PM, lod: int) -> void:
	m.use("metal_galvanised", Color("#b4b5b1"))
	var bar := PackedVector3Array([Vector3(-0.35, 1.0, -0.36), Vector3(-0.16, 1.0, -0.41), Vector3(0.0, 0.98, -0.44), Vector3(0.16, 1.0, -0.41), Vector3(0.35, 1.0, -0.36)])
	m.tube(bar, 0.012, 6 if lod == 0 else 4, true)
	m.use("plastic_moulded", DARK)
	for sx: float in [-1.0, 1.0]:
		m.tube(PackedVector3Array([Vector3(sx * 0.25, 1.0, -0.385), Vector3(sx * 0.37, 1.0, -0.355)]), 0.017, 6 if lod == 0 else 4, true)
		if lod == 0:
			# the mirror: a stem and an oval head
			m.use("metal_painted", BLACK)
			m.tube(PackedVector3Array([Vector3(sx * 0.2, 1.0, -0.41), Vector3(sx * 0.24, 1.12, -0.4), Vector3(sx * 0.26, 1.2, -0.38)]), 0.006, 4, false)
			m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5), Vector3(sx * 0.27, 1.23, -0.38)))
			m.push(Transform3D(Basis.IDENTITY.scaled(Vector3(1.0, 1.0, 0.7)), Vector3.ZERO))
			m.lathe(PackedVector2Array([Vector2(0.0, -0.015), Vector2(0.05, -0.012), Vector2(0.055, 0.0), Vector2(0.045, 0.012), Vector2(0.0, 0.014)]), 10, true)
			m.pop()
			m.pop()
			m.use("metal_galvanised", Color("#b4b5b1"))
			m.tube(PackedVector3Array([Vector3(sx * 0.22, 1.0, -0.43), Vector3(sx * 0.33, 0.99, -0.46)]), 0.006, 4, false)
			m.use("plastic_moulded", DARK)
		# the foot pegs
		m.tube(PackedVector3Array([Vector3(sx * 0.1, 0.3, 0.02), Vector3(sx * 0.22, 0.3, 0.03)]), 0.014, 5 if lod == 0 else 3, true)


## The exhaust on the right: the pipe from the cylinder's foot and the silencer along the rear wheel.
static func _exhaust(m: PM, lod: int) -> void:
	m.use("metal_galvanised", Color("#bdbdb9"))
	var pipe := PackedVector3Array([Vector3(0.02, 0.42, -0.3), Vector3(0.06, 0.24, -0.28), Vector3(0.13, 0.2, -0.05), Vector3(0.16, 0.26, 0.28)])
	m.tube(pipe if lod == 0 else PackedVector3Array([pipe[0], pipe[2], pipe[3]]), 0.02, 6 if lod == 0 else 4, false)
	m.push(Transform3D(Basis(Vector3.RIGHT, PI * 0.5 - 0.12), Vector3(0.17, 0.3, 0.26)))
	m.lathe(PackedVector2Array([Vector2(0.0, 0.0), Vector2(0.03, 0.0), Vector2(0.05, 0.06), Vector2(0.052, 0.44), Vector2(0.04, 0.5), Vector2(0.018, 0.52), Vector2(0.0, 0.52)]), 12 if lod == 0 else 6, true)
	m.pop()
