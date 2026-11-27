## The plate sheet (P2-333, harness/design/VEHICLE_PLATFORM.md section 8 "Format"): one small shared texture made in
## code, 256 x 128 px (64 rows until P2-535), the atlas the platform paint (vehicle_p.gdshader, UV, near the camera only) reads for the number
## plates and the parody badges. The cells:
##   plate  (0, 0) to (208, 50): an invented Delhi style plate (500 x 120 mm, the white private plate of the high
##          security format: a black rim, the blue disc and IND down the left, the number in black). The number is
##          made up; any real car with it is chance.
##   badge  (0, 52) to (128, 64): the word mark of the game's parody car maker, KHATARA (Hindi slang for a rattling old
##          car), light letters on a clear ground (alpha 0 off the letters: the badge mesh cuts it out).
##   word   (128, 52) to (240, 64): the Bichhoo's word mark, BICHHOO, as the badge (P2-344 round 2).
##   mark   (212, 2) to (254, 44): the parody maker Mahabali's mark: a round shield ring with a scorpion tail curled up
##          over it, the sting forward (to the left of the cell), chrome on a clear ground; no letters, nothing like any
##          real maker's mark (P2-339 badge block of the Bichhoo's body file).
##   maroota (0, 66) to (64, 122): the parody maker Maroota's mark (P2-535), the badge of the imported Indian family
##          cars (Desire, Yatriga and the four after them) over the spot where the file's maker mark was erased: a
##          chrome oval ring round a solid dark enamel field (opaque over the whole oval, so the hollow the erased mark
##          left in a grille or a tailgate never shows through) with three chrome gusts of wind inside, each curling
##          up at its back end (Maroota: the wind, as the name of the real maker's god of the wind is mocked here). No
##          letters, nothing like any real maker's mark.
## The letters are a stroke font drawn here (polylines on a 4 x 6 grid, round strokes, anti-aliased by the distance to
## the stroke), so no font file and no real brand mark can come in. `WORDS_BANNED` lists real car maker names a sheet
## must never carry (the unit test reads it). `texture()` is cached; `image()` builds it again (the test and the
## harness write it to a PNG). No class_name: loaded by path.
extends RefCounted

const W := 256
const H := 128
## Cells in pixels: x, y, width, height (y down, as the image).
const PLATE := Rect2i(0, 0, 208, 50)
const BADGE := Rect2i(0, 52, 128, 12)
const WORD := Rect2i(128, 52, 112, 12)
const MARK := Rect2i(212, 2, 42, 42)
const MAROOTA := Rect2i(0, 66, 64, 56)
## The Mahabali mark on an opaque enamel disc (P2-638): the steering hub's cover, where the erased maker mark left a
## relief in the hub plate that the cut-out mark alone would show through.
const MARK_CAP := Rect2i(66, 68, 42, 42)
## The Maroota mark's enamel field.
const ENAMEL := Color(0.06, 0.07, 0.09)
const BICHHOO := "BICHHOO"
const NUMBER := "DL 9C KL 2611"
const MAKER := "KHATARA"
## Real car makers and their marks: never on the sheet (unit test).
const WORDS_BANNED := ["MARUTI", "SUZUKI", "TATA", "MAHINDRA", "HYUNDAI", "HONDA", "TOYOTA", "KIA", "FORD", "RENAULT",
	"NISSAN", "SKODA", "VOLKSWAGEN", "VW", "MG", "JEEP", "BMW", "AUDI", "MERCEDES", "BENZ", "FIAT", "CHEVROLET", "DATSUN",
	"ISUZU", "FORCE", "LEXUS", "VOLVO", "JAGUAR", "PORSCHE", "CITROEN", "BYD", "OPEL", "PEUGEOT", "MITSUBISHI"]
const INK := Color(0.05, 0.05, 0.06)
const BLUE := Color(0.08, 0.2, 0.62)
const PAPER := Color(0.95, 0.95, 0.92)
const CHROME := Color(0.86, 0.87, 0.88)

