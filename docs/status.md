# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-12-03 · `dev` at 235a879 (#95) · M2-04 part 6a on `feature/card-checklists` (local, one commit, not pushed)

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
  - Part 6a, checklists (D59): on `feature/card-checklists`, cut from `dev` at 235a879, one local commit, not pushed. The dialog reads the card's checklists beside the card and shows them under the description: title (rename), up and down arrows, Hide checked items (view only, observers too), Delete (no Undo, D59), the progress bar, items to tick, rename and delete, and Add an item (Enter adds and keeps the box open). Checklist in the Card menu and Add checklist under the checklists open the Add checklist popup once the checklists are read. Tiles show ticked/all items, green when all are ticked.
  - scripts/ci.sh green (253 vitest, backend unchanged at 97.2%, initial JS 144.9 KB gzip). e2e `checklists.spec.ts` (new), `card.spec.ts`, `labels.spec.ts` and `people.spec.ts` green, light and dark (installed Chrome); other e2e specs not run (no change there). Visual check in M2.md (ticked items struck through, fixed).
  - Reviewer agent (M2, base `origin/dev`), outcomes for the PR description. Fixed in the same commit: Checklist in the Card menu, and adding, wait until the checklists are read, so a failed or slow read can no longer hide them and zero the tile count (test); percent and ticked/all text moved into i18n; the checklist header and progress split out of the section. Answered in D59: nothing shows while the checklists load; a checklist or item deleted elsewhere stays until the card is reopened (live updates in M3); `updated_at` is not refreshed (as D57). Won't fix unless the owner asks: size (about 1150 lines with tests, about 700 without; one concern; the split would be tile badge first, then the dialog). Security agent not run: no change in `shared/api`, auth or the server.

## Next

1. Owner: review the `feature/card-checklists` commit; say whether to push it and open its PR (the agent does it on the owner's word). Say whether D59 stands: delete a checklist with no Undo or confirm, item drag left for M2-08, PR size over the guide. Answer Q-M2-1 in M2.md, and whether D56, D57 and D58 stand. Delete `feature/comments-api`, `feature/card-content-schema`, `feature/checklists-api`, `feature/checklist-items`, local `wip-checklists-all` and the merged branches of #92 to #95. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 6b: comments in the card dialog (the comment box on top of the right column, the comments newest first with edit and delete of your own, observers read only), and the comment count on the tiles (open design/ first: .cmt, the comment list, the tile .bdgs comment badge). Branch from `feature/card-checklists` or from `dev` once 6a merges.
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/card-people-api`, `feature/card-labels-api`, `feature/card-details-api`, `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D59 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
