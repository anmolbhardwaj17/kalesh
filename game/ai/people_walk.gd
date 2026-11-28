## Walking on footpaths (P2-162, pure: no nodes, unit tested in game/tests/test_people.gd). The seed of the P3
## pedestrians: when the navigation core of P3 lands (game/ai/ped_brain.gd), it replaces this file behind the same
## calls of game/ai/people.gd.
## A path is a strip of footpath: a centre line (world metres), a half width and a grid over it (GRID_S metres along,
## GRID_L across) that says where a body fits (people_scan.gd asks the world once when the zone wakes) and how high
## the ground is. Paths join at their ends; an end that joins nothing is a portal, where walkers leave and arrive.
## A walker lives in its path's own frame: `s` metres along and `lat` metres to the left of the centre line. It keeps
## to its left of the strip (as traffic does here), looks LOOK_M ahead and picks the line across the strip that is free
## of things and of people coming the other way or going slower, eases over to it, slows behind someone it cannot
## pass, and waits rather than walk into anything. A walker never leaves its strip: `lat` is clamped to the grid.
## Everything is in packed arrays; a walker thinks every THINK ticks and far walkers step at a lower rate (rates()).
extends "res://ai/people_paths.gd"

const LOOK_M := 4.5
## A walker thinks (its line across the strip, its pace) every THINK of its steps: 5 times a second near the camera.
## Thinking is the larger half of a walker's cost; what keeps bodies apart is the step's own clearance, every step.
const THINK := 12
## Centre to centre: people never come closer (m), and the room a walker wants to its side of another.
const MIN_GAP := 0.42
const SIDE_GAP := 0.6
const ACCEL := 1.6
const LAT_SPEED := 0.7
## A blocked walker turns round after this long (s), so two streams never lock.
const STUCK_S := 5.0
## After a corner or a join the drawn point walks back onto the path's frame this much faster than the walker (m/s).
const CATCH_UP := 0.8
const TURN := 3.2
const WORLD_CELL := 1.2

var count := 0
# walkers
var w_path := PackedInt32Array()
var w_dir := PackedFloat32Array()
var w_s := PackedFloat32Array()
var w_lat := PackedFloat32Array()
var w_goal := PackedFloat32Array()
var w_side := PackedFloat32Array()
var w_speed := PackedFloat32Array()
var w_v := PackedFloat32Array()
var w_want := PackedFloat32Array()
var w_stuck := PackedFloat32Array()
var w_alive := PackedByteArray()
var w_held := PackedByteArray()
var w_rate := PackedByteArray()
var w_pos := PackedVector3Array()
var w_true := PackedVector3Array()
var w_head := PackedFloat32Array()
var w_seg := PackedInt32Array()
## Walkers that reached a portal this step (the owner takes them out or sends them back).
var arrived := PackedInt32Array()
var ticks := 0
var _free_slots: Array[int] = []
var _buckets := {}
## Walkers binned by where they are in the world (cells of WORLD_CELL metres): two walkers on different paths that
## share ground (a join, a crossing) keep clear of each other too.
var _world := {}
var w_wcell: Array[Vector2i] = []
## Standing people, in the same bins as -1 - index: a walker keeps its distance from them exactly, whatever its path.
var st_pos := PackedVector3Array()
var _st_free: Array[int] = []
var _nobody := PackedInt32Array()


# ------------------------------------------------------------------ walkers


