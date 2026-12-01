# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-12-01 · `dev` at e634f1e (#90) · no open PRs · M2-04 part 3d on `feature/comments-api` (local, not pushed)

## Now

M1 · Platform (release 0.1.0): every agent task is merged (M1-08 part 2 is #59). M1-01 and M1-08 stay unticked until the owner runs deploy/README.md "First time" on the host.

M2 · Core boards (release 0.2.0):
- M2-01 tenant schema and ranks: merged (#60).
- M2-02 projects and permissions: every part merged (#61, #62, cleanup #63 to #67, screens #68 to #71).
- M2-03 board UI: every part merged (#72 to #76, #79, #81 to #84). The task row in M2.md is not ticked yet.
- M2-04 card dialog, in parts (M2.md, "M2-04 parts", D50 to D53): API parts 1 details, 2a labels, 2b people, 3a schema (tenant migration 0003), 3b checklists, 3c items and tile counts, 3d comments; then three dialog screens.
  - Part 1, card details API: merged (#85). The "Done when" test (`test_card_details.py::test_script_and_event_attributes_never_reach_another_browser`) is in.
  - Parts 2a and 2b, labels and people on a card: merged (f31c097, #87).
  - Parts 3a to 3c, schema, checklists, items and tile counts (D53): merged (#88, #89, #90).
  - Part 3d, comments API (D54): two commits on `feature/comments-api`, cut from `dev` at e634f1e, not pushed. New module `comments`: `GET` (newest first, `limit` and `before`, `{items, next}`) and `POST .../cards/{id}/comments`, `PATCH` and `DELETE .../comments/{id}` for the author only (403 `NOT_YOUR_COMMENT`, project owners too); `author` with id and name from the people copy, null when gone; observers write nothing, even their own (D5); events carry ids, never the text; every card read carries `comments`. api-design.md now allows `before` for newest-first lists.
  - scripts/ci.sh green (172 vitest, 860 pytest, 97.2% coverage). Backend only; e2e not run (no web change).
  - Reviewer agent ran (M2, base `origin/dev`): three should (activity and the edit event untested, status.md) and nits, fixed in the second commit (edit and delete counted as activity, edit and delete events checked, the author-gone test deletes the person, PATCH validation, trimming noted in D54, `before` written into api-design.md). Open for the owner: Q-M2-1 in M2.md (nobody can remove a comment that is not theirs). Won't fix: size (about 650 lines, 310 of them tests, one concern).

## Next

1. Owner: push `feature/comments-api` and open its PR into `dev` (or say so and the agent does it); merge; answer Q-M2-1 in M2.md. Delete `feature/card-content-schema`, `feature/checklists-api`, `feature/checklist-items` and local `wip-checklists-all`. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 4: card dialog, details (the first screen part; open design/ first).
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/card-people-api`, `feature/card-labels-api`, `feature/card-details-api`, `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D54 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
