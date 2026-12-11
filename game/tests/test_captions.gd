## Captions like GTA VI, Hinglish only (P2-1117; harness/design/HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10"):
## every line of game/data/lines/*.json has a Hinglish caption in Latin letters, the subtitle and the phone card draw
## that text only (0 Devanagari characters, 0 English rows, no panel behind the subtitle), the line check refuses a line
## without one, a 90 character line wraps to at most 2 rows inside 60 percent of the width at 1080p, the caption is
## 22 to 24 px at 1080p and scales with the height, and the on-foot base line keeps the caption under the feet.
extends RefCounted

const Model := preload("res://missions/lines_model.gd")
const Subs := preload("res://ui/hud/subtitles.gd")
const Phone := preload("res://ui/hud/phone_card.gd")
const Style := preload("res://ui/hud/hud_style.gd")

var t
var tree: SceneTree


static func _sets() -> Dictionary:
	var out := {}
	var dir := DirAccess.open("res://data/lines")
	for f in dir.get_files() if dir != null else PackedStringArray():
		if f.ends_with(".json"):
			var j := JSON.new()
			if j.parse(FileAccess.get_file_as_string("res://data/lines/" + f)) == OK:
				out[f] = j.data
	return out


func test_every_line_has_a_hinglish_caption() -> void:
	var sets := _sets()
	t.ok(sets.size() >= 4, "%d line sets" % sets.size())
	var n := 0
	var bad: Array[String] = []
	for f: String in sets:
		for l: Dictionary in sets[f].lines:
			n += 1
			var h := str(l.get("hinglish", "")).strip_edges()
			if h == "" or Subs.devanagari_count(h) > 0:
				bad.append("%s %s" % [f, l.get("id", "?")])
	t.ok(n >= 90 and bad.is_empty(), "every one of %d lines has a Latin Hinglish caption (bad: %s)" % [n, bad])
	# the line check refuses a line without one, and one with a Devanagari letter
	var line := {"id": "a", "speaker": "B", "hi": "x", "romanized": "x", "en": "x", "sec": 2, "voice": "v"}
	t.ok(Model.validate({"lines": [line]}).size() == 1, "a line without hinglish is refused (%s)" % [Model.validate({"lines": [line]})])
	var deva := line.duplicate()
	deva["hinglish"] = "Chal भाई"
	t.ok(Model.validate({"lines": [deva]}).size() == 1, "a hinglish caption with Devanagari is refused")
	var good := line.duplicate()
	good["hinglish"] = "Chal bhai"
	t.ok(Model.validate({"lines": [good]}).is_empty(), "a line with a Latin hinglish caption passes")


func test_caption_text() -> void:
	var l := {"hi": "चल भाई", "romanized": "Chal bhai, parivaar", "hinglish": "Chal bhai, family", "en": "Right then"}
	t.ok(Subs.caption_of(l) == {"text": "Chal bhai, family", "fallback": false}, "the caption is the hinglish field")
	var r := {"romanized": "fixture.no_such_line", "hinglish": "", "en": ""}
	t.ok(Subs.caption_of(r) == {"text": "fixture.no_such_line", "fallback": true}, "no hinglish: romanized, flagged")
	t.ok(Subs.devanagari_count("Chal भाई") == 3 and Subs.devanagari_count("Chal bhai") == 0, "Devanagari is counted")


