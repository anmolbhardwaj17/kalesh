## The game's vehicle set (P2-054): which delivered models stand for which traffic mode and parked kind, per area kit,
## with paints and wear (game/data/vehicles/vehicle_set.json). Models come through vehicle_models.gd by asset id; an
## id that is not delivered is skipped, and when none is left for a mode the caller keeps its procedural stand-in
## (game/scenes/standin/kit.gd), so nothing waits for art.
##   pick(table, mode, kit, rng) -> {id, model, paint, wear} or {}
##   mesh(pick, "traffic" | "parked") -> the painted mesh (shared per model, paint and wear)
extends RefCounted

const VehicleModels := preload("res://vehicles/vehicle_models.gd")
const DATA := "res://data/vehicles/vehicle_set.json"

static var _data := {}
static var _mutex := Mutex.new()


static func data() -> Dictionary:
	_mutex.lock()
	if _data.is_empty():
		var j: Variant = JSON.parse_string(FileAccess.get_file_as_string(DATA))
		_data = j if j is Dictionary else {"models": {}, "traffic": {}, "parked": {}, "paints": {}}
	var d := _data
	_mutex.unlock()
	return d


## A weighted pick of a delivered model for `mode` of table "traffic" or "parked" in area kit `kit` ("" = default),
## with its paint and wear drawn from the same rng. {} when no model of the mode is delivered. `skip` (P2-161): model
## ids left out of the pick (a traffic kind that is never a bus).
static func pick(table: String, mode: String, kit: String, rng: RandomNumberGenerator, skip: Array = []) -> Dictionary:
	var d := data()
	var modes: Dictionary = (d.get(table, {}) as Dictionary).get(mode, {})
	var mix: Dictionary = modes.get(kit, modes.get("default", {}))
	var ids: Array = []
	# a mix may name its own paint list ("_paints": the white of Delhi's taxis), over each model's
	var mix_paints := str(mix.get("_paints", ""))
	var weights: Array = []
	var total := 0.0
	var gone := replaced()
	for id: String in mix:
		if id.begins_with("_") or id in skip or gone.has(id) or VehicleModels.model(id).is_empty():
			continue
		ids.append(id)
		weights.append(float(mix[id]))
		total += float(mix[id])
	if ids.is_empty():
		return {}
	var r := rng.randf() * total
	var chosen: String = ids[ids.size() - 1]
	for i in ids.size():
		r -= float(weights[i])
		if r <= 0.0:
			chosen = ids[i]
			break
	return pick_model(chosen, rng, mix_paints)


## One model by id with its paint and wear drawn from rng (P2-161: a traffic kind that is one model, the city bus);
## {} when it is not delivered. `paints` names a paint list over the model's own.
static func pick_model(id: String, rng: RandomNumberGenerator, paints_name := "") -> Dictionary:
	var m := VehicleModels.model(id)
	if m.is_empty():
		return {}
	var d := data()
	var info: Dictionary = (d.models as Dictionary).get(id, {})
	var paints: Array = (d.get("paints", {}) as Dictionary).get(paints_name if paints_name != "" else str(info.get("paints", "own")), [])
	var paint := Color(0, 0, 0, 0)
	var pw: Array = info.get("paint_weights", [])
	if paints.size() > 0 and paints_name == "" and pw.size() == paints.size():
		# a model's own weights over its list (P2-345: the Bichhoo's, fewer near whites)
		paint = Color(str(paints[_weighted(pw, rng.randf())]))
	elif paints.size() > 0:
		paint = Color(str(paints[rng.randi_range(0, paints.size() - 1)]))
	var wr: Array = info.get("wear", [0.0, 0.0])
	# wear in a few steps, so the material cache stays small
	var wear := snappedf(rng.randf_range(float(wr[0]), float(wr[1])), 0.25)
	return {"id": id, "model": m, "paint": paint, "wear": wear}


## The index a draw u in [0, 1) lands on over weights w.
static func _weighted(w: Array, u: float) -> int:
	var total := 0.0
	for x: Variant in w:
		total += float(x)
	var r := u * total
	for i in w.size():
		r -= float(w[i])
		if r < 0.0:
			return i
	return w.size() - 1


## The model ids a loaded model `replaces` (P2-345: the platform Bichhoo over the delivered model_veh_scorpio_n): never
## picked or warmed while their replacement loads; with it off (--platform-cars=off) the old set is back.
static func replaced() -> Dictionary:
	var out := {}
	var models: Dictionary = data().get("models", {})
	for id: String in models:
		var r := str((models[id] as Dictionary).get("replaces", ""))
		if r != "" and not VehicleModels.model(id).is_empty():
			out[r] = id
	return out


## The painted mesh of a pick: "traffic" (LOD0 with wheels, mesh LODs down to the far proxy) or "parked" (LOD1 base).
static func mesh(p: Dictionary, which := "traffic") -> ArrayMesh:
	return VehicleModels.painted(p.model, which, p.paint, float(p.wear))


## The name players read for a model id: "<make> <name>" (invented; never a real brand).
static func display_name(id: String) -> String:
	var info: Dictionary = (data().models as Dictionary).get(id, {})
	return ("%s %s" % [info.get("make", ""), info.get("name", "")]).strip_edges()


## The parked mesh (LOD1 base, about 3k triangles, mesh LODs to the far proxy) for a parked kind (hatch, sedan, suv,
## van, auto, scooter, moto) and paint variant, deterministic per variant, or null when none is delivered (keep the
## stand-in). For the parked placement of P2-038 (game/world/systems/plot_dress.gd protos).
static func parked(kind: String, variant: int, kit := "") -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = hash([kind, variant, "parked"])
	var pk := pick("parked", kind, kit, r)
	return mesh(pk, "parked") if not pk.is_empty() else null


## A parked pick for a parked kind at one spot (P2-096): model, paint and wear drawn from `seed` (the spot), so each
## parked vehicle varies on its own. {} when no model of the kind is delivered (keep the stand-in).
static func parked_pick(kind: String, seed: int, kit := "") -> Dictionary:
	var r := RandomNumberGenerator.new()
	r.seed = seed
	return pick("parked", kind, kit, r)


## Loads every model a table can pick, with its parked bands, on the calling thread: the MAIN thread, before any tile
## worker asks (P2-216). A model loaded on a tile worker makes textures and meshes there, which waits for the main
## thread to flush the renderer, while the other workers wait on its per-id lock: with the main thread waiting on the
## worker pool at the same time the boot hung for good (8 of 8 boots at rajpath_india_gate). Answers the ids loaded.
static func warm(table := "parked") -> Array:
	var ids := {}
	for kind: String in (data().get(table, {}) as Dictionary):
		for kit: String in (data()[table][kind] as Dictionary):
			for id: String in (data()[table][kind][kit] as Dictionary):
				if not id.begins_with("_"):
					ids[id] = true
	var out := []
	var gone := replaced()
	for id: String in ids:
		if gone.has(id):
			continue
		var m := VehicleModels.model(id)
		if not m.is_empty():
			VehicleModels.parked_bands(m)
			out.append(id)
	return out


## True when the parked table has a mix for the kind (P2-096: taxis, vans and the rest that may draw from models).
static func has_parked(kind: String) -> bool:
	return ((data().get("parked", {}) as Dictionary).get(kind, {}) as Dictionary).size() > 0
