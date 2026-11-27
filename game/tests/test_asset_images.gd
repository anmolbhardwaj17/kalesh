## P2-074: the owner's images by asset id (game/core/asset_images.gd): the manifest names the file, a missing id or
## file answers nothing (the procedural placeholder stays), and a delivered image becomes a mipmapped, compressed
## texture at most max_px on its longer side.
extends RefCounted

const Check := preload("res://tests/check.gd")
const AssetImages := preload("res://core/asset_images.gd")

var t
var tree: SceneTree


func test_an_image_is_found_by_its_id_and_a_missing_one_keeps_the_placeholder() -> void:
	var dir := ProjectSettings.globalize_path(Check.tmp_dir("asset_images_test")).trim_suffix("/")
	DirAccess.make_dir_recursive_absolute(dir.path_join("public/assets/textures"))
	var img := Image.create_empty(64, 32, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.6, 0.4, 0.2))
	img.save_png(dir.path_join("public/assets/textures/tex_test.png"))
	var man := FileAccess.open(dir.path_join("public/assets/manifest.json"), FileAccess.WRITE)
	man.store_string(JSON.stringify({"images": {"tex_test": {"path": "assets/textures/tex_test.png"}, "tex_gone": {"path": "assets/textures/nope.png"}}, "audio": {}, "models": {}}))
	man.close()
	AssetImages.clear()
	t.ok(AssetImages.find("tex_test", dir).ends_with("tex_test.png"), "the manifest entry names the file")
	t.ok(AssetImages.find("tex_gone", dir) == "", "an entry whose file is missing answers nothing")
	t.ok(AssetImages.find("tex_none", dir) == "", "an id with no entry answers nothing")
	t.ok(AssetImages.texture("tex_none", 2048, dir) == null, "no texture for a missing id: the placeholder stays")
	var tex := AssetImages.texture("tex_test", 32, dir)
	t.ok(tex != null and tex.get_width() == 32 and tex.get_height() == 16, "the image is halved to 32 px on its longer side (%s)" % (str(tex.get_size()) if tex != null else "null"))
	t.ok(tex != null and tex.get_image().has_mipmaps(), "it has mipmaps")
	var out := {}
	AssetImages.prepare_all({"a": ["tex_test", 64], "b": ["tex_none", 64]}, out, dir)
	t.ok(out.has("a") and not out.has("b"), "prepare_all prepares the delivered ids only (%s)" % str(out.keys()))
	AssetImages.clear()
