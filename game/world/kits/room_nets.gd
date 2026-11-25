## (P2-350) The folded shop rooms' images (folded_rooms.gd): per trade one unfolded box net, day and night, cut into the
## five panels of the room and packed in one texture array, three layers per net: the back wall, the two side walls
## (left in the left half, right in the right half, their back edges meeting in the middle) and the ceiling over the
## floor (their back edges meeting in the middle). The side walls and the floor and ceiling are seen at a slant from the
## street, so half their cell's texels along the depth lose nothing; the back wall keeps a whole layer.
## The owner's net (card tex_room_<trade>_net and _net_night, harness/requests/assets.json): one image, a plus-shaped
## cross on a 3 x 3 grid of square cells, back wall in the middle, left wall left of it (its right edge on the back wall),
## right wall right of it, ceiling above (the shutter end at the top), floor below (the shutter end at the bottom), grey
## corners. Until a trade's net file arrives a stand-in is built from what exists: the back wall rect of the trade's old
## room photo (interior_rooms.gd BACK) for the back, its side walls and ceiling unfolded from the photo through its
## pinhole (interior_rooms.gd photo_uv, a strip of the photo per column or row), and its floor the same way; that
## trade's props stand in its rooms (`standin`). Dropping the owner's file in makes it the net:
## nothing else changes. Loaded on worker threads like interior_images.gd; the array is made on the main thread by `poll`.
## (P2-355) The loads are off the boot path: buildings.gd starts them once the city is ready, on THREADS workers so the
## tiles still streaming keep the rest of the pool; until the array exists the room shader draws every panel from the
## old room photo through its pinhole (the stand-in's own source, room_b.gdshader), so no room is ever blank.
extends RefCounted

const AssetImages := preload("res://core/asset_images.gd")
const Rooms := preload("res://world/kits/interior_rooms.gd")
## the side of a layer (a 3072 px net has 1024 px cells)
const CELL := 1024
## layers per net (back; sides; ceiling over floor) and nets per trade (day, night)
const PARTS := 3
## (P2-355) the worker threads the loads may take at once (about 2.4 s of one thread for the nine stand-in trades)
const THREADS := 2

var trades: Array = []
## per trade: bit 1 the day net is a stand-in, bit 2 the night net is
var standin := PackedInt32Array()
var missing: Array = []
var texture: Texture2DArray = null
var load_ms := 0
## the main thread's cost of making the array (ms)
var poll_ms := 0
var _root := ""
var _cell := CELL
var _parts: Array = []
var _flags: Array = []
var _task := -1
var _t0 := 0


func _init(root := "", list: Array = [], cell := CELL) -> void:
	_root = root
	trades = list if not list.is_empty() else Rooms.net_rooms()
	_cell = cell


## The base layer of each room's nets in ROOMS order, padded to 16 (-1: no net); the night net is 3 layers on.
func bases() -> PackedInt32Array:
	var out := PackedInt32Array()
	for i in 16:
		var r: String = Rooms.ROOMS[i] if i < Rooms.ROOMS.size() else ""
		var ti := trades.find(r)
		out.append(ti * 2 * PARTS if ti >= 0 else -1)
	return out


## Per room in ROOMS order, padded to 16: 1 when the day net is a stand-in (its props stand in the room), 2 the night.
func flags() -> PackedInt32Array:
	var out := PackedInt32Array()
	for i in 16:
		var r: String = Rooms.ROOMS[i] if i < Rooms.ROOMS.size() else ""
		var ti := trades.find(r)
		out.append(standin[ti] if ti >= 0 and ti < standin.size() else 0)
	return out


func start() -> void:
	if _task >= 0 or texture != null or trades.is_empty():
		return
	_t0 = Time.get_ticks_msec()
	_parts.resize(trades.size() * 2)
	_flags.resize(trades.size() * 2)
	_task = WorkerThreadPool.add_group_task(_load_one, trades.size() * 2, THREADS, false, "room nets")


func pending() -> bool:
	return _task >= 0


