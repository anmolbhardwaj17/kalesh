# Bichhoo SUV: reference board

Body `suv_bichhoo`, the Mahabali Bichhoo (VEHICLE_PLATFORM.md sections 8 and 10). Task P2-339.

**The owner's photos were used.** He gave 14 photos of the 2022-on shape (the real car: Mahindra Scorpio N) on 2026-11-25. They sit in `harness/design/reference/owner/cars/suv_bichhoo/` of the main checkout. That folder is gitignored and is never copied into the repo, the game or a published page. So no public photo search (`reality.mjs refs-find`) was needed for this car. We trace the shape the photos show: the 2022-on car, not the older classic shape.

## Photos

Every photo shows the 2022-on shape. That shape was first shown on 2022-06-27 (Mahindra press release, https://www.mahindra.com/news-room/press-release/mahindra-launches-the-game-changing-all-new-scorpio-n-the-bigdaddyofsuvs-starts-at-inr-11-point-99-lakh). So no photo is older than June 2022. None of them carries an exact date.

Licence for all 14: the owner supplied them, and their original licence is unknown. Most look like press or review photos. We use them only as private reference for tracing. They are never shipped, published or committed. The game copies no pixel, badge or logo from them.

| # | File | Angle | Date | Source | Licence | Used for |
|---|---|---|---|---|---|---|
| 1 | `01_straight_front.png` (600 x 337) | Straight front, square on, camera about 1.4 m high | 2022-06 or later. Plate MH 01 TC: a trade plate, so likely a launch press car, 2022 | Owner, 2026-11-25. Original web source unknown | Unknown. Private reference only | Front section, lamp, grille and plate outlines (`trace_front.jpg`) |
| 2 | `02_straight_rear.jpg` (399 x 501) | Straight rear | 2022-06 or later. HR 07 plate: a private Haryana car | Owner, 2026-11-25. Original source unknown (looks like a social media post) | Unknown. Private reference only | Rear width (about 0.94 m half width at the rear arches), tail lamp outline, top-hinged tailgate |
| 3 | `03_left_side.png` (600 x 337) | Left side, square on, camera about 1.1 m high and 6.7 m off | 2022-06 or later. White Z8L-style car on 18 in alloys | Owner, 2026-11-25. Looks like a review site photo | Unknown. Private reference only | Side trace (with 04), shut lines, arch circles |
| 4 | `04_right_side.jpg` (681 x 450) | Right side, square on, camera about 0.9 m high and 9.3 m off | 2022-06 or later. Black car on 18 in alloys | Owner, 2026-11-25. Looks like a review site photo | Unknown. Private reference only | Side trace (with 03) |
| 5 | `05_front_three_quarter_right.png` (1920 x 1080) | Front three quarter, right | 2022-06 or later. Studio cut-out on black | Owner, 2026-11-25. Looks like the maker's launch press image | Unknown (press image). Private reference only | Plan view sweep of the nose and the bumper corners, cladding, roof rails |
| 6 | `06_rear_three_quarter_left.jpg` (800 x 500) | Rear three quarter, left | 2022-06 or later. Plate MH 14 TC (a trade plate) | Owner, 2026-11-25. Carries a car review site's watermark ("CARS" with a heart mark) | Unknown, watermarked. Private reference only | Rear corner sweep, tail lamp wrap, spoiler, top-hinged tailgate |
| 7 | `07_front_wheel_arch.jpg` (532 x 375) | Front wheel and arch, close | 2022-06 or later | Owner, 2026-11-25. Original source unknown | Unknown. Private reference only | Rim design (a 12 spoke split alloy), tyre sidewall, cladding lip depth |
| 8 | `08_dashboard.jpg` (681 x 450) | Dashboard from the rear seat, right hand drive | 2022-06 or later. Brown and black trim | Owner, 2026-11-25. Looks like a press interior image | Unknown. Private reference only | Interior tub (P2-334): dash shape, screen, wheel |
| 9 | `08b_interior_seats.jpg` (739 x 415) | Cabin from the left door, three rows | 2022-06 or later | Owner, 2026-11-25. Carries a rushlane.com watermark | Unknown, watermarked. Private reference only | Seat rows and hip points |
| 10 | `09_headlamp_fog_close.jpg` (335 x 597) | Headlamp and fog lamp, close | 2022-06 or later | Owner, 2026-11-25. Carries a car shop's watermark ("SIKAND CAR") | Unknown, watermarked. Private reference only | Lamp unit detail: twin projectors, C shaped running lamps |
| 11 | `09b_grille_part.jpg` (516 x 387) | Grille off the car | 2022-06 or later | Owner, 2026-11-25. Original source unknown (a spare part photo) | Unknown. Private reference only | Grille slats (six chrome slats, dark louvres). The real badge in it is not copied |
| 12 | `10_tail_lamp_night.jpg` (554 x 554) | Tail lamp at night, left | 2022-06 or later | Owner, 2026-11-25. Original source unknown | Unknown. Private reference only | Night lamp state: the L shaped red strip |
| 13 | `11_underside.jpg` (631 x 486) | Underside: ladder frame, prop shaft, fuel tank | 2022-06 or later | Owner, 2026-11-25. Looks like a forum photo | Unknown. Private reference only | Running gear and frame (P2-326, P2-336) |
| 14 | `12_roof_from_above.jpg` (335 x 597) | Roof from above, at an angle | 2022-06 or later | Owner, 2026-11-25. Carries a social media caption | Unknown. Private reference only | Roof rails, sunroof, plan view taper |

Coverage against criterion 1: front (1), rear (2), left side (3), right side (4), front three quarter (5), rear three quarter (6), a wheel (7), the dashboard (8). Six more photos cover the cabin, the lamps, the grille, the underside and the roof.

## Dimension sheet

The sheet with a source for every number is the `sheet` block of `game/data/vehicles/platform/bodies/suv_bichhoo.json`. In short: 4.662 x 1.917 x 1.857 m, wheelbase 2.750 m, tracks 1.580 and 1.580 m, overhangs 0.869 and 1.043 m (traced), ground clearance 0.187 m, sill 0.307 m (traced), tyres 255/60 R18, about 2,000 kg.

## Trace

- Picks: `trace.json` in this folder (pixel points read on zoomed crops, each with its depth behind the side plane).
- Tool: `node tools/vehicles/profile_trace.mjs suv_bichhoo [--write]`. It finds the owner folder through git's common dir, so it also runs from a worktree.
- Scale: each side photo is scaled by the wheelbase between its two wheel centres (03: 113.5 px/m, 04: 140.9 px/m). Each photo's camera distance is solved so the nose and tail tips are 4.662 m apart. Seen flat, the photos show only 4.37 m and 4.45 m: the bumper tips sit about 0.45 m behind the side plane, so they look shorter. The front photo is scaled by the 500 mm number plate (165.4 px/m). Its camera height and tilt come from the ground and four heights in the side trace.
- Result: 16 marked points on each side photo, each within 1.5 percent of the length (the worst is the roof front: 7 cm). 12 marked points on the front photo, each within 0.3 percent of the length and 0.8 percent of the width. From the trace: rail tops at 1.838 m (the sheet says 1.857 m, 1.0 percent off) and roof skin at 1.788 m.
- Overlays (gitignored, rebuilt by the tool): `harness/reports/cars/suv_bichhoo/trace_side.jpg`, `trace_front.jpg`, and the numbers in `trace_report.json`.

## Badge

No real brand mark. The make is Mahabali and the model is Bichhoo. The word mark "BICHHOO" goes on the tailgate and the bonnet lip. The Mahabali mark is a round shield with a scorpion tail curled up over it. It has no letters and no twin peaks, so it looks like no real maker's mark. Details are in the body file's `badge` block.
