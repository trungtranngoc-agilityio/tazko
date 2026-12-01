"""Checklists and their items under
/api/orgs/{slug}/projects/{project_id}/boards/{board_id}.
Every check is in the service; routes only parse and shape."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Response

from tazko.core.deps import CompanyDep, CurrentUser
from tazko.modules.checklists import items, service
from tazko.modules.checklists.schemas import (
    ChecklistIn,
    ChecklistOut,
    ChecklistPatch,
    ChecklistPosition,
    ItemIn,
    ItemOut,
    ItemPatch,
    ItemPosition,
)

router = APIRouter(prefix="/api/orgs/{slug}/projects/{project_id}/boards/{board_id}")

# SQLite integers: a bigger id would crash the query instead of answering 404.
RowId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _at(company: CompanyDep, user: CurrentUser, project_id: int, board_id: int) -> service.Where:
    return service.Where(company, user.id, project_id, board_id)


def _here(company: CompanyDep, project_id: int, board_id: int) -> str:
    return f"/api/orgs/{company.org.slug}/projects/{project_id}/boards/{board_id}"


@router.get("/cards/{card_id}/checklists")
def checklists(
    project_id: RowId, board_id: RowId, card_id: RowId, company: CompanyDep, user: CurrentUser
) -> list[ChecklistOut]:
    """The card's checklists in order with their items; at most 20 checklists
    of 200 items each, so this is bounded."""
    found = service.card_checklists(_at(company, user, project_id, board_id), card_id)
    return [ChecklistOut.of(k) for k in found]


@router.post("/cards/{card_id}/checklists", status_code=201)
def create_checklist(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    body: ChecklistIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> ChecklistOut:
    made = service.create_checklist(_at(company, user, project_id, board_id), card_id, body.title)
    response.headers["Location"] = (
        f"{_here(company, project_id, board_id)}/checklists/{made.row.id}"
    )
    return ChecklistOut.of(made)


@router.patch("/checklists/{checklist_id}")
def rename_checklist(
    project_id: RowId,
    board_id: RowId,
    checklist_id: RowId,
    body: ChecklistPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> ChecklistOut:
    changed = service.rename_checklist(
        _at(company, user, project_id, board_id), checklist_id, body.title
    )
    return ChecklistOut.of(changed)


@router.put("/checklists/{checklist_id}/position")
def move_checklist(
    project_id: RowId,
    board_id: RowId,
    checklist_id: RowId,
    body: ChecklistPosition,
    company: CompanyDep,
    user: CurrentUser,
) -> ChecklistOut:
    moved = service.move_checklist(
        _at(company, user, project_id, board_id), checklist_id, body.after_id
    )
    return ChecklistOut.of(moved)


@router.delete("/checklists/{checklist_id}", status_code=204)
def delete_checklist(
    project_id: RowId,
    board_id: RowId,
    checklist_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """The checklist and its items."""
    service.delete_checklist(_at(company, user, project_id, board_id), checklist_id)


@router.post("/checklists/{checklist_id}/items", status_code=201)
def add_item(
    project_id: RowId,
    board_id: RowId,
    checklist_id: RowId,
    body: ItemIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> ItemOut:
    made = items.add_item(_at(company, user, project_id, board_id), checklist_id, body.text)
    response.headers["Location"] = (
        f"{_here(company, project_id, board_id)}/checklist-items/{made.id}"
    )
    return ItemOut.of(made)


@router.patch("/checklist-items/{item_id}")
def update_item(
    project_id: RowId,
    board_id: RowId,
    item_id: RowId,
    body: ItemPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> ItemOut:
    changed = items.update_item(
        _at(company, user, project_id, board_id), item_id, text=body.text, done=body.done
    )
    return ItemOut.of(changed)


@router.put("/checklist-items/{item_id}/position")
def move_item(
    project_id: RowId,
    board_id: RowId,
    item_id: RowId,
    body: ItemPosition,
    company: CompanyDep,
    user: CurrentUser,
) -> ItemOut:
    moved = items.move_item(
        _at(company, user, project_id, board_id),
        item_id,
        checklist_id=body.checklist_id,
        after_id=body.after_id,
    )
    return ItemOut.of(moved)


@router.delete("/checklist-items/{item_id}", status_code=204)
def delete_item(
    project_id: RowId,
    board_id: RowId,
    item_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    items.delete_item(_at(company, user, project_id, board_id), item_id)
