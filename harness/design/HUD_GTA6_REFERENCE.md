# Kalesh: GTA VI HUD and map reference

Written 2026-12-10. Purpose: the owner says our grey HUD does not feel like it takes reference from GTA VI. This note says what GTA VI does per screen area, what we do today, and what to change. It extends GAMEPLAY_TRACK.md section 5 and HUD.md. It does not replace them.

How sure are the facts? GTA VI came out 19 Nov 2026. Almost all public detail is from guide sites and pre-launch footage write-ups, and they disagree in places. Rockstar's own words are limited to one developer interview (TechRadar) and an accessibility support page. Anything marked UNCONFIRMED could not be checked in two sources. Motion timings are NOT published anywhere I could find: every timing in section 6 is our own proposal and is marked "ours".

"Our HUD today" means what HUD.md and GAMEPLAY_TRACK.md specify. I did not run the built grey HUD for this note, so the builder must check the built state against the table.

## 1 Summary

1. GTA VI draws far less than GTA V. The developer's line: the UI "should be there when you need it, but at the same time is not distracting" (TechRadar, Stuart Petri, VP of Art 2D/UI). Most of the screen "stays empty until the game decides you need information" (allthings.how).
2. Vitals (health, stamina, Focus) are top left and hidden until a value changes or a threat is near. This is the opposite of our "vitals under the minimap".
3. Top right holds the weapon, ammo, wanted stars and the police-knowledge icons. Stars change look with what police know.
4. Bottom left is the minimap with a route line and a live distance number. It is a navigation tool, not a radar.
5. Minimap and compass each have Off, Dynamic and On. Dynamic is the recommended first playthrough setting. A compass strip sits on the top edge and carries markers and a red and blue police tint.
6. How things work is taught by three layers: prompts floating in the world on the object, entry prompts bottom centre, and verb stacks along the right and bottom right edge. Each has its own setting.
7. Phone texts arrive as cards, even mid fight. Position is UNCONFIRMED.
8. The pause map opens from the pause menu, has a Map Index of 36 icon types that works as a one-category filter, fog on unvisited areas, a destination pin and labelled custom markers.
9. Every HUD group has its own switch (prompts, minimap, compass, ticker feed, combat info). One D-pad press shrinks the HUD.
10. Our biggest gaps: no compass strip, vitals in the wrong place, prompts only on objects (no right-edge verb stack, no bottom right group), no per-group HUD settings in the slice, and a minimap that hides rules differently from theirs.

## 2 Per corner table