## Glyphs: polylines on a 4 wide, 6 tall grid (y up). Round shapes as short chords.
const GLYPHS := {
	"0": [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
	"1": [[[1, 5], [2, 6], [2, 0]], [[1, 0], [3, 0]]],
	"2": [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [0, 0], [4, 0]]],
	"3": [[[0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1.5, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
	"4": [[[3, 0], [3, 6], [0, 2], [4, 2]]],
	"5": [[[4, 6], [0, 6], [0, 3.5], [3, 3.5], [4, 2.5], [4, 1], [3, 0], [1, 0], [0, 1]]],
	"6": [[[3.5, 6], [2, 6], [0, 4], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.5], [3, 3.5], [1, 3.5], [0, 2.5]]],
	"7": [[[0, 6], [4, 6], [1.5, 0]]],
	"8": [[[1, 3], [0, 4], [0, 5], [1, 6], [3, 6], [4, 5], [4, 4], [3, 3], [1, 3], [0, 2], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2], [3, 3]]],
	"9": [[[4, 3.5], [3, 2.5], [1, 2.5], [0, 3.5], [0, 5], [1, 6], [3, 6], [4, 5], [4, 2], [2, 0], [0.5, 0]]],
	"A": [[[0, 0], [2, 6], [4, 0]], [[0.7, 2], [3.3, 2]]],
	"B": [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[3, 3], [4, 2], [4, 1], [3, 0], [0, 0]]],
	"C": [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1]]],
	"D": [[[0, 0], [0, 6], [2.5, 6], [4, 4.5], [4, 1.5], [2.5, 0], [0, 0]]],
	"E": [[[4, 6], [0, 6], [0, 0], [4, 0]], [[0, 3], [3, 3]]],
	"F": [[[4, 6], [0, 6], [0, 0]], [[0, 3], [3, 3]]],
	"G": [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0], [3, 0], [4, 1], [4, 2.5], [2.5, 2.5]]],
	"H": [[[0, 0], [0, 6]], [[4, 0], [4, 6]], [[0, 3], [4, 3]]],
	"I": [[[2, 0], [2, 6]], [[1, 0], [3, 0]], [[1, 6], [3, 6]]],
	"J": [[[4, 6], [4, 1], [3, 0], [1, 0], [0, 1]]],
	"K": [[[0, 0], [0, 6]], [[4, 6], [0, 2.5]], [[1.3, 3.5], [4, 0]]],
	"L": [[[0, 6], [0, 0], [4, 0]]],
	"M": [[[0, 0], [0, 6], [2, 3], [4, 6], [4, 0]]],
	"N": [[[0, 0], [0, 6], [4, 0], [4, 6]]],
	"O": [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]]],
	"P": [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]]],
	"Q": [[[1, 0], [3, 0], [4, 1], [4, 5], [3, 6], [1, 6], [0, 5], [0, 1], [1, 0]], [[2.5, 1.5], [4, 0]]],
	"R": [[[0, 0], [0, 6], [3, 6], [4, 5], [4, 4], [3, 3], [0, 3]], [[2, 3], [4, 0]]],
	"S": [[[4, 5], [3, 6], [1, 6], [0, 5], [0, 4], [1, 3], [3, 3], [4, 2], [4, 1], [3, 0], [1, 0], [0, 1]]],
	"T": [[[0, 6], [4, 6]], [[2, 6], [2, 0]]],
	"U": [[[0, 6], [0, 1], [1, 0], [3, 0], [4, 1], [4, 6]]],
	"V": [[[0, 6], [2, 0], [4, 6]]],
	"W": [[[0, 6], [1, 0], [2, 4], [3, 0], [4, 6]]],
	"X": [[[0, 0], [4, 6]], [[0, 6], [4, 0]]],
	"Y": [[[0, 6], [2, 3], [4, 6]], [[2, 3], [2, 0]]],
	"Z": [[[0, 6], [4, 6], [0, 0], [4, 0]]],
}

static var _tex: ImageTexture = null