## Worker: net i (trade i / 2, night when odd) as its three layers.
func _load_one(i: int) -> void:
	var trade: String = trades[i / 2]
	var night := i % 2 == 1
	var sfx := "_night" if night else ""
	var parts: Array = []
	var stand := 0
	var file := AssetImages.find("tex_room_%s_net%s" % [trade, sfx], _root)
	if file == "" and night:
		# an owner's day net with no night one yet: the night shows the day net (the shader lights it by its lamps)
		file = AssetImages.find("tex_room_%s_net" % trade, _root)
	if file != "":
		var img := _read(file)
		if img != null:
			parts = cut(img, _cell)
	if parts.is_empty():
		var photo := AssetImages.find("tex_interior_%s%s" % [trade, sfx], _root)
		var img := _read(photo) if photo != "" else null
		if img != null:
			parts = stand_in(img, Rooms.BACK.get(trade, [0.25, 0.25, 0.75, 0.75]), _cell)
			stand = 1
	for p: Image in parts:
		p.generate_mipmaps()
		p.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	_parts[i] = parts
	_flags[i] = stand


static func _read(file: String) -> Image:
	var img := Image.load_from_file(file)
	if img == null or img.is_empty():
		return null
	if img.get_format() != Image.FORMAT_RGBA8:
		img.convert(Image.FORMAT_RGBA8)
	return img


## Main thread: makes the array once the loads are done (true the call it is made).
func poll() -> bool:
	if _task < 0 or not WorkerThreadPool.is_group_task_completed(_task):
		return false
	WorkerThreadPool.wait_for_group_task_completion(_task)
	_task = -1
	var p0 := Time.get_ticks_usec()
	var ref: Image = null
	for parts: Variant in _parts:
		if parts is Array and not (parts as Array).is_empty():
			ref = parts[0]
			break
	if ref == null:
		missing = trades.duplicate()
		_parts = []
		return false
	var layers: Array[Image] = []
	standin.resize(trades.size())
	standin.fill(0)
	for i in _parts.size():
		var parts: Variant = _parts[i]
		var ok: bool = parts is Array and (parts as Array).size() == PARTS
		if ok:
			for p: Image in parts:
				ok = ok and p.get_format() == ref.get_format() and p.get_width() == ref.get_width()
		if ok:
			for p: Image in parts:
				layers.append(p)
			standin[i / 2] |= int(_flags[i]) << (i % 2)
		else:
			missing.append("%s%s" % [trades[i / 2], "_night" if i % 2 == 1 else ""])
			for k in PARTS:
				layers.append(_plain(ref.get_format(), ref.get_width()))
	var arr := Texture2DArray.new()
	if arr.create_from_images(layers) != OK:
		missing = trades.duplicate()
		_parts = []
		return false
	texture = arr
	_parts = []
	load_ms = Time.get_ticks_msec() - _t0
	poll_ms = (Time.get_ticks_usec() - p0) / 1000
	return true


func finish() -> void:
	if _task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		_task = -1


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and _task >= 0:
		WorkerThreadPool.wait_for_group_task_completion(_task)
		_task = -1


func info() -> Dictionary:
	return {"loaded": texture != null, "pending": pending(), "started": _t0 > 0, "trades": trades, "standin": Array(standin),
		"missing": missing, "loadMs": load_ms, "pollMs": poll_ms}


static func _plain(fmt: Image.Format, side: int) -> Image:
	var img := Image.create(side, side, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.22, 0.2, 0.18))
	img.generate_mipmaps()
	if fmt != Image.FORMAT_RGBA8:
		img.compress(Image.COMPRESS_S3TC, Image.COMPRESS_SOURCE_SRGB)
	return img


