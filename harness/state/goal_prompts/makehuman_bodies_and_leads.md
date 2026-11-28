# Goal prompt: MakeHuman bodies and the three leads

Saved 2026-11-29 for Anmol. To start: type `/goal ` and paste the text in the block below.

Order: P2-700 to P2-708, then P2-712, then P2-719, then P2-721 to P2-724 (decisions.md 2026-11-28 "MakeHuman scope").

```
Kalesh: run only the MakeHuman bodies, the two pieces the leads need, and the three leads, one builder at a time with a verifier, unattended. Complete only when all of these are true and shown in the transcript:

1. P2-700 to P2-708 merged in order: body intake of the 17 owner bodies, the first body in the crowd, all 17 bodies plus blends, the dress tool, skin, eyes, hair, Western wear set 1, the looks rules.
2. P2-712 merged (the garment authoring path in mh_dress.mjs --author, plus moustaches and beards), then P2-719 merged (head accessories rigid to the head bone).
3. P2-721 to P2-724 merged in order: Bittu, SI Meera Rana and Danny rebuilt on MakeHuman bodies (Tripo leads retired in P2-723), then the lead faces. Each lead's own pieces (Bittu's gamchha, Meera's uniform and holster, Danny's maroon jacket and gold chain) are made with the P2-712 authoring path inside that lead's task.
Each task above is done, or partial with a follow-up task that runs next.
4. Out of scope, do not start: P2-699, P2-709 to P2-711, P2-713 to P2-718, P2-720, P2-725, P2-375 and the rest of the queue. task.mjs next may print another task (for example RESUME P2-699): ignore it and start the next task of this list by hand. When P2-724 is merged, stop and post a dashboard notice with shots of the three leads (day and night) and of the crowd on the new bodies.

The dependencies are already set (P2-712 on P2-708, P2-719 on P2-712, P2-721 on P2-719; decisions.md 2026-11-28 "MakeHuman scope"). The bodies and packs are in assets_inbox/characters_raw/makehuman_2026-11-28/ (gitignored, main checkout only), so these tasks run in the main checkout. Plan: harness/state/plan_P2_makehuman_crowd.json.

How to work: follow CLAUDE.md. Mode ONE BUILDER AT A TIME PLUS ONE VERIFIER: one builder runs, every other task waits; when it reports, commit it as "(verifying)", snapshot it, spawn a Sonnet verifier with task.mjs brief --role verifier; on PASS merge (one PR per task, merge commit), on FAIL send it back. First run node harness/bin/task.mjs status and git status --short. Keep the dashboard list true: agents.mjs set at spawn, clear at merge. Opus for builders, Sonnet for verifiers. Builders time-boxed at 90 minutes; leftovers become a follow-up task that runs next. Launch every agent with the unchanged output of task.mjs brief made just before launch. Read every shot at about 1600 px before showing it; playcopy.mjs after visible merges. Record Anmol's messages first; a message about something broken becomes a priority 1 task. Never wait for Anmol. Never mention Claude or Anthropic in git. Plain English, no em dashes. End every turn with node harness/bin/task.mjs gate --final.
```
