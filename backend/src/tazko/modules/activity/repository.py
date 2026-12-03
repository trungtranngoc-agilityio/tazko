"""SQL for activity, in the company's own file. Events keep ids; the names
they point to are read for one page at a time, scoped to the board."""

from __future__ import annotations

import json
import sqlite3
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any

# Personal choices, not changes to the board.
_PRIVATE = ("board.starred", "board.unstarred")


@dataclass(frozen=True)
class Event:
    id: int
    kind: str
    actor_id: int | None
    payload: dict[str, Any]
    created_at: str


def page(
    conn: sqlite3.Connection,
    board_id: int,
    *,
    card_id: int | None,
    before: int | None,
    limit: int,
) -> list[Event]:
    """Newest first; only the card's events when `card_id` is given."""
    rows = conn.execute(
        "SELECT id, type, actor_id, payload, created_at FROM events"
        " WHERE board_id = ? AND type NOT IN (?, ?)"
        " AND (? IS NULL OR id < ?)"
        " AND (? IS NULL OR json_extract(payload, '$.card_id') = ?)"
        " ORDER BY id DESC LIMIT ?",
        (board_id, *_PRIVATE, before, before, card_id, card_id, limit),
    ).fetchall()
    return [
        Event(r["id"], r["type"], r["actor_id"], json.loads(r["payload"]), r["created_at"])
        for r in rows
    ]


def _marks(ids: set[int]) -> str:
    return ", ".join("?" * len(ids))


def _by_id(rows: Iterable[sqlite3.Row]) -> dict[int, sqlite3.Row]:
    return {r["id"]: r for r in rows}


def people(conn: sqlite3.Connection, ids: set[int]) -> dict[int, sqlite3.Row]:
    if not ids:
        return {}
    sql = f"SELECT id, name FROM people WHERE id IN ({_marks(ids)})"  # noqa: S608 (only placeholders are built)
    return _by_id(conn.execute(sql, tuple(ids)))


def cards(conn: sqlite3.Connection, board_id: int, ids: set[int]) -> dict[int, sqlite3.Row]:
    if not ids:
        return {}
    sql = (
        "SELECT c.id, c.title FROM cards c JOIN lists l ON l.id = c.list_id"  # noqa: S608 (only placeholders are built)
        f" WHERE l.board_id = ? AND c.id IN ({_marks(ids)})"
    )
    return _by_id(conn.execute(sql, (board_id, *ids)))


def lists(conn: sqlite3.Connection, board_id: int, ids: set[int]) -> dict[int, sqlite3.Row]:
    if not ids:
        return {}
    sql = f"SELECT id, name FROM lists WHERE board_id = ? AND id IN ({_marks(ids)})"  # noqa: S608 (only placeholders are built)
    return _by_id(conn.execute(sql, (board_id, *ids)))


def labels(conn: sqlite3.Connection, board_id: int, ids: set[int]) -> dict[int, sqlite3.Row]:
    if not ids:
        return {}
    sql = f"SELECT id, name, color FROM labels WHERE board_id = ? AND id IN ({_marks(ids)})"  # noqa: S608 (only placeholders are built)
    return _by_id(conn.execute(sql, (board_id, *ids)))


def deleted_labels(
    conn: sqlite3.Connection, board_id: int, ids: set[int]
) -> dict[int, sqlite3.Row]:
    """The name and colour each deleted label had, kept by its `label.deleted` event."""
    if not ids:
        return {}
    sql = (
        "SELECT json_extract(payload, '$.label_id') AS id,"  # noqa: S608 (only placeholders are built)
        " json_extract(payload, '$.name') AS name, json_extract(payload, '$.color') AS color"
        " FROM events WHERE board_id = ? AND type = 'label.deleted'"
        f" AND json_extract(payload, '$.label_id') IN ({_marks(ids)})"
    )
    return _by_id(conn.execute(sql, (board_id, *ids)))
