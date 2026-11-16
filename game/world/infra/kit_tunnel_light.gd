## The light inside a roofed tunnel (P2-032 attempt 2): the two continuous LED strip lines on the soffit are the only
## light there (no sun, no sky ambient, no point lights, no ReflectionProbe). For every vertex of the inside surfaces
## this pass finds the two strip lines that light it and writes the vector from the vertex to the nearest point of
## each (CUSTOM0 and CUSTOM1: xyz, w 1 when there is a strip). The nearest point of a line is an affine function of the
## position, so the vectors interpolate exactly across a triangle and tunnel_light.gdshaderinc shades every pixel
## from them: diffuse from a line source (cos over distance; a face along the tunnel, a pillar's side, gets only the
## bounce), a glossy streak of each strip on the road and the paint, the glow round a strip on the soffit, and the
## surface's own bump. Nothing changes along the tunnel: the strips are continuous, so the light is even end to end.
## Pure (packed arrays of a KitMesh), so it runs on the tile's worker thread.
extends RefCounted

const KitMesh := preload("res://world/landmarks/kit_mesh.gd")
const Tunnel := preload("res://world/infra/kit_tunnel.gd")

## The materials whose vertices carry the strip vectors.
const KEYS := ["tunnel_lit", "tunnel_road", "tunnel_road_petals", "tunnel_wall", "tunnel_soffit", "tunnel_line", "mural_wave", "mural_pillar"]
## Plan cell of the strip segment grid (m) and how far a strip lights.
const CELL := 8.0
const REACH_M := 14.0
## Plan cell of the candidate lists of the strip choice (m, pick_cells).
const PICK_CELL := 4.0


## The strip lines of a tile's ceiling records, in the sink's frame: [{a, b, line}] per segment.
static func strips(tceils: Array, to_local: Transform3D) -> Array:
	var out := []
	var line := 0
	for c: Dictionary in tceils:
		var flat: Array = c.p
		var n := flat.size() / 6
		if n < 2:
			continue
		var v := str(c.v)
		for side in 2:
			for i in n - 1:
				var l0 := Vector3(float(flat[i * 6]), float(flat[i * 6 + 1]), float(flat[i * 6 + 2]))
				var r0 := Vector3(float(flat[i * 6 + 3]), float(flat[i * 6 + 4]), float(flat[i * 6 + 5]))
				var l1 := Vector3(float(flat[i * 6 + 6]), float(flat[i * 6 + 7]), float(flat[i * 6 + 8]))
				var r1 := Vector3(float(flat[i * 6 + 9]), float(flat[i * 6 + 10]), float(flat[i * 6 + 11]))
				var f0: float = Tunnel.strip_offset((l0 - r0).length(), v) / maxf((l0 - r0).length(), 0.01)
				var f1: float = Tunnel.strip_offset((l1 - r1).length(), v) / maxf((l1 - r1).length(), 0.01)
				var a := l0.lerp(r0, f0 if side == 0 else 1.0 - f0) + Vector3(0, -0.06, 0)
				var b := l1.lerp(r1, f1 if side == 0 else 1.0 - f1) + Vector3(0, -0.06, 0)
				out.append({"a": to_local * a, "b": to_local * b, "line": line})
			line += 1
	return out


## The plan grid of strip segments: cell -> indices of the segments that reach it.
static func grid_of(segs: Array) -> Dictionary:
	var grid := {}
	for k in segs.size():
		var s: Dictionary = segs[k]
		var a: Vector3 = s.a
		var b: Vector3 = s.b
		var x0 := floori((minf(a.x, b.x) - REACH_M) / CELL)
		var x1 := floori((maxf(a.x, b.x) + REACH_M) / CELL)
		var z0 := floori((minf(a.z, b.z) - REACH_M) / CELL)
		var z1 := floori((maxf(a.z, b.z) + REACH_M) / CELL)
		for cz in range(z0, z1 + 1):
			for cx in range(x0, x1 + 1):
				var cell := Vector2i(cx, cz)
				if not grid.has(cell):
					grid[cell] = []
				grid[cell].append(k)
	return grid


