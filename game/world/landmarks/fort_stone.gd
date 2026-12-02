## The Red Fort's block patchwork (P2-308, judge review 2 b04: the inner wall at 3 to 30 m read as a low-resolution
## texture with pixel steps: every block one flat tone, a tenth of them dark, the 18 mm joints lost between them). The
## patchwork at 0.4 of the library's (the dated photos' blocks differ by a few shades, not by a checkerboard), 26 mm
## joints that read at 10 to 30 m, and the owner's dressed red sandstone image (tex_sandstone_red_dressed, the
## gurudwara's piers) laid in each block as a ratio to its mean, so the fort's tint stays and each block carries the
## stone's grain and tooling. Written into the stone's library options (material_library.gd META_OPTS), which the look
## turns into shader parameters and every floodlit part copies (flood_light.gd), by landmarks.gd for the fort's set
## (its inside buildings share it). Not in the library's LANDMARK_STONE_OPTS: the library is an input of the placement
## layers' code key (game/world/kits/tools/layers_inputs.gd), and this is the fort's look alone.
extends RefCounted

const META_OPTS := "lib_opts"
const PATCHWORK := 0.4
const JOINT := 0.026
## [image id, metres a tile, share]
const IMAGE := ["tex_sandstone_red_dressed", 1.8, 0.6]


## The fort stone's options with the gentler patchwork, the wider joints and the sandstone image (`opts` is not changed).
static func options(opts: Dictionary) -> Dictionary:
	var o := opts.duplicate(true)
	var w: Array = o.get("weather", [])
	if w.size() == 4:
		o["weather"] = [w[0], w[1], w[2], float(w[3]) * PATCHWORK]
	var c: Array = o.get("courses", [])
	if c.size() == 4:
		o["courses"] = [c[0], c[1], JOINT, c[3]]
	o["image"] = IMAGE.duplicate()
	return o


## Puts the options on the fort's stone material (its library tag stays).
static func blocks(m: Material) -> void:
	if m == null or not m.has_meta(META_OPTS):
		return
	m.set_meta(META_OPTS, options(m.get_meta(META_OPTS) as Dictionary))
