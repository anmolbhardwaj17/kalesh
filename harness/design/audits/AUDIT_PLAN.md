# Audit plan: every finding of the two audits, mapped to work

Written 2026-11-15 by the planner. Inputs: `2026-11-15_SYSTEM_AUDIT.md` (S1 to S25), `2026-11-15_REEL_AUDIT.md` (R1 to R27, sections A to D) and `2026-11-15_REEL_OWNER_FEEDBACK.md`. Anmol approved doing everything both audits recommend, in the right order, nothing skipped.

How to read this file: the "Queue" column is the position the task takes in `task.mjs next` today (1 is first). Bugs of the same priority run first by the tool's rule, so P2-108 and P2-118 come before the rest. Tasks P2-124 to P2-182 are new; P2-183 (fly mode) was added at the owner's request through the orchestrator at the same time.

## Owner decisions (only Anmol can make these)

None of these blocks the start of the plan. Each has a default the system uses if he has not answered by the time the work reaches it; the default is recorded in decisions.md when used, and his answer replaces it.

| # | Decision | Recommended default | What it blocks |
|---|---|---|---|
| 1 | Golden street location | One 150 m stretch of the CP Inner Circle with its colonnade, parking and the Central Park edge. Options in GOLDEN_STREET.md (P2-146). | The layout study P2-158 (it starts on the default) |
| 2 | The Watch Dogs 2 and GTA V frames he likes, and signing 6 to 9 target frames | The 6 to 9 frames recommended by P2-144, marked "default, not signed" | Signed targets for the golden street gate P2-165 (the judge uses the default until he signs) |
| 3 | Reference board for reels: 20 to 30 frames and 5 or 6 clips he likes | The default set from P2-177, marked unsigned | The reel critic's reference P2-178 |
| 4 | Reels per week | Three a week, from a weekly slate of three ideas he ticks | Cadence in P2-181 (stays off until he approves one reel) |
| 5 | A music folder with a few tracks per mood | None can be faked: a licensed stand-in is used for internal cuts, marked not for posting | Posting the first reel P2-180 |
| 6 | The one line per reel | He picks from three plain first-person lines; the first is used for drafts | Final cut of each reel |
| 7 | Whether poster characters ever sit on game footage | No: the poster is the cover and end card only | Relevance rules in P2-167 and P2-176 |
| 8 | Title card length | About 1.2 s wordmark end card | End card in P2-170 |
| 9 | Whether "built with AI agents" is part of his public voice | No, not in reels or captions until he says so | Rulebook line in P2-167 |
| 10 | Phone check of text sizes | Lines 2 and 3 at 26 px, line 1 unchanged | Locking the text system in P2-170 |
| 11 | Wordmark on pure black (an image he makes) | Key the existing wordmark with a tighter key | End card quality in P2-170 |
| 12 | Cut pieces at 2048 px or taller for fully graphic collage reels | No collage reels until supplied | Collage reels only |
| 13 | Twitter music rights | Twitter versions post without baked music unless the track's rights allow it | Twitter versions in P2-173 |
| 14 | First reel subject | The satellite to street dive at India Gate (a map story, allowed before the golden street); alternative: wait and film the golden street | P2-180 |
| 15 | How much reel review to delegate after the first five | He approves every reel for the first five | Release flow after five reels |
| 16 | Weekly cap on asset cards | One sitting a week, up to 15 cards | P2-153 |
| 17 | The restated honest ceiling (close to Watch Dogs 2 in the best areas at the best time of day, less in the average street, not GTA V density) | Shown on the honest page as the working ceiling until the golden street measures otherwise | Nothing; he can reject it at any time |

## Order and why

