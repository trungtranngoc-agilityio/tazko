# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-12-02 · `dev` at 09d7944 (#91) · open PRs #92 (part 4a) and #93 (part 4b, stacked on #92) · M2-04 part 5a on `feature/card-labels-people` (local, not pushed, stacked on `feature/card-dates-cover`)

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
  - Part 4a, card dialog details (D55): PR #92 from `feature/card-dialog-details` into `dev`, open. A tile opens its card (`?card=<id>`, replaced in the address); two columns, the right one only its heading until part 6; title and done save at once and the tile follows; the description shows the server's cleaned HTML and is edited with TipTap (owner's choice, MIT), its own chunk fetched when an editor opens a card (initial JS 136 KB gzip, editor 133 KB gzip). Observers, archived cards and cards whose list is not open only read.
  - scripts/ci.sh green (193 vitest, backend unchanged at 97.2%). e2e `card.spec.ts` and `board.spec.ts` green, light and dark (installed Chrome). Visual check in M2.md.
  - Security agent: one should, fixed in the second commit (the editor's injected `<style>` is refused by the site's CSP: `injectCSS: false`, its rules in index.css, test).
  - Reviewer agent (M2, base `origin/dev`), outcomes for the PR description. Fixed in the second commit: Escape or a press beside the dialog no longer drops an open draft; a lazy chunk that fails to load shows a message (`shared/ui/LoadFailed`); a description over the cap says so, and the refused-save test uses a real code; tests for Escape in the title and link boxes; archived cards and cards whose list is not open only read; the link placeholder in i18n and the link message names http too; D55 says the editor is fetched when an editor opens a card; the dialog has a name while loading; one `typingIn` helper for Popover and the dialog; the board copies only tile fields; the tile opens from a `div role="button"` because some browsers start no drag from a button. Won't fix: size (about 1300 lines, half tests; splitting the editor from the dialog leaves a dialog that cannot edit its description), toolbar glyphs (symbols, the labels come from i18n), function length (mostly markup), no focus trap (as in every dialog so far; for a later accessibility pass).
  - Part 4b, Card menu, Dates and Cover (D56): PR #93 from `feature/card-dates-cover`, stacked on #92, open. The Card menu (editors only) offers Dates and Cover; Dates sets a due date and time in the browser's time zone (noon by default, years 1970 to 9998, no start date, repeat or "Remind me"), shown under the title with a done box and an Overdue, Due soon or Complete pill; Remove takes only the due date off. Cover offers the prototype's eight colours (keys in `shared/lib/palette.ts`, shared with labels later), shown on the card and its tile. Escape with a popup open closes only the popup.
  - scripts/ci.sh green (213 vitest, backend unchanged at 97.2%, initial JS 138.6 KB gzip). e2e `dates.spec.ts` (new, deviation #3), `card.spec.ts` and `board.spec.ts` green, light and dark (installed Chrome); the other e2e specs not run (no change there). Visual check in M2.md.
  - Reviewer agent (M2, base `feature/card-dialog-details`), outcomes for the PR description. Fixed in the second commit: the Escape test now presses Escape outside a field and fails without the popup check (block); archived and not-open cards are checked for no Card menu and no Cover button; the date input keeps to 1970 to 9998, an impossible day cannot be saved, and a refused year says which years; `Details` split into `CardMenuButton`, `CoverBand` and the `useCardPanels` hook; a Dates save closes only Dates, and taking the cover off from its own button keeps the popup open under the menu button; `aria-expanded` on the popup buttons; D56 notes the date style and that a press beside the card closes popup and card together. Won't fix unless the owner asks: size (about 1000 lines with tests, three concerns: menu, dates, cover; the split would be menu plus cover, then dates). Security agent not run: no change in `shared/api`, auth or the server.
  - Part 5 split into 5a (labels) and 5b (people, and due and done on the tiles) (D57).
  - Part 5a, labels (D57): two commits on `feature/card-labels-people`, cut from `feature/card-dates-cover` at 52d4edd (stacked on #93), not pushed. The board reads its labels with its lists; tiles and the card show the labels a card wears (a colour-only one named by its colour, white text, dark on amber). The Labels popup (Card menu, or + beside the card's labels; editors only) finds a label by name or colour, puts it on or takes it off at once, and makes, edits (with a back arrow) or deletes one; a refused change keeps the popup and the dialog says why. The dialog and board test fixtures moved to `frontend/src/test/boardPage.tsx`; `Popover` takes an optional back button.
  - scripts/ci.sh green (226 vitest, backend unchanged at 97.2%, initial JS 140.8 KB gzip). e2e `labels.spec.ts` (new), `dates.spec.ts`, `card.spec.ts` and `board.spec.ts` green, light and dark (installed Chrome); the other e2e specs not run (no change there). Visual check in M2.md (back arrow and pencil fixed).
  - Reviewer agent (M2, base `origin/feature/card-dates-cover`), outcomes for the PR description. Fixed in the second commit: tests for a failed labels read (it blocks the board with Try again, now in D57), a press on a tile's labels, and the + button on a card without labels; search finds a colour-only label by its colour; an unknown colour is named "Label"; tiles without labels skip the lookup; a label gone while its editor is open shows the list, so Save never turns an edit into a create. Won't fix: size (about 1300 lines, half tests, 250 of them the fixture move; one concern), `updated_at` not refreshed after a label change (nothing reads it yet; noted in D57), `useCardPanels` length (one switch over the popups). Security agent not run: no change in `shared/api`, auth or the server.

## Next

1. Owner: merge #92 without deleting its branch, retarget #93 to `dev` (merge `dev` into it keeping the branch's side if it conflicts after the squash) and merge it the same way; then push `feature/card-labels-people` and open its PR (retarget to `dev` after #93 merges), or say so and the agent does it. Say whether D57 stands (labels split from people; delete asks nothing, as in the prototype). Answer Q-M2-1 in M2.md and say whether D56 stands (Remove keeps done; the menu holds only what works). Delete `feature/comments-api`, `feature/card-content-schema`, `feature/checklists-api`, `feature/checklist-items` and local `wip-checklists-all`. Tick M2-03 in M2.md if the owner agrees it is done.
2. M2-04 part 5b: the Members popup and fact (Members first in the Card menu and the facts row), people on the tiles, and due and done on the tiles (open design/ first: pMembers2, the tile .cd .chk and .bdgs). Who may be assigned needs the project's people with their role and the board's access (D52).
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/card-people-api`, `feature/card-labels-api`, `feature/card-details-api`, `feature/board-drag-and-drop`, `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46 and D48 to D57 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