func test_size_and_wrap() -> void:
	t.ok(Style.px("caption") >= 22 and Style.px("caption") <= 24, "the caption is %d px at 1080p (22 to 24)" % Style.px("caption"))
	t.ok(Style.px("caption", 2.0) == 2 * Style.px("caption") or absi(Style.px("caption", 2.0) - 2 * Style.px("caption")) <= 1,
		"it scales with the height (%d px at 2160p)" % Style.px("caption", 2.0))
	var font := Style.font("caption", int(Style.style("caption").weight))
	t.ok(font != null, "the caption font loads")
	var px := Style.px("caption")
	var max_w := 1920.0 * Subs.MAX_W_FRAC
	var short := Subs.wrap_rows("Chal bhai, family kahan khadi hai?", font, px, max_w)
	t.ok(short.size() == 1, "a short line is one row (%s)" % [short])
	var long := "Bhaiya, station chalo jaldi, chhe-das ki train hai aur saamaan bhi bahut hai, der mat karo please"
	t.ok(long.length() >= 90, "the long line is %d characters" % long.length())
	var rows := Subs.wrap_rows(long, font, px, max_w)
	var widest := 0.0
	for row in rows:
		widest = maxf(widest, font.get_string_size(row, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x)
	t.ok(rows.size() <= 2 and widest <= max_w, "a %d character line: %d rows, widest %.0f px of %.0f" % [long.length(), rows.size(), widest, max_w])
	# forced to wrap at a narrower width: two balanced rows, every word kept in order
	var narrow := font.get_string_size(long, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x * 0.6
	rows = Subs.wrap_rows(long, font, px, narrow)
	var a := font.get_string_size(rows[0], HORIZONTAL_ALIGNMENT_LEFT, -1, px).x
	var b := font.get_string_size(rows[rows.size() - 1], HORIZONTAL_ALIGNMENT_LEFT, -1, px).x
	t.ok(rows.size() == 2 and " ".join(rows) == long and absf(a - b) < narrow * 0.35, "two balanced rows (%.0f and %.0f px)" % [a, b])


## The caption's strong halo (reader 2026-12-10); since P2-1142 it is the kit's one edge, shared by every style.
func test_caption_halo() -> void:
	t.ok(int(Style.style("caption").weight) == 500, "the caption is Figtree 500")
	var cap := Style.shadow_alpha("caption")
	t.ok(cap >= 0.6, "the caption halo is %.2f black at the glyph" % cap)
	var plan := Style.edge_plan(Style.edge(), 1.0)
	t.ok(Style.drawn_layers(Style.label_settings("caption")).size() == plan.outlines.size() + plan.shadows.size(), "the caption label carries the halo layers (%d drawn)" % Style.drawn_layers(Style.label_settings("caption")).size())
	t.ok(Style.layers_of("prompt") == Style.layers_of("caption"), "the prompt takes the same one edge")


func test_base_line() -> void:
	var screen := Vector2(1920, 1080)
	t.ok(Subs.base_line(screen, 1.0, 32.0, -1.0, 1026.0) == 1026.0, "in a vehicle: the HUD base line")
	t.ok(Subs.base_line(screen, 1.0, 32.0, 900.0, 890.0) == 1080.0 - Subs.BOTTOM, "feet high on screen: at the safe margin under them")
	var low := Subs.base_line(screen, 1.0, 32.0, 970.0, 960.0)
	t.ok(low == 1050.0 and low - 32.0 >= 970.0 + 48.0, "feet low: lower, still 48 px clear under them (%s)" % low)
	t.ok(Subs.FEET_GAP >= 48.0, "at least 48 px clear under the feet at 1080p (%s)" % Subs.FEET_GAP)
	t.ok(Subs.base_line(screen, 1.0, 32.0, 1000.0, 990.0) == 990.0, "under 48 px of room under the feet: the HUD base line over them")
	t.ok(Subs.base_line(Vector2(3840, 2160), 2.0, 64.0, 1800.0, 1780.0) == 2160.0 - Subs.BOTTOM * 2.0, "the gaps scale with the height (2160p)")
	t.ok(Subs.base_line(screen, 1.0, 32.0, 900.0, 890.0, true) == 890.0, "the prompt at its fallback: the HUD base line, above it")


## The nodes draw the caption text only: the subtitle (no panel, no English or Devanagari row) and the phone card.
func test_nodes_draw_hinglish_only() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var line := {"id": "m01_010", "speaker": "Bittu", "hi": "चल भाई, परिवार कहाँ खड़ा है?", "romanized": "Chal bhai, parivaar kahaan khada hai?",
		"hinglish": "Chal bhai, family kahan khadi hai?", "en": "Right then, where is this family standing?", "sec": 3.7, "voice": "v"}
	var subs: CanvasLayer = Subs.new()
	root.add_child(subs)
	await tree.process_frame
	subs._fill(line)
	var texts: Array[String] = []
	for c: Node in subs.find_children("*", "Label", true, false):
		if (c as Label).text != "":
			texts.append((c as Label).text)
	t.ok(texts == ["Chal bhai, family kahan khadi hai?"], "the subtitle draws the hinglish text only (%s)" % [texts])
	t.ok(subs.panel_count() == 0, "no panel behind the subtitle (%d)" % subs.panel_count())
	t.ok(not subs.show_speaker, "no speaker name by default (hud.json subtitles.speaker false)")
	var deva := 0
	for s in texts:
		deva += Subs.devanagari_count(s)
	t.ok(deva == 0 and not texts.has(str(line.en)), "0 Devanagari characters and 0 English rows")
	subs.queue_free()
	var card: CanvasLayer = Phone.new()
	root.add_child(card)
	await tree.process_frame
	card.show_text(line, false)
	var rows: Array[String] = []
	for c: Node in card.find_children("*", "Label", true, false):
		if (c as Label).text != "":
			rows.append((c as Label).text)
	var en_rows := rows.filter(func(s: String) -> bool: return s == str(line.en))
	var deva_card := 0
	for s in rows:
		deva_card += Subs.devanagari_count(s)
	t.ok(rows.has("Chal bhai, family kahan khadi hai?") and not rows.has(str(line.romanized)), "the phone card's line is the hinglish text (%s)" % [rows])
	t.ok(en_rows.is_empty() and deva_card == 0, "the phone card: 0 English rows, 0 Devanagari characters")
	card.queue_free()
	root.size = old_size
	await tree.process_frame
