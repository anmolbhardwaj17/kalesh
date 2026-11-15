## The fork noses of the tunnels (P2-074): the end of the gap between two roofed wall runs that part back to back.
## Pure (kit inputs are world metres).
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const K := preload("res://world/infra/infra_kit.gd")
const T := preload("res://world/infra/kit_tunnel.gd")

## Two roofed wall runs that end back to back closer than this get an end cap across the gap.
const NOSE_GAP_M := 1.5
## The nose's hazard marking: yellow and black bands up to this height (m over the road), the wall colour over it.
const NOSE_BANDS_M := 1.6


## The fork noses of a tile's wall runs (P2-074): where two roofed runs end back to back, closer than NOSE_GAP_M and
## running on the same way (two bores parting, like the fork north of the Pragati Maidan tunnel at 1667, -248, where
## the walls left an upright slit to the sky 0.4 m wide), an end cap across the gap from under the road to the wall
## tops, facing the bore both come out of: yellow and black hazard bands up to NOSE_BANDS_M, the wall colour over them;
## and a lid over the gap at the wall tops to their next points, so nothing of the sky shows from any side.
static func noses(base: KitMesh, walls: Array) -> int:
	var ends := []
	for wi in walls.size():
		var w: Dictionary = walls[wi]
		if int(w.get("r", 0)) != 1:
			continue
		var q := K.points(w.p, 7)
		if q.size() < 2:
			continue
		for e: int in [0, q.size() - 1]:
			var j := 1 if e == 0 else q.size() - 2
			var p := Vector3(float(q[e][0]), float(q[e][1]), float(q[e][2]))
			var nx := Vector3(float(q[j][0]), float(q[j][1]), float(q[j][2]))
			var into := Vector3(nx.x - p.x, 0, nx.z - p.z)
			if into.length() < 1e-3:
				continue
			ends.append({"w": wi, "p": p, "top": float(q[e][3]), "o": Vector3(float(q[e][5]), 0, float(q[e][6])), "into": into.normalized(), "next": nx, "ntop": float(q[j][3]), "v": str(w.v)})
	var made := 0
	for ia in ends.size():
		for ib in range(ia + 1, ends.size()):
			var A: Dictionary = ends[ia]
			var B: Dictionary = ends[ib]
			if A.w == B.w:
				continue
			var gap: Vector3 = B.p - A.p
			gap.y = 0.0
			var g := gap.length()
			if g > NOSE_GAP_M or g < 0.02:
				continue
			var ao: Vector3 = A.o
			var bo: Vector3 = B.o
			var ai: Vector3 = A.into
			var bi: Vector3 = B.into
			# back to back (each faces away from the other), the other on the outer side, both running on the same way
			if ao.dot(bo) > -0.5 or gap.dot(ao) <= 0.0 or ai.dot(bi) < 0.0:
				continue
			var face := -(ai + bi).normalized()
			var pa: Vector3 = A.p
			var pb: Vector3 = B.p
			var y0 := minf(pa.y, pb.y) - 0.05
			var y1 := minf(float(A.top), float(B.top))
			var mid := minf(y0 + 0.05 + NOSE_BANDS_M, y1)
			# the hazard bands, 0.2 m each, then the wall colour (lit by the strips like the walls round it)
			base.use("main", "tunnel_lit")
			var k := 0
			var y := y0
			while y < mid - 0.01:
				var yt := minf(y + (0.25 if k == 0 else 0.2), mid)
				K.oquad(base, Vector3(pa.x, y, pa.z), Vector3(pb.x, y, pb.z), Vector3(pb.x, yt, pb.z), Vector3(pa.x, yt, pa.z), face, T.YELLOW if k % 2 == 0 else T.BLACK)
				y = yt
				k += 1
			base.use("main", "tunnel_wall")
			var col: Color = T.finish(str(A.v)).wall
			T._wall_quad(base, pa, pb, mid, mid, y1, y1, 0.0, g, y0, y0, y1, y1, face, col)
			# the lid over the gap to the two runs' next points, both faces
			base.use("main", "matte")
			var na: Vector3 = A.next
			var nb: Vector3 = B.next
			var la := Vector3(pa.x, y1, pa.z)
			var lb := Vector3(pb.x, y1, pb.z)
			var lc := Vector3(nb.x, minf(float(B.ntop), y1 + 0.5), nb.z)
			var ld := Vector3(na.x, minf(float(A.ntop), y1 + 0.5), na.z)
			K.oquad(base, la, lb, lc, ld, Vector3.UP, T.GREY_DARK)
			K.oquad(base, la, lb, lc, ld, Vector3.DOWN, T.GREY_DARK)
			made += 1
	return made
