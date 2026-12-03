"""Activity under /api/orgs/{slug}/projects/{project_id}/boards/{board_id}.
Every check is in the service; routes only parse and shape."""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Path, Query

from tazko.core.deps import CompanyDep, CurrentUser
from tazko.modules.activity import service
from tazko.modules.activity.schemas import ActivityPage, EntryOut
from tazko.modules.cards.service import Where

router = APIRouter(prefix="/api/orgs/{slug}/projects/{project_id}/boards/{board_id}")

# SQLite integers: a bigger id would crash the query instead of answering 404.
RowId = Annotated[int, Path(ge=1, le=2**63 - 1)]
Limit = Annotated[int, Query(ge=1, le=200)]
Cursor = Annotated[int | None, Query(ge=1, le=2**63 - 1)]


def _page(found: tuple[list[service.Entry], int | None]) -> ActivityPage:
    entries, cursor = found
    return ActivityPage(items=[EntryOut.of(e) for e in entries], next=cursor)


@router.get("/activity")
def board_activity(
    project_id: RowId,
    board_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
    before: Cursor = None,
    limit: Limit = 50,
) -> ActivityPage:
    """Newest first, `limit` at a time; `next` is the `before` for the next page."""
    at = Where(company, user.id, project_id, board_id)
    return _page(service.board_activity(at, before=before, limit=limit))


@router.get("/cards/{card_id}/activity")
def card_activity(
    project_id: RowId,
    board_id: RowId,
    card_id: RowId,
    company: CompanyDep,
    user: CurrentUser,
    before: Cursor = None,
    limit: Limit = 50,
) -> ActivityPage:
    """The card's events only, newest first, as the board's."""
    at = Where(company, user.id, project_id, board_id)
    return _page(service.card_activity(at, card_id, before=before, limit=limit))
