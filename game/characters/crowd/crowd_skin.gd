## The skin numbers of a crowd body (P2-704, plan P2-697 step 5; split from crowd_bodies.gd): the detail maps of
## game/characters/skin.gdshaderinc (built by tools/characters/skin_build.mjs), the age layer by the body row, and the
## sleeve hem of a dressed outfit row, which puts the tan line where that row's top ends on the arm.
extends RefCounted

const Looks := preload("res://characters/crowd/crowd_looks.gd")

## the detail map of a sex on the MakeHuman UV and the tileable micro map (pores, fine creases, the sheen's variation)
const SKIN_DETAIL := "res://characters/crowd/skin/skin_detail_%s.png"
## P2-707 round 2: a layer a garment of wardrobe.json (tools/characters/mh_cloth.mjs)
const CLOTH_TEX := "res://characters/crowd/skin/cloth_array.png"
## round 3: each layer's UV frame (tools/characters/mh_cloth.mjs uvFrame): the shader lays a pattern in the garment's UV
const CLOTH_FRAMES := "res://characters/crowd/skin/cloth_array.json"
## P2-707 round 5: the garments' own pack albedo (tools/characters/mh_cloth.mjs), drawn by each layer's keep share
const CLOTH_ALBEDO := "res://characters/crowd/skin/cloth_albedo.png"
## P2-804 round 2: the street dust on the hems and shoes (CC0 ambientCG Surface Imperfections 015, game/data/credits.json)
const CLOTH_DUST := "res://characters/crowd/skin/cloth_dust.png"
static var _cloth_uv: PackedVector4Array = PackedVector4Array()
## P2-712 run 3: the cloth layers the shader takes (crowd_body.gdshaderinc cloth_uv). A garment's layer rides in rest.w
## as slot + layer / 32 (15 at most); an outfit past 15 carries its layers less the row's clothBase (cloth_base)
const CLOTH_LAYERS := 32
const SKIN_MICRO := "res://characters/crowd/skin/skin_micro.png"
## (P2-705) the brows and lash line on the MakeHuman UV and the crop they cover (tools/characters/mh_face.mjs)
const FACE_MASK := "res://characters/crowd/skin/face_mask.png"
const FACE_PARTS := "res://data/people/face_parts.json"
## the wardrobe slot of a top (game/data/people/wardrobe.json slots) and the arm region (crowd_body.gdshader)
const SLOT_TOP := 1
const REGION_ARM := 3
const REGION_HAND := 4
## the shoulder joint's rest height when a row has none
const ARM_Y := 1.441


## Sets the skin uniforms of `mat` for the body row `id` of `built` (crowd_bodies.gd _add_body): the maps on a
## MakeHuman body, the shoulder joint's and the body's rest heights, and the sleeve hem (sleeve_hem).
static func setup(mat: ShaderMaterial, built: Dictionary, id: String, rest_height: float) -> void:
	var sex := str(built.get("sex", "m"))
	var detail := SKIN_DETAIL % ("f" if sex == "f" else "m")
	if id.begins_with("mh_") and ResourceLoader.exists(detail):
		mat.set_shader_parameter("skin_detail", load(detail))
		mat.set_shader_parameter("skin_uv", 1.0)
		# P2-707 round 2: the garments' own pack maps (tools/characters/mh_cloth.mjs)
		if ResourceLoader.exists(CLOTH_TEX):
			mat.set_shader_parameter("cloth_tex", load(CLOTH_TEX))
			mat.set_shader_parameter("cloth_on", 1.0)
			mat.set_shader_parameter("cloth_uv", cloth_uv())
			mat.set_shader_parameter("cloth_base", float(built.get("clothBase", 0)))
			if ResourceLoader.exists(CLOTH_ALBEDO):
				mat.set_shader_parameter("cloth_albedo", load(CLOTH_ALBEDO))
			if ResourceLoader.exists(CLOTH_DUST):
				mat.set_shader_parameter("cloth_dust", load(CLOTH_DUST))
		if ResourceLoader.exists(SKIN_MICRO):
			mat.set_shader_parameter("skin_micro", load(SKIN_MICRO))
			mat.set_shader_parameter("skin_micro_on", 1.0)
		mat.set_shader_parameter("skin_gain", sex_gain(Looks.data(), sex))
		var crop := face_crop()
		if ResourceLoader.exists(FACE_MASK) and crop.z > 0.0:
			mat.set_shader_parameter("face_mask", load(FACE_MASK))
			mat.set_shader_parameter("face_crop", crop)
			mat.set_shader_parameter("face_on", 1.0)
	var axes: Array = built.get("axes", [ARM_Y])
	var arm_y := float(axes[0]) if not axes.is_empty() else ARM_Y
	mat.set_shader_parameter("skin_arm", Vector2(arm_y, rest_height))
	var meshes: Array = built.get("meshes", [])
	var hem := sleeve_hem(meshes[meshes.size() - 1] as Mesh) if not meshes.is_empty() else Vector3.ZERO
	mat.set_shader_parameter("skin_sleeve", hem)