## A walker on `path` at s, walking toward its end (dir 1) or start (-1) at `speed` m/s, keeping `side` (0..1) of
## the way from the middle to its left edge. Its index, or -1 when the spot is taken.
func spawn(path: int, s: float, dir: float, speed: float, side: float) -> int:
	var p: Dictionary = paths[path]
	var lat := _pref(path, dir, side)
	if not is_free(path, s, lat):
		# the nearest free line across the strip
		var found := false
		for j in int(p.nl):
			if is_free(path, s, lat_of(path, j)) and (not found or absf(lat_of(path, j) - _pref(path, dir, side)) < absf(lat - _pref(path, dir, side))):
				lat = lat_of(path, j)
				found = true
		if not found:
			return -1
	var at := point(path, s, lat)
	for o in _near_world(at):
		var q := w_true[o] if o >= 0 else st_pos[-1 - o]
		if Vector2(q.x - at.x, q.z - at.z).length() < MIN_GAP * 1.6:
			return -1
	var i: int
	if _free_slots.is_empty():
		i = w_path.size()
		w_path.append(0)
		w_dir.append(0)
		w_s.append(0)
		w_lat.append(0)
		w_goal.append(0)
		w_side.append(0)
		w_speed.append(0)
		w_v.append(0)
		w_want.append(0)
		w_stuck.append(0)
		w_alive.append(0)
		w_held.append(0)
		w_rate.append(1)
		w_pos.append(Vector3.ZERO)
		w_true.append(Vector3.ZERO)
		w_head.append(0)
		w_seg.append(0)
		w_wcell.append(Vector2i.ZERO)
	else:
		i = _free_slots.pop_back()
	w_path[i] = path
	w_dir[i] = dir
	w_s[i] = s
	w_lat[i] = lat
	w_goal[i] = lat
	w_side[i] = side
	w_speed[i] = speed
	w_v[i] = speed
	w_want[i] = speed
	w_stuck[i] = 0.0
	w_alive[i] = 1
	w_held[i] = 0
	w_rate[i] = 1
	var at0 := point(path, s, lat)
	at0.y = height_at(path, s, lat, at0.x, at0.z)
	w_true[i] = at0
	w_pos[i] = at0
	w_head[i] = heading(path, s, dir)
	w_seg[i] = 0
	count += 1
	_bucket_add(i)
	w_wcell[i] = _wcell(w_true[i])
	_world_add(i)
	return i


func remove(i: int) -> void:
	if i < 0 or i >= w_alive.size() or w_alive[i] == 0:
		return
	_bucket_drop(i)
	_world_drop(i)
	w_alive[i] = 0
	_free_slots.append(i)
	count -= 1


func _pref(path: int, dir: float, side: float) -> float:
	var room := maxf(0.0, float(paths[path].half) - 0.35)
	return dir * side * room


# walkers are binned by path and 2 m of s, so a walker reads only its neighbours
func _key(path: int, s: float) -> int:
	return path * 4096 + int(s * 0.5)


func _bucket_add(i: int) -> void:
	var k := _key(w_path[i], w_s[i])
	if not _buckets.has(k):
		_buckets[k] = PackedInt32Array()
	var b: PackedInt32Array = _buckets[k]
	b.append(i)
	_buckets[k] = b
	w_seg[i] = k


func _bucket_drop(i: int) -> void:
	var k := w_seg[i]
	var b: PackedInt32Array = _buckets.get(k, PackedInt32Array())
	var at := b.find(i)
	if at >= 0:
		b.remove_at(at)
		_buckets[k] = b


static func _wcell(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x / WORLD_CELL), floori(p.z / WORLD_CELL))


func _world_add(i: int) -> void:
	var k := w_wcell[i]
	var b: PackedInt32Array = _world.get(k, PackedInt32Array())
	b.append(i)
	_world[k] = b


func _world_drop(i: int) -> void:
	var k := w_wcell[i]
	var b: PackedInt32Array = _world.get(k, PackedInt32Array())
	var at := b.find(i)
	if at >= 0:
		b.remove_at(at)
		if b.is_empty():
			_world.erase(k)
		else:
			_world[k] = b


## A standing person at (x, z): its handle for remove_static().
func add_static(x: float, z: float) -> int:
	var k: int
	if _st_free.is_empty():
		k = st_pos.size()
		st_pos.append(Vector3.ZERO)
	else:
		k = _st_free.pop_back()
	st_pos[k] = Vector3(x, 0.0, z)
	var key := _wcell(st_pos[k])
	var b: PackedInt32Array = _world.get(key, PackedInt32Array())
	b.append(-1 - k)
	_world[key] = b
	return k


