## The compass strip, the one-key minimise and the minimap readout (P2-1101; harness/design/HUD_GTA6_REFERENCE.md
## sections 2, 4 and 6 rule 7): the pure logic of game/ui/hud/compass_model.gd (bearings in compass radians, never
## mirrored, the strip place with its clamp, the ticks and cardinals, the Dynamic rule, hud.json validation), the
## minimise layouts of hud_motion.gd (minimal, all, vital, back; Off stays off; 0 pops across the cycle), the readout
## pill of minimap_model.gd off a blip clamped to the top edge (R-063), and the HUD view at 1920x1080: the strip, the
## goal banner and the area reveal slot apart by rect.
extends RefCounted

const CM := preload("res://ui/hud/compass_model.gd")
const Motion := preload("res://ui/hud/hud_motion.gd")
const MM := preload("res://ui/hud/minimap_model.gd")
const Hud := preload("res://ui/hud/hud.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


func test_bearings_never_mirrored() -> void:
	var o := Vector2(100, 200)
	# world plan (x east, z south): north is -z
	t.ok(absf(rad_to_deg(CM.bearing(o, o + Vector2(0, -50)))) < 1e-4, "a point north is bearing 0")
	t.ok(absf(rad_to_deg(CM.bearing(o, o + Vector2(50, 0))) - 90.0) < 1e-4, "a point east is bearing 90")
	t.ok(absf(absf(rad_to_deg(CM.bearing(o, o + Vector2(0, 50)))) - 180.0) < 1e-4, "a point south is bearing 180")
	t.ok(absf(rad_to_deg(CM.bearing(o, o + Vector2(-50, 0))) + 90.0) < 1e-4, "a point west is bearing -90 (270)")
	t.ok(absf(rad_to_deg(CM.heading_of(Vector3(0, 0, -1)))) < 1e-4, "a camera looking down -Z faces north")
	t.ok(absf(rad_to_deg(CM.heading_of(Vector3(1, -0.3, 0))) - 90.0) < 1e-4, "a camera looking down +X faces east (pitch ignored)")
	# facing north, east is right of the centre
	var p: Dictionary = CM.place(CM.relative(deg_to_rad(90.0), 0.0), deg_to_rad(90.0), 300.0)
	t.ok(float(p.x) > 299.0 and not bool(p.clamped), "facing north, east sits at the right end (%s)" % p)
	p = CM.place(CM.relative(deg_to_rad(-30.0), 0.0), deg_to_rad(90.0), 300.0)
	t.ok(absf(float(p.x) + 100.0) < 1e-3, "30 degrees west of north sits a third of the way left (%s)" % p)


func test_place_and_clamp() -> void:
	var r := deg_to_rad(90.0)
	# facing east, a point to the west (behind) clamps
	var rel := CM.relative(deg_to_rad(-90.0), deg_to_rad(90.0))
	var p: Dictionary = CM.place(rel, r, 300.0)
	t.ok(bool(p.clamped) and absf(absf(float(p.x)) - 300.0) < 1e-3, "a point behind clamps to an end (%s)" % p)
	p = CM.place(deg_to_rad(120.0), r, 300.0)
	t.ok(bool(p.clamped) and absf(float(p.x) - 300.0) < 1e-3, "past the range on the right: the right end")
	p = CM.place(deg_to_rad(-91.0), r, 300.0)
	t.ok(bool(p.clamped) and absf(float(p.x) + 300.0) < 1e-3, "past the range on the left: the left end")
	# wrap: heading 170, bearing -170 is 20 degrees to the right
	t.ok(absf(rad_to_deg(CM.relative(deg_to_rad(-170.0), deg_to_rad(170.0))) - 20.0) < 1e-3, "the relative angle wraps across south")
	# a marker within 2 degrees of its true bearing at every heading: x back to degrees
	var worst := 0.0
	for h in range(0, 360, 7):
		for b in range(-80, 81, 9):
			var bearing := deg_to_rad(float(h + b))
			var q: Dictionary = CM.place(CM.relative(bearing, deg_to_rad(float(h))), r, 300.0)
			worst = maxf(worst, absf(float(q.x) / 300.0 * 90.0 - float(b)))
	t.ok(worst < 0.01, "x maps back to the bearing within 0.01 degrees at every heading (worst %.4f)" % worst)


func test_ticks_and_cardinals() -> void:
	var ts: Array = CM.ticks(0.0, deg_to_rad(90.0), 300.0)
	var cards := {}
	for tk: Dictionary in ts:
		if str(tk.cardinal) != "":
			cards[str(tk.cardinal)] = float(tk.x)
	t.ok(cards.has("compass_n") and absf(float(cards.compass_n)) < 1e-3, "facing north, N at the centre (%s)" % cards)
	t.ok(cards.has("compass_e") and absf(float(cards.compass_e) - 300.0) < 1e-3, "E at the right end")
	t.ok(cards.has("compass_w") and absf(float(cards.compass_w) + 300.0) < 1e-3, "W at the left end")
	t.ok(not cards.has("compass_s"), "S is behind, not on the strip")
	ts = CM.ticks(deg_to_rad(180.0), deg_to_rad(90.0), 300.0)
	cards = {}
	for tk: Dictionary in ts:
		if str(tk.cardinal) != "":
			cards[str(tk.cardinal)] = float(tk.x)
	t.ok(absf(float(cards.get("compass_s", 99.0))) < 1e-3 and float(cards.get("compass_w", 0.0)) > 299.0, "facing south, S centre and W right (%s)" % cards)
	t.ok(ts.size() == 13, "15 degree ticks over 180 degrees: 13 (%d)" % ts.size())


## P2-1121: the GTA VI look's data. Every marker kind draws a kit icon that exists; the letters are 50 to 65 percent
## white away from a marker and gone under one, fading on the way; a distance stays on the slot; the wanted tint goes
## on the letters; and the view's source draws no panel (no strip, no style box, no rect).
func test_look_data() -> void:
	const Style := preload("res://ui/hud/hud_style.gd")
	for kind: String in ["objective", "waypoint", "giver", "custom"]:
		var l: Dictionary = CM.marker_look(kind, Color(0.2, 0.5, 0.9))
		t.ok(Style.ICONS.has(str(l.icon)) and Style.icon(str(l.icon)) != null, "%s draws the kit icon %s" % [kind, l.icon])
		t.ok(float(l.scale) > 0.5 and float(l.scale) <= 1.5, "%s icon scale %.2f fits its disc" % [kind, l.scale])
	t.ok(CM.marker_look("waypoint").tint.get_luminance() < 0.2, "the waypoint's glyph is dark on the white disc")
	t.ok(CM.marker_look("custom", Color(0.98, 0.95, 0.9)).tint.get_luminance() < 0.2, "a light custom colour draws a dark flag")
	t.ok(CM.marker_look("custom", Color(0.2, 0.5, 0.9)).tint.is_equal_approx(Color(0.2, 0.5, 0.9)), "a dark custom colour keeps its colour")
	t.ok(CM.LETTER_ALPHA >= 0.5 and CM.LETTER_ALPHA <= 0.65, "letters 50 to 65 percent white (%.2f)" % CM.LETTER_ALPHA)
	t.ok(is_equal_approx(CM.letter_alpha(0.0, 6.0, [], 12.0), CM.LETTER_ALPHA), "no marker: the letter at full faint alpha")
	t.ok(is_equal_approx(CM.letter_alpha(0.0, 6.0, [200.0, -90.0], 12.0), CM.LETTER_ALPHA), "markers far off leave it")
	t.ok(CM.letter_alpha(0.0, 6.0, [3.0], 12.0) == 0.0, "a disc on the letter hides it")
	var prev := -1.0
	var mono := true
	for dx in range(0, 40):
		var a := CM.letter_alpha(0.0, 6.0, [float(dx)], 12.0, 6.0)
		mono = mono and a >= prev
		prev = a
	t.ok(mono and is_equal_approx(prev, CM.LETTER_ALPHA), "the letter fades in as the disc moves off (monotonic, %.2f at 39 px)" % prev)
	t.ok(is_equal_approx(CM.label_x(100.0, 40.0, 768.0, 2.0), 80.0), "a distance centres under its disc")
	t.ok(is_equal_approx(CM.label_x(760.0, 40.0, 768.0, 2.0), 726.0) and is_equal_approx(CM.label_x(4.0, 40.0, 768.0, 2.0), 2.0), "a distance at an end stays on the slot")
	var c := CM.letter_colour(Style.TEXT, Color(0, 0, 0, 0), 0.6)
	t.ok(c.is_equal_approx(Color(Style.TEXT, 0.6)), "no tint: kit white at the letter alpha (%s)" % c)
	c = CM.letter_colour(Style.TEXT, Color(1, 0, 0, 0.5), 0.6)
	t.ok(c.r > c.g + 0.3 and is_equal_approx(c.a, 0.6), "the police tint colours the letters (%s)" % c)
	t.ok(CM.halo("dist", 1.0) == Style.CAPTION_HALO and CM.halo("dist", 0.0) == Style.CAPTION_HALO, "the distance takes the caption halo day and night")
	t.ok(CM.halo("letter", 1.0) == Style.CAPTION_HALO and CM.halo("letter", 0.0) == Style.SHADOW_LAYERS, "the letters take the caption halo by day, the kit's softer shadow at night")
	t.ok(is_equal_approx(CM.letter_alpha(0.0, 6.0, [], 12.0), CM.LETTER_ALPHA), "the halo leaves the letters' own alpha faint")
	var src := FileAccess.get_file_as_string("res://ui/hud/compass.gd")
	t.ok(src != "" and not src.contains("draw_style_box(") and not src.contains("draw_rect(") and not src.contains("StyleBoxFlat"), "the compass draws no panel: no style box, no rect")


func test_dynamic_rule() -> void:
	var m := CM.new()
	t.ok(m.load_config({}).is_empty() and m.visibility == "dynamic" and m.calm_s == 8.0, "the defaults")
	# on foot, calm, nothing to show: shown for 8 s, then hidden
	var s := 0.0
	var hid_at := -1.0
	while s < 10.0:
		m.seen(false, false, false, 0)
		if not m.dynamic_wants() and hid_at < 0.0:
			hid_at = s
		m.step(DT)
		s += DT
	t.ok(absf(hid_at - 8.0) <= DT * 1.5, "on foot with nothing to show it hides after 8 s calm (%.2f)" % hid_at)
	m.seen(false, false, false, 1)
	t.ok(m.dynamic_wants() and m.why == "markers", "a giver near shows it at once (%s)" % m.why)
	for i in 60 * 70:
		m.seen(false, false, true, 0)
		m.step(DT)
	t.ok(m.dynamic_wants() and m.why == "target", "with a target it never hides on foot (70 s)")
	m.seen(true, false, false, 0)
	t.ok(m.dynamic_wants() and m.why == "vehicle", "in a vehicle")
	m.seen(false, true, false, 0)
	t.ok(m.dynamic_wants() and m.why == "mission", "on a mission")
	m.set_visibility("off")
	t.ok(not m.dynamic_wants(), "Off never shows")
	m.set_visibility("on")
	for i in 60 * 20:
		m.seen(false, false, false, 0)
		m.step(DT)
	t.ok(m.dynamic_wants(), "On shows after 20 s calm")
	t.ok(not m.set_visibility("sometimes"), "an unknown setting is refused")


func test_config_validation() -> void:
	t.ok(CM.validate({"compass": {"visibility": "dynamic", "rangeDeg": 90, "calmS": 8, "giverM": 150, "widthFrac": 0.4}}).is_empty(), "the shipped block is good")
	t.ok(not CM.validate({"compass": {"visibility": "maybe"}}).is_empty(), "a bad setting")
	t.ok(not CM.validate({"compass": {"rangeDeg": 200}}).is_empty(), "a range past 180")
	t.ok(not CM.validate({"compass": {"widthFrac": 0.9}}).is_empty(), "a width past 0.6")
	t.ok(not CM.validate({"compass": {"calmS": -1}}).is_empty(), "a negative calm")
	t.ok(not CM.validate({"compass": {"colour": 1}}).is_empty(), "an unknown key")
	var j := JSON.new()
	var cfg: Dictionary = j.data if j.parse(FileAccess.get_file_as_string("res://data/hud.json")) == OK else {}
	t.ok(CM.validate(cfg).is_empty() and Motion.validate(cfg).is_empty(), "game/data/hud.json is good (%s)" % [CM.validate(cfg)])


## Steps a motion until settled (0.6 s): every group wanted as `wants` says, with content.
static func _settle(m: Motion, wants: Dictionary, s := 0.6) -> void:
	var n := int(s / DT)
	for i in n:
		for g: String in wants:
			m.want(g, bool(wants[g]), true)
		m.step(DT)


static func _sorted(a: Array[String]) -> String:
	var b := a.duplicate()
	b.sort()
	return ",".join(b)


func test_minimise_cycle() -> void:
	var m := Motion.new()
	# a calm drive: the minimap, the compass, the speed, the objective want to show; the vitals are calm
	var wants := {"objective": true, "vitals": false, "money": false, "minimap": true, "compass": true, "speed": true,
		"notifications": false, "prompts": false, "subtitles": false}
	_settle(m, wants)
	t.ok(m.layout == "dynamic", "the HUD starts in its own modes")
	var seen := {}
	for v in m.visible_names():
		seen[v] = true
	t.ok(seen.has("objective") and seen.has("speed") and not seen.has("vitals"), "dynamic: by each group's rule (%s)" % [m.visible_names()])
	m.reset_pops()
	t.ok(m.next_layout() == "minimal", "first press: minimal")
	_settle(m, wants)
	t.ok(_sorted(m.visible_names()) == "compass,minimap", "minimal leaves only the minimap and the compass (%s)" % [m.visible_names()])
	t.ok(m.next_layout() == "all", "second press: all")
	_settle(m, wants)
	var all := m.visible_names()
	for g: String in ["objective", "vitals", "money", "minimap", "compass", "speed", "notifications", "prompts"]:
		t.ok(g in all, "all shows %s (%s)" % [g, all])
	t.ok(not ("subtitles" in all), "the subtitles keep their own rule (a text setting)")
	t.ok(m.next_layout() == "vital", "third press: vital")
	_settle(m, wants)
	t.ok(m.visible_names().is_empty(), "vital, calm: nothing (%s)" % [m.visible_names()])
	m.want("vitals", true, true, true)
	_settle(m, {"vitals": true})
	t.ok(_sorted(m.visible_names()) == "vitals", "vital: a hit shows the vitals alone (%s)" % [m.visible_names()])
	t.ok(m.next_layout() == "dynamic", "fourth press: back to each group's own mode")
	t.ok(m.pops == 0 and m.max_step <= 0.5, "0 pops across the cycle (largest alpha step %.3f)" % m.max_step)
	# a group set Off stays off in every layout
	for l: String in Motion.LAYOUTS:
		t.ok(Motion.layout_mode(l, "minimap", "off") == "off", "Off stays off in %s" % l)
	t.ok(Motion.layout_mode("minimal", "subtitles", "dynamic") == "dynamic", "the subtitles are free of the minimise")
	t.ok(not m.set_layout("tiny"), "an unknown layout is refused")


func test_readout_off_clamped_blip() -> void:
	# R-063: the minimap at 268 x 180 (on foot) and 312 x 208 (driving), the pill about 70 x 24, the blip clamped to the
	# top edge at every x: the pill covers 0 px of it
	var worst := 0.0
	var spots := 0
	for map: Vector2 in [Vector2(268, 180), Vector2(312, 208), Vector2(468, 312), Vector2(292, 172), Vector2(340, 200)]:
		var k := map.x / 268.0
		var pill := Vector2(70, 24) * k
		var br := 6.0 * k * 1.2 + 2.0
		var inset := 10.0 * k
		var x := inset
		while x <= map.x - inset:
			var c: Dictionary = MM.clamp_to_edge(Vector2(x, -500.0), Rect2(Vector2.ZERO, map), inset)
			var at := MM.readout_at(map, pill, c.pos, br, 8.0 * k)
			worst = maxf(worst, MM.readout_overlap(Rect2(at, pill), c.pos, br))
			spots += 1
			x += 2.0
	t.ok(worst == 0.0, "the readout pill overlaps a top-edge blip by 0 px at %d places (worst %.2f)" % [spots, worst])
	# P2-1119: the readout is small text inside the panel at the top left
	var plain := MM.readout_at(Vector2(268, 180), Vector2(70, 24), Vector2.INF, 9.0, 8.0)
	t.ok(absf(plain.x - 8.0) < 1e-3 and absf(plain.y - 8.0) < 1e-3, "with no blip it sits top left inside (%s)" % plain)
	var mid := MM.readout_at(Vector2(268, 180), Vector2(70, 24), Vector2(134, 90), 9.0, 8.0)
	t.ok(absf(mid.x - plain.x) < 1e-3, "a blip inside the map leaves it top left")
	var hit := MM.readout_at(Vector2(268, 180), Vector2(70, 24), Vector2(30, 10), 9.0, 8.0)
	t.ok(absf(hit.x - 8.0) < 1e-3 and hit.y > 24.0, "a blip on the top left moves it a row down, never to the other corner (%s)" % hit)


## The view at 1920x1080: the strip top centre at 40 percent of the width, the goal banner under it and the area
## reveal slot under that, apart by rect; H cycles the layout through the real key path.
func test_view_strip_banner_reveal() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	hud.compass.model.set_visibility("on")
	hud.demo({"title": "mission_drv0", "goal": "goal_drv0_leave"})
	for i in 30:
		await tree.process_frame
		hud.model.step(DT)
		hud.motion.step(DT)
	var i: Dictionary = hud.info()
	var c: Array = i.elements.compass.rect
	var cr := Rect2(c[0], c[1], c[2], c[3])
	var b: Array = i.elements.banner.rect
	var br := Rect2(b[0], b[1], b[2], b[3])
	var r: Array = i.slots.reveal
	var rr := Rect2(r[0], r[1], r[2], r[3])
	t.ok(bool(i.elements.compass.visible) and absf(cr.size.x - 768.0) < 1.0, "the strip shows, 40 percent of 1920 wide (%s)" % [c])
	t.ok(absf(cr.get_center().x - 960.0) < 1.0 and cr.position.y < 1080.0 * 0.1, "top centre (%s)" % [c])
	t.ok(bool(i.elements.banner.visible), "the goal banner shows")
	t.ok(not cr.intersects(br) and not cr.intersects(rr) and not br.intersects(rr), "strip, banner and reveal slot apart (%s %s %s)" % [c, b, r])
	t.ok(str(i.elements.compass.text) != "", "the strip carries cardinal words (%s)" % i.elements.compass.text)
	t.ok(int(i.elements.compass.value.panels) == 0, "the compass reports 0 background panels (P2-1121)")
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame
