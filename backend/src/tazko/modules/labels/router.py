"""A board's labels under /api/orgs/{slug}/projects/{project_id}/boards/{board_id}/labels.
Every check is in the service; routes only parse and shape."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Response

from tazko.core.deps import CompanyDep, CurrentUser
from tazko.modules.labels import service
from tazko.modules.labels.schemas import LabelIn, LabelOut, LabelPatch

router = APIRouter(prefix="/api/orgs/{slug}/projects/{project_id}/boards/{board_id}/labels")

# SQLite integers: a bigger id would crash the query instead of answering 404.
RowId = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _on(company: CompanyDep, user: CurrentUser, project_id: int, board_id: int) -> service.On:
    return service.On(company, user.id, project_id, board_id)


@router.get("")
def labels(
    project_id: RowId, board_id: RowId, company: CompanyDep, user: CurrentUser
) -> list[LabelOut]:
    """Every label of the board, oldest first; the board's cap bounds the list."""
    found = service.board_labels(_on(company, user, project_id, board_id))
    return [LabelOut.of(label) for label in found]


@router.post("", status_code=201)
def create_label(
    project_id: RowId,
    board_id: RowId,
    body: LabelIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> LabelOut:
    on = _on(company, user, project_id, board_id)
    made = service.create(on, name=body.name, color=body.color)
    response.headers["Location"] = (
        f"/api/orgs/{company.org.slug}/projects/{project_id}/boards/{board_id}/labels/{made.id}"
    )
    return LabelOut.of(made)


@router.patch("/{label_id}")
def update_label(
    project_id: RowId,
    board_id: RowId,
    label_id: RowId,
    body: LabelPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> LabelOut:
    on = _on(company, user, project_id, board_id)
    return LabelOut.of(service.update(on, label_id, name=body.name, color=body.color))


@router.delete("/{label_id}", status_code=204)
def delete_label(
    project_id: RowId, board_id: RowId, label_id: RowId, company: CompanyDep, user: CurrentUser
) -> None:
    service.delete(_on(company, user, project_id, board_id), label_id)