| Corner | GTA VI | When shown | Our HUD today (plan) | Change for Kalesh |
|---|---|---|---|---|
| Top left | Health, stamina, Focus bars. Oxygen and O2 when swimming or diving. (allthings.how 30 Aug 2026; beebom 2026) | Hidden with no threat. Appear when a value changes. Focus when aiming. All three show while the weapon wheel is open. | Objective tracker (mission name, goal, sub line, timer). Vitals under the minimap, hidden after 8 s calm. | Keep the tracker top left only while a mission is active. Add a vitals group top left that fades in on change (see section 7 note). Decision for owner: move vitals top left, or keep them by the minimap. Proposal: top left, to match the player's reading order of GTA VI. |
| Top centre | Not a fixed home. Compass strip on the top edge when Compass is On or Dynamic. Mission text placement UNCONFIRMED. (ofzenandcomputing 20 Nov 2026; beatcopgame 2026) | Compass: Dynamic, so shown in context. Carries custom waypoint, mission marker, nearby shops and mission places, police tint red and blue while wanted. | Area reveal and new-goal banner top centre, 3 to 4 s. No compass. | Add a thin compass strip top centre (setting Off, Dynamic, On). Keep the area reveal and goal banner below it. Strip carries objective, waypoint, contacts, police. |
| Top right | Ammo count and weapon silhouette; wanted stars; police unit icons (officer, car, helicopter) under the stars; red circle icons for what police know (CCTV, face, clothes, weapon, vehicle). Weapon wheel opens on demand and also shows Cash and BUCKME (a status) icons. (allthings.how; beebom) | Stars only with a wanted level. Icons added as police learn. Weapon part: hide rule UNCONFIRMED. | Lal Batti beacons, weapon card (hides after 4 s calm), phone text cards, money on change. | Already close. Keep. Add the "what the police know" row as a refine row for the wanted system (already logged in GAMEPLAY_TRACK 5.1). Texts: keep top right, but see notifications in 6. |
| Bottom left | Minimap, GPS route, distance readout. Stays when other meters hide. Tints red in a manhunt. (allthings.how; ofzenandcomputing) | Dynamic: while driving, on missions, when an objective is set. Off by default on foot per one guide, UNCONFIRMED per another. | Minimap bottom left, rounded rectangle, vitals beneath, turn card above. | Keep the position. Add the distance readout and the search tint. Do not put vitals under it if vitals move top left. |
| Bottom centre | Vehicle entry prompts. Interaction prompts float at the interaction point (KNOCK, BAG). Subtitles are a separate text setting (Off, Small, Medium, Large). (allthings.how; nerdschalk) | Only in context. Entry prompt appears when a vehicle can be entered. | Subtitles bottom centre. Prompts on the object with a leader line, bottom centre fallback. | Keep. Add a separate "vehicle prompt" setting (Off, Dynamic, On). Subtitles stay clear of the entry prompt: stack subtitle above, prompt below. |
| Bottom right | "Bottom Right Prompts" group, On or Off. Example seen: "VIEW LIVESTREAM R3". On the map screen the prompts list what you can do (set destination, marker). (nerdschalk; allthings.how; beebom) | Only when the action is available. Count at once UNCONFIRMED. | Speed and fare meter bottom right. Cash on change. No context hint group. | Add a hint stack bottom right (section 3). Move speed and fare meter so they do not collide: speed bottom right only in a vehicle, hints sit above it. |
| Right edge | Context action verbs (SCOLD, PET, STUDY) stack along the edge when relevant. (allthings.how) | Only when a target allows them. | Up to 2 verbs per prompt, on the object. | Keep our 2 verb cap. Offer a right-edge list only when 2 or more verbs exist for a target, otherwise the prompt on the object is enough. |
| Centre | Weapon wheel (hold L1 or LB), Weapons and Items tabs on R1. Reticle and Focus effects when aiming. Damage Region Highlights and Threat Indicators are on by default and have switches. (consolepulse; nerdschalk) | Wheel on demand. Combat info on in combat. | Reticle, lock brackets, hostile chevrons, damage arcs. Weapon wheel is RELEASE. | Keep. Add switches for threat marks and damage arcs in HUD settings. |
| Unplaced | Text message cards, deed notifications (good, neutral, violent, psycho), karma icons, money. Placement UNCONFIRMED in every source. | Texts arrive in real time, including mid fight. | Cards top right, queued, never over a mission card. | Keep ours. Cards stay top right, below the wanted and weapon stack. |

## 3 Control hints bottom right

What is confirmed:
- There is a settings group called Prompts with these switches: Bottom Right Prompts (On), In-World Prompts (On), Prompt Visibility (slider shown at 7, range UNCONFIRMED; one guide says 1 to 10), Vehicle Prompt (Off, plus two other choices; one guide says Off, Dynamic, On), Mini Game UI. (nerdschalk, 2026; thedroidguy 2026)
- In-world prompts float on the object: KNOCK on a door, BAG on loot. Objects that have actions show a small mark (three dots per the planning notes). (allthings.how 30 Aug 2026; gamer.org 6 Oct 2026)
- Context verbs stack along the right edge (SCOLD, PET, STUDY in the footage). (allthings.how)
- The bottom right shows a button hint for the current mode, for example the livestream prompt, and on the map screen the available actions. (allthings.how; ofzenandcomputing)
- Post-launch review criticism: Kotaku (18 Nov 2026) called the controls clunky and said prompts "appear and disappear" and many buttons do something. Treat this as a warning about too many verbs.

UNCONFIRMED: how many hints show at once, how long they stay, the exact words, whether there is a tutorial pop-up system. No source gave timings or counts.

What Kalesh does (ours, proposals):
1. Two layers only. Layer A: prompt on the object (key glyph, verb, target name). Layer B: a hint stack bottom right for mode controls that are not tied to an object (in a vehicle: horn, handbrake, siren for a cop; in combat: aim, takedown; on the map: set waypoint, filter, close).
2. Hint stack shows at most 3 lines. Each line is a key glyph plus 1 to 3 words, in plain English with the Hindi word beside it where we have one.
3. A hint is "taught" on first use of a mode: it shows for 6 s the first 3 times, then only when the player is idle in that mode for 10 s or presses the help key. This is how new controls get learned without a tutorial screen. (all values ours)
4. Hints never show while a card, cutscene or subtitle line is up.
5. Settings: Bottom Right Prompts (Off, Dynamic, On), In-World Prompts (Off, On), Prompt Visibility (a 1 to 10 slider that scales opacity), Vehicle Prompt (Off, Dynamic, On). Same names as theirs are fine, they are plain words.
6. Test: with Dynamic, a calm walk on foot shows zero hint lines after 20 s. With On, the stack never exceeds 3 lines.

