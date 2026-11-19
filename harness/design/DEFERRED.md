# Deferred, later, DLC and cut: the whole game

The one list to come back to when we ask "what is pending" or "what did we decide to do later". Owner rule (2026-11-16): nothing deferred is kept only in memory.

How it stays current:
- Every time something is deferred, parked as DLC, held behind a gate or cut (by the owner or by us), a row is added here the same day, with why, who and when, and what brings it back.
- When an item comes back, its row gets the task id and the date; when it is done, it moves to "Done since" at the end.
- `node harness/bin/task.mjs status` shows the count; the planner reads this file at every PLAN_PHASE and REPLAN and pulls in what is due.
- Also listed in GAME.md ("LATER" markers) and the map design; this file is the single register.

First written from the final map design (harness/design/map/MAP_DESIGN.md, 2026-11-16).


Everything that is not being built now, across the whole game and not only the map. Sources: `harness/state/decisions.md`, the owner's words in the inbox, `GAME.md`, the audits and `AUDIT_PLAN.md`, the backlog on 2026-11-16, and this map design.

Status words: **Cut** = not in the game, for good unless the owner reopens it. **DLC** = after the first release, as an add-on. **Later** = in the plan, after the first release or at a named point. **Held** = ready to do, waiting behind a gate. **Waiting** = needs the owner, the weekly reset, or data.

### Places and districts

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| North Campus, Kamla Nagar, Majnu ka Tilla | DLC | Not needed by the story. A good add-on of student life | Owner, 14 Nov: "North Campus not now, later as a DLC for sure" | A DLC after the first release | none |
| Noida (Sector 18, Film City) | Cut | Was "DLC later" on 15 Nov. Then removed entirely | Owner, 15 Nov: no Noida in the map design, not even as a future district | Only the owner | none |
| Lotus Temple, Kalkaji, Nehru Place | Cut as a place | With Noida gone it linked nothing | Owner and orchestrator, 15 Nov scope trim | The Lotus Temple is kept as a skyline shape (decision 15) | none |
| Shahdara and Seelampur | Cut | Nothing no other place gives | Owner, 14 Nov: "fine to drop" | Backdrop only: East Delhi roofs | none |
| Vasant Kunj as a block | Cut | Gurugram has the malls | Owner, 14 Nov: "Vasant Kunj mall can be dropped" | Its malls stand on Nelson Mandela Marg as a drive-past place since P2-215 (owner, 16 Nov: nothing inside the edge is skyline only). Its rich set moved to Hauz Khas and the Mehrauli farmhouses | P2-215 |
| Chhatarpur, Saket, Tughlaqabad | Cut | Nothing no other place gives | Owner, 14 Nov: "fine to drop" | Chhatarpur spires on the skyline only | none |
| Lajpat Nagar, Okhla | Cut | Same kind of market as others; nothing in the story needs them | Scope trim, 15 Nov | Backdrop only (gaps G7 and G21 of Stage 1) | none |
| Sarojini Nagar as a district | Cut as a district, back as one block | The south arc passes it anyway | Map audit, approved by the owner 15 Nov | Built as *Nalini Nagar Market* (SS-03), Act 2 | block sheet |
| Karol Bagh as a district | Cut | One story beat, a fourth dense market | Map audit. Owner, 15 Nov: "I 100% agree, remove those" | The statue edge block stays (RG-02). M12 moved to Patal Bazaar | none |
| Sadar Bazar as its own place | Cut, merged into the old city | Same kit as the spice market | Same | M58 moved to Kagazi Bazaar | none |
| Lutyens as a walkable carpet | Cut back to avenues and three sets | It is walls and trees. Real life closes it too | Same | A block can be raised to walkable later, one at a time | block sheet |
| Purana Qila and the zoo inside, the Golf Club, the President's Estate, Parliament, the Red Fort inside, the airport airside | Closed in free roam | Each is used by one mission | Map audit, approved 15 Nov | Open inside their missions as sets | block sheet |
| Akshardham and the Ghazipur landfill as play places; the Signature Bridge | Akshardham: inside the edge behind its own wall, no play. The landfill: a hill you can climb. The Signature Bridge: skyline beyond the edge | Landmarks without play | Owner 13 to 15 Nov, P2-039; owner 16 Nov (P2-215): nothing inside the edge is skyline only | none | P2-039, P2-215 |
| The Geeta Colony bridge | Closed by works | Its stub is in the pilot. A fourth bridge is not needed | Decision 7 | Could open in Act 4 if the basti needs it | none |
| Pushta Road, the south half | Cut for good. The Nizamuddin bridge is now needed: the east loop comes back over it | The weakest road in the map; the east loop does its job on real road | Decision 8, changed by the edge plan the owner approved on 16 Nov (EDGE_PLAN.md) | Only the owner. The new first cut is the whole east loop | none |
| The Upper Ridge Road | Later inside the plan | Kept and designed. "May be built later" | Owner, 15 Nov round 1 | Act 3, with the Ridge | block sheet RG-H1, RG-03, RG-04 |
| A link road from Mehrauli to the airport | Cut | It would split the far loop for no story use | Map design round 1 | Only the owner: he drove and signed the grey test with the far loop as built (18 Nov) | none |
| The second river rail bridge | Waiting | Not in the pilot data | Decision 16 | Map data confirming it | none |
| Compressing the built pilot | Not done | It would cost the real streets of CP and the old city and a rebuild | Decision 1 | Only the owner: he signed the final map with the pilot at true scale (18 Nov: "grey test feels great no issues man") | none |
| Walkable detail on drive-through streets | Later | Tier is a floor, not a ceiling | Owner, 15 Nov: "a bit later if needed we can add good details in those streets" | Any block can move from drive-through to walkable in the block sheet | block sheet |
| Seven Metro gates (Hanuman Murti, Delhi Gate, Jama Masjid, Central Secretariat, Nalini Nagar, Mandi House, Dhaula Kuan) | Later | 20 gates are enough for Act 2 | Decision 6 | Acts 3 to 5: planned with P10 and P13 | none yet (the 20 are P7-010) |
| Five hubs (a cafe, a terrace bar, a bar, the Mehmaanpur dhaba, the basti hut) | Later inside the plan | Not needed before their acts | Map design | Acts 2 to 4 | none |
| Phases P7, P8, P11 as map-only phases | Being folded into the act phases | Map built before its missions gets rebuilt | Map audit M5, approved. Replan of 16 Nov: their tasks now hold only the ground Act 2 (P7, P8) and Act 4 (P11) need; Act 3 ground moved to P10 | The phase names and goals change when task.mjs can edit a phase; the full fold comes with the replan after the golden street | P2-097, P2-209, P2-166 |

