# Goal prompt: the golden street

Paste the block below after `/goal` to restart the golden street run. Saved 2026-11-19 when the owner paused the run.

## Where it stopped (2026-11-19)
- Done and merged: P2-208, P2-245, P2-244 (map follow-ups); P2-135, P2-136, P2-137, P2-139 (the judge; passed its exam at the owner's 85 percent bar); P2-083 (material library), P2-121 (zoning map), P2-150 (asset intake), P2-143 (target board, PD-01 signed by the orchestrator in the owner's words), P2-146 (golden street brief, harness/design/GOLDEN_STREET.md), P2-154 (the 30 props, sources and licences), P2-260 (critic and owner scores count; Props page sorted by latest change).
- Next: P2-155 round 2 (attempt 2 started, no changes yet: branch task/P2-155-props-1-15; the critic's round 1 table is harness/reports/critic/P2-155_round1_cff2f30b.md, kept local; the task notes hold it too). Then P2-156, P2-256, P2-064, P2-076, P2-151, P2-157, P2-147, P2-158, P2-115, P2-013, P2-159 to P2-164, P2-140, P2-165.
- The judge changed after its passing exam: it sits one more exam before P2-165 (note on P2-165).
- Open notice for the owner: N34 (subway at the Red Fort: default, entry built but shut).

## The prompt

Kalesh golden street, unattended, until the golden street (the Red Fort crossing, PD-01) is in Anmol's hands for sign-off. Complete only when all of these are true and shown in the transcript:

Done before this run (2026-11-18): P2-208, P2-245, P2-244, P2-135, P2-136, P2-137, P2-139, P2-083, P2-121, P2-150, P2-143, P2-146, P2-154, P2-260. The changed judge sits one more exam before P2-165.
Every open dependency of P2-158 to P2-165 done and merged: props P2-155 and P2-156, vehicles P2-115, checks P2-064, P2-076, P2-151, P2-157, layout P2-147 and P2-158, dressing P2-013.
Golden street P2-159 to P2-164 done and merged: buildings, ground, kerbs, props, parked and moving traffic, people and sound, day, dusk and night, to the numbers in harness/design/GOLDEN_STREET.md; inside the M2 budgets (p95 frame under 12 ms, draw calls under 3,500) measured on this Mac.
P2-165 done: the look-judge's verdict on the street is written (final or not, with reasons); every finding fixed or listed with a fix task.
A red dashboard notice asks Anmol to walk, drive and sign the golden street, with eye-level shots in day, dusk and night, and the terminal tells him. Do NOT record his sign-off; when he signs: node harness/bin/task.mjs stagesignoff golden "<his exact words>".
If Anmol changes a target, scope or rule, his words in decisions.md replace the matching text above.

How to work:

Follow CLAUDE.md, its modes, decisions.md and knowledge.md. First read harness/state/GOAL_PROMPT.md "Where it stopped" and run node harness/bin/task.mjs status.
One builder plus one verifier at a time. Opus for builders and planners, Sonnet for verifiers and small mechanical work; the verifier joins only tasks that change what is seen or played.
Fable budget is spent: Fable only if Anmol raises the limit. A task that fails twice on Opus gets a root cause check and stays on Opus; a notice says when Fable would help.
The map is signed and locked: any road or block move goes to Anmol first as a notice with a recommended default.
Quality bar: FIDELITY_BAR.md and OWNER_EYE.md, a frame that sits next to Watch Dogs 2 or GTA V, in stylised B. Photos are references for kind and condition, not a copy list; owner and Google photos stay gitignored. Agents build simple and medium props in code as real meshes; Anmol gives only vehicles, the player and hero characters.
A zone becomes final only through the look-judge, judging the current stage's scope (later things are 'later', not fails). Builder self-scores never count; critic scores enter through node harness/bin/reality.mjs critic <report>. Redo scores wait for their zone; landmarks outside their zone task are stand-ins of their kind.
A fault that survives two fix rounds gets a root cause check before a third. No partial close with leftovers moved to a new task; list leftovers with a fix task.
Long checks run once at the end of a task; heavy checks share the heavy lock.
Launch every builder, verifier, director and editor with the unchanged output of node harness/bin/task.mjs brief <id> made just before launch.
Read every shot yourself at about 1600 px before showing it; keepshot.mjs for shots that move the game forward.
Never wait for Anmol; park changes to a known place, mission, story or the map as a notice with a recommended default.
One PR per task, merge commits only; never mention Claude or Anthropic in git. Record Anmol's messages first. Plain English, no em dashes. End every turn with node harness/bin/task.mjs status.
