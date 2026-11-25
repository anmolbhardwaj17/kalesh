## The versions of a body pack (P2-330, game/vehicles/platform/pack_models.gd) on suv_mule (the mule_suv fixture pack on
## the ladder_suv chassis): the dictionary has a delivered model's keys; traffic level 0 at 8,000 triangles or fewer,
## level 1 3,000, level 2 900, the far proxy 250 (wheels in); one vertex buffer a surface, every LOD of it fewer indices
## than the one before; the parked bands' mid and far in one surface; the mule pack's part levels and far proxy.
extends RefCounted

const PackModels := preload("res://vehicles/platform/pack_models.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")

var t
var tree: SceneTree


## The index counts of a surface: its base, then each mesh LOD (from the rendering server's copy).
func _counts(mesh: ArrayMesh, s: int) -> Array[int]:
	var out: Array[int] = [(mesh.surface_get_arrays(s)[Mesh.ARRAY_INDEX] as PackedInt32Array).size()]
	var sd := RenderingServer.mesh_get_surface(mesh.get_rid(), s)
	var vcount := int(sd.get("vertex_count", 0))
	for l: Dictionary in sd.get("lods", []):
		var bytes: PackedByteArray = l.index_data
		out.append(bytes.size() / (2 if vcount <= 65535 else 4))
	return out


func test_mule_model_dictionary() -> void:
	PackModels.clear()
	var m := PackModels.model("suv_mule")
	t.ok(not m.is_empty(), "suv_mule has versions")
	if m.is_empty():
		return
	var keys := m.keys()
	keys.sort()
	t.ok(keys == ["atlas", "bands", "body", "id", "meta", "parked", "traffic", "wheels"], "the keys of a delivered model (%s)" % [keys])
	var bk: Array = (m.bands as Dictionary).keys()
	bk.sort()
	t.ok(bk == ["close", "far", "mid", "near"], "the four parked bands")
	var lt: Array = m.meta.levelTris
	var lim := [8000, 3000, 900, 250]
	for k in 4:
		t.ok(int(lt[k]) <= lim[k] and int(lt[k]) > 0, "traffic level %d: %d triangles (%d or fewer)" % [k, lt[k], lim[k]])
	t.ok(int(lt[0]) > int(lt[1]) and int(lt[1]) > int(lt[2]) and int(lt[2]) > int(lt[3]), "each level smaller than the one before")
	var traffic: ArrayMesh = m.traffic
	t.ok(traffic.get_surface_count() == 2 and traffic.surface_get_name(0) == "veh_body" and traffic.surface_get_name(1) == "veh_glass", "traffic: body and glass")
	for s in 2:
		var c := _counts(traffic, s)
		t.ok(c.size() == 4, "traffic surface %d: a base and three LODs (%s)" % [s, c])
		for k in range(1, c.size()):
			t.ok(c[k] < c[k - 1], "traffic surface %d: LOD %d has fewer indices (%d < %d)" % [s, k, c[k], c[k - 1]])
	# one vertex buffer a surface: every level indexes the same vertices
	var vb: Dictionary = m.meta.vertexBuffers
	t.ok((traffic.surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() == int(vb.body), "the body levels share one vertex buffer")
	t.ok(((m.parked as ArrayMesh).surface_get_arrays(0)[Mesh.ARRAY_VERTEX] as PackedVector3Array).size() == int(vb.body), "the parked mesh is the same buffer")
	var pc := _counts(m.parked, 0)
	t.ok(pc.size() == 3 and pc[0] == int(m.meta.levelIndices.body[1]), "parked: level 1 base, lod2 and far (%s)" % [pc])
	for b: String in ["mid", "far"]:
		t.ok((m.bands[b] as ArrayMesh).get_surface_count() == 1, "band %s is one surface (one draw call)" % b)
	t.ok((m.bands.close as ArrayMesh).get_surface_count() == 2 and (m.bands.near as ArrayMesh).get_surface_count() == 2, "close and near keep the glass")
	t.ok((m.wheels as Array).size() == 4 and (m.meta.wheels as Array).size() == 4, "four wheels")
	var dims: Array = m.meta.dims
	t.ok(float(dims[2]) > 4.0 and float(dims[2]) < 4.8 and float(dims[1]) > 1.3 and float(dims[1]) < 1.6, "dims of the mule (%s)" % [dims])
	t.ok(is_same(PackModels.model("suv_mule"), m), "cached per car")


func test_mule_pack_levels() -> void:
	var rep: Dictionary = preload("res://vehicles/platform/platform_cars.gd").build("suv_mule").report
	var pk := BodyPack.load_id("mule_suv", {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)})
	t.ok(BodyPack.check(pk).ok, "the pack still passes body_pack_check with four levels")
	var all4 := true
	for id: String in pk.order:
		var lv: Array = pk.parts[id].levels
		all4 = all4 and lv.size() == 4
	t.ok(all4, "every part has four levels")
	t.ok(pk.has("far") and BodyPack.tris(pk.far) > 0 and BodyPack.tris(pk.far) < 250, "one far proxy (%d triangles)" % (BodyPack.tris(pk.far) if pk.has("far") else -1))
