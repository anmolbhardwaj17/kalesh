# Owner's eye: what Anmol checks, so nobody has to ask him

## The look system in one place (read this first)
Four short files, nothing else to remember:
1. This file: Anmol's own corrections, one line each. Every new correction from him lands here the same day.
2. WORLD_LOGIC.md: does the scene make physical and urban sense (light, support, scale, wear, urban logic).
3. REALITY_MATCH.md: every object scored against dated real photos; image vs procedural by A/B; anti-tiling and real scale.
4. FIDELITY_BAR.md: the Watch Dogs 2 bar and the gaps ranked by look per ms.
Every look builder reads all four before starting; every verifier and look critic checks against all four. Before building a place, its area layout study (harness/design/areas/<area>_layout.md: satellite plus street photos) must exist.
Missing photos: search free dated sources first; if still missing, ask Anmol through a dashboard notice (`node harness/bin/notice.mjs add "Photo request: ..."`) and keep working with the best set. Never wait on it.

Every builder brief for a look task, every verifier and every look audit reads this file, harness/design/WORLD_LOGIC.md (does the scene make physical and urban sense) and harness/design/REALITY_MATCH.md (every object compared with real photos, scored, improved until it passes). A verifier fails a task that breaks any line here, the same as a missing feature. The orchestrator adds a line each time Anmol corrects something, so he never has to say it twice.

## The bar
- Watch Dogs 2 is the fidelity bar (STYLE_BIBLE.md). Ask of every shot: would this frame sit next to a Watch Dogs 2 street shot without looking cheap? Density of props, material detail, decals and grime, signage, light and shadow, life on the street.
- It must run smoothly on a Mac M2. Look gains that break the budgets are not done.

## Real Delhi, today
- Build each place as it looks today, from dated current photos, not from the map shape alone (decisions.md 2026-11-14). Check the date of every photo; old photos are never used for surfaces, signs or colours.
- Check the road surface, kerbs, median, poles, wires, trees, wall colours, signs and clutter against the photos. Chandni Chowk main road is red sandstone and car-free, not asphalt.
- Wall colours come from the area photos. Bright colours only where the photos show them; in the old city, colour is on goods and signs, walls are dusty.
- Famous places keep their own style (the Pragati Maidan tunnel wall art, India Gate, CP whitewash colonnades). A generic version fails.

## How assets are made (owner 2026-12-03)
- Every new or changed asset passes the look-dev stage before it is placed: fixed lights (noon sun, open shade, dusk, night under one lamp), a grey ball, a colour chart, a scale figure and its dated photo beside; base colour within 30 to 240 sRGB. Colour is never tuned to one street frame.
- Wear, dirt, rust and stains come with the asset: baked from its own shape in Blender with CC0 or CC-BY scans and decals, plus a contact set (ground stain, contact shadow, wall foot band) placed with every instance. Never shader noise added in the street.
- Things that repeat across Delhi (street props, shop fronts, facade pieces, vehicles, trees) are modelled in Blender through the bake path; code only places them by rules and checks them once in place.
- Crowd people are judged at 3 m and 10 m; only the three lead characters at 1.5 m.
- A new making method is proven in the Connaught Place trial first and comes to the golden street only after the owner likes it side by side. Work already done on the golden street is not restarted.
- Match how Watch Dogs 2 and GTA V are made (kits, look-dev, baked wear, rule placement, dressing and lighting passes, life and roofs for the air view). Skipping a step they take is a fault, because the quality will not match later.
- Source ladder, search record first: before an asset is modelled, three libraries are searched (for example Poly Haven, ambientCG, Sketchfab CC0 or CC-BY), and the report names what was found, used or why not. A sourced model or scan beats a scripted one whenever one fits.
- Mesh rule: the game mesh is rebuilt in Blender or sourced unless the kind is a lathe or a plain box, never taken from the GDScript kind. Noise in a recipe only for relief under 5 mm (pits, grain, waviness); where wear sits comes from the baked curvature, occlusion and position maps, and its colour from scans.

## Detail and wear
- Delhi houses have balcony grilles and railings, roof parapets with railings, gate and window grilles, and outside stairs.
- Scripts per board follow the place and trade: Hindi only, English only, Urdu only, or two together where real boards do (old city Hindi, near Jama Masjid Urdu, GB Road and Paharganj mostly English, CP English); never all three by default (2026-11-14).
- Sign boards look like real Indian shop signs: flex banners, painted tin, glow boxes, stacked boards, Hindi, English and Urdu, phone numbers. Never clean generated graphics. Each board carries real layout richness: several lines (name, goods, phone, address), mixed fonts, outlines and shadows, icons or printed photos, borders; hotel verticals with neon or LED lettering, star ratings, amenities, bulb or LED borders that flicker or chase at night. A single colour rectangle with one line of plain text fails (2026-11-14).
- Things wear: rust, faded and peeling paint, bent boards, torn flex, stains, soot, rain streaks. Wear is soft and natural, never blocky patches.
- Emptiness is a blocker, never polish. A street or junction that feels bare fails.
- Light fittings are attached to something real, line up with the structure, glow, and match the light they cast. A floating or angled bar of flat white fails (tunnel lights, 2026-11-14).
- Light on surfaces matches its source: a continuous strip gives even light, never spaced pools; no sky light inside tunnels or rooms (2026-11-14).
- Street lights are real lights near the camera (lighting road, kerb, poles, walls, cars) and projected decals far away; never flat painted ellipses; heads glow with a little haze; LED warm white on main roads (2026-11-14).
- Night is not one colour: LED warm white near neutral on roads, warm accents only from real sources (sodium lamps, shop lights, signs), cool blue-grey sky light in shadow; lane markings and white cars read white-ish (2026-11-15).