## True when the point p is under a roof: a strip line runs within 8 m of it in plan, 2 m or more over it (lane
## lines and drains inside take the tunnel's light, the ones on an open ramp the sky's).
static func under(p: Vector3, segs: Array, grid: Dictionary) -> bool:
	for k: int in grid.get(Vector2i(floori(p.x / CELL), floori(p.z / CELL)), []):
		var s: Dictionary = segs[k]
		var a: Vector3 = s.a
		var b: Vector3 = s.b
		var d := Vector2(b.x - a.x, b.z - a.z)
		var l2 := d.length_squared()
		var t := 0.0 if l2 < 1e-8 else clampf((Vector2(p.x - a.x, p.z - a.z)).dot(d) / l2, 0.0, 1.0)
		var q := a.lerp(b, t)
		if q.y > p.y + 2.0 and Vector2(q.x - p.x, q.z - p.z).length() < 8.0:
			return true
	return false


## Writes the strip vectors of every vertex of the KEYS surfaces of a sink. The two strip lines are chosen once per
## primitive (a quad, a triangle, a lathe: its vertices lie together in the surface) from its middle, and every vertex
## of it takes its own vector to those same two lines: where more than two strips are near (a merge, two carriageways
## side by side) vertices that each chose their own pair interpolated a vector to one line into a vector to another,
## and the road showed its triangles. Built for speed (a tunnel tile has some 300,000 vertices; this pass was 75 % of
## the Pragati Maidan fly jump, P2-189): the choice is kept per metre cell and facing, a small primitive takes the
## segment nearest its middle for all its vertices, and only a primitive over 2 m looks for each vertex's own segment,
## among that line's segments of the vertex's cell only. Everything runs on local packed arrays in this one function:
## reading or writing a packed array through another object's property (`s.cu0[i] = x`) costs a property lookup each
## time and was most of the pass.
static func apply(m: KitMesh, segs: Array) -> void:
	var grid := grid_of(segs)
	var ns := segs.size()
	var A := PackedVector3Array()
	var D := PackedVector3Array()
	var L2 := PackedFloat32Array()
	var LINE := PackedInt32Array()
	A.resize(ns)
	D.resize(ns)
	L2.resize(ns)
	LINE.resize(ns)
	for k in ns:
		var sg: Dictionary = segs[k]
		A[k] = sg.a
		D[k] = sg.b - sg.a
		L2[k] = D[k].length_squared()
		LINE[k] = int(sg.line)
	# cell and line -> that line's segments of the cell, in the cell's order (the per-vertex search below)
	var by_line := {}
	for cell: Vector2i in grid:
		for c: int in grid[cell]:
			var gk := Vector3i(cell.x, cell.y, LINE[c])
			if not by_line.has(gk):
				by_line[gk] = PackedInt32Array()
			var lst: PackedInt32Array = by_line[gk]
			lst.append(c)
			by_line[gk] = lst
	var empty := PackedInt32Array()
	var cells := pick_cells(A, D)
	var lines := 0
	for k in ns:
		lines = maxi(lines, LINE[k] + 1)
	var buf := _pick_buffers(lines)
	var picks := {}
	# vertex position and line -> its nearest segment of the line (the per-vertex search of a large primitive: the
	# corners of neighbouring quads lie on the same points)
	var near_seg := {}
	for part: String in m.parts:
		for key: String in m.parts[part]:
			if not KEYS.has(key):
				continue
			var s: KitMesh.Surf = m.parts[part][key]
			var V := s.v
			var N := s.n
			var I := s.i
			var nv := V.size()
			var cu0 := PackedFloat32Array()
			var cu1 := PackedFloat32Array()
			cu0.resize(nv * 4)
			cu1.resize(nv * 4)
			cu0.fill(0.0)
			cu1.fill(0.0)
			# the primitives: runs of vertices joined by triangles (each primitive's vertices are appended together)
			var lo := -1
			var hi := -1
			var nt := I.size() / 3
			for t in nt + 1:
				var ta := nv
				var tb := nv
				if t < nt:
					var i0 := I[t * 3]
					var i1 := I[t * 3 + 1]
					var i2 := I[t * 3 + 2]
					ta = mini(i0, mini(i1, i2))
					tb = maxi(i0, maxi(i1, i2))
				if lo >= 0 and ta <= hi and t < nt:
					lo = mini(lo, ta)
					hi = maxi(hi, tb)
					continue
				if lo >= 0:
					# one primitive, vertices lo to hi: the two lines from its middle
					var mid := Vector3.ZERO
					var nrm := Vector3.ZERO
					for i in range(lo, hi + 1):
						mid += V[i]
						nrm += N[i]
					mid /= float(hi - lo + 1)
					nrm = nrm.normalized() if nrm.length() > 1e-4 else Vector3.UP
					var size := 0.0
					for i in range(lo, hi + 1):
						size = maxf(size, (V[i] - mid).length_squared())
					# the choice for this metre cell and facing: [line, segment, line, segment] (-1: none)
					var ax := nrm.abs().max_axis_index()
					var pk := Vector4i(floori(mid.x), floori(mid.y), floori(mid.z), ax * 2 + (1 if nrm[ax] > 0.0 else 0))
					var pick: PackedInt32Array
					if picks.has(pk):
						pick = picks[pk]
					else:
						pick = _pick(mid, nrm, cells.get(Vector2i(floori(mid.x / PICK_CELL), floori(mid.z / PICK_CELL)), empty), A, D, L2, LINE, buf)
						picks[pk] = pick
					for j in 2:
						var line := pick[j * 2]
						var seg := pick[j * 2 + 1]
						if line < 0:
							continue
						for i in range(lo, hi + 1):
							var p := V[i]
							var k := seg
							if size > 1.0:
								# a primitive over 2 m across: each vertex its own nearest segment of the line
								var nk := Vector4(p.x, p.y, p.z, line)
								var hit: Variant = near_seg.get(nk)
								if hit != null:
									# the first search from this point found its segment (or none: -1 keeps the pick's)
									if int(hit) >= 0:
										k = int(hit)
								else:
									var best := INF
									var found := -1
									var cand: PackedInt32Array = by_line.get(Vector3i(floori(p.x / CELL), floori(p.z / CELL), line), empty)
									for c in cand:
										var dc := D[c]
										var l2c := L2[c]
										var uc := 0.0 if l2c < 1e-8 else clampf((p - A[c]).dot(dc) / l2c, 0.0, 1.0)
										var rc := (A[c] + dc * uc - p).length_squared()
										if rc < best:
											best = rc
											found = c
									near_seg[nk] = found
									if found >= 0:
										k = found
							var d := D[k]
							var l2 := L2[k]
							# the nearest point of the segment's line (not clamped past its ends by more than a little)
							var u := 0.0 if l2 < 1e-8 else clampf((p - A[k]).dot(d) / l2, -0.5, 1.5)
							var to := A[k] + d * u - p
							var o := i * 4
							if j == 0:
								cu0[o] = to.x
								cu0[o + 1] = to.y
								cu0[o + 2] = to.z
								cu0[o + 3] = 1.0
							else:
								cu1[o] = to.x
								cu1[o + 1] = to.y
								cu1[o + 2] = to.z
								cu1[o + 3] = 1.0
				lo = ta
				hi = tb
			s.cu0 = cu0
			s.cu1 = cu1


