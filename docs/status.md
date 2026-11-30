# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-11-30 · `dev` at c764473 (#85) · no open PRs · M2-04 part 2a on `feature/card-labels-api` (local, not pushed)

## Now

M1 · Platform (release 0.1.0): every agent task is merged (M1-08 part 2 is #59). M1-01 and M1-08 stay unticked until the owner runs deploy/README.md "First time" on the host.

M2 · Core boards (release 0.2.0):
- M2-01 tenant schema and ranks: merged (#60).
- M2-02 projects and permissions: every part merged (#61, #62, cleanup #63 to #67, screens #68 to #71).
- M2-03 board UI: every part merged (#72 to #76, #79, #81 to #84). The task row in M2.md is not ticked yet.
- M2-04 card dialog, in parts (M2.md, "M2-04 parts", D50, D51): three API parts (1 details; 2a labels, 2b people on a card; 3 checklists and comments with tenant migration 0003), then three dialog screens.
  - Part 1, card details API: merged (#85). The "Done when" test (`test_card_details.py::test_script_and_event_attributes_never_reach_another_browser`) is in.
  - Part 2a, labels API (D51): two commits on `feature/card-labels-api` (46d8b41, 7f1d3ae), on `dev` after #85, not pushed. New module `labels` under `.../boards/{id}/labels` (list, create, edit, delete; name may be empty; at most 100 per board, 409 `TOO_MANY_LABELS`); `PUT` and `DELETE .../cards/{id}/labels/{label_id}` (204); every card read carries `label_ids` (a subquery on the card_labels key, still one query for the board). `boards.require_open_board` now holds the closed-board check that cards and labels share; `ColorKey` moved to core/fields.py.
  - scripts/ci.sh green (172 vitest, 766 pytest, 96.9% coverage). Backend only.
  - Reviewer and security agents ran (M2, base `feature/card-details-api`). Fixed in 7f1d3ae: untested paths (removing a label as activity, a no-op leaving the card alone, DELETE on an archived card, a card in an archived list, DELETE on a hidden board), a test name, a formatter override, a hard-coded cap in a docstring, a defaulted `label_ids`; label events now keep the name and colour for the activity log. Won't fix (nit): no labels-specific test for a board id under another project's path; `require_board` covers it and test_cards tests it. Size: about 450 changed lines without docs, 270 of them tests; the reviewer called it acceptable.

## Next

1. Owner: push `feature/card-labels-api` and open its PR into `dev` (or say so and the agent does it); merge. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 2b: people on a card (assign people who open the board, never observers; every card read carries them).
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/card-details-api`, `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D51 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