## The sheet as a texture (mipmapped; cached).
static func texture() -> ImageTexture:
	if _tex == null:
		_tex = ImageTexture.create_from_image(image())
	return _tex


## The sheet's image, RGBA8, mipmaps made.
static func image() -> Image:
	var img := Image.create(W, H, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.0, 0.0, 0.0, 0.0))
	_plate(img)
	_badge(img)
	_text(img, BICHHOO, Rect2(WORD.position.x + 2.0, WORD.position.y + 1.0, WORD.size.x - 4.0, WORD.size.y - 2.0), CHROME, 1.6)
	_mark(img)
	_mark_cap(img)
	_maroota(img)
	img.generate_mipmaps()
	return img


## A cell's UV rect (0..1, v down as the image).
static func uv_rect(cell: Rect2i) -> Rect2:
	return Rect2(float(cell.position.x) / W, float(cell.position.y) / H, float(cell.size.x) / W, float(cell.size.y) / H)


## The words a sheet carries (for the brand check).
static func words() -> PackedStringArray:
	var out := PackedStringArray()
	for w in (NUMBER + " IND " + MAKER + " " + BICHHOO).split(" ", false):
		out.append(w)
	return out


static func _plate(img: Image) -> void:
	var r := PLATE
	for y in r.size.y:
		for x in r.size.x:
			# a rounded rim 2 px wide, 1 px in
			var px := Vector2(x + 0.5, y + 0.5)
			var d := _round_rect_dist(px, Vector2(1.0, 1.0), Vector2(r.size.x - 1.0, r.size.y - 1.0), 4.0)
			var c := PAPER
			if d > -0.5:
				c = Color(PAPER, 0.0) if d > 0.5 else PAPER
			var rim := clampf(1.0 - absf(d + 2.0) + 0.5, 0.0, 1.0)
			c = c.lerp(INK, rim * c.a)
			img.set_pixel(r.position.x + x, r.position.y + y, c)
	# the blue disc and IND down the left
	_disc(img, Vector2(r.position.x + 11.5, r.position.y + 13.0), 5.0, 1.3, BLUE)
	_text(img, "IND", Rect2(r.position.x + 4.0, r.position.y + 30.0, 15.0, 10.0), BLUE, 1.3)
	_text(img, NUMBER, Rect2(r.position.x + 23.0, r.position.y + 9.0, 181.0, 32.0), INK, 3.4)


static func _badge(img: Image) -> void:
	_text(img, MAKER, Rect2(BADGE.position.x + 2.0, BADGE.position.y + 1.0, BADGE.size.x - 4.0, BADGE.size.y - 2.0), CHROME, 1.6)


## Text fitted into a box (y down): glyphs 4 x 6 grid units, gaps of 1.4 units, a space 2.6 units; stroke w px wide.
## Answers the drawn width in pixels.
static func _text(img: Image, s: String, box: Rect2, ink: Color, w: float) -> float:
	var units := text_units(s)
	var sy := (box.size.y - w) / 6.0
	var sx := minf(sy * 0.82, (box.size.x - w) / units)
	var x0 := box.position.x + (box.size.x - units * sx) * 0.5
	var segs := []
	var x := 0.0
	for ch in s:
		if ch == " ":
			x += 2.6
			continue
		for line: Array in GLYPHS.get(ch, []):
			for i in line.size() - 1:
				var a: Array = line[i]
				var b: Array = line[i + 1]
				segs.append([Vector2(x0 + (x + float(a[0])) * sx, box.position.y + w * 0.5 + (6.0 - float(a[1])) * sy),
					Vector2(x0 + (x + float(b[0])) * sx, box.position.y + w * 0.5 + (6.0 - float(b[1])) * sy)])
		x += 5.4
	_stroke(img, segs, w, ink)
	return units * sx


## The width of a string in grid units.
static func text_units(s: String) -> float:
	var u := 0.0
	for ch in s:
		u += 2.6 if ch == " " else 5.4
	return u - 1.4 if s.length() > 0 and s[s.length() - 1] != " " else u