## The two strip lines that light a point with normal n most (cos over distance, a little for a face turned away so a
## pillar's side still knows its strips), in id order, each with its segment nearest the point: [line, segment, line,
## segment], -1 where fewer are in reach over the point. `buf` is the caller's scratch per line id (_pick_buffers),
## left clean for the next call.
static func _pick(p: Vector3, n: Vector3, cand: PackedInt32Array, A: PackedVector3Array, D: PackedVector3Array, L2: PackedFloat32Array, LINE: PackedInt32Array, buf: Dictionary) -> PackedInt32Array:
	var br: PackedFloat64Array = buf.r
	var bw: PackedFloat64Array = buf.w
	var bk: PackedInt32Array = buf.k
	# the lines in the order they were first in reach (the order the choice below goes through them)
	var seen: PackedInt32Array = buf.seen
	seen.resize(0)
	for k in cand:
		var d := D[k]
		var l2 := L2[k]
		var t := 0.0 if l2 < 1e-8 else clampf((p - A[k]).dot(d) / l2, 0.0, 1.0)
		var v := A[k] + d * t - p
		var r := v.length()
		if r > REACH_M or v.y < -0.4:
			continue
		var line := LINE[k]
		if r < br[line]:
			if is_inf(br[line]):
				seen.append(line)
			var rr := maxf(r, 0.05)
			br[line] = r
			bw[line] = maxf(0.05, n.dot(v / rr)) / rr
			bk[line] = k
	var first := -1
	var second := -1
	for line in seen:
		var w := bw[line]
		if first < 0 or w > bw[first]:
			second = first
			first = line
		elif second < 0 or w > bw[second]:
			second = line
	# in the order of their ids, so every primitive that sees the same two strips puts each in the same channel
	if second >= 0 and second < first:
		var x := first
		first = second
		second = x
	var out := PackedInt32Array([first, bk[first] if first >= 0 else -1, second, bk[second] if second >= 0 else -1])
	for line in seen:
		br[line] = INF
	buf.seen = seen
	return out


