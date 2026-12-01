"""Comments under /api/orgs/{slug}/projects/{project_id}/boards/{board_id}.
Every check is in the service; routes only parse and shape."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Query, Response

from tazko.core.deps import CompanyDep, CurrentUser
from tazko.modules.comments import service
from tazko.modules.comments.schemas import CommentIn, CommentOut, CommentPage, CommentPatch

router = APIRouter(prefix="/api/orgs/{slug}/projects/{project_id}/boards/{board_id}")

# SQLite integers: a bigger id would crash the query instead of answering 404.
RowId = Annotated[int, Path(ge=1, le=2**63 - 1)]
Limit = Annotated[int, Query(ge=1, le=200)]
Cursor = Annotated[int | None, Query(ge=1, le=2**63 - 1)]


def _at(company: CompanyDep, user: CurrentUser, project_id: int, board_id: int) -> service.Where:
    return service.Where(company, user.id, project_id, board_id)


@router.get("/cards/{card_id}/comments")
def comments(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
    before: Cursor = None,
    limit: Limit = 50,
) -> CommentPage:
    """Newest first, `limit` at a time; `next` is the `before` for the next page."""
    rows, cursor = service.card_comments(
        _at(company, user, project_id, board_id), card_id, before=before, limit=limit
    )
    return CommentPage(items=[CommentOut.of(c) for c in rows], next=cursor)


@router.post("/cards/{card_id}/comments", status_code=201)
def create_comment(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    body: CommentIn,
    response: Response,
    company: CompanyDep,
    user: CurrentUser,
) -> CommentOut:
    made = service.create(_at(company, user, project_id, board_id), card_id, body.body)
    response.headers["Location"] = (
        f"/api/orgs/{company.org.slug}/projects/{project_id}/boards/{board_id}/comments/{made.id}"
    )
    return CommentOut.of(made)


@router.patch("/comments/{comment_id}")
def edit_comment(
    project_id: RowId,
    board_id: RowId,
    comment_id: RowId,
    body: CommentPatch,
    company: CompanyDep,
    user: CurrentUser,
) -> CommentOut:
    """Only the author edits a comment."""
    changed = service.edit(_at(company, user, project_id, board_id), comment_id, body.body)
    return CommentOut.of(changed)


@router.delete("/comments/{comment_id}", status_code=204)
def delete_comment(
    project_id: RowId,
    board_id: RowId,
    comment_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
) -> None:
    """Only the author deletes a comment."""
    service.delete(_at(company, user, project_id, board_id), comment_id)