### Game systems and features

From the capability list in `GAME.md`. LATER there means after the first release or when the owner asks. Owner, 10 Nov: "have a list of all capabilites so later it doesnt forget".

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| Free switching between the three at any time, and off-screen life | Later | Chapters with a lead come first | Signed game design, 10 Nov | After Act 1, if playtests want it. All three states are saved from day 1 | none |
| The cop's "internal pressure" meter in place of wanted stars | Later | An option, not a need | Our call in GAME.md | When the cop's chapters are planned | none |
| Climbing walls and ledges, roof to roof jumps | Later (mantle up to 2.2 m is in the slice) | Combat and movement grow in steps | Owner, 13 and 14 Nov | Act 5 planning at the latest: the roof chase of M63 needs roof to roof movement | P3-008 covers the mantle |
| Swimming | Later | Deep water is a fail with a stated reason until then | Owner, 13 Nov: "if thats planned for later tis ok" | After the first release | none |
| Grapples and throws, pistol whip and disarm, 10 or more weapons with a wheel and attachments, aiming from bikes | Later | Lean combat first | Owner, 10 Nov: "lean and then grow" | After the first release | none |
| Free boating on the Yamuna | Later | Boats are built for Act 4 only (M52) | P2-090, 15 Nov | After the first release | P11-007 for the Act 4 boats |
| Metro as a ride | Was Later. Now RELEASE (Act 2) as fast travel through gates | It solves the auto's long trips | Map design decision 6; GAME.md tag changed in P2-208 (decisions.md 18 Nov) | Act 2. A rideable coach interior stays Later | P7-009, P7-010 (the grey Metro, P2-199, was cut from the grey test) |
| Vehicle repair and customising | Later | Not core | GAME.md | After the first release | none |
| Police search grids and dogs | Later | Not core | GAME.md | After the first release | none |
| Crowds of 150 and more | Later | Performance | GAME.md | After the first release, or M53 planning if 500 autos need it | none |
| Outfits, photo spots, photo mode | Later | Not core | GAME.md | After the first release | none |
| Events: fog run, Holi, Diwali, monsoon, baraat | Later, with two exceptions | Not core | GAME.md | The baraat chase is in the release. The monsoon state follows decision 11 | none |
| Weather: winter fog and monsoon rain as free-roam weather | Later | Not core | GAME.md | Fog nights are needed by M31 and M44 in Acts 3 and 4. Rain comes with the monsoon state | none |
| Daily jobs and streaks | Cut | "A chore" | Signed game design | Only the owner | none |
| Ordinary buildings you can enter | Cut | Nobody ships that. Interiors are shopfronts, hubs and sets | Map audit, approved | Only the owner | none |
| Activities on GB Road, and any sex or nudity mechanic | Cut | The respect rule | Owner, 10 Nov | Never | none |
| Combat inside places of worship and memorials | Cut | The respect rule. They are quiet ground | Signed game design | Never | none |
| Consoles, phones, touch, online play, accounts, ads, purchases | Cut | Scope guardrails | Signed game design | Only the owner | none |
| A web demo | Later, maybe | Desktop first | Owner, 10 Nov | After the first release | none |
| Selling the game | Later, kept possible | Release is free. Open sources only, so a sale stays possible | Owner, 10 and 11 Nov | The owner | none |
| A Hindi language option | Later | Hinglish first | Owner, 10 Nov: "Hinglish, Hindi option later" | After the first release | none |
| Lip sync | Later | Simple cutscene faces first | Owner, 11 Nov: "Simple now, lip sync later" | After the slice | P3-010 covers faces |
| The full monsoon event | Later inside the plan (GAME.md: monsoon state RELEASE, Act 2 and Act 4) | One more state on the block data | Decision 11 | Flood points as data, the flooded underpasses with Act 2, the basti flood with Act 4. The grey test toggle was cut (P2-197 skipped) | P2-210, P7-013, P11-010 |
| Mission beats, fails and checks for Acts 2 to 5 (M11 to M67) | Waiting | Written when each act's phase is planned | Planner rule | Each act's planning | P9 to P13 |
| Story and cast sections of STORY.md | Waiting | Still a template beyond the approved seed | Content writer | Before dialogue work | P4-002 and later |