func remove_static(k: int) -> void:
	if k < 0 or k >= st_pos.size():
		return
	var key := _wcell(st_pos[k])
	var b: PackedInt32Array = _world.get(key, PackedInt32Array())
	var at := b.find(-1 - k)
	if at >= 0:
		b.remove_at(at)
		if b.is_empty():
			_world.erase(key)
		else:
			_world[key] = b
	_st_free.append(k)


## The walkers of every path (and the standing people, as -1 - index) within about a metre of a world point.
func _near_world(p: Vector3) -> PackedInt32Array:
	var out := PackedInt32Array()
	var c := _wcell(p)
	for dx in range(-1, 2):
		for dz in range(-1, 2):
			var b: Variant = _world.get(Vector2i(c.x + dx, c.y + dz))
			if b != null:
				out.append_array(b)
	return out


func _near(path: int, s: float, reach: float) -> PackedInt32Array:
	var out := PackedInt32Array()
	for k in range(_key(path, maxf(0.0, s - reach)), _key(path, s + reach) + 1):
		out.append_array(_buckets.get(k, PackedInt32Array()))
	return out


## How often each walker steps, by its distance to `focus`: every tick within near_m, every second tick to far_m,
## every fourth beyond (at 48 m a quarter rate step is under 10 cm, a pixel or two). Called a few times a second by the owner.
func rates(focus: Vector3, near_m := 20.0, far_m := 48.0) -> void:
	for i in w_alive.size():
		if w_alive[i] == 0:
			continue
		var d := Vector2(w_pos[i].x - focus.x, w_pos[i].z - focus.z).length()
		w_rate[i] = 1 if d < near_m else (2 if d < far_m else 4)


## One sim tick. Fills `arrived`.
func step(dt: float) -> void:
	ticks += 1
	arrived.clear()
	for i in w_alive.size():
		if w_alive[i] == 0:
			continue
		var rate := int(w_rate[i])
		if (ticks + i) % rate != 0:
			continue
		var h := dt * float(rate)
		if (ticks / rate + i) % THINK == 0:
			_think(i)
		_move(i, h)


func _think(i: int) -> void:
	var path := w_path[i]
	var p: Dictionary = paths[path]
	var dir := w_dir[i]
	var s := w_s[i]
	var lat := w_lat[i]
	var nl := _nl[path]
	var ns := _ns[path]
	var free := _free[path]
	var occ := _occ[path]
	var pref := _pref(path, dir, w_side[i])
	var others := _near(path, s + dir * LOOK_M * 0.5, LOOK_M * 0.5 + 1.0)
	var best := lat
	var best_cost := INF
	var i0 := clampi(roundi(s / GRID_S), 0, ns - 1)
	var steps := int(LOOK_M / GRID_S)
	for j in nl:
		var lj := (float(j) - float(nl - 1) * 0.5) * GRID_L
		var cost := absf(lj - pref) + absf(lj - lat) * 0.6
		# things in the way on this line, the nearer the worse; the first cell is where the walker is
		for n in range(1, steps + 1):
			var ii := i0 + n * int(dir)
			if ii < 0 or ii >= ns:
				break
			var k := ii * nl + j
			if free[k] == 0 or occ[k] > 0:
				cost += 40.0 / float(n) if n > 1 else 400.0
				break
		for o in others:
			if o == i:
				continue
			var ds := (w_s[o] - s) * dir
			if ds < -0.9 or ds > LOOK_M:
				continue
			if absf(lj - w_lat[o]) >= SIDE_GAP:
				continue
			# someone alongside: their line is taken, whichever way they walk
			if ds < 0.9:
				cost += 30.0
				continue
			var closing := w_v[i] - w_v[o] * w_dir[o] * dir
			if closing > 0.05:
				cost += 6.0 * closing / maxf(ds, 0.3)
		if cost < best_cost:
			best_cost = cost
			best = lj
	w_goal[i] = best
	# speed: behind someone on the walker's own line, or in front of a thing it has not yet stepped round
	var want := w_speed[i]
	for o in others:
		if o == i:
			continue
		var ds := (w_s[o] - s) * dir
		if ds <= 0.0 or ds > 1.6 or absf(w_lat[o] - lat) >= SIDE_GAP * 0.8:
			continue
		var ahead := w_v[o] * w_dir[o] * dir
		want = minf(want, maxf(0.0, ahead) + maxf(0.0, ds - MIN_GAP - 0.15) * 1.5)
	for n in range(1, 3):
		var ii := i0 + n * int(dir)
		if ii < 0 or ii >= ns:
			break
		var k := cell(path, float(ii) * GRID_S, lat)
		if free[k] == 0 or occ[k] > 0:
			want = minf(want, 0.0 if n == 1 else 0.35)
			break
	w_want[i] = want


