## Young tree in a Chowk planter (P2-155, plan PD-01 no. 4; owner photos 09 and 05, 2026-11-18 and 14): a CC0 scan,
## Poly Haven pachira_aquatica_01 (Rob Tuytel, Rico Cilliers), the tallest plant of its set: braided thin stems and a
## loose crown of glossy leaves, 2.2 m at scale 1.15. tools/assets/polyhaven_plants.mjs keeps it whole at level 0
## (its leaves thinned to the tree budget, each kept leaf a little larger), a lighter crown at level 1 and two crossed
## leaf cards past 60 m. It stands in the soil of a terracotta planter (cc_planter_terracotta SOIL_Y). Leaves and bark
## keep their own photographed images (foliage_scan, bark_scan) with Delhi dust and the city's one wind.
extends RefCounted

const SOURCE := "cc0_library"
const LOD_M := [25.0, 60.0, 150.0]
const SHADOW := [true, true, false]
const OPTS := {"foliage_scan": {"tint": Color("#e4ebd2")}, "bark_scan": {}}
## The kind it stands in (its foot on that kind's SOIL_Y).
const ON := "cc_planter_terracotta"
