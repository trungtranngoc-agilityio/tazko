# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-12-02 · `dev` at 09d7944 (#91) · no open PRs · M2-04 part 4a on `feature/card-dialog-details` (local, not pushed)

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
  - Part 4 split into 4a (dialog, title, done, description) and 4b (Card menu, Dates, Cover) (D55).
  - Part 4a, card dialog details (D55): two commits on `feature/card-dialog-details`, cut from `dev` at 09d7944, not pushed. A tile opens its card (`?card=<id>`, replaced in the address); two columns, the right one only its heading until part 6; title and done save at once and the tile follows; the description shows the server's cleaned HTML and is edited with TipTap (owner's choice, MIT), its own chunk fetched when an editor opens a card (initial JS 136 KB gzip, editor 133 KB gzip). Observers, archived cards and cards whose list is not open only read.
  - scripts/ci.sh green (193 vitest, backend unchanged at 97.2%). e2e `card.spec.ts` and `board.spec.ts` green, light and dark (installed Chrome). Visual check in M2.md.
  - Security agent: one should, fixed in the second commit (the editor's injected `<style>` is refused by the site's CSP: `injectCSS: false`, its rules in index.css, test).
  - Reviewer agent (M2, base `origin/dev`), outcomes for the PR description. Fixed in the second commit: Escape or a press beside the dialog no longer drops an open draft; a lazy chunk that fails to load shows a message (`shared/ui/LoadFailed`); a description over the cap says so, and the refused-save test uses a real code; tests for Escape in the title and link boxes; archived cards and cards whose list is not open only read; the link placeholder in i18n and the link message names http too; D55 says the editor is fetched when an editor opens a card; the dialog has a name while loading; one `typingIn` helper for Popover and the dialog; the board copies only tile fields; the tile opens from a `div role="button"` because some browsers start no drag from a button. Won't fix: size (about 1300 lines, half tests; splitting the editor from the dialog leaves a dialog that cannot edit its description), toolbar glyphs (symbols, the labels come from i18n), function length (mostly markup), no focus trap (as in every dialog so far; for a later accessibility pass).

## Next

1. Owner: push `feature/card-dialog-details` and open its PR into `dev` (or say so and the agent does it); merge. Answer Q-M2-1 in M2.md. Delete `feature/comments-api`, `feature/card-content-schema`, `feature/checklists-api`, `feature/checklist-items` and local `wip-checklists-all`. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 4b: Card menu with Dates (due date and time, no "Remind me", deviation #3, e2e) and Cover (open design/ first: pCmenu, pDates, pCover).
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