func _move(i: int, dt: float) -> void:
	var path := w_path[i]
	var p: Dictionary = paths[path]
	var dir := w_dir[i]
	var v := move_toward(w_v[i], w_want[i], ACCEL * dt)
	var s := w_s[i] + dir * v * dt
	var lat := move_toward(w_lat[i], w_goal[i], LAT_SPEED * dt * (1.0 if v > 0.15 else 0.6))
	var edge := float(int(p.nl) - 1) * 0.5 * GRID_L
	lat = clampf(lat, -edge, edge)
	# never into a thing or a person: the whole step, else only along, else only across, else stay; the next think
	# finds a way round
	# things every step; people every second step (two walkers close 5 cm a tick at most, the room is 6 cm more than
	# the gap they must keep). A walker a person held up on its checked step stays put on the step between.
	var checked := (ticks + i) % 2 == 0 or w_rate[i] > 1
	if not checked and w_held[i] == 1:
		s = w_s[i]
		lat = w_lat[i]
		v = 0.0
	else:
		var others := _near_world(w_true[i]) if checked else _nobody
		var held := 0
		if not _clear(i, path, s, lat, dir, others):
			held = 1
			if _clear(i, path, s, w_lat[i], dir, others):
				lat = w_lat[i]
			elif _clear(i, path, w_s[i], lat, dir, others):
				s = w_s[i]
				v = 0.0
			else:
				s = w_s[i]
				lat = w_lat[i]
				v = 0.0
		if checked:
			w_held[i] = held
	w_v[i] = v
	w_stuck[i] = w_stuck[i] + dt if v < 0.1 else 0.0
	if w_stuck[i] > STUCK_S:
		w_stuck[i] = 0.0
		w_dir[i] = -dir
		w_goal[i] = _pref(path, -dir, w_side[i])
		dir = -dir
	var length := float(p.len)
	if s > length or s < 0.0:
		var end := 1 if s > length else 0
		var joins: Array = p.ends[end]
		if joins.is_empty():
			s = clampf(s, 0.0, length)
			arrived.append(i)
		else:
			# onto the joined path where the walker stands (its point in that path's frame), on a free line there;
			# when the join has no room, back the way it came
			var j: Dictionary = joins[(i * 7 + ticks) % joins.size()]
			var np_i := int(j.path)
			var np: Dictionary = paths[np_i]
			var here := point(path, clampf(s, 0.0, length), lat)
			var at := project(np_i, here.x, here.z)
			var ndir := 1.0 if int(j.end) == 0 else -1.0
			if int(j.end) < 0:
				ndir = 1.0 if (i + ticks) % 2 == 0 else -1.0
			var edge_n := float(int(np.nl) - 1) * 0.5 * GRID_L
			var ns := clampf(float(at.s) + ndir * 0.05, 0.0, float(np.len))
			var nlat := clampf(float(at.lat), -edge_n, edge_n)
			var found := is_free(np_i, ns, nlat)
			if not found:
				for jj in int(np.nl):
					var lj := lat_of(np_i, jj)
					if is_free(np_i, ns, lj) and (not found or absf(lj - float(at.lat)) < absf(nlat - float(at.lat))):
						nlat = lj
						found = true
			if found:
				_bucket_drop(i)
				path = np_i
				w_path[i] = path
				w_dir[i] = ndir
				s = ns
				lat = nlat
				w_goal[i] = _pref(path, ndir, w_side[i])
				w_s[i] = s
				_bucket_add(i)
				dir = ndir
			else:
				s = clampf(s, 0.0, length)
				w_dir[i] = -dir
				w_goal[i] = _pref(path, -dir, w_side[i])
				dir = -dir
	w_s[i] = s
	w_lat[i] = lat
	var k := _key(path, s)
	if k != w_seg[i]:
		_bucket_drop(i)
		_bucket_add(i)
	# the drawn point: the path's frame, eased over a corner or a join so the body never jumps
	var now := point(path, s, lat)
	now.y = ground_y(path, s, lat)
	w_true[i] = now
	var wc := _wcell(now)
	if wc != w_wcell[i]:
		_world_drop(i)
		w_wcell[i] = wc
		_world_add(i)
	# it follows the frame at a walker's own pace plus a little, so a corner's or a join's side step is walked
	var flat := Vector2(w_pos[i].x, w_pos[i].z).move_toward(Vector2(now.x, now.z), (v + CATCH_UP) * dt)
	# (P2-659) on the ground where the drawn point stands, a step taken where its edge is: the height of the walk grid
	# between cells (ground_y), at the frame's point moved by how far the drawn point is off it. It used to follow the
	# nearer cell's height at 1.2 m/s, which held a walker 0.19 m over the paving at the Sis Ganj gate step
	# (P2-671) and on a stair finer than the grid, the ground ray's height there (height_at)
	var off := Vector2(flat.x - now.x, flat.y - now.z)
	var y := now.y
	var ds := s
	var dl := lat
	if off.length_squared() > 1e-4:
		var d := tangent(path, s)
		ds = s + off.dot(d)
		dl = lat + off.dot(Vector2(d.y, -d.x))
		y = ground_y(path, ds, dl)
	if ground_ray.is_valid() and stepped(path, ds, dl):
		y = height_at(path, ds, dl, flat.x, flat.y)
	var next := Vector3(flat.x, y, flat.y)
	var step_v := Vector2(next.x - w_pos[i].x, next.z - w_pos[i].z)
	if step_v.length() > 0.25 * dt:
		w_head[i] = rotate_toward(w_head[i], atan2(step_v.x, -step_v.y), TURN * dt)
	w_pos[i] = next


