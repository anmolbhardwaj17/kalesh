## Passengers (P2-1074, GAMEPLAY_TRACK.md GP-11): the pure logic of game/missions/actors/passenger_model.gd (board
## within 6 m of a stopped auto, seated within 8 s, the drop and the walk 10 m away within 8 s, the auto leaving
## mid-board, the near miss rule and the footprint gap, the crash change and its severity, the throw, snapshot and
## restore) and the data (passenger groups, the PSG test missions through the schema, their lines exist).
extends RefCounted

const Model := preload("res://missions/actors/passenger_model.gd")
const Schema := preload("res://missions/mission_schema.gd")
const LinesModel := preload("res://missions/lines_model.gd")
const WorldAdapter := preload("res://missions/world_adapter.gd")
const Passenger := preload("res://missions/actors/passenger.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


## A car frame at (x, 0, z) facing compass `heading` (radians): the body faces -Z, so turned by -heading about up.
static func _car(x: float, z: float, heading: float, speed: float) -> Dictionary:
	return {"xf": Transform3D(Basis(Vector3.UP, -heading), Vector3(x, 0.0, z)), "speed": speed, "driven": true}


static func _group(n: int) -> Model:
	var m := Model.new()
	# the hail 2.5 m east of a southbound lane at x 0; they face west (the road)
	m.setup(n, Vector3(2.5, 0.0, 0.0), deg_to_rad(270.0), Vector3(0.0, 0.0, 200.0))
	return m


## Steps until `pred` holds or `max_s` passes; answers the seconds taken (INF when it never held).
static func _run(m: Model, car: Dictionary, max_s: float, pred: Callable) -> float:
	var s := 0.0
	while s < max_s:
		m.step(DT, car)
		s += DT
		if pred.call():
			return s
	return INF


func test_boards_within_6_m_of_a_stopped_auto_and_seats_3_within_8_s() -> void:
	var m := _group(3)
	# heading PI: south, so the auto's left (kerb) side is east, where the hail is
	var far := _car(0.0, -9.0, PI, 0.0)
	m.step(DT, far)
	t.ok(m.state == "waiting", "an auto 9 m off does not board them")
	var moving := _car(0.0, 1.0, PI, 6.0)
	m.step(DT, moving)
	t.ok(m.state == "waiting", "an auto passing at 6 m/s does not board them")
	var stopped := _car(0.0, 3.0, PI, 0.2)
	var secs := _run(m, stopped, 12.0, func() -> bool: return m.state == "riding")
	t.ok(secs <= 8.0, "all 3 seated %.2f s after the stop within 6 m (want 8)" % secs)
	t.ok(m.all_seated(), "every person is seated")
	var seats := {}
	for p: Dictionary in m.people:
		seats[int(p.seat)] = true
		var want := Model.at_car(stopped.xf, m.seats[int(p.seat)])
		t.ok((p.pos as Vector3).distance_to(want) < 0.01, "person %d sits on seat %d of the auto's frame" % [p.i, p.seat])
	t.ok(seats.size() == 3, "3 people take 3 different seats")


func test_the_seats_ride_with_the_auto() -> void:
	var m := _group(2)
	_run(m, _car(0.0, 3.0, PI, 0.0), 12.0, func() -> bool: return m.state == "riding")
	var moved := _car(40.0, 80.0, PI * 0.5, 12.0)
	m.step(DT, moved)
	for p: Dictionary in m.people:
		t.ok((p.pos as Vector3).distance_to(Model.at_car(moved.xf, m.seats[int(p.seat)])) < 0.01, "a seated person follows the auto")


func test_drop_gets_everyone_off_and_10_m_away_within_8_s() -> void:
	var m := _group(3)
	_run(m, _car(0.0, 3.0, PI, 0.0), 12.0, func() -> bool: return m.state == "riding")
	var drop := _car(0.0, 200.0, PI, 0.0)
	m.step(DT, drop)
	t.ok(m.state == "riding", "no one gets off before the drop is reached")
	m.at_drop = true
	var off := _run(m, drop, 10.0, func() -> bool: return m.all_off())
	var secs := off + _run(m, drop, 10.0, func() -> bool: return m.state == "done")
	t.ok(secs <= 8.0, "all off and gone %.2f s after the stop at the drop (want 8)" % secs)
	for p: Dictionary in m.people:
		var d := Vector2(p.pos.x, p.pos.z).distance_to(Vector2(0.0, 200.0))
		t.ok(d >= 10.0, "person %d walked %.2f m from the auto (want 10)" % [p.i, d])
	t.ok(m.at_drop and m.state == "done", "the group is done")


func test_the_auto_leaving_mid_board_leaves_them_waiting() -> void:
	var m := _group(3)
	var stop := _car(0.0, 3.0, PI, 0.0)
	for k in 30:
		m.step(DT, stop)
	t.ok(m.state == "boarding", "boarding began")
	m.step(DT, _car(0.0, 30.0, PI, 8.0))
	t.ok(m.people.all(func(p: Dictionary) -> bool: return p.state == "wait"), "the auto drove off: no one is half in")
	t.ok(m.state == "waiting", "the group waits again")
	var secs := _run(m, _car(0.0, 4.0, PI, 0.0), 12.0, func() -> bool: return m.state == "riding")
	t.ok(secs <= 10.0, "a second stop boards them (%.2f s)" % secs)


func test_near_miss_rule_and_gap() -> void:
	var fwd := Vector2(0.0, 1.0)
	var auto := Vector2(0.7, 1.4)
	var car := Vector2(0.9, 2.2)
	var gap := Model.rect_gap(Vector2.ZERO, fwd, auto, Vector2(2.6, 0.0), fwd, car)
	t.ok(absf(gap - 1.0) < 0.001, "side by side 2.6 m apart: a 1.0 m gap (got %.3f)" % gap)
	t.ok(Model.rect_gap(Vector2.ZERO, fwd, auto, Vector2(1.5, 0.0), fwd, car) == 0.0, "overlapping footprints: gap 0")
	var diag := Model.rect_gap(Vector2.ZERO, fwd, auto, Vector2(3.0, 5.0), fwd, car)
	t.ok(absf(diag - Vector2(3.0 - 1.6, 5.0 - 3.6).length()) < 0.001, "corner to corner: the corner distance (got %.3f)" % diag)
	var turned := Model.rect_gap(Vector2.ZERO, fwd, auto, Vector2(0.0, 5.0), Vector2(1.0, 0.0), car)
	t.ok(absf(turned - (5.0 - 1.4 - 0.9)) < 0.001, "a car across the auto's path: nose to its side (got %.3f)" % turned)
	t.ok(Model.is_near_miss(1.0, 35.0 / 3.6), "1.0 m at 35 km/h is a near miss")
	t.ok(not Model.is_near_miss(1.0, 25.0 / 3.6), "1.0 m at 25 km/h is not")
	t.ok(not Model.is_near_miss(1.6, 50.0 / 3.6), "1.6 m at 50 km/h is not")
	t.ok(not Model.is_near_miss(0.0, 50.0 / 3.6), "a touch is a crash, not a near miss")
	var m := _group(1)
	t.ok(m.near_miss(7), "the first pass of a body counts")
	t.ok(not m.near_miss(7), "the same body at once does not count twice")
	t.ok(m.react() and not m.react(), "one reaction line per gap")


func test_crash_change_and_severity() -> void:
	var m := _group(1)
	var v := Vector3(0.0, 0.0, -12.0)
	var worst := 0.0
	# braking hard (8 m/s^2) is no crash
	for k in 60:
		v.z = minf(0.0, v.z + 8.0 * DT)
		m.t += DT
		worst = maxf(worst, m.push_velocity(v, DT))
	t.ok(Model.severity(worst) == "none", "a full stop on the brakes is no crash (%.2f km/h)" % worst)
	m.reset_motion()
	v = Vector3(0.0, 0.0, -12.0)
	for k in 10:
		m.t += DT
		m.push_velocity(v, DT)
	# into a wall: 43 km/h to a 2 m/s bounce in 3 ticks
	var hit := 0.0
	for k in 3:
		v = v.lerp(Vector3(0.0, 0.0, 2.0), (k + 1) / 3.0)
		m.t += DT
		hit = maxf(hit, m.push_velocity(v, DT))
	t.ok(Model.severity(hit) == "thrown", "a 43 km/h wall throws them out (%.1f km/h change)" % hit)
	t.ok(Model.severity(Model.BUMP_KMH + 1.0) == "bump" and Model.severity(Model.THROWN_KMH - 0.1) == "bump", "between the lines it is a bump")


func test_throw_and_snapshot() -> void:
	var m := _group(3)
	var car := _car(0.0, 3.0, PI, 0.0)
	_run(m, car, 12.0, func() -> bool: return m.state == "riding")
	var snap := m.snapshot()
	t.ok(m.throw_out(car.xf, 30.0), "a crash throws them")
	t.ok(not m.throw_out(car.xf, 40.0), "only once")
	t.ok(m.people.all(func(p: Dictionary) -> bool: return p.state == "thrown"), "everyone is out")
	for p: Dictionary in m.people:
		t.ok(Vector2(p.pos.x, p.pos.z).distance_to(Vector2(0.0, 3.0)) > 1.0, "person %d lands beside the auto" % p.i)
	m.restore(snap)
	t.ok(m.state == "riding" and m.all_seated(), "restore puts the ride back as the snapshot had it")


func test_passenger_data_and_test_missions() -> void:
	var groups := WorldAdapter.passenger_groups()
	t.ok(groups.has("family") and groups.has("single"), "game/data/passengers.json has the family and the single fare")
	var bodies: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/people/bodies.json"))
	var rows := {}
	for b: Dictionary in (bodies as Dictionary).bodies:
		rows[str(b.id)] = float(b.get("weight", 1.0)) > 0.0
	for id: String in groups:
		var errs := Model.validate_group(id, groups[id])
		t.ok(errs.is_empty(), "group %s is valid: %s" % [id, errs])
		for p: Dictionary in groups[id].people:
			t.ok(rows.get(str(p.row), false), "group %s: row %s is a street row of bodies.json" % [id, p.row])
		for kind: String in groups[id].lines:
			var ref: Dictionary = groups[id].lines[kind]
			var set_d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/lines/%s.json" % ref.set))
			t.ok(set_d is Dictionary and LinesModel.validate(set_d).is_empty(), "group %s: line set %s is valid" % [id, ref.set])
			var have := LinesModel.index(set_d) if set_d is Dictionary else {}
			for lid: Variant in ref.ids:
				t.ok(have.has(str(lid)), "group %s: line %s is in set %s" % [id, lid, ref.set])
	t.ok(not Model.validate_group("x", {"people": [], "lines": {}}).is_empty(), "an empty group is refused")
	t.ok(not Model.validate_group("x", {"people": [{"who": "a", "row": "r", "look": "l", "height": 2.4}], "lines": {}}).is_empty(), "a 2.4 m passenger is refused")
	for id: String in ["PSG0", "PSG1"]:
		var d: Variant = Schema.read(id)
		t.ok(d != null and Schema.check(d).is_empty(), "%s passes the schema: %s" % [id, Schema.check(d) if d != null else "missing"])
	var bad := {"id": "x", "kind": "passengers", "at": {"block": "", "x": 0, "z": 0}}
	var refused: Array[Dictionary] = []
	Schema._check_actors([bad], refused)
	t.ok(refused.size() >= 2, "passengers without a group and a drop are refused (%d)" % refused.size())
	t.ok(Passenger != null, "passenger.gd parses")
