# Goal prompt: MakeHuman bodies and the three leads

Saved 2026-11-29 for Anmol, updated after the motion test (Mixamo chosen). To start: type `/goal ` and paste the text in the block below.

Already merged: P2-700 (body intake), P2-701 (first body, hands fixed), P2-727 (motion test). Order now: P2-732, P2-728, P2-731, P2-702, P2-730, P2-703 to P2-708, P2-712, P2-719, P2-721 to P2-724 (decisions.md 2026-11-28 "MakeHuman scope" and 2026-11-29 "Mixamo is the one library").

```
Kalesh: run the MakeHuman bodies, the motion fixes, the two pieces the leads need, and the three leads, one builder at a time with a verifier, unattended. Complete only when all of these are true and shown in the transcript:

0. P2-732 merged (priority 1, owner 2026-11-29: tunnel lights light the walls but not the car, day or night; before and after shots of the car in a tunnel).
1. P2-728 merged (priority 1: foot_feel, foot_anim and lead_anim fail on main; find the merge that broke them and fix, keeping the owner's hand fix).
2. P2-731 merged (Mixamo on the MakeHuman body: shoulders sit too low; before and after shots).
3. P2-702 merged (all 17 bodies plus blends as crowd rows), then P2-730 merged (crowd playback life on Mixamo only: stroll speeds, several idles, eased blends, head and gaze layer).
4. P2-703 to P2-708 merged in order: the dress tool, skin, eyes, hair, Western wear set 1, the looks rules.
5. P2-712 merged (the garment authoring path in mh_dress.mjs --author, plus moustaches and beards), then P2-719 merged (head accessories rigid to the head bone).
6. P2-721 to P2-724 merged in order: Bittu, SI Meera Rana and Danny rebuilt on MakeHuman bodies (Tripo leads retired in P2-723), then the lead faces. Each lead's own pieces (Bittu's gamchha, Meera's uniform and holster, Danny's maroon jacket and gold chain) are made with the P2-712 authoring path inside that lead's task.
Each task above is done, or partial with a follow-up task that runs next.
7. Out of scope, do not start: P2-699, P2-709 to P2-711, P2-713 to P2-718, P2-720, P2-725, P2-726, P2-729, P2-375 and the rest of the queue. task.mjs next may print another task (for example RESUME P2-699): ignore it and start the next task of this list by hand. When P2-724 is merged, stop and post a dashboard notice with shots of the three leads (day and night) and of the crowd on the new bodies.

Motion: Mixamo is the one library for the crowd and the leads (owner 2026-11-29); never mix in clips from another library. The bodies and packs are in assets_inbox/characters_raw/makehuman_2026-11-28/ (gitignored, main checkout only), so these tasks run in the main checkout. Plan: harness/state/plan_P2_makehuman_crowd.json. Keep one or two progress shots (keepshot.mjs) of every character, motion or test model task, including the before shot of any fault the owner points out.

How to work: follow CLAUDE.md. Mode ONE BUILDER AT A TIME PLUS ONE VERIFIER: one builder runs, every other task waits; when it reports, commit it as "(verifying)", snapshot it, spawn a Sonnet verifier with task.mjs brief --role verifier; on PASS merge (one PR per task, merge commit), on FAIL send it back. First run node harness/bin/task.mjs status and git status --short. Keep the dashboard list true: agents.mjs set at spawn, clear at merge. Opus for builders, Sonnet for verifiers. Builders time-boxed at 90 minutes; leftovers become a follow-up task that runs next. Launch every agent with the unchanged output of task.mjs brief made just before launch. Read every shot at about 1600 px before showing it; playcopy.mjs after visible merges. Record Anmol's messages first; a message about something broken becomes a priority 1 task. Never wait for Anmol. Never mention Claude or Anthropic in git. Plain English, no em dashes. End every turn with node harness/bin/task.mjs gate --final.
```
