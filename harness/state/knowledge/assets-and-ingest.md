# assets-and-ingest

One line per gotcha.
- FBX uploads (P2-062): ingest converts .fbx to .glb with Godot headless (harness/bin/fbx2glb.gd via fbx2glb.mjs, runs against the checkout's game/ project, not HARNESS_ROOT); the note only warns on triangle, material and skeleton limits, the card says upload anyway; the original FBX stays in assets_inbox/_processed/ (gitignored).
- Godot's runtime GLTFDocument compacts each primitive's vertices: LOD primitives that share one accessor in the .glb do not share vertices in Godot. `game/vehicles/vehicle_models.gd` reads the GLTFState ImporterMesh arrays (never a generated scene) and maps LOD indices back onto LOD0 by position (2 mm key) and normal before `add_surface_from_arrays(..., lods)` (P2-054).
- Godot stores vertex colour in 8 bits: linear dark colours band. The vehicle build writes sRGB-encoded COLOR_0 and `vehicle_b.gdshader` converts (P2-054).
- Vehicle models (P2-054): build with `node tools/vehicles/build.mjs [ids]` (one model at a time, 1 to 3 min each), look with `tools/vehicles/sheet.mjs --ab <ids>`, then `--ingest` (and `--credits`). A part regex like /rim/ matches "primary": use word edges for short part words. Sketchfab exports often face the model +Z or +X: check `sheet.mjs --raw` before trusting `rot`.
- Never `ArrayMesh.duplicate()` an uploaded mesh while the city boots: it reads the surfaces back from the GPU (parked bands pushed boot from 4.3 to 11 s). Build each material variant from the importer arrays (vehicle_models.gd `_bands`). (P2-096)
- `tools/vehicles/build.mjs --ingest` (or `--compress`) writes `<card>.atlas.bin` (S3TC with mips) beside each glb; vehicle_models.gd loads that first. (P2-096)