1. **Broken first.** P2-108 (now the perf window, S20) and P2-118 (mouse look while driving) are bugs. In flight: P2-084 (benchmark board) and P2-083 step 2 (material library). Fly mode P2-183 comes right after P2-084, at the owner's word, because every later review uses it.
2. **Rules reach every worker** (first change 1): P2-124, P2-125, P2-126, P2-127, P2-128.
3. **Done means done** (first change 2): P2-129, P2-130, P2-131, then the related task.mjs tooling P2-114, P2-097, and P2-132.
4. **An honest judge** (first change 3): P2-133, P2-134, P2-135, P2-136, P2-137, P2-138, P2-139, P2-140, P2-141, P2-142.
5. **Golden street setup and target board** (first change 4): P2-143, P2-144, P2-145, P2-146, P2-147.
6. **Real assets through one door** (first change 5): P2-148 to P2-153, P2-115, P2-154 to P2-156.
7. **The checks the golden street must pass**: P2-064, P2-076, P2-121, P2-013, P2-157.
8. **The golden street itself**: P2-158 to P2-165, then the replan P2-166 (after the map audit P2-123).
9. **The rest**: the reel system P2-167 to P2-182 (D order), the map base tasks P2-113, P2-079, P2-080, then every finishing task held behind the golden street gate.

Why this order: the audit's point is that more instance fixes on a system that cannot judge or deliver rules keep producing 5 to 7 out of 10. So the tools that carry rules, close tasks honestly and judge independently come first; then the target and the assets; then one street proves the recipe and gives the cost; then everything else is planned from that cost. Reel fixes are system fixes too, but the owner set the order with the five game changes first; after the weekly reset, if two builders are allowed, the reel group can run in a second lane (it touches only reel code, the reel folder and the dashboard).

Usage saver note: the look-judge's exam and first runs (P2-136, P2-139) and the reel critic exam (P2-178) are written to run after the weekly reset. Tasks tagged Fable (P2-121, P2-163) run on Opus or wait, as the orchestrator decides under the usage saver.

## System audit map