## An owner's net (any square size, 3 x 3 cells) cut into the three layers of `cell` px: [back, left | right,
## ceiling over floor]. Pure.
static func cut(net: Image, cell := CELL) -> Array:
	var c := net.get_width() / 3
	if c < 8 or net.get_height() < c * 3:
		return []
	var back := net.get_region(Rect2i(c, c, c, c))
	back.resize(cell, cell, Image.INTERPOLATE_LANCZOS)
	var half := cell / 2
	var sides := Image.create(cell, cell, false, Image.FORMAT_RGBA8)
	var left := net.get_region(Rect2i(0, c, c, c))
	left.resize(half, cell, Image.INTERPOLATE_LANCZOS)
	var right := net.get_region(Rect2i(2 * c, c, c, c))
	right.resize(cell - half, cell, Image.INTERPOLATE_LANCZOS)
	sides.blit_rect(left, Rect2i(0, 0, half, cell), Vector2i(0, 0))
	sides.blit_rect(right, Rect2i(0, 0, cell - half, cell), Vector2i(half, 0))
	var cf := Image.create(cell, cell, false, Image.FORMAT_RGBA8)
	var ceil := net.get_region(Rect2i(c, 0, c, c))
	ceil.resize(cell, half, Image.INTERPOLATE_LANCZOS)
	var floor_img := net.get_region(Rect2i(c, 2 * c, c, c))
	floor_img.resize(cell, cell - half, Image.INTERPOLATE_LANCZOS)
	cf.blit_rect(ceil, Rect2i(0, 0, cell, half), Vector2i(0, 0))
	cf.blit_rect(floor_img, Rect2i(0, 0, cell, cell - half), Vector2i(0, half))
	return [back, sides, cf]


## The stand-in net of a trade from its one-point room photo and back wall rect `b` (x0, y0, x1, y1 in the photo):
## the same three layers as `cut`. Pure.
static func stand_in(photo: Image, b: Array, cell := CELL) -> Array:
	var pw := photo.get_width()
	var ph := photo.get_height()
	var back := photo.get_region(Rect2i(roundi(float(b[0]) * pw), roundi(float(b[1]) * ph),
		maxi(roundi((float(b[2]) - float(b[0])) * pw), 1), maxi(roundi((float(b[3]) - float(b[1])) * ph), 1)))
	back.resize(cell, cell, Image.INTERPOLATE_LANCZOS)
	var half := cell / 2
	var sides := Image.create(cell, cell, false, Image.FORMAT_RGBA8)
	for j in half:
		var z := (float(j) + 0.5) / float(half)
		# the left wall: its front at the layer's left edge, its back at the middle
		_column(photo, b, Vector2(0.0, z), sides, j, cell)
		# the right wall: its back at the middle, its front at the right edge
		_column(photo, b, Vector2(1.0, 1.0 - z), sides, half + j, cell)
	var cf := Image.create(cell, cell, false, Image.FORMAT_RGBA8)
	for i in half:
		# the ceiling: its front at the top edge, its back at the middle
		_row(photo, b, (float(i) + 0.5) / float(half), cf, i, cell)
	_floor(photo, b, cf, cell)
	return [back, sides, cf]


## One column of a side wall (`at` = (the wall's x over the room, depth z)) unfolded from the photo into column `dx`.
static func _column(photo: Image, b: Array, at: Vector2, dst: Image, dx: int, cell: int) -> void:
	var pw := float(photo.get_width())
	var ph := float(photo.get_height())
	var top := Rooms.photo_uv(Vector3(at.x, 0.0, at.y), b) * Vector2(pw, ph)
	var bot := Rooms.photo_uv(Vector3(at.x, 1.0, at.y), b) * Vector2(pw, ph)
	# the photo's pixels for one output column: about as wide as the wall's depth step there
	var nxt := Rooms.photo_uv(Vector3(at.x, 0.5, clampf(at.y + 1.0 / float(cell / 2), 0.0, 1.0)), b).x * pw
	var wpx := clampi(roundi(absf(nxt - top.x)), 1, 8)
	var x := clampi(roundi(top.x - wpx * 0.5), 0, photo.get_width() - wpx)
	_strip(photo, Rect2i(x, 0, wpx, 0), top.y, bot.y, true, dst, dx, cell)


