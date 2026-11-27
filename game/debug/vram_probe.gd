## Video memory by owner (P2-510): the hook city('vram', {top, reset}) of docs/GAME_HOOKS.md. The engine totals (video, texture,
## buffer MB) and the imported texture files that are loaded now (ResourceLoader.has_cached over every imported image
## of the project), their GPU bytes estimated from size, layers, format and mipmaps, grouped by owner: the kit textures
## per kit, landmarks, infra, props, vehicles, render. `scriptMB` is the engine's texture total less the listed files:
## the images made in script (ImageTexture), render targets and the shadow atlas. Also the kit residency set
## (game/world/kits/kit_residency.gd). It moves nothing. The 4.7 engine binds no texture_debug_usage, hence the estimate.
extends RefCounted

const MB := 1048576.0
const EXT := ["png", "jpg", "jpeg", "webp", "exr", "hdr", "tga", "svg", "bmp", "ktx"]

static var _files: PackedStringArray = PackedStringArray()


static func run(city: Node, o: Dictionary) -> Dictionary:
	if _files.is_empty():
		_scan("res://", _files)
	var groups := {}
	var top := []
	var total := 0.0
	for path: String in _files:
		if not ResourceLoader.has_cached(path):
			continue
		var t := ResourceLoader.get_cached_ref(path) as Texture
		if t == null:
			continue
		var mb := bytes_of(t) / MB
		total += mb
		var g := group_of(path)
		var row: Dictionary = groups.get(g, {"mb": 0.0, "count": 0})
		row.mb = float(row.mb) + mb
		row.count = int(row.count) + 1
		groups[g] = row
		top.append({"path": path, "mb": snappedf(mb, 0.01)})
	top.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.mb) > float(b.mb))
	for k: String in groups:
		groups[k].mb = snappedf(float(groups[k].mb), 0.1)
	var tex_mb := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED) / MB
	var res := {
		"videoMB": snappedf(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_VIDEO_MEM_USED) / MB, 0.1),
		"textureMB": snappedf(tex_mb, 0.1),
		"bufferMB": snappedf(RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_BUFFER_MEM_USED) / MB, 0.1),
		"filesMB": snappedf(total, 0.1),
		"scriptMB": snappedf(tex_mb - total, 0.1),
		"groups": groups,
		"top": top.slice(0, int(o.get("top", 20))),
	}
	if city != null and city.get("buildings") != null and city.buildings.has_method("residency"):
		var lb: Variant = city.buildings.get("lib")
		if bool(o.get("reset", false)) and lb != null and lb.residency != null:
			lb.residency.reset_worst()
		res["residency"] = city.buildings.residency()
		# the kit library's arrays made in script: the room photos, the close surfaces, the folded rooms' nets
		var made := {}
		var lib: Variant = city.buildings.get("lib")
		if lib != null:
			for k: String in ["rooms", "surfaces", "nets"]:
				var src: Variant = lib.get(k)
				var tx: Variant = src.get("texture") if src != null else null
				made[k] = snappedf(bytes_of(tx) / MB, 0.1) if tx is Texture else 0.0
		res["kitArraysMB"] = made
	return {"ok": true, "result": res}


## Estimated GPU bytes of a loaded texture: width x height x layers x bytes a pixel of its format, plus a third for mips.
static func bytes_of(t: Texture) -> float:
	var w := 0
	var h := 0
	var layers := 1
	var mips := true
	if t is TextureLayered:
		var tl := t as TextureLayered
		w = tl.get_width()
		h = tl.get_height()
		layers = tl.get_layers()
		mips = tl.has_mipmaps()
	elif t is Texture2D:
		w = (t as Texture2D).get_width()
		h = (t as Texture2D).get_height()
	else:
		return 0.0
	var fmt := RenderingServer.texture_get_format(t.get_rid())
	return float(w * h * layers) * bpp(fmt) * (4.0 / 3.0 if mips else 1.0)


static func bpp(fmt: int) -> float:
	match fmt:
		Image.FORMAT_L8, Image.FORMAT_R8:
			return 1.0
		Image.FORMAT_LA8, Image.FORMAT_RG8:
			return 2.0
		Image.FORMAT_RGBAH:
			return 8.0
		Image.FORMAT_RGBAF:
			return 16.0
		Image.FORMAT_DXT1, Image.FORMAT_ETC2_RGB8, Image.FORMAT_ETC, Image.FORMAT_RGTC_R, Image.FORMAT_ETC2_R11:
			return 0.5
		Image.FORMAT_DXT3, Image.FORMAT_DXT5, Image.FORMAT_BPTC_RGBA, Image.FORMAT_BPTC_RGBF, Image.FORMAT_ASTC_4x4, \
				Image.FORMAT_ETC2_RGBA8, Image.FORMAT_RGTC_RG, Image.FORMAT_ETC2_RG11, Image.FORMAT_DXT5_RA_AS_RG:
			return 1.0
		Image.FORMAT_ASTC_8x8:
			return 0.25
	return 4.0


## The owner group of a texture path: kits:<kit>, kits:noise, or the first two folders under res://.
static func group_of(path: String) -> String:
	if path.begins_with("res://world/kits/textures/"):
		var f := path.get_file()
		return "kits:noise" if f.begins_with("kit_noise") else "kits:" + f.get_slice("_", 0)
	var parts := path.trim_prefix("res://").split("/")
	return parts[0] + ("/" + parts[1] if parts.size() > 2 else "")


static func _scan(dir: String, out: PackedStringArray) -> void:
	var d := DirAccess.open(dir)
	if d == null:
		return
	for f: String in d.get_files():
		if f.ends_with(".import") and EXT.has(f.trim_suffix(".import").get_extension().to_lower()):
			out.append(dir.path_join(f.trim_suffix(".import")))
	for sub: String in d.get_directories():
		if sub.begins_with(".") or sub == "tests" or sub == "addons":
			continue
		_scan(dir.path_join(sub), out)
