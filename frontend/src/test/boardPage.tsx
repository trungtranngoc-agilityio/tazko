import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { CompanyLayout } from "@/app/layouts/CompanyLayout";
import { BoardPage } from "@/pages/board/BoardPage";
import { fakeApi, type Call, type Reply } from "@/test/fakeApi";

// The board page with one list and two cards, shared by the card dialog tests.

const ANA = { id: 1, email: "ana@harbor.vn", name: "Ana Tran", avatar_url: null };
const HARBOR = { slug: "harbor", name: "Harbor Studio", role: "member", status: "active" };
export const P = "/api/orgs/harbor/projects/5";
export const B = `${P}/boards/7`;
export const C = `${B}/cards/101`;

const project = (role = "member") => ({
  id: 5,
  name: "Website relaunch",
  description: "",
  color: "c0",
  default_background: "sea",
  members_can_create_boards: true,
  members_can_invite: false,
  aging_enabled: true,
  aging_days: 7,
  created_at: "2026-11-01T10:00:00.000Z",
  archived_at: null,
  role,
});
const BOARD = {
  id: 7,
  project_id: 5,
  name: "Launch plan",
  background: "sea",
  restricted: false,
  starred: false,
  access: null,
  lists: 1,
  cards: 2,
  created_at: "2026-11-02T10:00:00.000Z",
  archived_at: null,
};
export const boardBody = (over: Record<string, unknown> = {}) => ({ ...BOARD, ...over });
export const tile = (id: number, title: string, over: Record<string, unknown> = {}) => ({
  id,
  list_id: 11,
  title,
  rank: `a${id}`,
  due_at: null,
  done_at: null,
  cover_color: null,
  created_at: "2026-11-03T10:00:00.000Z",
  updated_at: "2026-11-03T10:00:00.000Z",
  archived_at: null,
  label_ids: [],
  member_ids: [],
  checklist_items: 0,
  checklist_done: 0,
  comments: 0,
  ...over,
});
export const LISTS = [
  {
    id: 11,
    board_id: 7,
    name: "To do",
    rank: "a",
    created_at: "2026-11-02T10:00:00.000Z",
    archived_at: null,
    cards: [tile(101, "Write the brief"), tile(102, "Pick a date")],
  },
];
export const DESCRIPTION = "<p>Ship it by <b>Friday</b></p>";
export const detail = (over: Record<string, unknown> = {}) => ({
  ...tile(101, "Write the brief"),
  description: DESCRIPTION,
  ...over,
});

export type Routes = Record<
  string,
  Reply | "hang" | ((body: unknown, query: URLSearchParams) => Reply | Promise<Reply>)
>;

/** Ana signed in to Harbor with `role` on the project; `routes` add to or
 * replace the board's answers. */
export function signedIn(routes: Routes = {}, role = "member"): Call[] {
  return fakeApi({
    "GET /api/me": { status: 200, body: ANA },
    "GET /api/orgs": { status: 200, body: [HARBOR] },
    [`GET ${P}`]: { status: 200, body: project(role) },
    [`GET ${B}`]: { status: 200, body: BOARD },
    [`GET ${B}/lists`]: { status: 200, body: LISTS },
    [`GET ${B}/labels`]: { status: 200, body: [] },
    [`GET ${B}/people`]: { status: 200, body: [] },
    [`GET ${C}`]: { status: 200, body: detail() },
    [`GET ${C}/checklists`]: { status: 200, body: [] },
    [`GET ${C}/comments`]: { status: 200, body: { items: [], next: null } },
    ...routes,
  });
}

/** The address the board shows, path and query. */
export let where = "";
// eslint-disable-next-line react-refresh/only-export-components -- a test helper, never hot-reloaded
function Where() {
  const location = useLocation();
  where = location.pathname + location.search;
  return null;
}

export function show(at = "/c/harbor/p/5/b/7") {
  render(
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/c/:slug" element={<CompanyLayout />}>
          <Route
            path="p/:projectId/b/:boardId"
            element={
              <>
                <BoardPage />
                <Where />
              </>
            }
          />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

export const writes = (calls: Call[]) => calls.filter((c) => c.method !== "GET");
export const theCard = () => screen.findByRole("dialog", { name: "Write the brief" });

/** Open "Write the brief" from its tile. */
export async function open() {
  fireEvent.click(await screen.findByRole("button", { name: "Write the brief" }));
  return theCard();
}