| Finding | What will change | Tasks | Queue | Status |
|---|---|---|---|---|
| S1 World of code boxes, no real asset source | Asset library with allowed sources per class, registry consolidation, intake gate, bake refuses placeholders in final zones, first 30 golden street props as real meshes, the rest in batch 2. P2-110 (code kit) is skipped as superseded | P2-148, P2-149, P2-150, P2-151, P2-154, P2-155, P2-156, P2-036 (rewritten), P2-110 skipped | 32 to 41, 88 | planned |
| S2 No picture target, two written targets disagree | Target board signed frame by frame, candidate frames for the owner, STYLE_BIBLE cut down and reconciled with FIDELITY_BAR, honest ceiling restored | P2-143, P2-144, P2-145, P2-127, P2-084 (edited) | 3, 9, 27 to 29 | planned |
| S3 Wide before deep | Zone states blockout or final; golden street study, build, props, life, light, gate; finishing work elsewhere held behind the gate (28 tasks got the dep); replan from measured cost | P2-138, P2-146, P2-158 to P2-165, P2-166, deps on P2-165 | 22, 30, 47 to 54, 83 | planned |
| S4 No life | Golden street includes parked and moving vehicles, people and ambient sound as seeds of P3; planner checks every phase for something new to play | P2-161, P2-162, P2-125, P2-166, P3-001 (note), P2-055 (reuses them) | 7, 50, 51 | planned |
| S5 Done does not mean done | Partial state with a per-lane limit, the 13 partials marked, gate fails on open partials; dependencies enforced | P2-129, P2-130 | 11, 12 | planned |
| S6 Owner tasks have almost no acceptance | Acceptance templates by type, attached by the tool, applied to every open task; weak lines of P2-083, P2-108 and P2-118 replaced today | P2-131, edits to P2-083, P2-108, P2-118 | 13 | planned |
| S7 Owner messages replaced the plan | Inbox triage into four kinds, shown on the dashboard | P2-134 | 18 | planned |
| S8 Judges not independent, not calibrated, in economy mode | Walk shots, the look-judge agent with a blind packet, its entrance exam, scores only from independent judges, the low usage look line replaced by the zone judge pattern; per-task Sonnet critics P2-051, P2-059, P2-060, P2-061 skipped; P2-040 and the later critic tasks edited | P2-135, P2-136, P2-137, P2-139, P2-128, P2-040, P7-001, P8-001, P11-001, P14-008 | 10, 19 to 23 | planned |
| S9 Rules are prose, checks never built | Rule registry with a check id per rule and a not-enforced list; the cheap checks wired into bake and quick; world logic and z-fighting checks kept in the queue before the golden street | P2-124, P2-157, P2-064, P2-076, P2-083 (edited) | 6, 42, 43, 46 | planned |
| S10 Rules do not reach workers | Generated briefs with a capped digest and a launch hook; agent files rewritten; severity rule conflict fixed | P2-126, P2-125 | 7, 8 | planned |
| S11 A complaint becomes a document, never a test | Complaint ledger with classes, permanent views, a repeat counter and an automatic bug on the check when a class repeats | P2-133, P2-134 | 17, 18 | planned |
| S12 Promises not tracked | Promises list in task.mjs, inbox-ack refuses unbacked promises, backfill of 215, 254, 273, shown on the honest page | P2-132, P2-141 | 16, 25 | planned |
| S13 Map engineering is strong | Keep, no change. Reason: the lane model, repeatable bakes, repair rules, one coordinate system and the test harness are the hard base the old game failed at; the audit says do not rebuild any of it | none | none | keep |
| S14 What gets built where comes from tags | District zoning becomes a district bible as data with blend belts and a zone-fit check over buildings, props and plants | P2-121 (edited) | 44 | planned |
| S15 Knowledge of the place arrives late | Start gate for area and landmark tasks; facts files from studies feed the zone-fit check | P2-147, P2-121 (edited), P2-158 | 31, 47 | planned |
| S16 Renderer held to a lean path | Render A/B on the golden street priced in ms, budgets re-signed; material library made a bake gate; renderer limits reopened in the bible | P2-163, P2-083 (edited), P2-145, P2-057 (dep) | 5, 29, 52 | planned |
| S17 Props page is a list, not a gate | Library scores link to placement; only independent scores count; clone and pattern check; recipes with variety | P2-137, P2-151, P2-135, P2-013 (edited), P2-160 | 19, 21, 35, 45, 49 | planned |
| S18 Owner is the art department, time not protected | Asset contract per kind proven by a sample, uploads checked on arrival, sittings with a weekly cap; art card tasks depend on the contracts | P2-152, P2-153, P2-008 and P2-011 (deps), P2-071 (dep) | 36, 37 | planned |
| S19 Reel engine built before one reel was approved | The reel plan (R items below); reels film final zones only, process and map stories allowed before | P2-167 to P2-182 | 56 to 71 | planned |
| S20 Machine overloaded, numbers corrupted | Perf window with a load gate and a same-run reference (P2-108 rewritten); process registry and reaper | P2-108, P2-142 | 1, 26 | planned |
| S21 Memory outgrew its limits | Consolidation to 12 KB; size checks that hold new work; modes in one settings file | P2-127, P2-128 | 9, 10 | planned |
| S22 Usage goes into rounds | A new approach is required after one failed round | P2-130 | 12 | planned |
| S23 Owner sees raw work in progress | Two feeds; play copy map marks final and blockout | P2-140 | 24 | planned |
| S24 Expectations drifted, scores overstate | Honest status page; judge scores are comparisons; ceiling restored in decisions; planner updates it at each gate | P2-141, P2-136, P2-127, P2-125 | 7, 9, 20, 25 | planned |
| S25 Results have no place to live | Audits and Answers page | P2-141 | 25 | planned |

### Target system (13 points)

| Point | Tasks |
|---|---|
| 1 One picture of the goal | P2-143, P2-144 |
| 2 Two states for every place | P2-138, P2-151 |
| 3 One street first | P2-146, P2-158 to P2-165, P2-166 |
| 4 Real assets through one door | P2-148 to P2-156, P2-036 |
| 5 District bible above the map data | P2-121 |
| 6 Rules are rows with checks | P2-124, P2-157 |
| 7 Independent art director | P2-135, P2-136, P2-139 |
| 8 Briefs are generated | P2-126, P2-125 |
| 9 Done means done | P2-129, P2-130 |
| 10 Your note is a failed test | P2-133, P2-134 |
| 11 Two feeds | P2-140 |
| 12 A quiet machine | P2-142, P2-108 |
| 13 Honest words | P2-141, P2-132 |

### The first 5 changes

