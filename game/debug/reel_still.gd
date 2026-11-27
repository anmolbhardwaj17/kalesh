## Still shots of the reel rig (P2-107, game/debug/reel_rig.gd): a real photo or satellite image, or a technical
## drawing that draws itself on (kind `draw`, reel_draw.gdshader), as a 2D layer with a slow pan and zoom and label
## pop-ins. Keys {t, center: [u, v], zoom} ride the camera spline of game/cine/cam_path.gd (x, y the centre, z the log zoom).
extends RefCounted

const CamPath := preload("res://cine/cam_path.gd")
const DRAW_SHADER := preload("res://debug/reel_draw.gdshader")

var image_size: Array = []
var _keys: Array = []
var _ease := "inout"
var _still: Dictionary = {}


## True for a still shot: kind `image` or `draw`, or an `image` path.
static func is_still(shot: Dictionary) -> bool:
	var kind := str(shot.get("kind", ""))
	return kind == "image" or kind == "draw" or (shot.get("image") is String and str(shot.image) != "")


## A still image as a shot: pan and zoom keys {t, center: [u, v], zoom} over the image (zoom 1 fits it: `fit` contain
## or cover), and for kind `draw` a line reveal (reel_draw.gdshader) with label pop-ins {text, at_s, pos: [u, v], size}.
func build(shot: Dictionary, size: Vector2i, parent: Node) -> String:
	var path := str(shot.get("image", ""))
	var img := Image.load_from_file(path) if FileAccess.file_exists(path) else null
	if img == null or img.is_empty():
		return "shot %s image %s could not be read (an absolute path to a PNG or JPG)" % [shot.get("id", "?"), path]
	var paper := _corner_colour(img)
	img.generate_mipmaps()
	var tex := ImageTexture.create_from_image(img)
	var layer := CanvasLayer.new()
	layer.name = "ReelStill"
	layer.layer = 100
	parent.add_child(layer)
	var bg := ColorRect.new()
	bg.color = Color.html(str(shot.get("bg", paper.to_html(false) if str(shot.get("kind", "")) == "draw" else "#000000")))
	bg.size = Vector2(size)
	layer.add_child(bg)
	var rect := TextureRect.new()
	rect.texture = tex
	rect.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	rect.stretch_mode = TextureRect.STRETCH_SCALE
	rect.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	layer.add_child(rect)
	var draw := str(shot.get("kind", "")) == "draw"
	if draw:
		var mat := ShaderMaterial.new()
		mat.shader = DRAW_SHADER
		mat.set_shader_parameter("paper", Vector3(paper.r, paper.g, paper.b))
		var dr: Dictionary = shot.get("draw", {}) if shot.get("draw") is Dictionary else {}
		mat.set_shader_parameter("mode", 1 if str(dr.get("mode", "sweep")) == "lines" else 0)
		mat.set_shader_parameter("bands", float(dr.get("bands", 18)))
		mat.set_shader_parameter("ink_cut", float(dr.get("ink_cut", 0.14)))
		rect.material = mat
	var labels := []
	for l: Variant in shot.get("labels", []):
		if not (l is Dictionary) or not (l.get("pos") is Array):
			continue
		var lab := Label.new()
		lab.text = str(l.get("text", ""))
		var ls := LabelSettings.new()
		var font := SystemFont.new()
		font.font_names = PackedStringArray(["Helvetica Neue", "Helvetica", "Arial"])
		font.font_weight = 700
		ls.font = font
		ls.font_size = int(l.get("size", 46))
		ls.font_color = Color.html(str(l.get("color", "#ffffff")))
		ls.outline_size = int(l.get("outline", 10))
		ls.outline_color = Color(0, 0, 0, 0.85)
		lab.label_settings = ls
		lab.modulate.a = 0.0
		layer.add_child(lab)
		labels.append({"node": lab, "at": float(l.get("at_s", 0.0)), "uv": Vector2(float(l.pos[0]), float(l.pos[1]))})
	var frames_keys := []
	for k: Variant in shot.get("frame", [{"t": 0.0, "center": [0.5, 0.5], "zoom": 1.0}]):
		if k is Dictionary:
			var c: Array = k.get("center", [0.5, 0.5])
			# pan and zoom ride the camera spline: x, y the centre in image uv, z the log of the zoom
			frames_keys.append({"t": float(k.get("t", 0.0)), "pos": [float(c[0]), float(c[1]), log(maxf(float(k.get("zoom", 1.0)), 0.01))]})
	_keys = CamPath.normalise(frames_keys)
	_ease = str(shot.get("ease", "inout" if _keys.size() <= 2 else "linear"))
	var isize := Vector2(img.get_width(), img.get_height())
	var fit := str(shot.get("fit", "contain"))
	var base := minf(size.x / isize.x, size.y / isize.y) if fit == "contain" else maxf(size.x / isize.x, size.y / isize.y)
	_still = {"rect": rect, "labels": labels, "isize": isize, "base": base, "screen": Vector2(size), "draw": draw,
		"reveal": shot.get("reveal_s", [0.0, maxf(float(shot.get("duration_s", 2.0)) * 0.8, 0.1)])}
	image_size = [img.get_width(), img.get_height()]
	return ""


## The still at normalised shot time u (0..1) and shot seconds secs: pan and zoom, the reveal, the label pops.
func apply(u: float, secs: float) -> void:
	var k0: float = _keys[0].t
	var k1: float = _keys[_keys.size() - 1].t
	var p := CamPath.sample(_keys, k0 + CamPath.ease_t(u, _ease) * (k1 - k0))
	var c: Vector3 = p.pos
	var scale: float = float(_still.base) * exp(c.z)
	var sz: Vector2 = (_still.isize as Vector2) * scale
	var rect: TextureRect = _still.rect
	# zoom by the transform, never by the size: a size change redraws one frame late in the forced draw (reel_rig.gd _make_marker)
	rect.size = _still.isize
	rect.scale = Vector2(scale, scale)
	rect.position = (_still.screen as Vector2) * 0.5 - Vector2(c.x, c.y) * sz
	if _still.draw:
		var rv: Array = _still.reveal
		var a := clampf((secs - float(rv[0])) / maxf(float(rv[1]) - float(rv[0]), 1e-3), 0.0, 1.0)
		(rect.material as ShaderMaterial).set_shader_parameter("progress", a)
	for l: Dictionary in _still.labels:
		var lab: Label = l.node
		var x := clampf((secs - float(l.at)) / 0.28, 0.0, 1.0)
		# pop: ease out with a small overshoot
		var back := 1.0 + 2.70158 * pow(x - 1.0, 3.0) + 1.70158 * pow(x - 1.0, 2.0)
		lab.modulate.a = clampf(x * 1.6, 0.0, 1.0)
		lab.pivot_offset = lab.size * 0.5
		lab.scale = Vector2.ONE * (0.6 + 0.4 * back)
		lab.position = rect.position + (l.uv as Vector2) * sz - lab.size * 0.5


static func _corner_colour(img: Image) -> Color:
	var w := img.get_width() - 1
	var h := img.get_height() - 1
	var acc := Color(0, 0, 0, 0)
	for p: Vector2i in [Vector2i(2, 2), Vector2i(w - 2, 2), Vector2i(2, h - 2), Vector2i(w - 2, h - 2)]:
		acc += img.get_pixelv(p)
	return Color(acc.r / 4.0, acc.g / 4.0, acc.b / 4.0, 1.0)