## 4 Minimap

Confirmed or reported by two or more sources:
- Position bottom left. Shape: a rounded rectangle is what the plan assumed from footage. Press write-ups say "3D satellite style with 3D building blocks" and contrast it with GTA V's flat circle. Exact shape UNCONFIRMED in the text sources.
- Rotation: UNCONFIRMED (no source says north up or heading up).
- Zoom: UNCONFIRMED. One guide says D-pad Down cycles the minimap size (expand then shrink). Another says the radar toggles between 3D and 2D, a third source says that claim was corrected. Treat the 2D and 3D toggle as UNRESOLVED.
- Route: a pink GPS line with a distance number counting down. (ofzenandcomputing 20 Nov 2026; beebom 19 Nov 2026)
- Contents: mission objectives, shops, garages, points of interest. Markers sit on building entrances. (ofzenandcomputing)
- Police: a red search area in place of single police blips. One source says on the minimap, another says only the compass tints. UNRESOLVED. (allthings.how; techwiser; beatcopgame)
- Display modes: Minimap and Compass each Off, Dynamic, On. Dynamic shows the minimap while driving, in missions and when an objective is set, and hides it near the safehouse. On-foot behaviour is UNCONFIRMED (one guide says off by default on foot, called up with the D-pad). First launch asks the player to pick a navigation style. Presets named: Minimap (Dynamic), Minimap and Compass (Dynamic), Minimap Always On.
- Health and armour bars: not on the minimap. Vitals are top left. (beebom)
- Vehicle vs foot: not described beyond visibility.
- Developer: the minimap is one of the heritage items kept, next to Pricedown, wanted stars and the Wasted screen. A D-pad press minimises the HUD. (TechRadar)

Kalesh decisions (ours):
- Rounded rectangle, bottom left, north up on foot, heading up in a vehicle (HUD.md stands).
- Route line plus a distance number on the minimap edge. Marigold line, not pink.
- Dynamic default: shown in a vehicle, on a mission or with a target. On foot, calm, no target: hides after 8 s. A peek key shows it for 5 s. (GAMEPLAY_TRACK 5.2, kept.)
- Minimap tints in a police search (ours: the red and blue rim stays too).
- Compass strip is added as a separate top element (section 2).
- Test: with a target set, the minimap is visible on foot after 60 s. With no target, it is hidden 8 s after the last wake event.

## 5 Map screen for exploring

Confirmed or reported:
- Opens from the pause menu, or the touchpad on PS5, Menu on Xbox. (beebom 19 Nov 2026)
- Cursor moves over icons or spots. Select Set Destination (X on PS5, A on Xbox). Then close the map and a route line shows on the minimap with the distance. (beebom)
- Quick waypoint without the full map: one guide says D-pad quick select then R3. UNCONFIRMED (single source).
- Map Index: opens with D-pad Right on the map (magicgameworld, single source). Groups icons into categories. Selecting a category shows only those pins. About 36 icon types including Destination, ATM, collectibles, vehicles, weapons, 31 train stations. (ofzenandcomputing 24 Nov 2026)
- Fog: unvisited areas black until travelled. Some areas locked by story. (ofzenandcomputing)
- Custom markers with a name the player types. (ofzenandcomputing)
- Search bar for places: reported only for a fan interactive map site, so NOT confirmed for the in-game map.
- Zoom, rotation, marker filters: one summary says the map offers them, no detail. Zoom levels UNCONFIRMED.
- Info cards, photos on pins: not mentioned in any source. UNCONFIRMED.
- Fast travel: taxis (RydeMe, Paradise Taxi), buses, trains and a boat exist as vehicles. Not confirmed as a map screen action.
- Prompts: map actions are shown bottom right.
- Points of interest on the compass and minimap appear as you get close.

Kalesh decisions (ours, mostly from GAMEPLAY_TRACK 5.4, plus):
1. North up always. 3 zoom steps, pan limited to the map.
2. Legend rows are filters. Each row has "only this". At most 6 categories in the slice.
3. Click or select anywhere to set a waypoint. Select it again to clear. A "route to next mission" button is the quick choice.
4. Closed districts shown as closed with a story reason, not hidden. We do not use fog. (GAME.md progression.)
5. Add a place card: selecting a pin shows a small card with the place name in two scripts, one line of what it is, distance from you, and "Set route". This is our own idea since no GTA VI source describes cards. Cost S.
6. Bottom right hint stack on the map: Select, Set route, Filter, Back. Max 4 lines on this screen.
7. Test: from the pause menu, a waypoint can be set in 3 inputs or fewer, and the minimap shows the route within 1 s.

