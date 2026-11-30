"""A board's labels. Reading needs only the board; making, changing and
deleting them needs `edit_cards` and an open board, like the cards they go on.
A board someone may not see answers 404 to all of it."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

from tazko.core.clock import now_iso
from tazko.core.errors import Conflict, NotFound
from tazko.db import events
from tazko.modules.boards import service as boards
from tazko.modules.labels import repository as repo
from tazko.modules.labels.repository import Label
from tazko.modules.orgs.service import Company

__all__ = ["Label", "On", "require_label"]


@dataclass(frozen=True)
class On:
    """The company, the person and the board a call is about."""

    company: Company
    actor_id: int
    project_id: int
    board_id: int


def _edit(conn: sqlite3.Connection, on: On) -> None:
    boards.require_open_board(
        conn, on.company, on.actor_id, on.project_id, on.board_id, "edit_cards"
    )


def require_label(conn: sqlite3.Connection, board_id: int, label_id: int) -> Label:
    """Inside the caller's transaction: the label of this board, or 404."""
    found = repo.label_of(conn, board_id, label_id)
    if found is None:
        raise NotFound()
    return found


def board_labels(on: On) -> list[Label]:
    def run(conn: sqlite3.Connection) -> list[Label]:
        boards.require_board(
            conn, on.company, on.actor_id, on.project_id, on.board_id, "open_boards"
        )
        return repo.labels_of(conn, on.board_id)

    return on.company.tenant.db.read(run)


def create(on: On, *, name: str, color: str) -> Label:
    def run(conn: sqlite3.Connection) -> Label:
        _edit(conn, on)
        if repo.count(conn, on.board_id) >= repo.LABELS_CAP:
            raise Conflict(
                f"board: holds {repo.LABELS_CAP} labels; delete some first",
                code="TOO_MANY_LABELS",
            )
        label_id = repo.insert(conn, board_id=on.board_id, name=name, color=color, now=now_iso())
        events.add(
            conn,
            "label.created",
            on.actor_id,
            board_id=on.board_id,
            label_id=label_id,
            name=name,
            color=color,
        )
        return require_label(conn, on.board_id, label_id)

    return on.company.tenant.db.write(run)


def update(on: On, label_id: int, *, name: str | None, color: str | None) -> Label:
    """Only what differs is written, with one event naming it."""

    def run(conn: sqlite3.Connection) -> Label:
        _edit(conn, on)
        found = require_label(conn, on.board_id, label_id)
        new_name = found.name if name is None else name
        new_color = found.color if color is None else color
        fields = []
        if new_name != found.name:
            fields.append("name")
        if new_color != found.color:
            fields.append("color")
        if fields:
            repo.update(conn, label_id, name=new_name, color=new_color)
            events.add(
                conn,
                "label.updated",
                on.actor_id,
                board_id=on.board_id,
                label_id=label_id,
                fields=fields,
            )
        return require_label(conn, on.board_id, label_id)

    return on.company.tenant.db.write(run)


def delete(on: On, label_id: int) -> None:
    """Takes the label off every card that wears it. The event keeps the name
    and colour, since the label is gone afterwards."""

    def run(conn: sqlite3.Connection) -> None:
        _edit(conn, on)
        found = require_label(conn, on.board_id, label_id)
        repo.delete(conn, label_id)
        events.add(
            conn,
            "label.deleted",
            on.actor_id,
            board_id=on.board_id,
            label_id=label_id,
            name=found.name,
            color=found.color,
        )

    on.company.tenant.db.write(run)
