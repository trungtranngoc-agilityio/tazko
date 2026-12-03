"""A board's archived items: the archived cards and lists, newest archived
first, and deleting an archived card forever. Reading needs only the board;
deleting needs what any card change needs, and only an archived card goes, so
nothing on the board vanishes in one step."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from tazko.core.errors import Conflict
from tazko.db import events
from tazko.modules.cards import repository as repo
from tazko.modules.cards.repository import ArchivedCard, ArchivedList, Cursor
from tazko.modules.cards.service import (
    Where,
    require_any_card_to_change,
    require_readable_board,
)

__all__ = ["ArchivedCard", "ArchivedList", "Cursor", "Page"]


@dataclass(frozen=True)
class Page[T: (ArchivedCard, ArchivedList)]:
    items: list[T]
    next: Cursor | None
    total: int


def _page[T: (ArchivedCard, ArchivedList)](rows: list[T], limit: int, total: int) -> Page[T]:
    """`rows` holds one row past the page when there is a next page."""
    shown = rows[:limit]
    last = shown[-1] if len(rows) > limit else None
    return Page(shown, None if last is None else (last.archived_at, last.id), total)


def cards(at: Where, *, before: Cursor | None, limit: int) -> Page[ArchivedCard]:
    def run(conn: sqlite3.Connection) -> Page[ArchivedCard]:
        require_readable_board(conn, at)
        rows = repo.archived_cards(conn, at.board_id, before, limit + 1)
        return _page(rows, limit, repo.count_archived_cards(conn, at.board_id))

    return at.company.tenant.db.read(run)


def lists(at: Where, *, before: Cursor | None, limit: int) -> Page[ArchivedList]:
    def run(conn: sqlite3.Connection) -> Page[ArchivedList]:
        require_readable_board(conn, at)
        rows = repo.archived_lists(conn, at.board_id, before, limit + 1)
        return _page(rows, limit, repo.count_archived_lists(conn, at.board_id))

    return at.company.tenant.db.read(run)


def delete_card(at: Where, card_id: int) -> None:
    """The event names the card by id only: its title goes with it."""

    def run(conn: sqlite3.Connection) -> None:
        found = require_any_card_to_change(conn, at, card_id)
        if found.archived_at is None:
            raise Conflict("card: not archived; archive it first", code="CARD_NOT_ARCHIVED")
        repo.delete_card(conn, card_id)
        events.add(
            conn,
            "card.deleted",
            at.actor_id,
            board_id=at.board_id,
            card_id=card_id,
            list_id=found.list_id,
        )

    at.company.tenant.db.write(run)