## 6 Motion rules

Published GTA VI timings: none found. Every number below is ours. Sources only confirm that elements appear and disappear by context, "when you need it".

1. Nothing pops. Every HUD element fades or slides in over 200 ms ease out and leaves over 160 ms ease in, slide 12 to 16 px. (HUD.md stands.)
2. Calm rule: after 8 s with no damage, no prompt, no target and no mission step change, vitals and weapon card fade out. The minimap follows the Dynamic rule (section 4).
3. Wake rule: damage, a threat, a new target or a key press brings the relevant group back in one frame start, fade in 120 ms (faster than the calm exit, so the player never waits to see danger).
4. One group at a time moves. Do not start a new slide while a card is mid-slide in the same corner: queue it behind the first (max wait 400 ms).
5. Groups are separate: vitals, weapon, wanted, minimap, compass, prompts, notifications, objective. Each can be Off, Dynamic or On in settings, and each has its own timer.
6. The HUD never covers the centre third of the screen except the reticle and a prompt on an object.
7. One press (our key: H) minimises the HUD to minimap plus compass only. A second press shows everything. A third hides all but vital alerts. (TechRadar confirms the one-press minimise on the D-pad; our three-state cycle is ours.)
8. Numbers ease: speed 120 ms, cash count 600 ms. (HUD.md stands.)
9. Text on the HUD has a set safe margin: 3 percent of screen width at the sides, 5 percent top and bottom (ours).
10. Reduced motion: fades only, no slides. Prompt Visibility scales opacity, not size.
11. Tests (headless layout plus a frame check): at rest on foot after 10 s only the objective tracker (if a mission is on) and the compass show. Hit the player: the vitals group is visible within 2 frames. Count of simultaneously visible groups in a calm walk is 2 or fewer.

## 7 What we do NOT copy

- Their colours: pink route, pink health, purple Focus bar, cyan custom waypoint. Our colours stay ours: marigold, and the louder filmi look from the owner's November answers (bold tints, Devanagari titles, high contrast).
- The Pricedown font, the GTA logo, the "WASTED" and "BUSTED" art, the six-star icons, the BUCKME and karma icons, any real brand or app.
- Their exact art: the 3D satellite minimap. We use a 2D grey-then-filmi road map.
- Their features that do not fit our slice: a six-star system, the criminal profile icons (logged as LATER), an in-hand phone animation, a character relationship icon.
- Their weak points: too many verbs and prompts that "appear and disappear" (Kotaku). Our cap is 2 verbs per prompt and 3 hint lines.
- We take layout conventions and behaviour: what lives in which corner, Dynamic visibility, per-group switches, one-press minimise, route line with distance, filterable map index.

Note on the vitals decision. GAMEPLAY_TRACK 5.1 chose "vitals under the minimap" so there is one place to look. GTA VI puts them top left, hidden until needed. If vitals hide when full, the place matters less. The owner should choose at the next playtest. Proposal: top left under the objective tracker, same fade rules.

## Gaps summary (plan and build vs GTA VI)

| Corner | Gap |
|---|---|
| Top left | Vitals are under the minimap, not here. Objective tracker is here, GTA VI has no always-on objective text there (UNCONFIRMED). |
| Top centre | No compass strip. |
| Top right | No police-knowledge row (logged LATER). Otherwise matches. |
| Bottom left | No distance readout yet. No search tint (refine row). Vitals sit here, which GTA VI does not do. |
| Bottom centre | Matches. No separate vehicle prompt setting. |
| Bottom right | No hint stack. Speed and fare meter use this corner alone. |
| Right edge | No verb stack (we cap at 2 verbs, by choice). |
| Settings | No per-group Off, Dynamic, On in the slice (HUD.md has it in RELEASE except a few). GTA VI has Prompts, Minimap, Compass, Ticker Feed, Combat info switches, text size (4 steps) and subtitle size (Off, Small, Medium, Large). |
| Motion | Our rules exist (HUD.md) but have no test that counts visible groups in calm play. |

## 8 Sources

All fetched 2026-12-10. Most are fan or guide sites. Weight by that.

