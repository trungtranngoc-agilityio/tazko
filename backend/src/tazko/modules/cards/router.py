"""Lists and cards under /api/orgs/{slug}/projects/{project_id}/boards/{board_id}.
Every check is in the service; routes only parse and shape."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Query, Response

from tazko.core.deps import CompanyDep, CurrentUser
from tazko.modules.cards import archived, labels, people, service
from tazko.modules.cards.schemas import (
    ArchivedCardPage,
    ArchivedListPage,
    CardDetailOut,
    CardIn,
    CardOut,
    CardPatch,
    CardPosition,
    ListIn,
    ListOut,
    ListPatch,
    ListPosition,
)

router = APIRouter(prefix="/api/orgs/{slug}/projects/{project_id}/boards/{board_id}")

# SQLite integers: a bigger id would crash the query instead of answering 404.
RowId = Annotated[int, Path(ge=1, le=2**63 - 1)]
Limit = Annotated[int, Query(ge=1, le=200)]
# A page's `next`: when its last row was archived, then that row's id.
Before = Annotated[
    str | None,
    Query(pattern=r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z~[1-9]\d{0,17}$"),
]


def _cursor(before: str | None) -> archived.Cursor | None:
    if before is None:
        return None
    at, row_id = before.split("~")
    return at, int(row_id)


def _at(company: CompanyDep, user: CurrentUser, project_id: int, board_id: int) -> service.Where:
    return service.Where(company, user.id, project_id, board_id)


def _here(company: CompanyDep, project_id: int, board_id: int) -> str:
    return f"/api/orgs/{company.org.slug}/projects/{project_id}/boards/{board_id}"


@router.get("/lists")
def lists(
    project_id: RowId, board_id: RowId, company: CompanyDep, user: CurrentUser
) -> list[ListOut]:
    """The whole board: open lists in order with their open cards. A board
    holds at most 200 open lists and 5000 open cards, so this is bounded."""
    found = service.board_lists(_at(company, user, project_id, board_id))
    return [ListOut.of(lst) for lst in found]


@router.post("/lists", status_code=201)
def create_list(
    project_id: RowId,
    board_id: RowId,
    body: ListIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> ListOut:
    made = service.create_list(_at(company, user, project_id, board_id), body.name)
    response.headers["Location"] = f"{_here(company, project_id, board_id)}/lists/{made.row.id}"
    return ListOut.of(made)


@router.get("/lists/{list_id}")
def get_list(
    project_id: RowId, board_id: RowId, list_id: RowId, company: CompanyDep, user: CurrentUser
) -> ListOut:
    return ListOut.of(service.get_list(_at(company, user, project_id, board_id), list_id))


@router.patch("/lists/{list_id}")
def update_list(
    project_id: RowId,
    board_id: RowId,
    list_id: RowId,
    body: ListPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> ListOut:
    changed = service.update_list(
        _at(company, user, project_id, board_id), list_id, name=body.name, archived=body.archived
    )
    return ListOut.of(changed)


@router.put("/lists/{list_id}/position")
def move_list(
    project_id: RowId,
    board_id: RowId,
    list_id: RowId,
    body: ListPosition,
    company: CompanyDep,
    user: CurrentUser,
) -> ListOut:
    moved = service.move_list(_at(company, user, project_id, board_id), list_id, body.after_id)
    return ListOut.of(moved)


@router.post("/lists/{list_id}/cards", status_code=201)
def create_card(
    project_id: RowId,
    board_id: RowId,
    list_id: RowId,
    body: CardIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> CardOut:
    made = service.create_card(_at(company, user, project_id, board_id), list_id, body.title)
    response.headers["Location"] = f"{_here(company, project_id, board_id)}/cards/{made.id}"
    return CardOut.of(made)


@router.get("/cards/{card_id}")
def get_card(
    project_id: RowId, board_id: RowId, card_id: RowId, company: CompanyDep, user: CurrentUser
) -> CardDetailOut:
    """The card with its description; the board read leaves descriptions out."""
    return CardDetailOut.of_detail(
        service.get_card(_at(company, user, project_id, board_id), card_id)
    )


@router.patch("/cards/{card_id}")
def update_card(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    body: CardPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> CardDetailOut:
    changed = service.update_card(
        _at(company, user, project_id, board_id),
        card_id,
        fields=body.fields(),
        done=body.done,
        archived=body.archived,
    )
    return CardDetailOut.of_detail(changed)


@router.put("/cards/{card_id}/position")
def move_card(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    body: CardPosition,
    company: CompanyDep,
    user: CurrentUser,
) -> CardOut:
    moved = service.move_card(
        _at(company, user, project_id, board_id),
        card_id,
        list_id=body.list_id,
        after_id=body.after_id,
    )
    return CardOut.of(moved)


@router.put("/cards/{card_id}/labels/{label_id}", status_code=204)
def put_card_label(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    label_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """Put a label of this board on the card; already there changes nothing."""
    labels.put_label(_at(company, user, project_id, board_id), card_id, label_id)


@router.delete("/cards/{card_id}/labels/{label_id}", status_code=204)
def delete_card_label(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    label_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """Take the label off the card; not there changes nothing."""
    labels.remove_label(_at(company, user, project_id, board_id), card_id, label_id)


@router.put("/cards/{card_id}/members/{person_id}", status_code=204)
def put_card_member(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    person_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """Assign someone who may open the board, never an observer; already on
    the card changes nothing."""
    people.assign(_at(company, user, project_id, board_id), card_id, person_id)


@router.delete("/cards/{card_id}/members/{person_id}", status_code=204)
def delete_card_member(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    person_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """Take the person off the card; not on it changes nothing."""
    people.unassign(_at(company, user, project_id, board_id), card_id, person_id)


@router.get("/archived-cards")
def archived_cards(
    project_id: RowId,
    board_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
    before: Before = None,
    limit: Limit = 50,
) -> ArchivedCardPage:
    """Newest archived first, `limit` at a time; `next` is the `before` for the next page."""
    page = archived.cards(
        _at(company, user, project_id, board_id), before=_cursor(before), limit=limit
    )
    return ArchivedCardPage.of(page)


@router.get("/archived-lists")
def archived_lists(
    project_id: RowId,
    board_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
    before: Before = None,
    limit: Limit = 50,
) -> ArchivedListPage:
    """As archived cards, for lists."""
    page = archived.lists(
        _at(company, user, project_id, board_id), before=_cursor(before), limit=limit
    )
    return ArchivedListPage.of(page)


@router.delete("/cards/{card_id}", status_code=204)
def delete_card(
    project_id: RowId, board_id: RowId, card_id: RowId, company: CompanyDep, user: CurrentUser
) -> None:
    """Delete an archived card forever, with its checklists and comments; an
    open card is refused (409 `CARD_NOT_ARCHIVED`)."""
    archived.delete_card(_at(company, user, project_id, board_id), card_id)