## One row of the ceiling at depth z unfolded from the photo into row `dy`.
static func _row(photo: Image, b: Array, z: float, dst: Image, dy: int, cell: int) -> void:
	var pw := float(photo.get_width())
	var ph := float(photo.get_height())
	var lft := Rooms.photo_uv(Vector3(0.0, 0.0, z), b) * Vector2(pw, ph)
	var rgt := Rooms.photo_uv(Vector3(1.0, 0.0, z), b) * Vector2(pw, ph)
	var nxt := Rooms.photo_uv(Vector3(0.5, 0.0, clampf(z + 1.0 / float(cell / 2), 0.0, 1.0)), b).y * ph
	var hpx := clampi(roundi(absf(nxt - lft.y)), 1, 8)
	var y := clampi(roundi(lft.y - hpx * 0.5), 0, photo.get_height() - hpx)
	_strip(photo, Rect2i(0, y, 0, hpx), lft.x, rgt.x, false, dst, dy, cell)


## A strip of the photo from `a` to `c` along y (`vertical`) or x into one column or row of `dst`, `cell` long; where
## the strip runs past the photo's edge (the nearest floor and ceiling, cropped by the photo) the edge pixel repeats.
static func _strip(photo: Image, r: Rect2i, a: float, c: float, vertical: bool, dst: Image, at: int, cell: int) -> void:
	var lim := float(photo.get_height() if vertical else photo.get_width())
	var s0 := clampf(a, 0.0, lim - 1.0)
	var s1 := clampf(c, s0 + 1.0, lim)
	var span := maxf(c - a, 1e-3)
	var o0 := clampi(roundi((s0 - a) / span * cell), 0, cell - 1)
	var o1 := clampi(roundi((s1 - a) / span * cell), o0 + 1, cell)
	var src := Rect2i(r.position.x, floori(s0), r.size.x, maxi(floori(s1) - floori(s0), 1)) if vertical \
		else Rect2i(floori(s0), r.position.y, maxi(floori(s1) - floori(s0), 1), r.size.y)
	var strip := photo.get_region(src)
	if vertical:
		strip.resize(1, o1 - o0, Image.INTERPOLATE_BILINEAR)
		dst.blit_rect(strip, Rect2i(0, 0, 1, o1 - o0), Vector2i(at, o0))
		if o0 > 0:
			dst.fill_rect(Rect2i(at, 0, 1, o0), strip.get_pixel(0, 0))
		if o1 < cell:
			dst.fill_rect(Rect2i(at, o1, 1, cell - o1), strip.get_pixel(0, o1 - o0 - 1))
	else:
		strip.resize(o1 - o0, 1, Image.INTERPOLATE_BILINEAR)
		dst.blit_rect(strip, Rect2i(0, 0, o1 - o0, 1), Vector2i(o0, at))
		if o0 > 0:
			dst.fill_rect(Rect2i(0, at, o0, 1), strip.get_pixel(0, 0))
		if o1 < cell:
			dst.fill_rect(Rect2i(o1, at, cell - o1, 1), strip.get_pixel(o1 - o0 - 1, 0))


## The stand-in floor in the lower half of `dst` (its back at the middle, the shutter end at the bottom), unfolded from
## the photo's floor row by row like the ceiling: the photo's own tiles, stone or terrazzo, its borders square to the
## shop. Where a counter or a gaddi stood in the photo the floor carries its picture; the prop box of that room
## (interior_rooms.gd PROPS) stands over that place.
static func _floor(photo: Image, b: Array, dst: Image, cell: int) -> void:
	var half := cell / 2
	for i in cell - half:
		var z := 1.0 - (float(i) + 0.5) / float(cell - half)
		var pw := float(photo.get_width())
		var ph := float(photo.get_height())
		var lft := Rooms.photo_uv(Vector3(0.0, 1.0, z), b) * Vector2(pw, ph)
		var rgt := Rooms.photo_uv(Vector3(1.0, 1.0, z), b) * Vector2(pw, ph)
		var nxt := Rooms.photo_uv(Vector3(0.5, 1.0, clampf(z - 1.0 / float(cell - half), 0.0, 1.0)), b).y * ph
		var hpx := clampi(roundi(absf(nxt - lft.y)), 1, 8)
		var y := clampi(roundi(lft.y - hpx * 0.5), 0, photo.get_height() - hpx)
		_strip(photo, Rect2i(0, y, 0, hpx), lft.x, rgt.x, false, dst, half + i, cell)