| Change | Tasks |
|---|---|
| 1 Rules reach every worker (brief, agent files, severity conflict, low usage look line, consolidation) | P2-126, P2-125, P2-128, P2-127, P2-124 |
| 2 Fix done (partial, deps, templates, mark the 13) | P2-129, P2-130, P2-131 |
| 3 Honest judge (agent, exam from 13 to 15 Nov, two feeds, ledger) | P2-136, P2-139, P2-140, P2-133 |
| 4 Golden street and target frames (blockout marked everywhere, finishing held) | P2-146, P2-143, P2-144, P2-138, P2-158 to P2-165, deps on P2-165 |
| 5 Real assets (library, intake, P2-110 replaced, 30 props, licences) | P2-148 to P2-156, P2-110 skipped |

"What not to do while these land" (no new rule files, no new area passes, no wider map, no zoning task with only "bake green"): area passes and finishing tasks depend on P2-165; P2-121 has real acceptance; new rules go into the registry, not new files.

## Reel audit map

| Finding | What will change | Tasks | Queue | Status |
|---|---|---|---|---|
| R1 Process never ran end to end | Release only with every chain output saved, else labelled machinery test; first reel runs the full chain | P2-179, P2-180 | 68, 69 | planned |
| R2 No brief | brief.json required before the plan; relevance checked against it | P2-170, P2-176 | 59, 65 | planned |
| R3 Weak idea, hook too late | One line on screen by 0.5 s; first reel is a satellite to game story; first frame check | P2-167, P2-174, P2-180 | 56, 63, 69 | planned |
| R4 Rulebooks contradict | One rulebook with a never list and a replace-not-add rule | P2-167 | 56 | planned |
| R5 Director composes blind | Scout with framing numbers before any render; plan lint | P2-171 | 60 | planned |
| R6 Self-review | Makers never score; separate reel critic with an exam | P2-167, P2-178 | 56, 67 | planned |
| R7 References are theatre | Local reference board the owner approves once | P2-177 | 66 | planned |
| R8 Five angles is the slideshow | Line through the reel stated in the plan; angle sameness check | P2-167, P2-174 | 56, 63 | planned |
| R9 No motion blur, 60 fps | 240 fps blended to 30 fps delivery | P2-172 | 61 | planned |
| R10 Rig cannot follow | Follow mode on a vehicle or person, after golden street life exists | P2-182 | 71 | planned |
| R11 First frame is the worst | First frame chosen in the plan and checked; no text across a cut | P2-167, P2-174, P2-176 | 56, 63, 65 | planned |
| R12 Metronome edit | Shot length spread check; title capped about 1.2 s; end on the best frame | P2-174, P2-170 | 59, 63 | planned |
| R13 Fake slow motion, zoom creep | Removed from the engine; repeated frame check | P2-168, P2-174 | 57, 63 | planned |
| R14 Slideshow detector detects nothing | stillnessOf replaced by structural checks calibrated on the rejected reels | P2-174 | 63 | planned |
| R15 Collage layer built for the rejected look | Border and default shadow deleted; poster as cover and end card; graphic collage needs 2048 px pieces (owner decision 12) | P2-168, P2-170, P2-176 | 57, 59, 65 | planned |
| R16 No safe area check | Safe rectangle per platform in preflight | P2-174 | 63 | planned |
| R17 Text too small, wordmark unused | 26 px default, wordmark end card, request for the wordmark on black (owner decisions 10, 11) | P2-170 | 59 | planned |
| R18 Old engine draws the rejected style, no text lint | reel.mjs plates only; text lint with a banned list | P2-168, P2-176 | 57, 65 | planned |
| R19 No music, no beat map | Beat map tool, sync note, music folder (owner decision 5), Twitter rights rule | P2-173 | 62 | planned |
| R20 Sound design dropped | Audio layers and J and L cuts in edit.json | P2-169 | 58 | planned |
| R21 Footage is the ceiling | Reel-ready list and ban list; reels film final zones; the golden street raises the footage; world edge task P2-039 stays in the plan | P2-175, P2-167, P2-165, P2-039 | 54, 56, 64, 89 | planned |
| R22 Two engines, stale docs | One path; ARCHITECTURE.md and briefs updated; cover and caption from motion.mjs | P2-168, P2-170 | 57, 59 | planned |
| R23 Nothing creative saved | Tracked harness/reels/<id>/ folder; owner feedback moved there | P2-170 | 59 | planned |
| R24 Edit file can lie | Cuts derived from plate layers; rules in preflight | P2-170, P2-174, P2-176 | 59, 63, 65 | planned |
| R25 No gate, drafts reach the owner | Preflight, critic, owner in order; DRAFT stamp; two feeds | P2-179, P2-140 | 24, 68 | planned |
| R26 Daily not supportable | Ledger with sameness checks; three a week from a weekly slate | P2-181, P2-176 | 65, 70 | planned |
| R27 Nothing learned from posting | Ledger fields for views, holds and shares | P2-181 | 70 | planned |
| Smaller notes (cover grid, loop, Magnuvo licence, real image credits, landscape scouts) | Cover inside 1080 by 1440; end card; Magnuvo out of public posts; credits kept as they are (no change); scouts in both shapes | P2-170, P2-167, P2-171 | 56, 59, 60 | planned |
| Section C roles and steps | Director and editor briefs, critic agent, producer step in the loop; steps 1 to 10 map to slate, brief, scout, plan, plates, edit, preflight, critic, owner, ledger | P2-167, P2-178, P2-181, P2-170, P2-171, P2-172, P2-169, P2-173, P2-174, P2-176, P2-179 | 56 to 70 | planned |
| Section C automated checks table | Every row is in preflight 1 or 2 | P2-174, P2-176 | 63, 65 | planned |
| D1 Stop making reels until steps 2 to 6 are done | Decision 2026-11-15; the first reel P2-180 depends on the rulebook, engine, scout, blur, preflight and critic tasks | P2-180 deps | 69 | decided |
| D2 One rulebook | P2-167 | 56 | planned |
| D3 Clean the engine | P2-168, P2-169, P2-170 | 57 to 59 | planned |
| D4 Scout with numbers, motion blur | P2-171, P2-172 | 60, 61 | planned |
| D5 Preflight | P2-174, P2-176 | 63, 65 | planned |
| D6 Owner: one track and one line | Owner decisions 5 and 6 | none | owner |
| D7 One reel that is not five angles | P2-180 | 69 | planned |
| D8 Run the full chain once | P2-180 | 69 | planned |
| D9 Ledger, slate, three a week after one approval | P2-181 | 70 | planned |