## Systems are finished, not first steps
- A system is done when it is complete everywhere it applies in the pilot (tunnels with depth, roof, walls, lights and inside, not an open trench). A planned split is named in the title and told to Anmol.

## Measuring
- Report perf with the machine load. A miss on a busy machine is rerun when quiet or judged against a reference scene in the same run.

## Reporting
- Say plainly what is still a stand-in. Show Anmol finished work, not work he has to correct.
- Know the place before building it: every area is built from a layout study of satellite and street-level views (what each block is, what is on each floor, where the parking, parks, footpaths, kiosks and entrances are). Shops only where real shops are; parking where real parking is (2026-11-15).
- Nothing painted on a road is crisp: zebra crossings, lane lines and kerb stripes are chipped, faded, uneven and scuffed; road edges gather dirt, dust and litter in random bands (2026-11-15).
- Decoration has a reason and a place: event decor (inauguration marigolds, festival lights) appears only where that event happened and only at the spot it marks (a tunnel's mouths), never repeated along a whole length or copied to every instance (2026-11-15).
- Close range counts: every surface the player can walk up to (doors, shutters, gates, walls, signs) is judged at 1.5 to 3 m against dated photos and Watch Dogs 2; a kit that only looks fine from the road is not done (2026-11-15). A close range flaw in a view the player can reach is a blocker; POLISH is only for views the player cannot reach (VERIFY.md "Severity rule").
- Close range counts for landmarks too (2026-11-15): every landmark and hero building is checked at 1 to 3 m and 10 m against close-up photos: carved lettering and inscriptions, mouldings, stone joints, weathering, steps and plaques. Flat panels on a monument fail.
- Buildings fit their district (2026-11-15): no old-city or generic residential blocks in Lutyens Delhi or the Central Vista; each district uses its own building set, and districts blend over a transition belt, never a hard line or salt-and-pepper mix.
- Owner screenshot notes of 2026-11-14 and 15 as rules (P2-084; each is a line of the benchmark board rule register, the rows with a `board` entry in the rule registry harness/data/rules.json, so the board critic checks it on every view):
  - Planting looks planted by people and grown by nature: hedges follow the walk or bed edge loosely, never straight or zigzag double rows; trees vary in species, size and colour; paving bands follow the walk; plants are rooted in their soil, never floating.
  - Water reflects what is above it and has depth and an edge; never a flat opaque plane.
  - Golden hour is warm light on a neutral scene, not an orange frame; a dry road at night is matte, never a glossy sheet.
  - Far landmarks fade into the haze with the sky colour, never a dark blob on the horizon.
  - No z-fighting, overlapping decals or visible backing cards; no per-pixel speckle or dithered shadow edges.
  - Every prop a player can walk up to casts a sun shadow at close range (within about 30 m): bollards, planters, jaali, saplings, bins, cones, barricades, carts, benches. A prop with no shadow looks pasted on (owner 2026-11-21, rule lk_prop_near_shadow).
  - Props sit at the detail floor of their neighbours: no toy-like carts, octagon wheels or box hedges.
  - Glow is soft and shaped by its source (no white ovals on facades); the same board never repeats on one corner; a flag is cloth moving in the wind.
- Every new owner screenshot becomes a benchmark board view the same day (harness/data/benchmark_complaints.json, harness/design/BENCHMARK.md).
- References (owner 2026-11-15, rule in harness/design/map/REFERENCE_RULE.md):
  1. **Delhi decides what is there. Games decide how well it is made.** These are two different questions and they get two different scores.
  2. **Every reference has one job.** A game frame is evidence about craft. A dated Delhi photo is evidence about content. A satellite image is evidence about layout. A street map is evidence about names and geometry. No source may be used for another source's job.
  3. **A request must cite the right kind of source.** "Add a bench because the GTA frame has one" is not a valid request. "The photo of 12 March shows two handcarts and a tea stall on this corner" is.
  4. **Nothing from a game frame is ever placed in a Kalesh street.** No object, no layout, no colour grade, no sign style, no level of cleanliness.
  5. **A view passes only when it is Delhi enough and finished enough.** One high score never makes up for the other.
- Everything inside the playable edge is reachable (owner 2026-11-16: "if it's open world, people can go there even if there's nothing to do; it can be just a forest"): on foot, by bike and by car off-road, with no invisible walls inside the edge. Empty ground is open nature (forest, scrub, fields, ruins here and there), not a no-go zone. Only real walls, buildings, fences and water may stop a player, and each must be visible.
- No road ends without a visible reason at its end (a junction, a gate, a wall, a closed arm), and nothing inside the playable edge is "skyline only": skyline is only for things beyond the edge (owner 2026-11-16, Lok Kalyan Marg and the Ghazipur landfill).
- No road face may lie below the ground by more than 5 cm; the ground is always cut and filled to the road, never over it (owner 2026-11-16, the Rani Jhansi ramp shot).
- A crossing the owner knows keeps its real shape: a known underpass (Minto Bridge, Tilak Bridge) is an underpass again, with its dip, its walls and its clear height, and no road dips or climbs where the real one does not (owner 2026-11-16). The underpasses under railway bridges are listed in `harness/data/designed_underpasses.json`; every other road under a railway stays at grade.
- A road reads as one surface: smooth continuous edges, width changes tapered, no steps, notches or slivers (owner 2026-11-16, the Pusa Road shot).
