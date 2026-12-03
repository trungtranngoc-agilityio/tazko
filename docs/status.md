# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-12-03 · `dev` at c10f58c (#97) · open PR #98 (M2-05 part 1)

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
  - Part 3d, comments API (D54): merged (#91). Open for the owner: Q-M2-1 in M2.md (nobody can remove a comment that is not theirs).
  - Parts 4a, 4b, 5a and 5b, the dialog with title, done and description, the Card menu with Dates and Cover, labels, and people with due and done on the tiles (D55 to D58): merged (#92 to #95).
  - Part 6 split into 6a (checklists) and 6b (comments) (D59).
  - Part 6a, checklists (D59): merged (#96).
  - Part 6b, comments (D60): merged (#97). Every part is merged, so M2-04 is ticked in M2.md.
- M2-05 events, activity and archived items, in four parts (M2.md, "M2-05 parts", D61): 1 archived items API, 2 activity API (with the "every change writes one event" test), 3 Archived items screen with a confirmed "Delete forever" (deviation #4), 4 Activity screens.
  - Part 1, archived items API: PR #98 from `feature/archived-items-api` into `dev`, open (part of #28). `GET .../archived-cards` and `.../archived-lists` (newest archived first, `before` cursor `<archived_at>~<id>`, `total`); `DELETE .../cards/{id}` for an archived card only (409 `CARD_NOT_ARCHIVED`), one `card.deleted` event without the title. Tests `backend/tests/integration/test_archived.py` (11). No migration, no frontend change. scripts/ci.sh green (backend 875 passed, 31 skipped, 97.27%).
  - Reviewer agent (M2, base `origin/dev`): no block. Fixed in the same commit: the paging test now ends a page between two cards archived at the same moment; archived lists get an order and paging test; no empty last page (one row read past the page); the delete test checks labels and people go too, and the card in an archived list is gone. Question answered: archived cards carry `list_archived` for the part 3 screen. Won't fix now, recorded in D61: no index on `archived_at` (would need a migration; the board read already walks its cards). Open for the owner: M2-04 ticked while M2-03 is not. Security agent not run: no change in `shared/api`, auth, `core/` or WebSocket.

Outside the milestones: `fix/admin-console-link-without-company` (D62), local commit, not pushed. A super admin in no company gets an Admin console link on the home page. `docs/readme-features-and-local-run` (README rewrite, another port), local commits, not pushed.

## Next

1. Owner: review and merge #98. Say whether D59 to D61 stand (no Undo on deleting a checklist or a comment; item drag in M2-08; Edit replaces a typed draft; the M2-05 parts and what Delete forever allows). Answer Q-M2-1 in M2.md, and whether D56 to D58 stand. Delete the merged branches (`feature/card-comments`, `feature/card-checklists` and those of #92 to #95), `feature/comments-api`, `feature/card-content-schema`, `feature/checklists-api`, `feature/checklist-items` and local `wip-checklists-all`. Tick M2-03 in M2.md if the owner agrees it is done.
2. Next agent task: M2-05 part 2, the activity API.
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/card-people-api`, `feature/card-labels-api`, `feature/card-details-api`, `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D62 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