## Round strokes of width w over the image: each pixel's cover from its distance to the nearest segment.
static func _stroke(img: Image, segs: Array, w: float, ink: Color) -> void:
	if segs.is_empty():
		return
	var lo := Vector2(INF, INF)
	var hi := Vector2(-INF, -INF)
	for s: Array in segs:
		lo = lo.min(s[0]).min(s[1])
		hi = hi.max(s[0]).max(s[1])
	var x0 := maxi(0, int(floor(lo.x - w)))
	var x1 := mini(W - 1, int(ceil(hi.x + w)))
	var y0 := maxi(0, int(floor(lo.y - w)))
	var y1 := mini(H - 1, int(ceil(hi.y + w)))
	for y in range(y0, y1 + 1):
		for x in range(x0, x1 + 1):
			var p := Vector2(x + 0.5, y + 0.5)
			var d := INF
			for s: Array in segs:
				d = minf(d, p.distance_to(Geometry2D.get_closest_point_to_segment(p, s[0], s[1])))
			var cover := clampf(w * 0.5 - d + 0.5, 0.0, 1.0)
			if cover <= 0.0:
				continue
			var under := img.get_pixel(x, y)
			if under.a <= 0.0:
				img.set_pixel(x, y, Color(ink, cover))
			else:
				img.set_pixel(x, y, Color(under.lerp(ink, cover), maxf(under.a, cover)))


## The Mahabali mark in its cell: a shield ring, a bar across its lower half (the shield's boss), and the scorpion's
## tail: up from the ring's foot on the right, over the top in segments, curled forward and down to a hooked sting.
static func _mark(img: Image, cell := MARK) -> void:
	var c := Vector2(cell.position.x + cell.size.x * 0.5, cell.position.y + cell.size.y * 0.56)
	var r := cell.size.x * 0.34
	_disc_ring(img, c, r, 2.6, CHROME)
	_stroke(img, [[c + Vector2(-r * 0.55, r * 0.28), c + Vector2(r * 0.55, r * 0.28)]], 2.0, CHROME)
	# the tail: a chain of short segments (round joints read as the tail's rings)
	var pts := [c + Vector2(r * 0.15, r * 0.05), c + Vector2(r * 0.45, -r * 0.35), c + Vector2(r * 0.55, -r * 0.85),
		c + Vector2(r * 0.35, -r * 1.22), c + Vector2(-r * 0.05, -r * 1.38), c + Vector2(-r * 0.45, -r * 1.25),
		c + Vector2(-r * 0.62, -r * 0.95)]
	var segs := []
	for i in pts.size() - 1:
		segs.append([pts[i], pts[i + 1]])
	_stroke(img, segs, 3.0, CHROME)
	# the sting: a short hook down and back
	var tip: Vector2 = pts[pts.size() - 1]
	_stroke(img, [[tip, tip + Vector2(-r * 0.05, r * 0.3)], [tip + Vector2(-r * 0.05, r * 0.3), tip + Vector2(r * 0.12, r * 0.42)]], 2.0, CHROME)


## The hub cover (P2-638): an enamel disc filling the cell (anti-aliased edge, alpha 1 inside), the Mahabali mark on it.
static func _mark_cap(img: Image) -> void:
	var c := Vector2(MARK_CAP.position) + Vector2(MARK_CAP.size) * 0.5
	var r := MARK_CAP.size.x * 0.5 - 1.5
	for y in MARK_CAP.size.y:
		for x in MARK_CAP.size.x:
			var d := (Vector2(MARK_CAP.position.x + x + 0.5, MARK_CAP.position.y + y + 0.5) - c).length() - r
			var a := clampf(0.5 - d, 0.0, 1.0)
			if a > 0.0:
				img.set_pixel(MARK_CAP.position.x + x, MARK_CAP.position.y + y, Color(ENAMEL, a))
	_mark(img, MARK_CAP)


