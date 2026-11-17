# Brief launch check: the two changes for Anmol to approve (P2-126)

P2-126 built `task.mjs brief <id>` and the launch check `harness/bin/briefcheck.mjs`. Two small changes switch them on. They touch the project rules and `.claude/`, which idle-slot work may not edit, so they wait for your yes. Nothing else changes until then: briefs can already be made by hand, and the check can already be run on a prompt file.

## 1. The hook entry in `.claude/settings.json`

Add this object to the `"PreToolUse"` list, next to the existing `guard.mjs` entry (the same shape: `command` plus `args`):

```json
{
  "matcher": "Agent|Task",
  "hooks": [
    {
      "type": "command",
      "command": "node",
      "args": [
        "${CLAUDE_PROJECT_DIR}/harness/bin/briefcheck.mjs"
      ],
      "timeout": 10
    }
  ]
}
```

What it does: on every Agent launch of a `builder`, `verifier`, `director` or `editor`, it reads the prompt and refuses the launch (exit 2, the reason goes back to the orchestrator) when:
- the prompt has no `BRIEF STAMP` line from `task.mjs brief`;
- the stamp was made for another role (a builder brief used for a verifier);
- the rule digest block in the prompt was edited;
- the stamp is older than 24 hours (`maxAgeHours` in `harness/data/brief_digest.json`);
- the rules changed since the brief was made (a digest built now from `harness/data/rules.json` has another hash);
- the stamp names a task that is not in the backlog.

Every other agent (planner, content-writer, art-director, art-reviewer, Explore, general-purpose) and every other tool passes untouched. If the check itself cannot load the rules, it lets the launch through with a note, so a broken checker never stops the loop. It reads only; it writes nothing.

To switch it off again: remove the object.

## 2. One line in the project rules (`CLAUDE.md`)

Add this line directly under the heading "### Brief template for builder and content-writer", above its code block (the code block stays, for the content-writer):

```
Builders, verifiers, directors and editors get the output of `node harness/bin/task.mjs brief <id>` (add `--role verifier|director|editor`; a phase gate: `brief --gate <P>`; `--report <file>` adds the previous verifier report), pasted unchanged; extra lines such as the worktree go before or after it, never inside the digest. The template below is for the content-writer only.
```

And in step 4 of the loop ("a TASK: ... spawn the agent named in the task with the brief below"), "the brief below" then means that command. `RESUME <id>` uses the same command, with "continue this task from the current working tree" as an extra line.

## What changes for the orchestrator

- Every builder, verifier, director and editor launch needs a task id (or a gate). Ad hoc work becomes a task first (`task.mjs add`), which the backlog rule asks for anyway.
- After a rule is added or a digest line changes, briefs made before go stale: run `task.mjs brief` again right before each launch.
- A check before a launch, by hand: `node harness/bin/briefcheck.mjs --prompt <file> --agent builder` prints `ok` or the refusal.

## Also on approval

The registry row `oe_read_look_files` ("every look builder, verifier and look critic reads the four look files") is marked enforced by the brief: every look, area, landmark, prop, vehicle and audit brief names the four files (tested in `harness/bin/brief.test.mjs`). It only binds every launch once the hook above is in.
