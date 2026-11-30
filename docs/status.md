# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-11-30 · `dev` at 328c9cf (#84) · no open PRs · M2-04 part 1 on `feature/card-details-api` (local, not pushed)

## Now

M1 · Platform (release 0.1.0): every agent task is merged (M1-08 part 2 is #59). M1-01 and M1-08 stay unticked until the owner runs deploy/README.md "First time" on the host.

M2 · Core boards (release 0.2.0):
- M2-01 tenant schema and ranks: merged (#60).
- M2-02 projects and permissions: every part merged (#61, #62, cleanup #63 to #67, screens #68 to #71).
- M2-03 board UI: every part merged (#72 to #76, #79, #81 to #84). The task row in M2.md is not ticked yet.
- M2-04 card dialog, in six parts (M2.md, "M2-04 parts", D50): three API parts (details; labels and people; checklists and comments with tenant migration 0003), then three dialog screens in the same order.
  - Part 1, card details API: two commits on `feature/card-details-api` (27813b4, 62a9aa8), rebased on `dev` after #84, not pushed. `GET .../cards/{id}` returns the description; `PATCH` takes `description` (cleaned on the server by nh3, a new MIT dependency, to the editor's tags and http/https links; refused over 20000 characters before or after cleaning), `due_at` (with an offset, stored in UTC), `done` and `cover_color` (a colour key). The "Done when" test is `test_card_details.py::test_script_and_event_attributes_never_reach_another_browser`, with 20 hostile inputs in `test_rich_text.py`.
  - scripts/ci.sh green (172 vitest, 746 pytest). Backend only; no e2e or prototype-compare needed.
  - Reviewer and security agents ran (M2, base origin/dev). Fixed in 62a9aa8: a due date near year 9999 with a negative offset gave a 500 (both agents), the 1970 bound was checked before UTC, a card read took two queries. Left as is, written in D50: two saves of one description keep the last (until live updates, M3); cleaning runs before the permission check; `archived` stays lax while `done` is strict. Open for the owner: the PR is about 560 changed lines, half of it tests, over the ~400 guide (accept, or split into description and due/done/cover). For parts 4 to 6 the security agent asks that the dialog shows only the server-cleaned description, and that every later writer (copy, import, public API, command line) cleans it too (D50).

## Next

1. Owner: push `feature/card-details-api` and open its PR into `dev` (or say so and the agent does it); decide on the size; merge. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 2: labels and assignees API (board labels; labels and people on a card; the board read carries them).
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D50 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
