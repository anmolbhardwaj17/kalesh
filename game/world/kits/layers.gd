## The coplanar layer table (P2-076, harness/design/WORLD_LOGIC.md "Coplanar layers"): how far each layer of a face
## sits off the face it covers, in metres along the face's outward normal. Two drawn faces never share a plane: the
## depth test cannot order them, and floats 4 km from the origin carry about 0.5 mm of error, so they flicker as the
## camera moves. The smallest step is 4 mm (the flicker scan flags two surfaces within 2 mm of each other along the
## view ray, harness/bin/shimmer.mjs). Kits, tunnel paint and placers read these instead of their own small numbers.
extends RefCounted

## The smallest step between two layers of one face.
const STEP := 0.004
## Paint on a face: wall paint, painted text, stencils, plaster patches, a SURF image laid on a kit face.
const PAINT := 0.004
## Paper on paint: posters, stickers, torn poster layers.
const POSTER := 0.008
## A flat panel fixed on the face: a window card, a sign board's back, a meter box front.
const PANEL := 0.012
## A trim or band over a panel.
const TRIM := 0.016
## A step across a facade module (its x, along the wall): the instance scales x by the bay width over 3 m, as little
## as 0.43 (a 1.3 m bay), so a step there is 1 cm to stay over STEP in the world.
const ACROSS := 0.01


## The offset of layer `n` steps over a face (n = 1 is PAINT).
static func step(n: int) -> float:
	return STEP * float(n)