## May walker `i` be at (s, lat) of its path: the cell there and the one a quarter metre on are free of things, and it
## does not come nearer to anybody who is already within MIN_GAP and a bit.
func _clear(i: int, path: int, s: float, lat: float, dir: float, others: PackedInt32Array) -> bool:
	var length := _len[path]
	# where it goes must be free; a walker that finds itself in a taken cell (a person sat down there) may step out
	if not is_free(path, clampf(s + dir * 0.25, 0.0, length), lat):
		return false
	if not is_free(path, clampf(s, 0.0, length), lat) and is_free(path, clampf(w_s[i], 0.0, length), w_lat[i]):
		return false
	if others.size() < 2:
		return true
	var room := MIN_GAP * 1.15
	var to := point(path, clampf(s, 0.0, length), lat)
	var from := w_true[i]
	for o in others:
		if o == i:
			continue
		var q := w_true[o] if o >= 0 else st_pos[-1 - o]
		var d := Vector2(q.x - to.x, q.z - to.z).length()
		if d < room and d < Vector2(q.x - from.x, q.z - from.z).length():
			return false
	return true


## The smallest centre to centre distance between two walkers now (a check).
func closest_pair() -> float:
	var best := INF
	for i in w_alive.size():
		if w_alive[i] == 0:
			continue
		for j in range(i + 1, w_alive.size()):
			if w_alive[j] == 1:
				best = minf(best, Vector2(w_pos[i].x - w_pos[j].x, w_pos[i].z - w_pos[j].z).length())
	return best
