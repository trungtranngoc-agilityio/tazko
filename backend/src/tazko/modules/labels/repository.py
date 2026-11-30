"""SQL for a board's labels, in the company's own file. Every lookup is
scoped to one board; deleting a label takes it off every card (foreign key)."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

# A fixed cap instead of paging: the card dialog reads the label list whole.
LABELS_CAP = 100
_COLUMNS = "id, board_id, name, color, created_at"


@dataclass(frozen=True)
class Label:
    id: int
    board_id: int
    name: str
    color: str
    created_at: str


def _label(row: sqlite3.Row) -> Label:
    return Label(
        id=row["id"],
        board_id=row["board_id"],
        name=row["name"],
        color=row["color"],
        created_at=row["created_at"],
    )


def labels_of(conn: sqlite3.Connection, board_id: int) -> list[Label]:
    rows = conn.execute(
        f"SELECT {_COLUMNS} FROM labels WHERE board_id = ? ORDER BY id LIMIT ?",  # noqa: S608 (_COLUMNS is a constant; values are bound)
        (board_id, LABELS_CAP),
    )
    return [_label(row) for row in rows]


def label_of(conn: sqlite3.Connection, board_id: int, label_id: int) -> Label | None:
    """The label, only if it is on this board."""
    row = conn.execute(
        f"SELECT {_COLUMNS} FROM labels WHERE id = ? AND board_id = ?",  # noqa: S608 (_COLUMNS is a constant; values are bound)
        (label_id, board_id),
    ).fetchone()
    return _label(row) if row else None


def count(conn: sqlite3.Connection, board_id: int) -> int:
    row = conn.execute("SELECT count(*) FROM labels WHERE board_id = ?", (board_id,)).fetchone()
    return int(row[0])


def insert(conn: sqlite3.Connection, *, board_id: int, name: str, color: str, now: str) -> int:
    label_id: int = conn.execute(
        "INSERT INTO labels (board_id, name, color, created_at) VALUES (?, ?, ?, ?) RETURNING id",
        (board_id, name, color, now),
    ).fetchone()[0]
    return label_id


def update(conn: sqlite3.Connection, label_id: int, *, name: str, color: str) -> None:
    conn.execute("UPDATE labels SET name = ?, color = ? WHERE id = ?", (name, color, label_id))


def delete(conn: sqlite3.Connection, label_id: int) -> None:
    conn.execute("DELETE FROM labels WHERE id = ?", (label_id,))
