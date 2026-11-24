# Core knowledge archive

Lines moved out of harness/state/knowledge.md by CONSOLIDATE (P2-127, 2026-11-25), verbatim.

- State commits to main while the main checkout is on a task branch go through .worktrees/state (branch main), never through .worktrees/verify or verify2: those are verifier snapshots, and switching them under a running verifier invalidates its runs (2026-11-14).
