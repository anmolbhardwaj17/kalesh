## Routes on the footpath graph for the foot police (P2-1168, police/foot_police.gd). Pure: no scene, node or autoload
## access. The graph is a game/ai/people_paths.gd graph (read only; the fighter pool builds it from
## game/data/people/zones.json). x and z are world metres (east +X, north -Z), points are Vector2(x, z).
## build(graph): the nodes are every path's two ends and each place another path's end joins its line (link()'s
## {path, end -1, s}); the edges run along a path between its next nodes (the metres along it) and across each join
## (the straight gap, at most link's tolerance).
## route(from, to): the shortest way over the graph from the path nearest `from` to the path nearest `to` (Dijkstra; both
## points enter as nodes on their paths), as a polyline that follows each path's centre line (a point every STEP_M) and
## ends at the projections of from and to. {ok, pts (PackedVector2Array), len, paths ([path index]), why}.
## nearest(p): the path nearest p by its side gap plus the gap past an end: {path, s, gap}; path -1 when none within
## NEAR_M. along(pts, m): the point m metres along a polyline (its end past the end). follow(pts, at, from_i): the
## index of the polyline point nearest `at` from from_i on (a short window ahead, so a route never jumps back).
extends RefCounted

const STEP_M := 2.0
const NEAR_M := 30.0
const FOLLOW_WINDOW := 12

var graph: RefCounted = null
## [{path, s, pos: Vector2}]
var nodes: Array[Dictionary] = []
## node -> [[node, cost]]
var edges: Array = []
## path -> [node indices along it, by s]
var on_path: Array = []


func build(g: RefCounted) -> void:
	graph = g
	nodes.clear()
	edges.clear()
	on_path.clear()
	if g == null:
		return
	var marks: Array = []
	for i in g.paths.size():
		marks.append([0.0, float(g.paths[i].len)])
	for a in g.paths.size():
		for e in 2:
			for j: Dictionary in g.paths[a].ends[e]:
				if int(j.end) == -1:
					(marks[int(j.path)] as Array).append(float(j.s))
	var key := {}
	for i in g.paths.size():
		var ss: Array = marks[i]
		ss.sort()
		var list: Array = []
		var last := -INF
		for s: float in ss:
			if s - last < 0.05:
				continue
			last = s
			key["%d|%.2f" % [i, s]] = nodes.size()
			list.append(nodes.size())
			var p: Vector3 = g.point(i, s, 0.0)
			nodes.append({"path": i, "s": s, "pos": Vector2(p.x, p.z)})
			edges.append([])
		on_path.append(list)
		for k in range(1, list.size()):
			_link(int(list[k - 1]), int(list[k]), float(nodes[list[k]].s) - float(nodes[list[k - 1]].s))
	for a in g.paths.size():
		for e in 2:
			var na: int = on_path[a][0] if e == 0 else on_path[a][(on_path[a] as Array).size() - 1]
			for j: Dictionary in g.paths[a].ends[e]:
				var b := int(j.path)
				var nb := -1
				if int(j.end) == 0:
					nb = on_path[b][0]
				elif int(j.end) == 1:
					nb = on_path[b][(on_path[b] as Array).size() - 1]
				else:
					nb = _node_at(b, float(j.s))
				if nb >= 0:
					_link(na, nb, (nodes[na].pos as Vector2).distance_to(nodes[nb].pos))


func _link(a: int, b: int, cost: float) -> void:
	(edges[a] as Array).append([b, cost])
	(edges[b] as Array).append([a, cost])


func _node_at(path: int, s: float) -> int:
	var best := -1
	var best_d := INF
	for n: int in on_path[path]:
		var d := absf(float(nodes[n].s) - s)
		if d < best_d:
			best_d = d
			best = n
	return best


## The path nearest p: {path, s, gap}; path -1 beyond NEAR_M.
func nearest(p: Vector2) -> Dictionary:
	var best := {"path": -1, "s": 0.0, "gap": INF}
	if graph == null:
		return best
	for i in graph.paths.size():
		var pr: Dictionary = graph.project(i, p.x, p.y)
		var gap := maxf(0.0, absf(float(pr.lat)) - float(graph.paths[i].half)) + float(pr.d_end)
		if gap < float(best.gap):
			best = {"path": i, "s": float(pr.s), "gap": gap}
	if float(best.gap) > NEAR_M:
		best.path = -1
	return best


## The nodes joined to the path nearest p (a zone's graph is its own island): their indices.
func reachable(p: Vector2) -> Array[int]:
	var out: Array[int] = []
	var a := nearest(p)
	if int(a.path) < 0:
		return out
	var seen := {}
	var todo: Array = (on_path[int(a.path)] as Array).duplicate()
	while not todo.is_empty():
		var k := int(todo.pop_back())
		if seen.has(k):
			continue
		seen[k] = true
		out.append(k)
		for e: Array in edges[k]:
			if not seen.has(int(e[0])):
				todo.append(int(e[0]))
	return out


