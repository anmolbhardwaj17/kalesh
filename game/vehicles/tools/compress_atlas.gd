## Writes the VRAM-compressed atlas beside each vehicle .glb (P2-096): <name>.atlas.bin, the atlas at most 1024 px with
## mipmaps in S3TC (DXT1, or DXT5 when the atlas is cut out by alpha), so the game uploads it as it is (about 0.7 to
## 1.4 MB a model instead of 5.6 MB of RGBA8, and no PNG decode or mipmap work while the city boots). Run by
## tools/vehicles/build.mjs --ingest:  godot --headless --path game -s res://vehicles/tools/compress_atlas.gd -- <glb ...>
## File: "KVA1", then u32 width, height, Image.Format, data size, then Image.get_data() (all mip levels).
extends SceneTree

const VehicleModels := preload("res://vehicles/vehicle_models.gd")


func _initialize() -> void:
	var bad := 0
	for f in OS.get_cmdline_user_args():
		var out := VehicleModels.atlas_bin_path(f)
		var doc := GLTFDocument.new()
		var st := GLTFState.new()
		st.handle_binary_image = GLTFState.HANDLE_BINARY_DISCARD_TEXTURES
		if doc.append_from_file(f, st) != OK:
			print("compress_atlas: cannot read ", f)
			bad += 1
			continue
		var img := VehicleModels.atlas_image(f, st.json)
		if img == null:
			# no atlas: nothing to write (and an old file must not linger)
			if FileAccess.file_exists(out):
				DirAccess.remove_absolute(out)
			print("compress_atlas: %s has no atlas" % f.get_file())
			continue
		img = VehicleModels._mipmapped(img, VehicleModels.ATLAS_PX)
		var raw := img.get_data().size()
		if img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB) != OK:
			print("compress_atlas: cannot compress ", f)
			bad += 1
			continue
		var data := img.get_data()
		var fa := FileAccess.open(out, FileAccess.WRITE)
		fa.store_buffer("KVA1".to_ascii_buffer())
		fa.store_32(img.get_width())
		fa.store_32(img.get_height())
		fa.store_32(img.get_format())
		fa.store_32(data.size())
		fa.store_buffer(data)
		fa.close()
		print("compress_atlas: %s %dx%d %s %.2f MB (RGBA8 %.2f MB)" % [out.get_file(), img.get_width(), img.get_height(), "DXT5" if img.get_format() == Image.FORMAT_DXT5 else "DXT1", data.size() / 1048576.0, raw / 1048576.0])
	quit(1 if bad > 0 else 0)