## The candidates of _pick per PICK_CELL plan cell: every segment that may come within REACH_M (in plan) of a point
## of the cell, in segment order. A pick only takes segments within REACH_M of its point, so a tighter list than
## grid_of's gives the same answer for less work. Segment k runs from A[k] to A[k] + D[k].
static func pick_cells(A: PackedVector3Array, D: PackedVector3Array) -> Dictionary:
	var out := {}
	var half := PICK_CELL * 0.5
	var r := REACH_M + half * sqrt(2.0) + 0.01
	for k in A.size():
		var a := Vector2(A[k].x, A[k].z)
		var b := a + Vector2(D[k].x, D[k].z)
		var x0 := floori((minf(a.x, b.x) - r) / PICK_CELL)
		var x1 := floori((maxf(a.x, b.x) + r) / PICK_CELL)
		var z0 := floori((minf(a.y, b.y) - r) / PICK_CELL)
		var z1 := floori((maxf(a.y, b.y) + r) / PICK_CELL)
		for cz in range(z0, z1 + 1):
			for cx in range(x0, x1 + 1):
				var c := Vector2(cx * PICK_CELL + half, cz * PICK_CELL + half)
				if Geometry2D.get_closest_point_to_segment(c, a, b).distance_to(c) > r:
					continue
				var key := Vector2i(cx, cz)
				if not out.has(key):
					out[key] = PackedInt32Array()
				var lst: PackedInt32Array = out[key]
				lst.append(k)
				out[key] = lst
	return out


## Scratch for _pick: per line id the nearest distance (INF: not in reach), its weight and its segment.
static func _pick_buffers(lines: int) -> Dictionary:
	var br := PackedFloat64Array()
	br.resize(lines)
	br.fill(INF)
	var bw := PackedFloat64Array()
	bw.resize(lines)
	var bk := PackedInt32Array()
	bk.resize(lines)
	return {"r": br, "w": bw, "k": bk, "seen": PackedInt32Array()}