## The shortest way over the graph from near `from` to near `to`.
func route(from: Vector2, to: Vector2) -> Dictionary:
	var out := {"ok": false, "pts": PackedVector2Array(), "len": 0.0, "paths": [], "why": ""}
	var a := nearest(from)
	var b := nearest(to)
	if int(a.path) < 0 or int(b.path) < 0:
		out.why = "off the footpath graph (%s)" % ("start" if int(a.path) < 0 else "end")
		return out
	# the two ends as extra nodes on their paths
	var n := nodes.size()
	var src := n
	var dst := n + 1
	var extra := {src: [], dst: []}
	for pair: Array in [[src, a], [dst, b]]:
		var id: int = pair[0]
		var at: Dictionary = pair[1]
		var lo := -1
		var hi := -1
		for k: int in on_path[int(at.path)]:
			if float(nodes[k].s) <= float(at.s):
				lo = k
			elif hi < 0:
				hi = k
		for k: int in [lo, hi]:
			if k >= 0:
				(extra[id] as Array).append([k, absf(float(nodes[k].s) - float(at.s))])
	if int(a.path) == int(b.path):
		(extra[src] as Array).append([dst, absf(float(b.s) - float(a.s))])
	# Dijkstra over the nodes plus the two ends (a few dozen: a plain scan is enough)
	var dist := PackedFloat32Array()
	dist.resize(n + 2)
	dist.fill(INF)
	var prev := PackedInt32Array()
	prev.resize(n + 2)
	prev.fill(-1)
	var done := PackedByteArray()
	done.resize(n + 2)
	dist[src] = 0.0
	for _i in n + 2:
		var u := -1
		var best := INF
		for k in n + 2:
			if done[k] == 0 and dist[k] < best:
				best = dist[k]
				u = k
		if u < 0 or u == dst:
			break
		done[u] = 1
		var nbrs: Array = []
		if u < n:
			nbrs = (edges[u] as Array).duplicate()
			for e: int in [src, dst]:
				for x: Array in extra[e]:
					if int(x[0]) == u:
						nbrs.append([e, float(x[1])])
		else:
			nbrs = extra.get(u, [])
		for x: Array in nbrs:
			var v := int(x[0])
			var nd := dist[u] + float(x[1])
			if nd < dist[v]:
				dist[v] = nd
				prev[v] = u
	if dist[dst] == INF:
		out.why = "no way over the graph"
		return out
	var chain: Array[Dictionary] = []
	var c := dst
	while c >= 0:
		chain.push_front(a if c == src else (b if c == dst else nodes[c]))
		c = prev[c]
	var pts := PackedVector2Array()
	var paths: Array = []
	for k in chain.size():
		var cur: Dictionary = chain[k]
		if k == 0:
			pts.append(_pt(int(cur.path), float(cur.s)))
			continue
		var was: Dictionary = chain[k - 1]
		if int(was.path) == int(cur.path):
			var s0 := float(was.s)
			var s1 := float(cur.s)
			var steps := maxi(1, ceili(absf(s1 - s0) / STEP_M))
			for q in range(1, steps + 1):
				pts.append(_pt(int(cur.path), lerpf(s0, s1, float(q) / steps)))
			if paths.is_empty() or int(paths[paths.size() - 1]) != int(cur.path):
				paths.append(int(cur.path))
		else:
			pts.append(_pt(int(cur.path), float(cur.s)))
	out.ok = true
	out.pts = pts
	out.len = length(pts)
	out.paths = paths
	return out


func _pt(path: int, s: float) -> Vector2:
	var p: Vector3 = graph.point(path, s, 0.0)
	return Vector2(p.x, p.z)


static func length(pts: PackedVector2Array) -> float:
	var l := 0.0
	for i in range(1, pts.size()):
		l += pts[i - 1].distance_to(pts[i])
	return l


## The point m metres along a polyline (its last point past the end, its first before the start).
static func along(pts: PackedVector2Array, m: float) -> Vector2:
	if pts.is_empty():
		return Vector2.ZERO
	var left := maxf(m, 0.0)
	for i in range(1, pts.size()):
		var seg := pts[i - 1].distance_to(pts[i])
		if left <= seg:
			return pts[i - 1].lerp(pts[i], left / seg) if seg > 1e-6 else pts[i]
		left -= seg
	return pts[pts.size() - 1]


## The metres left from point index i to the end.
static func left_from(pts: PackedVector2Array, i: int) -> float:
	var l := 0.0
	for k in range(maxi(i, 0) + 1, pts.size()):
		l += pts[k - 1].distance_to(pts[k])
	return l


## The index of the polyline point nearest `at`, from from_i on within FOLLOW_WINDOW points.
static func follow(pts: PackedVector2Array, at: Vector2, from_i: int) -> int:
	var best := clampi(from_i, 0, maxi(pts.size() - 1, 0))
	var best_d := INF
	for i in range(clampi(from_i, 0, pts.size()), mini(pts.size(), from_i + FOLLOW_WINDOW)):
		var d := pts[i].distance_squared_to(at)
		if d < best_d:
			best_d = d
			best = i
	return best


## The way to steer from `at` along a polyline: toward the point carrot metres past the nearest point i.
static func carrot(pts: PackedVector2Array, at: Vector2, i: int, carrot_m: float) -> Vector2:
	if pts.size() < 2:
		return Vector2.ZERO
	var m := 0.0
	for k in range(1, i + 1):
		m += pts[k - 1].distance_to(pts[k])
	var p := along(pts, m + carrot_m)
	var d := p - at
	return d.normalized() if d.length() > 0.05 else Vector2.ZERO