## (P2-738) The albedo trim of a MakeHuman body of sex `sex` ("m" or "f"): looks.json skinSexGain, fitted by
## tools/characters/skin_tones.mjs --calibrate so each face's own lit cheek sits on its swatch (1 when absent).
static func sex_gain(d: Dictionary, sex: String) -> float:
	var g: Variant = d.get("skinSexGain", {})
	if g is Dictionary:
		return clampf(float((g as Dictionary).get("f" if sex == "f" else "m", 1.0)), 0.5, 2.0)
	return 1.0


## The skin age layer of a body (0 young to 1 old) by its MakeHuman row: the old bodies 1, the middle aged 0.5, a blend
## toward an old body 0.6, a kid or teen 0, any other adult 0.15.
static func skin_age(id: String) -> float:
	if id.contains("_old") and not id.contains("mix_"):
		return 1.0
	if id.contains("mix_old"):
		return 0.6
	if id.contains("middle"):
		return 0.5
	if id.contains("kid") or id.contains("teen"):
		return 0.0
	return 0.15


## The sleeve hem of a dressed body in its A-pose rest: (x, y) the arm's axis (unit, in the plane of |x| and y: from
## the arm's middle toward the hand) and z how far along that axis the top garment (rest.w 10 + slot 1) reaches on the
## arm, its furthest vertex (m, measured from the origin as dot((|x|, y), axis)). The tan line is drawn across the
## axis just past it, so the pale band under the hem is even all round the arm. Zero when the mesh is not a
## dressed MakeHuman body or its top has no sleeve on the arm. Read from the coarsest level (a few hundred vertices).
static func sleeve_hem(mesh: Mesh) -> Vector3:
	var none := Vector3.ZERO
	if mesh == null or mesh.get_surface_count() == 0:
		return none
	var arr := mesh.surface_get_arrays(0)
	var rest: Variant = arr[Mesh.ARRAY_CUSTOM0]
	var bw: Variant = arr[Mesh.ARRAY_CUSTOM2]
	if not (bw is PackedByteArray):
		return none
	var w := bw as PackedByteArray
	var n := w.size() / 4
	var arm := Vector2.ZERO
	var hand := Vector2.ZERO
	var na := 0
	var nh := 0
	for i in n:
		var region := int(roundf(float(w[i * 4 + 3]) / 32.0))
		var q := Vector2(absf(_rest_at(rest, i, 0)), _rest_at(rest, i, 1))
		if region == REGION_ARM:
			arm += q
			na += 1
		elif region == REGION_HAND:
			hand += q
			nh += 1
	if na == 0 or nh == 0:
		return none
	var axis := (hand / float(nh) - arm / float(na)).normalized()
	var far := -INF
	for i in n:
		if int(roundf(float(w[i * 4 + 3]) / 32.0)) != REGION_ARM or floori(_rest_at(rest, i, 3) - 9.5) != SLOT_TOP:
			continue
		far = maxf(far, Vector2(absf(_rest_at(rest, i, 0)), _rest_at(rest, i, 1)).dot(axis))
	return Vector3(axis.x, axis.y, far) if far > -INF else none


## Component `k` of vertex `i`'s rest channel: floats, or half floats in bytes on a lean mesh (crowd_pack.gd mesh).
static func _rest_at(rest: Variant, i: int, k: int) -> float:
	if rest is PackedFloat32Array:
		return (rest as PackedFloat32Array)[i * 4 + k]
	if rest is PackedByteArray:
		return (rest as PackedByteArray).decode_half((i * 4 + k) * 2)
	return 0.0


## (P2-705) The face mask's crop of the MakeHuman skin UV (u, v, width, height), zero when face_parts.json is missing.
static func face_crop() -> Vector4:
	if not FileAccess.file_exists(FACE_PARTS):
		return Vector4.ZERO
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(FACE_PARTS))
	if not (d is Dictionary) or not ((d as Dictionary).get("crop") is Array) or ((d as Dictionary).crop as Array).size() != 4:
		return Vector4.ZERO
	var c: Array = d.crop
	return Vector4(float(c[0]), float(c[1]), float(c[2]), float(c[3]))


## (P2-707 round 3) The cloth layers' UV frames for the shader's cloth_uv (CLOTH_LAYERS vec4: x the metres a UV unit spans, yz the
## UV direction of the garment's up, w the pack albedo's share; round 5), read once from cloth_array.json; a missing layer gets 1 m and v down.
static func cloth_uv() -> PackedVector4Array:
	if _cloth_uv.size() == CLOTH_LAYERS:
		return _cloth_uv
	var out := PackedVector4Array()
	out.resize(CLOTH_LAYERS)
	for i in CLOTH_LAYERS:
		out[i] = Vector4(1.0, 0.0, -1.0, 0.0)
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(CLOTH_FRAMES)) if FileAccess.file_exists(CLOTH_FRAMES) else null
	if d is Dictionary:
		var layers: Array = (d as Dictionary).get("layers", [])
		for i in mini(layers.size(), CLOTH_LAYERS):
			var l: Dictionary = layers[i]
			var up: Array = l.get("up", [0.0, -1.0])
			# round 5: w the pack albedo's share (keep); x negative when the garment's UV takes no pattern
			var m := float(l.get("m", 1.0)) * (1.0 if bool(l.get("pattern", true)) else -1.0)
			out[i] = Vector4(m, float(up[0]), float(up[1]), float(l.get("keep", 0.0)))
	_cloth_uv = out
	return out