### Look, assets, vehicles, people, audio

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| All finishing work outside the golden street (32 tasks) | Held behind the golden street gate | "Wide before deep": nothing was finished anywhere | System audit S3. Owner approved the audit plan, 15 Nov | The gate P2-165 passing | P2-001, 014, 015, 016, 019, 020, 022, 023, 024, 029, 030, 031, 036, 040, 044, 047, 055, 058, 085, 086, 087, 088, 091, 092, 093, 094, 101, 102, 111, 112, 116, 166 |
| Entering the Radio Market stalls (PD-01) | Later: seen, not entered, in the golden street | The interior kit comes with P3; the golden street proves the street | Planner, P2-146, 2026-11-18 (GOLDEN_STREET.md section 5) | P3-014 opens one stall as a door on the front the golden street built | P3-014 |
| The 13 legacy partial merges | Open debt | Merged as clear improvements, not at the bar | Owner rule, 15 Nov | Their follow-ups, most of them in the held list above | P2-021, 035, 037, 038, 054, 056, 075, 082, 095, 096, 100, 103, 106 |
| Material library, step 2 (gali doors, the ITO median, the night colonnade, tunnel depth, infrastructure) | Open | Step 1 merged as PR 105 | Audit plan | Next in the queue once building resumes | P2-083 |
| Benchmark board, step 2 (the complaint ledger and the judge's exam) | Open | Step 1 merged | Audit plan | P2-133 and P2-139 | P2-084 |
| Per-task look critics | Cut, replaced | The look-judge per zone replaces them | Audit plan, 15 Nov | none | P2-051, 059, 060, 061 skipped |
| Street furniture built in code | Cut, replaced | The asset library with real meshes replaces it | System audit S1 | none | P2-110 skipped. P2-149, P2-154 |
| The realistic look (style A) and its comparison | Cut | The owner chose stylised B | Owner, 10 Nov | none | P0-012, P0-013 skipped |
| Final lead character models | Waiting on the owner | The good result is from a paid tool | Owner, 13 Nov: "maybe later on i can downlaod" | An owner upload. Stand-in leads stay until then | cards at priority 3. P14-005 |
| Good cars | Waiting on the owner | Paid assets | Owner, 15 Nov: "this is for later, because i cant buy" | An owner upload | none |
| Water tanker and garbage truck models | Waiting on the owner | Not found free | Owner, 14 Nov: "will add later from other places" | An owner upload. M23 needs the tanker by Act 2. A procedural truck stands in | none |
| 8 of the owner's 20 vehicle models | Rejected, redo cards open | Too heavy or wrong | Builder P2-054 with reasons on each card | A new upload | cards |
| Night shop interior images | Use as they are for now | Remaking them all is slow | Owner, 15 Nov: "Later on ask me for sure" | Ask the owner again before the interiors pass | P2-092 |
| Golden street props: the planter's urn variant, fallen leaves on its soil, the black iron fort fence of the railing | Later | P2-155 built the bowl and the red temple railing of the plan's recipes; the urn, the leaves and the second railing look are variants of kinds already in the library | Builder P2-155, 2026-11-19 | P2-160 placement needs them (the blueprint asks for the fort walk fence), or a critic score names them | P2-156 (second source round) |
| Library props in the city (road_bollard, plot_barricade, lamp_street_pole, wall_railing, road_sign keep their old meshes in the streamed city) | Held | One shared definition per kind is P2-149's job; P2-155 delivered the library models and their test street | Builder P2-155, 2026-11-19 | P2-149 moves the placements onto the library ids | P2-149 |
| Owner art in the queue | Waiting | 8 intents need prompts. 58 delivered images are not reviewed. 66 are not yet confirmed in the game | Status, 16 Nov | The art-director and art-reviewer passes | harness/requests |
| Target frames from Watch Dogs 2 and GTA V | Waiting on the owner | He is taking the screenshots | Owner, 15 Nov | His uploads, taken to the revised shot list | P2-143 |
| All sound, music and voice | Waiting | No audio is in the game yet. Placeholders by rule | Rule 2. Names stay changeable until voice work starts | Requests through the dashboard, from the slice on | P3-004 and the audio requests |
| Key art and the wordmark | Done | The dark crime-series poster, the wide banner, the cut-out pieces and the wordmark are uploaded (15 Nov) | Owner, 15 Nov | Used in reels by the reel tasks | P2-167 to P2-182 |
| Quality presets from the M2 up to a gaming PC | Not started | After the look is proven | Plan | The golden street | P2-070 |
| Moving trains and Metro trains | Not started | Planned for P3 | Plan. Now specified in Stage 1 sections 4 and 5. Grey box trains come first in the grey test | P3; the level crossings with Act 4 | P2-198, P3-006, P11-009 |
| Traffic, people, police, combat, missions | Not started | P3 and P4 have not begun. Only the free drive plays | Plan | The map sign-off, then P3 and P4 | P3-001 to P3-013, P4-001 to P4-006 |
| Stranger missions, activities, city life | Not started | After the slice | Plan | P6 | P6-001 |
| Golden street kinds left out of the 30 of PD-01: the trilingual Chandni Chowk name stone (it stands at Sis Ganj, west of PD-01), palms (no CC0 palm of the bar found on Poly Haven or Sketchfab CC0 on 18 Nov: plan is code_model, a trunk with leaf scars and frond cards), roof tanks and AC units (building fittings, judged with the fronts), the subway entry shed, the water cooler, CCTV poles, goods laid on the ground (part of stall_tarp) | Later | The set holds the 30 kinds the street needs most (GOLDEN_STREET.md section 8); these belong to the next Chowk stretch, the vegetation kinds or the building kit | Builder P2-154, 18 Nov | P2-159 (fronts and planting) or the next prop set; a palm kind when vegetation is planned | none yet |
| Current dated photos still wanted for 6 golden street kinds (the crossing's traffic signal and police booth, a DTC shelter, an MCD twin bin, the forecourt bench, the steel access bollards): the sheet uses the closest dated photos (other cities, or before 2019 for shape only) | Waiting | Free sources had no current photo of these in PD-01 (Commons search, 18 Nov) | Builder P2-154, 18 Nov | The owner's photos: these six join the photo request of P2-187 (the dusk and service lane photos) | P2-187 |

### Process, tools and reels

| Item | Status | Why | Who and when | What brings it back | Task |
|---|---|---|---|---|---|
| The phase names and goals of P7, P8, P10 and P11 | Waiting for a run | The tool is built (task.mjs phase-edit, P2-097). The new texts, on the final map, are ready in harness/state/plan_P2-090_phase_edits.md | Planner, 16 Nov | The orchestrator runs the file | P2-209 |
| Road width and median changes inside the pilot | Held | They change the 2D graph that final_network.json names by baked id; the stitch must run again in the same pipeline | Planner, 16 Nov | The game's bake on the final road map | P2-099 and P2-079 wait for P2-213 |
| Seed tasks for the Act 3 ground not yet listed (the Lodhi Garden corner RL-04, the Bela basti JP-05, Nizamuddin SS-04 to SS-06, Qutub and Mehrauli HM-03 to HM-05 and HM-07, the airport blocks AR-01, AR-02 and the apron, the Ridge RG-01, RG-02, RG-04) and the Act 5 sets | Later inside the plan | No block is planned before its act; the block sheet holds them | Planner, 16 Nov | PLAN_PHASE of P10 and P13 | none yet (P7-006, P8-002, P8-004 and P13-001 are the seeds there) |
| Drive-through quality on MG Road, Aurobindo Marg south of Hauz Khas and Sardar Patel Marg | Later inside the plan | Act 3 roads; priced first by the NH-48 bench | Planner, 16 Nov | PLAN_PHASE of P10 | P8-007 gives the cost |
| The look-judge exam and its first runs, and the reel critic exam | Waiting for the weekly reset | Usage saver | Owner, 15 Nov, at 91 percent | The reset | P2-136, P2-139, P2-178 |
| Size checks on memory files and modes in one settings file | Takes effect at the reset | Usage saver | Audit plan | The reset | P2-128 |
| New Fable runs outside what the owner approves | Held | Usage saver | Owner, 15 Nov | The reset | none |
| More than one builder and one verifier | Held | Usage saver and the machine load limit | Owner, 15 Nov | The reset, and the owner's word | none |
| The map lane, lane 2, the mid-phase sweep | Off | Usage and machine load | Owner, 14 Nov. Default rules | The owner's word. A bad gate turns the sweep on | none |
| The map inspector as a daily tool | Parked | "Basic issues" are the builders' job, not his | Owner, 13 Nov | Only for unclear, high-impact cases | none |
| Reels | Held | No reel until the rulebook, the engine cleanup, the scout, motion blur, the preflights and the critic exist | Reel audit and the owner, 15 Nov: "proper production-based" | Those tasks. Then three a week | P2-167 to P2-182. First reel P2-180 |
| The reel end card with his handle | Later | Not wanted yet | Owner, 15 Nov: "we'll see later" | The owner | none |
| Saying "built with AI agents" in public | Not done | The owner's choice | Owner, 15 Nov | The owner | none |
| The full verify run | Only at phase gates | Cost | Loop rules | Each gate | none |
| Replanning the map from the measured cost of one street | Held | Needs the golden street's cost | Audit plan | P2-165 | P2-166 |
| Re-homing dropped places in the story files | Not started | Story text still names some dropped places | Scope trim | Before Act 2 dialogue | P2-098 |
| Rule registry, agent files, briefs, consolidation, zone states, target board, complaint ledger | Queued | The audit's system changes come before more look work | Audit plan, approved 15 Nov | Building resuming | P2-124 to P2-147 |


## From the GAME.md capability list (marked LATER)

These come from the signed game design. They return after the first release or when Anmol asks, unless a row above says otherwise.

| Item | Note |
|---|---|
| Climbing walls and ledges (rooftops, Old Delhi roofs) | Ledge grab up to 2.2 m, roof to roof jumps |
| Swimming (Yamuna, park ponds) | Until then deep water is a fail with a stated reason ("Deep water"), and mission routes keep players away from it |
| Grapples and throws |  |
| Weapons in melee (pistol whip, disarm) |  |
| 10 or more weapons, weapon wheel with attachments |  |
| Aim from bikes and scooters |  |
| Vehicle repair and customising | Puncture shops, auto paint |
| Search grids, dogs |  |
| Cop's flipped "internal pressure" meter | Option, see the cop |
| Crowd density 150 and more |  |
| Free switching any time (sky camera) | After Act 1 if playtests want it |
| Off-screen life (where the others are when you switch) | With free switching |
| Outfits |  |
| Events (fog run, Holi, Diwali, monsoon, baraat) | One or two may land in RELEASE as story missions |
| Photo spots |  |
| Weather: winter fog, monsoon rain |  |
| DLC later (North Campus, Kamla Nagar and Majnu ka Tilla) | Noida is dropped in every form; every dropped place is in "Places and districts" above |
| Photo mode |  |

## Done since

- Map design first (all building but map work held): done 2026-11-18. The owner drove the grey test and signed the final map ("I sign the final map.", P2-207); MAP DESIGN FIRST is off and the map geometry is locked (bend rule).
- The design docs in line with the signed final map (GAME.md, DELHI_WORLD.md section 0.5, TECH.md "World layout", milestones.json, READ_MAP "Final map"): done 2026-11-18 in P2-208. The Metro tag change is in decisions.md.
- Mehmaanpur flyover ramps (the slips further north, then ramps for both decks; follow-up of P2-231): done in P2-239, 2026-11-17. Repair T39: the north slips leave and join 60 m further north, ramps of 140 to 142 m at all four deck ends, every move in harness/design/map/BENT_MAP.md. The far foot of the NH-48 flyover at Cyber City got its ramps in the same task (T40).

| Grey test extras (building boxes, landmark stand-ins and water, grey trains, grey Metro and fast travel, the drives menu and stopwatch, a separate chase loop test, grey traffic) | Cut from the grey test | The grey test checks the road network only; these come with the real build | Owner, 2026-11-16: "right now we care about the road network, streets" | The normal build: P3-006 trains, P7-009 and P7-010 Metro, the golden street and district tasks, traffic in P3 | P2-196 to P2-199, P2-201 to P2-203 skipped |
| Roadside dressing of long runs (route rhythm): small things (a chai stall, a dhaba, a petrol pump, a bus stop, a billboard, a stall under a flyover) on the city street candidates of the dead stretch list, and sparse markers (trees, the odd landmark) on the open fast runs | Deferred | The grey test is roads only; the lists are in harness/reports/greytest/checks.json (Dead stretches) and dead_stretches.png | Owner, 2026-11-17: "We can fill it with some small things. There should be some emptiness in the game as well"; builder P2-204 | The district and area builds (the area profile generator), rule "Route rhythm" in STAGE4_GREY_TEST.md | none yet |
| Ramp pieces for the roads that change level at a ground junction (the 19 junctions left in `LEVEL_JUNCTIONS_KNOWN`: the Rani Jhansi Road bridge, the Shankar Chowk flyover's north foot and the rest; the Moti Bagh deck R0262 got its ramp in P2-230, T35; the Mehmaanpur deck ends and the far foot of the NH-48 flyover at Cyber City got theirs in P2-239, T39 and T40), and longer approaches for the Bhishma Pitamah Marg flyover, the Cyber City underpass ramp and the lane under the Barapullah ramp foot | Later: a road map repair task | They are faults of the road map, not of the heights: each needs a ramp piece in the repair table (like T28) and the whole chain of the road map tools. Until then 15 clear heights are 3.8 to 6.3 m (listed with their reasons in `harness/data/height_exceptions.json`) | Builder P2-192, 2026-11-16 | A road map repair task after the grey test heights (then `npm run bake -- frame` reads 0 short clearances) | follow-up of P2-192 |
| See-through seams of the tile set: the count is held, not 0 (gate `FRAME-20.seams`, `harness/data/seam_baseline.json`) | Open: follow-up tasks by class | P2-231 made the whole-set check (`tools/bake/tile/seams.ts`) and mended the dead ends in a cut and in roofed tunnels, and Loha Pul. The check found far more than the four places P2-192 knew. Left, by class: the river bed against the pilot ground along the pilot outline at the Yamuna; no ground under deck edges in the frame; slots between the two median faces of a road in a cut or a tunnel (Kashmere Gate ramps, the Tilak island) and the island's nose at 1702, -957; tunnel pieces that end 8 m apart under a plot; rail bed against road at Loha Pul's approach | Builder P2-231, 2026-11-17 | One task per class, each ends by lowering the two numbers in `seam_baseline.json`; the gate reads 0 when the file does | follow-up of P2-231 |
| Loha Pul, the rail lines between the bridge pieces on the deck | Done 2026-11-17 (P2-218: the mend is in pilot bake 04c7b6d34127ff; grey_spot drives S017 and S018 to their ends, 29 of 29 structures driven on frame bake 1135eb92d83ad3) | P2-231 put the railway on the upper deck (rail bed 220.1, road deck 211.7 to 212.4) and took the end wall off the road. The two short at-grade lines between the bridge pieces became a 14 m embankment whose side slope lies on the road: grey_structures S018 sticks at (2129, -4966), 16 m before its end. The mend is written and unit tested (`harness/reports/greytest/p2231_rails_deck_and_abutments.patch`) but the heavy lock was taken by other lanes for the last 50 minutes of the task | Builder P2-231, 2026-11-17 | Apply the patch, pilot rebake and its chain, the spot drive: S017 and S018 driven | follow-up of P2-231 |
| The kerb wedge at a fork made into a junction (Lala Lajpat Rai Path 1698, 2420; the AIIMS flyover start -1032, 4011) | Open: a lane model task | Where two arms leave a junction side by side, the island between their carriageway edges starts as a kerb wedge 0.2 m high and up to 14 m long, and the lane path to the other arm crosses it (grey_structures S016 beside blocked, S060 a 0.2 m step). The mend moves the arms' cut lines out to where the island is a nose gap wide (`tools/bake/roads/junction.ts`), which moves lane pieces of the pilot too: a new stitch, not a heights-only rebake | Builder P2-231, 2026-11-17 | A lane model task with its own pilot rebake and stitch | follow-up of P2-231 |
| The drain at the low point of the designed underpasses (Minto Bridge, Tilak Bridge, SPM Marg) | Not built: the underpasses have their dip, walls and 5.5 m of headroom, no grate or channel | It needs a new surface in the pilot bake (a pilot rebake and its whole chain) or a kit in the game; the grey test's time box went to the ground crack and the drives | Builder P2-192, 2026-11-17 | A task for the structures look: an infra record per designed underpass and a kit that lays a grate across the sag, with the monsoon state of STAGE1 | follow-up of P2-192 |
| The Bhairon Marg underpass dip (-2.6 m in STAGE1) | Not built: the road stays at ground level under a high railway bridge | The pilot outline runs 15 to 30 m from the bridge; two frame roads start there on built pilot road ends and cannot dip in that length | Builder P2-192, 2026-11-16; the owner can ask for it | Moving the pilot outline or its road ends there (a pilot rebuild) | `harness/data/designed_underpasses.json` notKept |
| The ground of the Ridge and the Aravalli rise against the smoothness limits (0.22 m in 25 m, 0.8 m in 100 m) | Left as the real relief | The limits hold on the plain; 51 of 120 square kilometres (the Southern and Central Ridge, the Aravalli rise, squeezed by the layout) are rougher. Smoothing them more is a change of the one ground rule: the owner's call | Builder P2-192, 2026-11-16 | The owner's answer at the map sign-off (P2-207) | `heights.json` ground.noiseBySquareKm |
| Windows test build | Later | The 13 Nov build is out of date (before the new ground and map) | Owner, 2026-11-16: "we'll do it later, not right now" | A fresh Windows build when there is something worth testing on a PC | none |
| Vehicle model cards (19 to find, 8 redos, the PCR livery) | Later batch on the dashboard | Uploading before the vehicle intake spec (P2-115) and the asset library could waste the owner's effort | Orchestrator, 2026-11-16, at the owner's request to clean Needs you | The vehicle spec and the asset library after the map sign-off; the cards stay, re-batched "Later" | P2-115, P2-148 |
| Twelve area ambience sound cards | Hidden on the dashboard (no prompt yet) | Audio comes later; a card without a prompt is nothing the owner can act on | Orchestrator, 2026-11-16 | The art pass that writes their prompts | harness/requests/sfx.json |
| Side faces and undersides of roads on raised fill (4,340 seam pairs, ground and footpath seams over 2 m) | Later | The grey test is a blockout; the owner: raised roads get sides and a bottom when they are built | Owner, 17 Nov | The real road structure pass | P2-240 (skipped) |
| Grey test finish work: road surface (markings, crossings, dust, wear, kerb paint), flyover and bridge undersides, pillars, real railings and crash barriers, the look of barriers | Later | The grey test is a skeleton (STAGE4_GREY_TEST.md "Skeleton now, finish later") | Owner, 17 Nov | Each road or area's real build pass | none yet |
| Closure placement on its arm (22 with no spot, CA07, CA10) and access posts that let autos and two-wheelers through | Later | Finish work for a skeleton; the closures and edge walls built so far stay | Owner, 17 Nov | The mission that uses that road, or the road's build pass | P2-234 |
| Small road steps and kerb bumps a car drives over (Pusa Road A01, forks at LLR Path and AIIMS, R1511) | Later | They do not stop a car | Owner, 17 Nov | The road's build pass | P2-234 |
| The lane funnel before the rail overbridge north of the SPM Marg joins (world -735, -5120, junction jf4817): four junction paths end on one 4.5 m lane, 15 m of fill edge with no wall | Later | Its cause is a rule of the shared lane model (two one-way roads entering one arm side by side are not one side in the width step); the mend moves the signed pilot bake | Builder P2-243, 17 Nov | The next pilot rebake with its stitch check; the side wall with the road side work | none yet (follow-up of P2-243) |
| The Yamuna outside the pilot's map data: the water sheet and bed end at the pilot outline, the river east of it is ground at floodplain height | Later | The frame has no water features; the one bake blends the bed into the ground with a slope and leaves no seam | Builder P2-243, 17 Nov | Water features of the final road map's ground (ground.json) in the frame graph | none yet (follow-up of P2-243) |
| 18 short design pieces inside the pilot outline (0.67 km: PD-U1, PD-A1, PD-A2, PD-A3, ST-A2, KG-A1, f77619354.0, f48532698.0, f77619368.0, SX15, JN003, MX010, MX017, MX025, MX026, MX027, MX030, MX031) not built: each lies on a pilot road or needs a new junction in the pilot's 2D graph | Later | The one bake reads the pilot's graph as it is | Builder P2-243, 17 Nov | The game's bake on the final road map | P2-213 |
| A sandstone kit of its own for the Lutyens government blocks (colonnades, chhajjas, jali screens) | Later | The zone map (P2-121) draws government blocks and lodges with the Lutyens bungalow kit: right colours and plots, the bungalow's windows and fence on every floor | Builder P2-121, 18 Nov | The Raisina and Lutyens area pass, or the golden street's building work | none yet (follow-up of P2-121) |
| The princely houses beyond the stand-in: arched ground floors, chhajjas, carved jalis, the gate piers with chhatris, the round forecourt lawn, a photo of Bikaner House itself | Later | The kit recipe builds each house on its real plan with its dome, bands, windows and portico; ornament was not guessed | Builder P2-121, 18 Nov | A landmark pass for the hexagon with its target frames (P2-143) | none yet (follow-up of P2-121) |
| Building sets of the six districts outside the pilot (basti, urban village, hospital campus, market rows, glass towers, farmhouse belt): generator archetypes of their own | Later | They are data only until their act; today they point at the nearest pilot archetype as a stand-in (harness/data/districts.json bible) | Builder P2-121, 18 Nov | Each district's phase planning (P9 to P13) | none yet |
| Facts files of the other ten layout studies, and checks for the facts that have none yet (no kerbside parking on the hexagon, chain bollards, official signs only) | Held | P2-121 made the format and the India Gate file; the backfill is P2-147 | Builder P2-121, 18 Nov | P2-147 | P2-147 |
| The slice first replan (only what M01 to M04 need first) and the auto passenger weight feel task | Declined | Offered after the grey handover | Owner, 18 Nov: "don't think I need both" | The owner's word | none |
| Flicker left in 4 golden views after P2-076, 55 px: chowk_mouth_w 39 (gf_shop vs shell 27, cables vs up_window 6), crossing_chowk 12 (shell vs plot ground 4, gf_shop vs shell 6), market_fp_s 2 (upboards vs up_window), to_lahori 2 (Red Fort gate parts) | Deferred | Under 1 px in 1,000 of the golden views; the owner wall view is 0; the fix widens the placement resolver to shells against modules and plot ground | Verifier on 8eff6968, 19 Nov | P2-265, before the golden street judge (P2-165 depends on it) | P2-265 |
| One coplanar tile pair at 1916.5,-3145.6 (terrain cut) | Deferred | One pair in the whole pilot bake; needs a bake fix and a rebake | P2-076 round 2, 19 Nov | P2-265: shimmer.mjs tiles reports 0 pairs | P2-265 |
| Frame tiles without the placement layers pass | Deferred | Round 4 wrote layers for the pilot and test tiles only; frame tiles are far views | P2-076 round 4, 19 Nov | P2-265: layers pass on the frame folder, in the layers bake test | P2-265 |
| Vehicle model overlaps (about 741 to 914 flipping px) | Moved | The owner's models need a conversion pass | P2-076 round 1, 15 Nov | P2-115 | P2-115 |
| Bare rail at track switches near CP (overlapping sleepers dropped) | Deferred | P2-076 round 5 dropped overlapping sleepers to cut the teleport cost; a rail yard, outside the golden street | Orchestrator, 19 Nov, from the round 5 shot | P2-266: real switch timbers | P2-266 |
| Pedestrian subway under Netaji Subhash Marg at the Red Fort: walkable underground level | Later | The golden street builds its entry and signs, shut (default of notice N34) | Owner, 19 Nov: "in default we can keep it shut right now, but later on we will build this pedestrian subway, but that will come later, not anytime soon." | A later pass on the Red Fort area or a mission that needs it | P3-015 |
| World logic checks (light, support, scale, water, signs) | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-064 |
| Bake refuses placeholder assets inside a final zone | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-151 |
| Cheap checks on every bake and task (support, scale, flat colour, shimmer, clones, zone fit) | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-157 |
| Two dashboard feeds (work in progress, ready for your eye) | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-140 |
| Reels: rulebook, engine cleanup, audio, briefs, scout, plates, beat map, preflights, reference board, critic, gates, ledger, rig, first full reel | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-167 to P2-182 |
| Process tooling: memory size checks, standing pages, target frame candidates, photo requests, asset contract, upload checks, rule merging, complaint ledger gaps, board repeat view, hazy sky flat check | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-128, P2-141, P2-144, P2-187, P2-152, P2-153, P2-220, P2-235, P2-251, P2-254 |
| Terrain tile pair at 1916.5,-3145.6 and placement layers on the frame tiles (P2-076 leftovers) | Parked | The system grew heavier than the game: checks before the thing they check; quality now comes from the bar, eye-level shots, the verifier and the look-judge | Owner 19 Nov: "Okay, then yes, cut it." | After the golden street sign-off; reopened as new tasks built from the faults the golden street showed | P2-265 parts |
| Gurudwara Bangla Sahib landmark | Planned | Owner wants it in the game (2026-11-20); golden street first. The site is outside the current pilot build and not in the registry | Planner, after the golden street sign-off; planned 2026-11-20 (replan RP-34) | The golden street gate P2-165 and the replan P2-166 (deps); a rejection of the golden street reopens it first | P2-276 (bake), P2-277 (study), P2-279, P2-280 (build, judge) |
| Rashtrapati Bhavan built as a landmark (with North and South Block) | Planned | Owner 2026-11-20: was backdrop only; golden street first. Vijay Chowk, Raisina Hill and the west of Kartavya Path are outside the current pilot build | Planner, after the golden street sign-off; planned 2026-11-20 (replan RP-35) | The golden street gate P2-165 and the replan P2-166 (deps); a rejection of the golden street reopens it first | P2-276 (bake), P2-278 (study), P2-281, P2-282, P2-283 (build, axis, judge) |
| Further landmarks inside the 12 districts (Parliament House, Birla Mandir, Hanuman Mandir CP, Nizamuddin Dargah, Safdarjung Tomb, Sacred Heart Cathedral and Gole Dak Khana, St James Church and the rest of the list) | Owner to choose | The owner asked for the list (2026-11-19), not for builds; nothing is planned until he picks | Owner, from harness/design/LANDMARKS_STATUS.md section 4 | His pick in the inbox | none |
