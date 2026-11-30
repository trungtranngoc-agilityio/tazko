# Status

Where the project stands and what comes next. Read it at the start of a session; update it at the end of every task.
Task details live in docs/milestones/Mx.md, judgment calls in docs/decisions.md, milestone reports in docs/progress.md.

Updated 2026-11-30 · `dev` at 67f19f2 (#83) · no open PRs · M2-03 part 4 on `feature/board-drag-and-drop` (local, not pushed)

## Now

M1 · Platform (release 0.1.0): every agent task is merged (M1-08 part 2 is #59). M1-01 and M1-08 stay unticked until the owner runs deploy/README.md "First time" on the host.

M2 · Core boards (release 0.2.0):
- M2-01 tenant schema and ranks: merged (#60).
- M2-02 projects and permissions: every part merged (#61, #62, cleanup #63 to #67, screens #68 to #71).
- M2-03 board UI, in parts (M2.md, "M2-03 parts", D44 to D46, D48, D49). Parts 1 to 3e merged (#72 to #76, #79, #81 to #83).
  - Part 4, drag and drop of cards and lists (D49): two commits on `feature/board-drag-and-drop` (546f6ac, c5f3d68), not pushed. The browser's own drag and drop, no library: a card by itself, a list by its header, a dashed slot where it lands; one move saved at a time; a refused move goes back; after a list move the board is read back; a list being renamed is not draggable. Frontend only; the position routes are from part 1.
  - scripts/ci.sh green (172 vitest, 695 pytest, 96.9% coverage); e2e `board.spec.ts` and `projects.spec.ts` pass in both themes (installed Chrome).
  - Reviewer agent ran (M2, base origin/dev). Fixed in c5f3d68: the reload after a list move did not wait, so a drag could race it; the rank check could miss a spread (now always reads back); no test for a refused list move; the rename guard did nothing (now InlineEdit reports editing). Won't fix (nit): a move refused while its old list was archived meanwhile stays where it was dropped until a reload. Open for the owner: the PR is about 600 changed lines (one concern, half of it tests), over the ~400 guide (split it, or agree in the PR); "observers cannot drag" is checked in the UI as nothing draggable, plus the server's refusal test from part 1.
  - Not done: no prototype-compare screenshots (the slot only shows mid-drag; its styles follow the prototype's .ph and .lph); no keyboard move (comes with M2-04 and M2-06, D49); not tried in Firefox or on touch.

## Next

1. Owner: push `feature/board-drag-and-drop` and open its PR into `dev` (or say so and the agent does it); decide on the size; merge. It closes the M2-03 issue.
2. M2-04 card dialog (M2.md): sanitized rich text, assignees, labels, due date, done, cover, checklists, comments.
3. Owner: run deploy/README.md "First time" on the host; that proves M1-08's last lines and M1-01's (web on Pages reaches the API); tick both, then cut `release/0.1.0`. To ship 0.1.0 without the board tables, cut it from 36ea062 (the `dev` commit before M2-01); either way the release before tenant 0002 runs on a migrated file (D21).
4. Owner: delete the merged branches `feature/board-access`, `feature/list-archive`, `feature/board-star-close`, `feature/board-screen`, `feature/board-editing`, `feature/board-editing-on-dev`, and local `feature/board-actions`.

## Waiting on the owner

- Q2 (M1.md): list a suspended company in the switcher, greyed. Built that way (D30); still proposed.
- D23, D25, D27 to D33, D36 to D46, D48 and D49 are proposed, not decided.
- Claude setup: turn off the plugins and connectors this project does not use (list in the Claude setup PR).
- Real design tokens: design/tokens.css is still the placeholder, so colours and font differ from the prototype (M1.md, Visual check).

## Housekeeping

- The worktree `../tazko-wt/company-screens` belongs to a merged branch and can be removed: `git worktree remove ../tazko-wt/company-screens`.
- Local `dev` in the main checkout is behind `origin/dev` (a593f70 against 0b29803); pull it before using it as a review base.
- Screenshots for the visual check were taken with tools/h.mjs, which starts headless Chrome on ports 9361 and 9362 and may leave those processes running; they could not be listed from this session.
- Stacked PRs: merge the lower PR without deleting its branch, retarget the next PR to `dev`, then delete the branch. Deleting a base branch first makes GitHub close the PRs on it (it happened to #15; reopened).