## The Maroota mark in its cell: the enamel oval (anti-aliased edge, alpha 1 inside), its chrome ring, and three
## gusts (a straight run, then a curl up and back at the left end; the middle one the longest).
static func _maroota(img: Image) -> void:
	var c := Vector2(MAROOTA.position.x + MAROOTA.size.x * 0.5, MAROOTA.position.y + MAROOTA.size.y * 0.5)
	var rx := MAROOTA.size.x * 0.5 - 1.5
	var ry := MAROOTA.size.y * 0.5 - 1.5
	for y in MAROOTA.size.y:
		for x in MAROOTA.size.x:
			var p := Vector2(MAROOTA.position.x + x + 0.5, MAROOTA.position.y + y + 0.5) - c
			# the distance to the oval's edge in pixels, near enough for the edge's one pixel of anti-aliasing
			var d := (Vector2(p.x / rx, p.y / ry).length() - 1.0) * minf(rx, ry)
			var a := clampf(0.5 - d, 0.0, 1.0)
			if a > 0.0:
				img.set_pixel(MAROOTA.position.x + x, MAROOTA.position.y + y, Color(ENAMEL, a))
	var ring := []
	var n := 40
	for i in n:
		var a0 := TAU * i / n
		var a1 := TAU * (i + 1) / n
		ring.append([c + Vector2(cos(a0) * (rx - 2.0), sin(a0) * (ry - 2.0)), c + Vector2(cos(a1) * (rx - 2.0), sin(a1) * (ry - 2.0))])
	_stroke(img, ring, 3.2, CHROME)
	# the gusts: [y offset, right end x, left end x, curl radius] in px from the centre (y down)
	var segs := []
	for g: Array in [[-10.0, 15.0, -5.0, 4.5], [0.0, 19.0, -12.0, 5.0], [10.0, 13.0, -2.0, 3.6]]:
		var y := float(g[0])
		var x0 := float(g[1])
		var x1 := float(g[2])
		var r := float(g[3])
		segs.append([c + Vector2(x0, y), c + Vector2(x1, y)])
		# the curl: from the run's left end round over the top, back to the right, ending inside
		var cc := c + Vector2(x1, y - r)
		var prev := c + Vector2(x1, y)
		for k in range(1, 10):
			var ang := PI * 0.5 + TAU * 0.75 * k / 9.0
			var rr := r * (1.0 - 0.35 * k / 9.0)
			var q := cc + Vector2(cos(ang), sin(ang)) * rr
			segs.append([prev, q])
			prev = q
	_stroke(img, segs, 2.6, CHROME)


static func _disc_ring(img: Image, c: Vector2, r: float, w: float, ink: Color) -> void:
	var segs := []
	var n := 32
	for i in n:
		var a := TAU * i / n
		var b := TAU * (i + 1) / n
		segs.append([c + Vector2(cos(a), sin(a)) * r, c + Vector2(cos(b), sin(b)) * r])
	_stroke(img, segs, w, ink)


static func _disc(img: Image, c: Vector2, r: float, w: float, ink: Color) -> void:
	var segs := []
	var n := 16
	for i in n:
		var a := TAU * i / n
		var b := TAU * (i + 1) / n
		segs.append([c + Vector2(cos(a), sin(a)) * r, c + Vector2(cos(b), sin(b)) * r])
	for i in 4:
		var a := TAU * i / 8.0
		segs.append([c - Vector2(cos(a), sin(a)) * r, c + Vector2(cos(a), sin(a)) * r])
	_stroke(img, segs, w, ink)


## Signed distance (px) from p to a rounded rectangle lo..hi of corner radius r (negative inside).
static func _round_rect_dist(p: Vector2, lo: Vector2, hi: Vector2, r: float) -> float:
	var c := (lo + hi) * 0.5
	var h := (hi - lo) * 0.5 - Vector2(r, r)
	var q := (p - c).abs() - h
	return Vector2(maxf(q.x, 0.0), maxf(q.y, 0.0)).length() + minf(maxf(q.x, q.y), 0.0) - r
