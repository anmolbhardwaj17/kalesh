# Kalesh: Gameplay track

Status: plan for RP-186 (owner 2026-12-09: "ok lets add a gameplay trakc next to the world track", and "i want u to take inspo from gta 6, see how their hud and gamelpya helpers and all and amapa and all is setp and take inspo from it"). Written by the planner on 2026-12-09. Runs under FOUNDATION FIRST, BUILD FAST (harness/design/audits/2026-12-09_FLOW_RESET.md, sections 3 and 4.1).

## 1. Why

The world has had weeks of work. The game has almost no gameplay: M01 to M04 have no play scripts, no mission system runs, and the route line (game/ui/gps.gd) has no one to set its target except a debug hook. This track builds the gameplay foundation once, in grey, beside the world lane, so the owner can play real missions on the streets the world lane is building.

## 2. The vertical slice target

**New to play at the end:** start a new game at the auto stand on the golden street (spawn pin `pd01_auto_stand`, the Red Fort end of Chandni Chowk, golden corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km). Talk to the stand elder. Play **M01 Train at 6:10** start to end (pick up the family, the deadline to New Delhi station with the gali shortcut or the main road, the drop, the nervous passenger, the bag left behind). The game saves. A phone text starts **M02 Who wants the bag** (the chase through CP, Meera's jeep cameo, lose both, hide the bag). Every fail shows its reason and retries from the checkpoint in under 3 s. A grey HUD carries the goal, the timer and the money. The minimap shows the route and the distance. The map screen (M) sets a waypoint and shows the mission markers. Quit, continue, and the save holds both missions.

Both missions match `harness/data/milestones.json` and GAME.md "Act 1: Sawari" beat by beat. Nothing in the story or the map changes.

**Grey means:** layout, behaviour and readability are final in function. Fonts, colours, panels and motion polish are refine work. The HUD answers the owner already gave on 2026-11-11 (decisions_archive.md "HUD answers (P1-003)") hold: road chevrons plus the minimap line (Q2 A), minimap turns while driving and is north up on foot (Q3 A), English UI with bilingual place names and Hinglish subtitles (Q4 A), Lal Batti with 5 beacons (Q5 A, not in this track), the pass card as a filmi freeze frame then stats (Q6 C, built in grey here), and "louder and more filmi" type and colour (Q1 B, the look pass, refine). So no HUD question waits on the owner. The GTA VI changes in section 5 are notes for him, never waited on.

**HUD final look now (RP-195, owner 2026-12-10).** For the HUD, grey is over. Anmol: "just straight up copy paste how gta 6 has it this is how they have captions, and we'll have captions in hinglish only", and "in ouor captions u added some backgorund trnasluent bg and font looks weird too or maybe too big map is too dakr in day and night mode not a soft looks like how i shared now". The HUD, minimap, compass, prompts, captions and the wanted and weapon corner are built to his three GTA VI images (harness/design/reference/hud_owner_2026-12-10/, spec in harness/design/HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10"), with our own icons and OFL fonts, no Rockstar files. Captions are Hinglish only. Order in section 7. The map screen and the mission cards keep the grey look until a later pass.

## 3. Systems in build order

1. **Save and progress.** One save with all three leads, the money ledger, mission bests, opened districts.
2. **Mission system core.** Data schema, objectives, triggers, checkpoints, fail with a reason, retry, restart, skip, reward. Pure logic with tests.
3. **Mission runner in the city.** The core on the sim clock with the real world: triggers, checkpoints, the instant retry, the GPS target per objective.
4. **Grey HUD.** Objective line and tracker, timer, money, prompts at the point of use, vitals that hide, speed.
5. **Minimap.** Route line, distance readout, heading up while driving, zoom with speed, dynamic visibility.
6. **Mission cards.** Start, pass (freeze frame), fail with Retry, Restart, Skip; the mission panel in the pause menu.
7. **Map screen.** North up, zoom and pan, filters, mission markers, waypoints, districts open and closed.
8. **Lines and subtitles.** The line player for talk and ride chatter, Hinglish subtitles with an English row.
9. **Text** (content-writer). M01 and M02 lines, giver talk, phone texts, UI words.
10. **Mission givers.** A talk marker in the world and the phone text that starts the next mission.
11. **Passengers.** People who hail, board the auto, ride, react and get off.
12. **Chaser.** A mission car that hunts the player on the lane graph, with a cameo mode for the police jeep.
13. **M01** with its play script and route scenarios.
14. **M02** with its play script, then the slice played in one sitting.

## 4. What the track owns (and never touches)

The gameplay lane builds in `.worktrees/lane2`. The world lane builds in the main checkout. They must never edit the same file in the same week.

**Owned by the gameplay lane (new or its own):**
- `game/missions/` (new): `mission_core.gd`, `mission_runner.gd`, `world_adapter.gd`, `givers.gd`, `lines.gd`, `actors/passenger.gd`, `actors/chaser.gd`.
- `game/ui/hud/` (new): the grey HUD, minimap, cards, subtitles, notification cards.
- `game/ui/map_screen/` (new).
- `game/ui/gps.gd` (the route line; the lane uses its target and route, small edits only).
- `game/ui/pause_menu.gd` (adds the mission panel only).
- `game/core/save.gd` (new).
- `game/debug/mission_routes.gd` (new; the debug hooks `mission()`, `hud('demo', ...)` and `map()`, the same pattern as `feel_routes.gd`).
- `game/data/missions/`, `game/data/lines/`, `game/data/translations/ui.csv`, `game/data/hud.json` (all new).
- `game/tests/test_save.gd`, `test_mission_*.gd`, `test_lines.gd`, `test_hud_*.gd`, `test_map_screen.gd` (new).
- `harness/verify/milestones/M01.js`, `M02.js`; scripts `harness/verify/scripts/gp_*.js`, `route_m01_*.js`, `route_m02_*.js`.

**Shared, append only, small diffs (merge with care):** `project.godot` (one autoload line, input actions `map_screen`, `interact`, `phone_reply`, `minimap_peek`), `game/scenes/play_scene.gd` (one line to add the runner, if not an autoload), `harness/verify/scenarios.json` (new entries named `gp_*`, `route_m0*`, `m0*_*` only), `docs/GAME_HOOKS.md` and `docs/ARCHITECTURE.md` (new sections only), `harness/design/map/roads/drive_times.json` (the M01 and M02 `missionLegs` rows only).

**Read only for the gameplay lane:** `game/world/` (all of it: streaming, systems, kits, layers), `game/render/`, `game/ai/` (traffic and people; `lane_router.gd` is called, never edited), `game/vehicles/` (bodies and tunes are used, never edited), `game/characters/` (player mode and crowd bodies are used), `game/ui/grey_hud.gd`, `grey_map.gd` and `game/ui/maps/` (the grey test's map; the map screen reads `grey_map.gd`'s projection and image), spawn pins and every bake input. If a mission needs a change there, it goes as a refine row or a one-line request to the world lane, never as an edit from lane2.

**World lane promise:** it never edits the owned paths above.

**Combat grant (planner REPLAN 2026-12-11, the M03 and M04 block).** Combat in play has to drive the leads' bodies and the on-foot camera. For the tasks of that block the gameplay lane also owns: `game/combat/` and `game/police/` (all of it, new files included), `game/characters/humanoid_anim.gd`, `anim_layers.gd`, `tools/mixamo_lead.gd` and the lead sets `rig/mx_<id>.res` (the combat action slot), small edits to `game/characters/on_foot.gd` and `player_mode.gd` (handing on-foot input to combat), the new `game/characters/ragdoll.gd`, and `game/camera/on_foot_camera.gd` (fight framing and the over the shoulder aim). `game/characters/crowd/`, the crowd build and `game/data/people/` stay with the world lane. The world lane does not edit these files while the block is open.

## 5. GTA VI reference

GTA VI came out on 19 Nov 2026 (PS5 and Xbox Series X|S). The sources below are press reviews, post-launch guides and the pre-launch "Extended Look" footage write-ups. Many guide sites are low authority and some disagree on details; each row says how sure the source is. **Inspiration only** (until 2026-12-10): we never copy its layouts, icons, fonts or colours (its pink route, its purple Focus bar), and no GTA names or logos appear in our game. **Changed by RP-195 (owner 2026-12-10):** the HUD now follows his GTA VI images closely in shape, layout, transparency and type; we still draw our own icons, ship only OFL fonts, keep our route colours (marigold and white) and put no GTA name, logo, font or image file in the game. Each row: what it does, the source and date, what we take, what we avoid.

### 5.1 HUD

| Item | What it does | Source (date, how sure) | We take | We avoid |
|---|---|---|---|---|
| Bars that hide | Health, stamina and Focus bars top left. With no threat near they vanish and only the minimap stays. | allthings.how Extended Look (30 Aug 2026, pre-launch footage); gamer.org (6 Oct 2026, pre-launch) | Vitals hidden when full and calm, back at once on damage or a threat (HUD.md already says so). | A third bar (stamina) in the slice. (Was: keep vitals under the minimap. Changed by RP-191, 2026-12-10: vitals move top left as GTA VI does.) |
| Contextual HUD presets | A "Fading" HUD that draws only what the moment needs, and a "Classic" setting that keeps the minimap on. | gamer.org (6 Oct 2026, reported, not all confirmed); ofzenandcomputing (20 Nov 2026, post-launch guide) | One setting per element: Dynamic (default), On, Off. | A HUD that hides so much the player feels lost (post-launch players complained the map vanished in interiors). |
| Weapon and wanted top right | Ammo above the weapon silhouette; wanted stars with a row of police unit icons under them (officer, car, helicopter). | allthings.how (30 Aug 2026, pre-launch) | Already in HUD.md (weapon card; police response row, RELEASE). Not in this track. | Stars: we keep Lal Batti beacons (owner Q5). |
| "What police know" icons | Red circle icons under the stars: seen on CCTV, face known, clothes known, car flagged. | allthings.how (30 Aug 2026); gamer.org (6 Oct 2026) | Nothing now. A LATER idea for the wanted system, logged here only. | Building it in the slice: a whole system. |
| Prompts at the point of use | Verbs float on the object (knock on a door); a three dot mark shows an object has actions; entry prompts bottom centre. | allthings.how (30 Aug 2026); gamer.org (6 Oct 2026) | Prompts on the object (HUD.md) plus a small dot on anything usable within 6 m, so the player finds it before the prompt. | Many verbs stacked on the right edge: the Kotaku review (18 Nov 2026) called the controls "clunky", prompts "appear and disappear" and every pad button does something. We allow at most 2 verbs per prompt. |
| Text message cards | Texts arrive as cards in real time, even mid fight. | allthings.how (30 Aug 2026); VGC review (Nov 2026) as summarised in search | Phone text cards top right (HUD.md notifications) as the mission giver's voice: a text can start the next mission. | Cards mid fight or over a mission card: ours queue (HUD.md rule). |
| Phone in the hand | The character pulls out the phone and the camera moves to the hand; apps for social feed and scanning cars. | beebom (28 Aug 2026); Kotaku review (18 Nov 2026) | Later (the phone is RELEASE). For now only the reply key on the card. | An in-hand phone animation in this track: cost with no slice need. |

### 5.2 Minimap and route

| Item | What it does | Source (date, how sure) | We take | We avoid |
|---|---|---|---|---|
| Shape and place | Rounded rectangle, bottom left, while driving; player arrow in a dark circle. | allthings.how (30 Aug 2026, pre-launch) | Rounded rectangle, bottom left (HUD.md had a rounded square). | Its 3D satellite style with 3D blocks (cost; the grey map is roads and blocks in 2D). |
| Route line with distance | GPS route drawn on the minimap with a live distance that counts down. | allthings.how (30 Aug 2026); beebom waypoints (19 Nov 2026, post-launch) | Route line (marigold to the objective, white to a player waypoint, as HUD.md) plus a distance readout on the minimap edge. | Its colour. A route line as the only guide: we keep the road chevrons too (owner Q2 A). |
| Dynamic visibility | Minimap off on foot by default; shown while driving, on missions and when an objective is marked; a button calls it up. | ofzenandcomputing navigation (20 Nov 2026, post-launch guide) | Default Dynamic: shown in a vehicle, on a mission or with a target; on foot, calm and with no target it hides after 8 s; a peek key shows it for 5 s. | Hiding it in a mission or a chase. |
| Search tint | During a police search the minimap tints red to show the search area. | allthings.how (30 Aug 2026); gamer.org (6 Oct 2026) | For the wanted HUD later: tint the minimap during a search, in place of HUD.md's red and blue rim. A refine row, not in this track. | Red as the only cue: the search circle and the beacon blink stay. |
| Compass strip | An optional strip at the top shows nearby markers and police. | ofzenandcomputing navigation (20 Nov 2026) | A thin compass strip top centre with markers, Off, Dynamic, On (RP-191, P2-1101; was "nothing now"). | Its colours; the police tint waits for the wanted HUD. |
| Missions as goals, not paths | A review saw the game accept another route in a chase (a boat in place of a bike) and change the objective on the fly. | Kotaku review (18 Nov 2026) | Objectives are goals ("lose them", "reach the station"). The route is advice: leaving it never fails a mission; it reroutes. | A fail for leaving the suggested route. |

### 5.3 Mission helpers

| Item | What it does | Source (date, how sure) | We take | We avoid |
|---|---|---|---|---|
| Fail screen | A fail banner with Retry Checkpoint, Skip Checkpoint and Restart Mission. | beebom (19 Nov 2026, post-launch); dotesports and others (Nov 2026; sources disagree on when Skip shows) | Fail card: the reason in words, Retry checkpoint (default key), Restart mission, Quit. Skip checkpoint is offered after 3 fails at the same checkpoint (our call; GTA VI guides disagree on its rule). | Skipping a whole mission. Skip before 3 fails (it cheapens the retry reason). |
| Mission panel in pause | Retry checkpoint, Restart mission and Quit mission from the pause menu. | beebom (19 Nov 2026) | A mission panel in our pause menu with the same three. Quit pays nothing and restores the save. | A deep menu tree. |
| Missions from texts | Texts and calls to contacts start or check in on missions. | VGC review (Nov 2026) and Kotaku review (18 Nov 2026), as summarised in search | M02 starts from a phone text after M01. Talk givers in the world for M01. | A contact list menu (RELEASE phone). |

### 5.4 Map screen

| Item | What it does | Source (date, how sure) | We take | We avoid |
|---|---|---|---|---|
| Zoom, filters, legend | Full map from the pause menu with zoom, a map index of icon categories, and a filter that shows one category only. | ofzenandcomputing map (24 Nov 2026); gtabase and search summaries (Nov 2026) | Zoom (3 steps) and pan with limits; a legend whose rows are filters, with "only this" on each. | Map rotation (our map is always north up, TECH.md coordinate rule). 36 categories: the slice has at most 6. |
| Waypoint anywhere | Move the cursor anywhere and set a destination; the minimap route follows. Personal markers with a name. | beebom waypoints (19 Nov 2026); ofzenandcomputing map (24 Nov 2026) | Click anywhere to set a waypoint; click it again to clear. A "route to next mission" button as the quick choice. | Nothing more (named personal markers came in with RP-191, P2-1102, up to 5). |
| Quick destination without the map | A quick select on the pad picks a destination without opening the full map. | search summaries of post-launch guides (Nov 2026, unconfirmed controls) | The "route to next mission" button on the map screen only, for now. | A second radial menu in the slice. |
| Fog of the unexplored | Unvisited areas stay black until travelled. | ofzenandcomputing map (24 Nov 2026) | Nothing. | Fog: our closed districts are shown as unopened with a story reason, never hidden (GAME.md "Progression and economy"). |

### 5.5 Where this changes the HUD.md defaults

None of these touch the owner's six answers. Each is a note for the owner, built as the default now, changeable at a playtest:
1. **Minimap visibility** is Dynamic: hidden on foot when calm with no target (HUD.md said always on in free roam, dimmed to 60% on foot). Owner note: "On foot with nothing to do, the minimap hides, like GTA VI. Say if you want it always on."
2. **Minimap shape** is a rounded rectangle, not a rounded square. Refine row for the look pass.
3. **Distance readout** on the minimap edge: a new element.
4. **Usable object dot** within 6 m: a new element.
5. **Fail card** adds Restart mission and Skip checkpoint (after 3 fails); the **pause menu** gets a mission panel. GAME.md "Mission system" gets one line when the orchestrator applies this plan (a decisions.md entry quoting the owner's GTA VI direction).
6. **Search tint** of the whole minimap in place of the rim: a refine row for the wanted HUD task (not this track).
7. **Map screen** gains category filters with "only this" and a "route to next mission" button.
Kept as HUD.md says: marigold route, north up map screen, text cards queued and never over a mission card. Vitals moved top left (RP-191, 2026-12-10); the full set of RP-191 changes is in harness/design/HUD_GTA6_REFERENCE.md and decisions.md 2026-12-10.

### 5.6 Sources

- allthings.how, GTA 6 HUD icons and meters from the Extended Look (updated 30 Aug 2026): https://allthings.how/gta-6-hud-icons-and-meters-explained-extended-look/
- gamer.org, GTA 6 HUD, icons and minimap options (6 Oct 2026, pre-launch): https://www.gamer.org/gta-6-hud-icons-minimap-explained/
- ofzenandcomputing, GTA 6 navigation experience (20 Nov 2026, updated Dec 2026): https://www.ofzenandcomputing.com/gta-6-navigation-experience-explained-all-minimap-options/
- ofzenandcomputing, GTA 6 map and icon meanings (24 Nov 2026): https://www.ofzenandcomputing.com/gta-6-map-full-interactive-map-all-locations-icon-meanings/
- beebom, how to set and track waypoints in GTA 6 (19 Nov 2026): https://beebom.com/how-to-set-and-track-waypoints-in-gta-6/
- beebom, cancel or restart a mission in GTA 6 (19 Nov 2026): https://beebom.com/gta-6-cancel-or-restart-mission/
- beebom, the in-game phone (updated 28 Aug 2026): https://beebom.com/your-in-game-phone-in-gta-6-does-more-than-youd-expect/
- Kotaku, Grand Theft Auto 6 review (18 Nov 2026): https://kotaku.com/grand-theft-auto-6-the-kotaku-review-2000757842
- VGC review (Nov 2026), seen only through a search summary: https://www.videogameschronicle.com/review/grand-theft-auto-6/
- Older rows already in HUD.md "Research" (GTA VI fan reception, Aug 2026: Kotaku, khelnow).

## 6. Known risks

- **M01 leg 2 is over the auto travel cap.** `travel_budget.mjs M01` today: leg 2 is 5.6 min against the 5 min auto limit (measured along the main roads). The M01 task measures it along the Kagazi Bazaar gali the timer is set for. If it is still over, it moves the hail point (`jm_turn`) south along Netaji Subhash Marg inside block PD-01 and measures again. That is a data tune, not a story change.
- **Traffic and the chaser.** Traffic (world lane) may not see a mission car as it sees the player. The chaser task measures stuck time; a traffic fault goes to the world lane as a refine row, never an edit from lane2.
- **Horn reaction.** M01 must show traffic and people reacting to the horn. `game/ai/traffic.gd` mentions the horn; if people do not react, it is a refine row for the world lane, and M01 still merges.
- **Grey world gaps.** The routes run where the grey world exists today (pilot bake). A missing piece on a route is a world lane refine row with the route scenario named.
- **Memory.** Two Godot runs at once on a loaded Mac. `check:merge` runs one at a time across both lanes (BLENDER LANE PAUSED, MEMORY PRESSURE).
- **Overlap with old tasks.** These existing tasks hold the same work and are replaced by this track (section 9).

## 7. Order over about 2 weeks

One builder run is about 90 minutes; about 1.5 runs a day with checks.

| Days | Tasks |
|---|---|
| 1 | GP-1 save; GP-9 text starts in the light slot (content-writer) |
| 2 | GP-2 mission core |
| 3 | GP-3 runner; GP-4 grey HUD |
| 4 | GP-5 minimap |
| 5 | GP-6 cards and pause panel |
| 6 | GP-8 lines and subtitles; GP-10 givers |
| 7 | GP-11 passengers |
| 8 | GP-12 chaser |
| 9 | GP-7 map screen |
| 10 to 11 | GP-13 M01 |
| 12 to 13 | GP-14 M02 and the slice in one sitting |

Fail rule: one round. A second fail goes to the planner, who cuts it smaller. Leftovers are refine rows, never new tasks.

**HUD rework order (RP-191, 2026-12-10).** The owner asked for a proper GTA VI reference (harness/design/HUD_GTA6_REFERENCE.md, signed 2026-12-10). The gameplay lane now runs, after GP-10:

| Order | Task | What |
|---|---|---|
| 1 | P2-1073 (GP-10) | Mission givers (in flight) |
| 2 | P2-1098 | HUD words: hints, compass marks, map place cards (content-writer) |
| 3 | P2-1099 | HUD corner layout with one motion module, nothing pops (vitals top left) |
| 4 | P2-1100 | Bottom right control hints that teach the controls |
| 5 | P2-1101 | Compass strip top centre, minimap fixes, one-key minimise (H) |
| 6 | P2-1102 | Map screen for exploring: place cards, named markers, from the pause menu |
| 7 | P2-1074 (GP-11) | Passengers |
| 8 | P2-1075 (GP-12) | Chaser |
| 9 | P2-1076 (GP-13) | M01, now waits on P2-1099 to P2-1102 so it is built on the new HUD |
| 10 | P2-1077 (GP-14) | M02 and the slice in one sitting |
| 11 | P2-1103 | HUD settings page in the pause menu (per group Off, Dynamic, On). Cut by RP-195, see below and DEFERRED.md |

**HUD final look order (RP-195, 2026-12-10).** The owner asked for the GTA VI look now (section 2). The gameplay lane runs, after M01:

| Order | Task | What |
|---|---|---|
| 1 | P2-1076 (GP-13) | M01 (in flight) |
| 2 | P2-1115 | Hinglish captions for every line, verb plus who prompt words (content-writer) |
| 3 | P2-1116 | HUD look kit: OFL fonts, text styles with a soft shadow, our own SVG icons, the side by side sheet tool |
| 4 | P2-1117 | Captions: one small Hinglish line, plain white sans, no panel |
| 5 | P2-1118 | World button prompt: ring glyph beside the object, condensed capitals |
| 6 | P2-1119 | Minimap panel: frosted, light by day, soft navy and violet by night |
| 7 | P2-1120 | Minimap route and marks: glowing line fading to the player, edge dot, white dots |
| 8 | P2-1121 | Compass: no bar, faint letters, white marker discs |
| 9 | P2-1122 | Wanted stars and police knowledge chips (demo feed until the wanted system) |
| 10 | P2-1123 | Ammo and weapon card (demo feed until combat) |
| 11 | P2-1124 | Every other text group in the new type (tracker, timer, money, phone card, hints, speed, Saved note) |
| 12 | P2-1125 | The whole new HUD in M01 by day and by night (new to play) |
| 13 | P2-1077 (GP-14) | M02 and the slice, now after P2-1115 and P2-1125 so M02 is built on the new HUD and Hinglish lines |

Each task: one system, 3 own acceptance lines, a side by side sheet against the matching reference image read by an independent reader at the common bar. P2-1103 (HUD settings page) is cut from this pass (DEFERRED.md "HUD settings page"). Grey HUD refine rows folded into these tasks: R-075, R-089, R-091, R-102 (P2-1117), R-085 (P2-1118), R-040 (P2-1119), R-103, R-104 (P2-1121), R-092 (P2-1122), R-037, R-084, R-097, R-043 (P2-1124).

**After the slice (planner REPLAN, 2026-12-11).** M01 and M02 are playable. The lane ran out of ready tasks, so the next block builds the slice in one sitting, two refine passes, the HUD settings page and the pure cores the cop's and the fixer's missions need. File ownership as section 4; the combat core is new in game/combat/ and the wanted core in game/police/ (never game/ai).

| Order | Task | What |
|---|---|---|
| 1 | P2-1141 | Quit and continue in the harness (relaunch step) and gp_slice_m01_m02 (new to play: the slice in one sitting) |
| 2 | P2-1142 | HUD refine pass as a class fix: every text group readable over any ground, one contrast test |
| 3 | P2-1143 | The chaser's flee mode and the cop's pursuit drill COP1, CP toward ITO (new to play) |
| 4 | P2-1149 | Missions refine pass: R-143, R-047, R-049, R-128, R-201 |
| 5 | P2-1144 | Combat rules core (pure) |
| 6 | P2-1145 | Protection rules and the no-combat zones file (pure) |
| 7 | P2-1146 | Fighter brain core (pure) |
| 8 | P2-1147 | Wanted rules core (pure), game/police/ |
| 9 | P2-1148 | HUD settings page in the pause menu (was P2-1103) |
| 10 | P2-1152 | M02 jeep cameo from a real side road with Meera at the wheel; waits on P2-1150 |

Other lanes: P2-1150 (world lane) seats a driver in mission cars by look id; P2-1151 (Blender lane) makes the police patrol jeep with an invented livery. P3-019 is skipped (split into P2-1144 to P2-1146); P3-018 keeps only the pursuit and barricade planner. The M03 and M04 play scripts wait for the combat, wanted and pursuit systems in play (DEFERRED.md).

**M03 and M04 block (planner REPLAN, 2026-12-11).** The cores are merged and the lane ran out of ready tasks. This block puts combat, wanted and the barricade call in play and ends in the two missions with play scripts. It replaces the oversized P3-018, P3-029, P3-030, P3-031, P4-002 (M03 and M04 part), P4-005 and P4-006 (all skipped). File grant: section 4 "Combat grant".

| Order | Task | Lane | Deps | What |
|---|---|---|---|---|
| 1 | P2-1158 | gameplay (content-writer) | none | M03 and M04 lines, combat and police barks, UI words, Hinglish captions |
| 2 | P2-1160 | gameplay | none | Combat moves on humanoid bodies: the full body action slot, contact ticks into combat.json |
| 3 | P2-1159 | gameplay | none | HUD refine pass: R-139, R-236 (one class), R-141, R-218, R-230 |
| 4 | P2-1161 | gameplay | none | Pursuit planner, pure, game/police/pursuit_plan.gd (was P3-018) |
| 5 | P2-1162 | gameplay | 1160 | Player melee on real inputs (combo, block, dodge, takedown) |
| 6 | P2-1163 | gameplay | 1160, 1162 | Enemy fighters: thugs, foot officers, a fleeing suspect (R-246, R-247) |
| 7 | P2-1164 | gameplay | 1163 | Fight camera on foot, lock brackets |
| 8 | P2-1165 | gameplay | 1162, 1163 | No-combat zones in play at Gurdwara Sis Ganj Sahib (R-244) |
| 9 | P2-1166 | gameplay | 1162, 1163 | Wanted in play: crimes, police sight, the live wanted corner |
| 10 | P2-1167 | gameplay | 1166 | Search area on the minimap and map screen, compass police tint |
| 11 | P2-1168 | gameplay | 1166, 1163 | Foot police at level 1 and busted (R-248) |
| 12 | P2-1169 | gameplay | 1163, 1166 | Mission kinds fight, catch, arrest, lose_wanted; drill FGT0 (R-050) |
| 13 | P2-1170 | gameplay | 1168, 1169 | Busted and wasted outcomes (R-249) |
| 14 | P2-1171 | gameplay | 1162 | Player pistol: aim, soft lock, head shots, reload, live weapon card |
| 15 | P2-1172 | gameplay | 1163, 1171 | Pistol thugs and the M03 standoff |
| 16 | P2-1173 | gameplay | 1163, 1171 | Arrest for the cop |
| 17 | P2-1174 | gameplay | 1161, 1163 | Barricade call (B), drill COP2 |
| 18 | P2-1178 | gameplay | 1158, 1164, 1165, 1167, 1169, 1170, 1176, 1177 | M04 with harness/verify/milestones/M04.js (new to play) |
| 19 | P2-1179 | gameplay | 1158, 1164, 1169, 1172, 1173, 1174, 1175 | M03 with harness/verify/milestones/M03.js (new to play) |
| after | P2-1180, P2-1181, P2-1182, P2-1185 (priority 4), P2-1183 (priority 5) | gameplay | | Ragdoll, lathi and bat with pickups, the witness call, traffic crimes, the thrown item |

World lane, ordered before the missions that need them: P2-1175 (car lanes from CP east to the ITO crossing and the flyovers, R-228 and R-270; M03), P2-1176 (people flee and cower through one alarm call, plus witnesses(); golden street first; M04), P2-1177 (people part for the player on foot; golden street first; M04). P3-032 keeps patrol cars at levels 2 and 3 and the chase loops; P3-028 keeps the rest of the pedestrians task.

New to play at the end of the block: M04 (a bazaar fight, wanted 1 and a scooter escape) and M03 (a pursuit over the ITO flyovers, a barricade call, a standoff, a foot chase and an arrest), each with a play script, so all four slice missions play. Thug and officer bodies are stand-ins until people looks resume (DEFERRED.md).

## 8. Mode line draft for the project rules

```
- **GAMEPLAY TRACK: ON (Anmol 2026-12-09: "ok lets add a gameplay trakc next to the world track", and "i want u to take inspo from gta 6, see how their hud and gamelpya helpers and all and amapa and all is setp and take inspo from it").** A second builder runs the gameplay lane in `.worktrees/lane2` beside the world lane builder in the main checkout. Plan, file ownership and the GTA VI reference: harness/design/GAMEPLAY_TRACK.md.
  - **Lanes.** World lane in the main checkout, gameplay lane in `.worktrees/lane2` (tasks tagged lane gameplay, `task.mjs next --lane gameplay`). The CP trial lane stays paused: its P2-1010 work stays parked on branch task/P2-1010-cp-kit-round2, and lane2 switches to a new branch per task from an up to date main. BLENDER LANE PAUSED still holds: no Blender bakes in either lane.
  - **Files.** The gameplay lane never edits game/world, game/render, game/ai, game/vehicles, streaming, kits or bake inputs; the world lane never edits game/missions, game/ui/hud, game/ui/map_screen, game/core/save.gd or the M01 and M02 play scripts. Shared files (project.godot, scenarios.json, GAME_HOOKS.md, ARCHITECTURE.md) take small appends only.
  - **Checks.** As FOUNDATION FIRST, BUILD FAST: the merge bar, one round, refine rows for leftovers. `npm run check:merge` and any full test run one at a time across both lanes, never side by side; heavy checks share the two heavy lock slots.
  - **Look.** The HUD, minimap, compass, prompts, captions and the wanted and weapon corner are built to the final look now, following the owner's GTA VI images (Anmol 2026-12-10: "just straight up copy paste how gta 6 has it"; spec harness/design/HUD_GTA6_REFERENCE.md "Owner direction 2026-12-10"), own icons and OFL fonts, captions Hinglish only. The map screen and the mission cards stay grey; their final look is refine work.
```

## 9. Applying this plan (orchestrator)

1. Add `gameplay` to `LANES` in `harness/bin/partials.mjs` (add-json ignores the `lane` field), then after add-json run `task.mjs tag <id> --lane gameplay --look no` for each new id.
2. `node harness/bin/task.mjs add-json` with the block below (saved to a file first).
3. Replaced old tasks: `task.mjs skip <id> --reason "replaced by the gameplay track <new id>"` for P3-016 (GP-1), P3-017 (GP-2), P3-033 (GP-3 and GP-6), P3-034 (GP-5), P3-037 (GP-7), P3-004 (GP-8), P4-003 (GP-13), P4-004 (GP-14). Note on P3-002: "the grey HUD is GP-4; this task becomes the HUD look pass after the owner plays the grey HUD". Note on P4-002: "M01 and M02 lines are GP-9; M03 and M04 remain".
4. decisions.md entry: the gameplay track, the mode line, the GTA VI defaults of 5.5 (quoting the owner), and one line in GAME.md "Mission system": "The fail card offers Retry checkpoint, Restart mission and Quit, and Skip checkpoint after 3 fails at one checkpoint; the pause menu has the same mission panel."
5. Refine rows now: minimap shape (look pass), minimap search tint (wanted HUD), turn card (HUD.md route guidance, not in this track), the HUD look pass to the owner's Q1 B answer.

## 10. Tasks (add-json)

```json
[
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Save core and the money ledger: one save with all three leads",
    "desc": "Gameplay track GP-1 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2; never edit game/world, game/render, game/ai or game/vehicles. Build game/core/save.gd as a pure module with no scene access (GAME.md 'Characters and save', TECH.md 'Save'): one JSON save per profile in user://saves/ with a version number and a migration hook. It holds all three leads (driver, cop, fixer) from day 1: place (block id plus metres and heading), vehicle id and health, money, health, wanted level, chapter progress. Shared: mission flags, best time and medal per mission, opened districts (the slice opens Purani Dilli, Station, Connaught Place, ITO), the last checkpoint, playtime. Money moves only through one ledger call (add or spend with a reason word) that refuses to go below zero and keeps the last 20 entries per lead. Writes are atomic (temp file, then rename). A corrupt file or a newer version is kept as .bak and the last good autosave loads with one warning. Other systems register a get and set pair, so missions add their part without editing save.gd. Calls: new_game, load, save, autosave(reason), state_of(lead), to_progress() for state().progress. Busted and wasted money rules wait for the wanted system (refine row). Pillar: Three lives, one city (all three states saved from day 1).",
    "accept": [
      "game/tests/test_save.gd: a save with three different lead states is written, loaded and compared field by field with 0 differences; a new game holds all three leads and the 4 slice districts opened",
      "A truncated save file loads the last good autosave with exactly 1 warning and 0 console errors; a file with a higher version is kept as .bak and refused with a clear message",
      "Ledger: a spend below zero is refused, the last 20 entries per lead are kept, and state().progress is documented in docs/GAME_HOOKS.md (new section only)"
    ],
    "deps": []
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Mission core: data schema, objectives, checkpoints, fail, retry and reward as pure logic",
    "desc": "Gameplay track GP-2 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. Build game/missions/mission_core.gd with no scene access; the world is reached through an adapter so tests pass a fake one (GAME.md 'Mission system', 'Level design rules'). Mission data in game/data/missions/<ID>.json, ids as in harness/data/milestones.json, places as block id plus metres. Schema: lead, giver (talk or phone), start (spawn pin, vehicle, time of day), objectives in order (kind: go_to, stop_at, board, ride_to, drop_off, escape, lose, talk, wait; goal text key, marker, optional timer, expected seconds, fail list with reason keys), checkpoints, rewards (money by lead, a flag, a place), score rule (time with medal times). Schema check refuses: no goal on the first objective, no drive objective, more than 90 s of expected play between checkpoints, a fail with no reason key. States: idle, starting, running, failed, retrying, completed. Retry restores the checkpoint snapshot; restart goes to objective 1; quit pays nothing; skip checkpoint is offered after 3 fails at the same checkpoint (GTA VI reference, section 5.3). Objectives are goals, not paths: leaving a suggested route never fails (section 5.2). Completion works out score and medal, keeps the best in the save (GP-1), pays the reward once through the ledger and autosaves. Events: mission:start, mission:objective, mission:checkpoint, mission:fail (reason), mission:retry, mission:skip, mission:done. state().mission shape (id, goal, objective, timer, checkpoint, fails, done) in docs/GAME_HOOKS.md. Pillar: Filmi, never cheap (fair fails and an instant retry).",
    "accept": [
      "game/tests/test_mission_core.gd: a three objective fixture runs start to done with the 7 event kinds in order, and state.goal is set on the first tick",
      "Fail and retry: a timer fail emits mission:fail with a non-empty reason; retry restores the snapshot exactly (objective index, timers, flags, fake player place, vehicle health) within 1 tick; skip is offered only after the 3rd fail at one checkpoint",
      "Schema refuses 4 bad fixtures (no goal, no drive, 120 s between checkpoints, a fail with no reason) naming the rule each time; completion pays the ledger once and a slower rerun keeps the best"
    ],
    "deps": ["#1"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Mission runner in the city: triggers, checkpoints and the instant retry on the golden street",
    "desc": "Gameplay track GP-3 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. game/missions/mission_runner.gd runs the core (GP-2) on the sim clock with the real world adapter game/missions/world_adapter.gd: player place, mode and vehicle health from player_mode (read only), block-local to world through game/geo, mission vehicles spawned at pins. Triggers: enter an area, stop in a zone (speed under 1 m/s), get in or out of a vehicle, a timer. Fail checks: vehicle wrecked, out of time, left the mission area. Checkpoint snapshot and restore of the player, the vehicle and its health, timers and mission actors, without reloading live tiles. Each objective sets the target of game/ui/gps.gd. Debug hooks in game/debug/mission_routes.gd: mission('start'|'state'|'retry'|'quit', id), documented in docs/GAME_HOOKS.md. A test mission DRV0 in game/data/missions/DRV0.json on the golden street: from the auto stand (spawn pin pd01_auto_stand, golden corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km) drive about 300 m south on Netaji Subhash Marg to a marker with a 60 s timer and one checkpoint. Cards come in GP-6; until then the goal shows through the HUD (GP-4) or state(). Pillar: Filmi, never cheap.",
    "accept": [
      "Scenario gp_mission_drv0 (spawn pd01_auto_stand, real inputs only): state().mission.goal set within 5 s of sim, both objectives complete, mission:done fires and the reward is in state().progress",
      "Scenario gp_mission_retry: a timer fail, then retry returns control at the checkpoint in under 3 s of sim (time printed) with the auto health and timer of the snapshot; 5 retries in a row leave the node count equal",
      "The runner sets the GPS target per objective (state route non-empty within 1 s of each objective); shot gp_drv0_ribbon on the golden street shows the chevrons to the DRV0 marker"
    ],
    "deps": ["#2"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Grey HUD frame: objective line, timer, money, prompts and vitals",
    "desc": "Gameplay track GP-4 (harness/design/GAMEPLAY_TRACK.md, sections 2 and 5). Worktree .worktrees/lane2. game/ui/hud/ as one CanvasLayer in group hud, grey look (plain dark panels, light text; fonts and colour are the refine look pass). Layout from HUD.md 'Layouts' and 'Component list' with the owner's 2026-11-11 answers (decisions_archive.md 'HUD answers (P1-003)'). Elements: objective (a new goal shows top centre large for 4 s, then in the tracker top left), mission timer, money on change (count up, hides after 4 s), interaction prompt on the object with the key glyph (bottom centre fallback when the anchor is off screen, at most 2 verbs), a small dot on usable things within 6 m (GTA VI reference 5.1), health that hides when full and calm for 8 s, speed in km/h bottom right in a vehicle, an empty slot for the minimap. Fed by mission events and a debug hook hud('demo', ...). Every element readable through debug.hud (visible, text, value). Hides on pause, the map screen and cards. UI words from game/data/translations/ui.csv, falling back to the key. Scope: no wanted, weapon or turn card (refine rows). Pillar: Three lives, one city (the HUD carries each lead's goal and money).",
    "accept": [
      "Scenario gp_hud_frame (spawn pd01_auto_stand, demo hook): a new goal shows within 1 s, top centre for 4 s then in the tracker; a money change shows and hides after 4 s; debug.hud reads every element",
      "Driving shot gp_hud_play_golden at 1920x1080: the HUD covers under 9 percent of the frame, nothing in the centre 40 by 50 percent box, margins of 64 px or more left and right and 56 px top and bottom, no text under 15 px",
      "On foot at the stand: the dot shows on a usable object within 6 m and the prompt on it within 3 m (shot gp_hud_prompt); the HUD hides on pause"
    ],
    "deps": []
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Grey minimap: route line, distance readout and dynamic visibility",
    "desc": "Gameplay track GP-5 (harness/design/GAMEPLAY_TRACK.md, section 5.2). Worktree .worktrees/lane2. game/ui/hud/minimap.gd in the HUD slot (GP-4): a rounded rectangle bottom left; roads drawn from the lane pieces of the loaded tiles (read lane_router's data, never edit game/ai); heading up in a vehicle, north up on foot (owner Q3 A); zoom out with speed (80 m radius on foot to about 320 m at 120 km/h); the player arrow; the objective blip clamped to the edge; the route line from game/ui/gps.gd (marigold to the objective, white to a player waypoint); a distance readout to the target on the minimap edge. Visibility setting in game/data/hud.json: Dynamic (default: shown in a vehicle, on a mission or with a target; hidden on foot when calm with no target after 8 s; the minimap_peek key shows it for 5 s), On, Off. Left as hooks for later: the search tint and police blips (wanted HUD), the turn card. Cost printed with the load, never a gate. Pillar: The city opens up (finding your way through real Delhi).",
    "accept": [
      "Scenario gp_minimap_route (spawn pd01_auto_stand, target at the New Delhi station forecourt, real inputs): the minimap line and the road chevrons agree on the next turn at 5 sampled points; the distance readout is within 2 percent of the route length left",
      "Heading at 4 headings by debug.hud: in the auto the map's up is the heading within 5 degrees; on foot north is up; zoom radius 80 m on foot and 300 to 340 m at 120 km/h",
      "Dynamic: on foot with no target the minimap hides after 8 s calm and shows within 0.5 s of a target set or getting in; shot gp_minimap_close_golden is read"
    ],
    "deps": ["#4"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Mission cards and the pause mission panel: start, pass, fail with retry",
    "desc": "Gameplay track GP-6 (harness/design/GAMEPLAY_TRACK.md, section 5.3). Worktree .worktrees/lane2. game/ui/hud/cards.gd, grey look. Start card: mission name and lead, 2 s, skippable. Pass card in the owner's answer (Q6 C, a filmi freeze frame): the sim slows to 0.3x over 0.4 s and holds, the title, then time against the best, the medal and the money counting up, the hook line; skippable after 1 s. Fail card: the reason in words, Retry checkpoint (default key), Restart mission, Quit; Skip checkpoint only after 3 fails at the same checkpoint. game/ui/pause_menu.gd gets a mission panel while a mission runs: Retry checkpoint, Restart mission, Quit mission (small edit only). Driven by the runner's events (GP-3). Pillar: Filmi, never cheap (a pass worth seeing, a fair fail).",
    "accept": [
      "Scenario gp_cards_drv0: the start card shows within 1 s of the start; the pass card shows time, best, medal and money (shot drv0_done); a timer fail shows its reason in words (shot drv0_fail)",
      "Retry from the fail card by its key gives control back in under 3 s of sim; Skip shows only after the 3rd fail at one checkpoint; Restart returns to objective 1",
      "Pause during DRV0 shows the mission panel with 3 entries; Quit mission returns to free roam with 0 money paid and the save unchanged"
    ],
    "deps": ["#3", "#4"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Map screen: north up city map with filters, mission markers and waypoints",
    "desc": "Gameplay track GP-7 (harness/design/GAMEPLAY_TRACK.md, section 5.4). Worktree .worktrees/lane2. game/ui/map_screen/map_screen.gd: the map_screen action (M, remappable; the grey test's N map is left as it is) opens a full screen map with the sim held. North up always, never rotated (TECH.md). Base image and projection from game/ui/maps/grey_map.png and game/ui/grey_map.gd (read only). Zoom in 3 steps and pan with limits; the player arrow with heading; mission giver markers from the mission data (GP-2) for the current lead; the 12 districts drawn opened or unopened from the save (GP-1), each unopened one with a reason line. Legend rows are filters, each with 'only this' (GTA VI reference). A click sets a player waypoint (white route on the minimap and the road chevrons); a second click on it clears it; a 'route to next mission' button sets the target to the next giver. The HUD hides while open. The map data is signed and locked: this screen draws, it changes nothing. Pillar: The city opens up (the map shows what is open and what is still a promise).",
    "accept": [
      "Scenario gp_map_waypoint (real inputs): the map opens in under 0.3 s with the sim held; a click sets a waypoint; on close the white minimap line and the chevrons lead to it and the route length matches the router's within 1 percent",
      "Scenario gp_map_north_up: the Red Fort, India Gate and Connaught Place markers sit within 4 px of their projected positions at base zoom, the Red Fort north of India Gate and east of Connaught Place",
      "Filter 'Missions only' leaves only mission markers (count by debug.hud); the 12 districts are listed with their states from the save; three shots read (whole map, zoom on Chandni Chowk, the filter)"
    ],
    "deps": ["#5", "#1"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Line player and subtitles: Hinglish lines with an English row",
    "desc": "Gameplay track GP-8 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. game/missions/lines.gd plays line sets from game/data/lines/<set>.json (each line: id, speaker, hi, romanized, en, sec, voice id; STORY.md 'Terms and second language'); a queue with priority (mission lines over barks), event dialogue:line. game/ui/hud/subtitles.gd bottom centre: speaker name, the romanized Hinglish line and an optional English row below (owner Q4 A), never over a prompt. No audio until voice files arrive: voice ids only. A small fixture set until the text task (GP-9) lands. Pillar: Three lives, one city (the leads and passengers talk).",
    "accept": [
      "game/tests/test_lines.gd: a set of 4 lines plays in order on the sec timings within 0.1 s; a mission line cuts a bark",
      "Scenario gp_subtitles on the golden street: the subtitle shows within 1 frame of dialogue:line; both rows read at 15 px or more at 1080p (shot gp_subtitles_golden read)",
      "A missing line id shows its key and logs 1 warning, 0 console errors"
    ],
    "deps": ["#4"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "content-writer", "priority": 2, "kind": "content", "type": "content", "model": "sonnet",
    "title": "M01 and M02 lines, giver talk, phone texts and UI words",
    "desc": "Gameplay track GP-9 (harness/design/GAMEPLAY_TRACK.md). Write, in character (STORY.md, STORY_SEED.md, GAME.md 'Respect rule'): game/data/lines/M01.json and M02.json (passengers, Bittu, the nervous man, the two men, Meera's cameo by radio or voice), game/data/lines/givers.json (the stand elder at the Red Fort auto stand for M01, three to five lines; the phone text that starts M02), and game/data/translations/ui.csv (mission names, every goal line and fail reason key of M01 and M02 from harness/data/milestones.json, card words: Retry checkpoint, Restart mission, Skip checkpoint, Quit, Mission passed). Each line has id, speaker, hi, romanized, en, sec and a voice id; register voice lines as requests (assets.mjs). Ride talk for the long legs: M01 leg 2 (about 5 min) and leg 3 (3.6 min). Files only, no game code.",
    "accept": [
      "All files parse; every goal and fail reason key of M01 and M02 in milestones.json has a ui.csv row",
      "M01 legs 2 and 3 have at least 6 ride lines each; every line has hi, romanized and en",
      "The respect rule is checked line by line in the report (no real people, brands, police units or communities)"
    ],
    "deps": []
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Mission givers: a talk marker in the street and the phone text that starts a mission",
    "desc": "Gameplay track GP-10 (harness/design/GAMEPLAY_TRACK.md, section 5.1 and 5.3). Worktree .worktrees/lane2. game/missions/givers.gd: for the current lead, each next mission's giver is either talk (a person at a place with a ground ring and a marker on the minimap and map screen; walk or stop the vehicle in the ring, the prompt Talk on E, the giver's lines through GP-8, then the start card) or phone (a text card top right, 6 s, a queue of 3, never during a card; the phone_reply key starts the mission). Data in the mission JSON giver block (GP-2). For the slice: the stand elder at the Red Fort auto stand on the golden street (pin pd01_auto_stand, golden corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km) gives M01 by talk; M02 comes by phone text after M01. Use a crowd body for the giver (read only). Pillar: Three lives, one city.",
    "accept": [
      "Scenario gp_giver_talk (spawn pd01_auto_stand, real inputs): on foot at the elder, E plays the giver lines and starts DRV0 within 1 s of the last line",
      "Scenario gp_giver_phone: after DRV0 is done a text card shows within 5 s, stays 6 s, and the reply key starts the next test mission; no card shows during a mission card",
      "Giver markers show on the minimap and the map screen only for the lead the giver belongs to (debug.hud counts for driver and cop)"
    ],
    "deps": ["#3", "#8"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Passenger actor: hail, board the auto, ride, react and get off",
    "desc": "Gameplay track GP-11 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. game/missions/actors/passenger.gd: 1 to 4 people (crowd bodies, read only) wait at a hail point; when the auto stops within 6 m they walk to it and sit in the back (attached to the seat points of the auto's data, read only); on a near miss (a pass under 1.5 m at over 30 km/h) or a crash they say a reaction line (GP-8); a crash over the threshold throws them out and raises passenger:thrown (the M01 fail 'the family is thrown out'); at the drop they get off and walk 10 m away. No edits to game/ai people or traffic. Pillar: Three lives, one city (the fare is Bittu's life).",
    "accept": [
      "Scenario gp_passenger_ride (spawn pd01_auto_stand, real inputs): stopping within 6 m of a hail of 3 people seats all 3 within 8 s; after 200 m, stopping at the drop gets all 3 off and 10 m away within 8 s",
      "A near miss raises a reaction line within 0.5 s; a crash over the threshold raises passenger:thrown",
      "Seated shot gp_passenger_seated at 3 m: 0 people float or cut through the auto body (read); the node count is equal after 5 rides"
    ],
    "deps": ["#3", "#8"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "system", "model": "opus",
    "title": "Chaser: a mission car that hunts the player on the lane graph",
    "desc": "Gameplay track GP-12 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. game/missions/actors/chaser.gd drives a vehicle (vehicle_core, used read only) toward the player along lane_router routes (called, never edited), routing again every 1 s, with simple pursuit steering; it ignores signals and avoids traffic only by physics. Caught: within 10 m for 8 s (M02 fail 'They got you'). Lost: no line of sight and over 150 m for 10 s. A cameo mode for the police jeep: it follows for a set time, then turns off at the next junction. Events chaser:close, chaser:caught, chaser:lost. Traffic that does not yield to the chaser is a world lane refine row, never an edit here. Pillar: Filmi, never cheap (a chase that feels like a film).",
    "accept": [
      "Scenario gp_chaser_cp (spawn cp_auto_stand): a parked player is caught within 30 s; an input-only escape of about 600 m into the lanes behind the CP blocks loses the chaser within 60 s",
      "The chaser's route log shows 0 pieces its mode may not use and 0 stops over 5 s in 3 runs",
      "Cameo mode follows for 20 s then turns off at the next junction (event log); shot gp_chaser_mirror shows the jeep behind the auto"
    ],
    "deps": ["#3"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "mission", "model": "opus",
    "title": "M01 Train at 6:10: mission data, play script and both routes",
    "desc": "Gameplay track GP-13 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. Build M01 as data (game/data/missions/M01.json) on the runner, beat by beat from harness/data/milestones.json M01 and GAME.md 'Act 1: Sawari' and 'First playable slice': the giver (the stand elder, GP-10) at the auto stand on the golden street (pin pd01_auto_stand, golden corridor x 0.660 to 0.740 km, y 4.620 to 4.800 km); the family hail (GP-11); 'New Delhi station before 6:10' with the timer, the main road and the Kagazi Bazaar gali both marked; the drop at the Ajmeri Gate forecourt; the nervous passenger to Pahadi Market on Janpath who leaves the bag; the pass card with fare money, time against the best and the bag and diary as the hook; fails: the timer ('The train left'), the auto wrecked, the family thrown out. Checkpoints at least every 90 s. Lines from GP-9. Travel: today leg 2 measures 5.6 min along the main roads, over the 5 min auto cap; measure it along the gali the timer is set for, and if still over, move the hail point jm_turn south along Netaji Subhash Marg inside PD-01 and measure again (a data tune, no story change). Horn reaction comes from the world's traffic; if missing it is a world lane refine row. Play script harness/verify/milestones/M01.js: real inputs only, a log line and a shot per beat, inside budgetMs 480000. Pillar: Three lives, one city (the bag starts all three stories).",
    "accept": [
      "node harness/bin/travel_budget.mjs M01 prints 0 problems (leg 2 measured along the Kagazi Bazaar gali, or with the hail moved inside PD-01, the move written in the report)",
      "Input-only route scenarios route_m01_gali and route_m01_main each reach the station drop inside the timer, with player-height shots of each",
      "The play script starts at the giver on the golden street and logs and shoots all 6 milestone beats inside 480 s"
    ],
    "deps": ["#6", "#7", "#10", "#11", "#9"]
  },
  {
    "phase": "P2", "lane": "gameplay", "agent": "builder", "priority": 2, "kind": "feature", "type": "mission", "model": "opus",
    "title": "M02 Who wants the bag: mission data, play script, and the slice in one sitting",
    "desc": "Gameplay track GP-14 (harness/design/GAMEPLAY_TRACK.md). Worktree .worktrees/lane2. Build M02 as data (game/data/missions/M02.json) beat by beat from harness/data/milestones.json M02: it starts by the phone text after M01 (GP-10), in the auto at CP with the bag flag from the save; 'Get away from the men following you' with the dark car (GP-12); the chase through the CP circles toward Barakhamba Road on two routes (the main road, or the service lane behind the blocks); the police jeep cameo (GP-12 cameo mode, Meera framed so she is known later); lose both in the lanes; the hide-out stop in the quiet lane by Agrasen ki Baoli, look in the bag (the diary, three pages missing), 'Hide the bag'; the pass card with fare money, time against the best, the dead passenger and the jeep as the hook. Fails: caught for 8 s ('They got you'), the auto wrecked, the police pin the auto ('The police stopped you'). Play script harness/verify/milestones/M02.js, real inputs only. New to play: the slice from a new game (section 2 of the track doc). Pillar: Three lives, one city (Meera is met here).",
    "accept": [
      "The play script starts M02 from the phone text after a saved M01 and logs and shoots every milestone beat inside 480 s, the jeep cameo shot showing the driver at 10 m or nearer",
      "Input-only route scenarios route_m02_main and route_m02_service_lane each lose the chaser and reach the hide-out, with player-height shots",
      "Scenario gp_slice_m01_m02: a new game, M01 done, quit, continue, M02 done; state().progress holds both bests, the money of both fares and the bag flag"
    ],
    "deps": ["#13", "#12"]
  }
]
```