1. TechRadar, GTA 6 dev says Rockstar evolved the HUD (Stuart Petri quote, heritage items, D-pad minimise). https://www.techradar.com/gaming/gta-6-dev-says-rockstar-evolved-the-hud-by-pushing-the-design-language-forward-keeping-the-player-immersed-while-keeping-the-heritage-of-gta-the-game-is-what-matters-most-and-the-ui-is-there-to-serve-that-experience (2026, strongest source: developer words)
2. Rockstar Support, Grand Theft Auto VI Accessibility Features. https://support.rockstargames.com/articles/5g5CmDTne3WcpK7nsWsMR8/grand-theft-auto-vi-accessibility-features (2026; only the search summary was read, the body did not load; UNCONFIRMED details)
3. allthings.how, HUD icons and meters from the Extended Look (30 Aug 2026, pre-launch footage). https://allthings.how/gta-6-hud-icons-and-meters-explained-extended-look/
4. NerdsChalk, GTA VI UI settings (2026). https://nerdschalk.com/grand-theft-auto-vi-ui-settings/
5. ofzenandcomputing, navigation experience and minimap options (20 Nov 2026). https://www.ofzenandcomputing.com/gta-6-navigation-experience-explained-all-minimap-options/
6. ofzenandcomputing, map, icon meanings, fog, index (24 Nov 2026). https://www.ofzenandcomputing.com/gta-6-map-full-interactive-map-all-locations-icon-meanings/
7. beebom, how to set and track waypoints (19 Nov 2026). https://beebom.com/how-to-set-and-track-waypoints-in-gta-6/
8. beebom, HUD and UI icons (2026, pre-launch). https://beebom.com/gta-6-icons-meters-meanings-explained/
9. beatcopgame, minimap and compass guide (2026). https://beatcopgame.com/gta-6-minimap-and-compass-navigation-experience-guide/
10. gamer.org, HUD icons and minimap options (6 Oct 2026, pre-launch). https://www.gamer.org/gta-6-hud-icons-minimap-explained/
11. Search summaries only (not opened): thedroidguy UI settings (2026), consolepulse settings guide, vulkk settings and accessibility guide (25 Nov 2026, page returned 403), magicgameworld map index, techwiser minimap, playhub controls, Engadget "20+ things in the Extended Look", pcguide interactive map.
12. Kotaku review (18 Nov 2026) and VGC review (Nov 2026), as already cited in GAMEPLAY_TRACK.md 5.6.
13. Creative Bloq, how the interface kept the Pricedown font (2026): page text was cut off, so nothing from it is used except the caption (kept the font and design, developed subtly).

Not found anywhere: slide or fade timings, the exact pixel size of the minimap, the count and dwell time of hints, mission objective text placement, phone text position. Do not state these as fact. A builder with the game could measure them in a screen recording if the owner wants exact numbers.

## Owner direction 2026-12-10: match GTA VI closely, captions in Hinglish only

Anmol: "it still doesnt have hud and thes corner graphics and maps like gta 6 ... just straight up copy paste how gta 6 has it ... we'll have captions in hinglish only". His three reference images are in `harness/design/reference/hud_owner_2026-12-10/`. The grey HUD is no longer enough: the final look is built now, as close to these as we can, with our own drawn icons and fonts we are allowed to ship (no Rockstar logo, no Pricedown font, no copied image files).

What the images show, to build one to one:

- **Captions** (`caption_and_prompt.png`): bottom centre, plain white sans in sentence case, no box or panel behind, a soft dark shadow only, one line where it fits. No speaker colour bar. Captions are Hinglish only (Hindi words in Latin letters mixed with English, the way people in Delhi text). No English-only or Devanagari caption track.
- **Button prompt** (same image): sits in the world beside the person or object, not at the screen edge. A white ring with the button glyph inside, then the action in white condensed bold capitals ("OPEN FOR LUCIA" style: verb plus who). No panel.
- **Minimap** (`minimap_day_night.png`): a rounded rectangle, heading up, the player arrow in a small dark disc near the bottom centre. The panel is see-through and frosted: light grey by day, dark navy and violet by night, changing with the time of day. The route is a thick glowing line that fades out toward the player; the destination is a filled dot on the map edge, waypoints are small white dots. North is a small lettered disc on the edge. Distance to the goal sits top left in small white text (km for us).
- **Wanted and weapon** (`wanted_ammo_weapon.png`): top right. A row of stars, filled white for the current level, dim grey for the rest. Under it, round dark red chips with white icons for what the police know (seen by witnesses, clothes, face, vehicle). Under that, ammo in the clip and in reserve in a heavy stencil style number, then a clean side view of the weapon. Bright white on the world with a soft shadow, no panel.

What is wrong today (Anmol, same day): "in ouor captions u added some backgorund trnasluent bg and font looks weird too or maybe too big map is too dakr in day and night mode not a soft looks like how i shared now".

- Captions: take away the translucent background panel. The font reads wrong and too big: use a clean plain sans, smaller, as in the image.
- Minimap: too dark both by day and by night. It must be the soft, frosted, see-through panel of the image (light grey by day, soft navy and violet by night), never a dark block.