The owner feedback file (2026-11-15_REEL_OWNER_FEEDBACK.md) is the evidence the reel audit used; every reel ask in it is covered by an R item above. Two game asks in it are outside the reel system and already in the plan: tall banner posters on corporate buildings (P2-093 billboards) and the shiny night road (fixed in P2-105, re-checked by the sheen check in P2-164).

## Existing tasks changed

| Task | Change |
|---|---|
| P2-084 | Desc and acceptance: stable formats for the registry, ledger, exam and target board that build on it; critic briefs never hold builder shots |
| P2-083 | Acceptance: bake and quick gate, perf numbers, close range shots; open for step 2 (orchestrator note) |
| P2-121 | District bible fields, zone-fit over props and plants, facts files, zones.json |
| P2-108 | Rewritten as the perf window (S20) |
| P2-118 | Camera acceptance added |
| P2-115 | Priority 1, part of the intake gate, deps P2-150 |
| P2-013 | Priority 1, the prop recipe system on library ids with variety, deps P2-148 |
| P2-036 | Rewritten as asset library batch 2 (the rest of the P2-110 scope and its own kinds), deps P2-156, P2-165, P2-013 |
| P2-040, P7-001, P8-001, P11-001, P14-008 | Judged by the look-judge on walk shots against the target board |
| P2-001 | Approved references per light come from the golden street, dep P2-165 |
| P2-057, P2-053, P2-055, P2-008, P2-011, P2-071 | Deps on the render A/B, material library, golden street, asset contracts and upload checks |
| 28 finishing and area tasks (P2-014, 015, 016, 019, 020, 022, 023, 024, 029, 030, 031, 044, 047, 055, 058, 085, 086, 087, 088, 091, 092, 093, 094, 101, 102, 111, 112, 116) | Dep on the golden street gate P2-165, with a note |
| Skipped | P2-110 (asset library), P2-051, P2-059, P2-060, P2-061 (look-judge) |

## Not mapped

Nothing is unmapped. One judgement call to note: the 13 legacy partial tasks are shown as debt and gate the phase, but do not count against the new one-partial-per-lane limit, because their follow-ups are held behind the golden street gate; counting them would stop all look work, including the golden street.
