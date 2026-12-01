"""SQL for comments, in the company's own file. A lookup by id is scoped to
one board through the card's list; the author's name comes from the
company's copy of the person."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

_COLUMNS = "m.id, m.card_id, m.author_id, p.name AS author_name, m.body, m.created_at, m.edited_at"
_FROM = "FROM comments m LEFT JOIN people p ON p.id = m.author_id"


@dataclass(frozen=True)
class Comment:
    id: int
    card_id: int
    author_id: int | None
    author_name: str | None
    body: str
    created_at: str
    edited_at: str | None


def _comment(row: sqlite3.Row) -> Comment:
    return Comment(
        id=row["id"],
        card_id=row["card_id"],
        author_id=row["author_id"],
        author_name=row["author_name"],
        body=row["body"],
        created_at=row["created_at"],
        edited_at=row["edited_at"],
    )


def comment_of(conn: sqlite3.Connection, board_id: int, comment_id: int) -> Comment | None:
    """The comment, only if its card is on this board."""
    row = conn.execute(
        f"SELECT {_COLUMNS} {_FROM}"
        " JOIN cards c ON c.id = m.card_id JOIN lists l ON l.id = c.list_id"
        " WHERE m.id = ? AND l.board_id = ?",
        (comment_id, board_id),
    ).fetchone()
    return _comment(row) if row else None


def page(
    conn: sqlite3.Connection, card_id: int, *, before: int | None, limit: int
) -> list[Comment]:
    """The card's comments newest first (by id), older than `before` when given."""
    rows = conn.execute(
        f"SELECT {_COLUMNS} {_FROM}"
        " WHERE m.card_id = ? AND (? IS NULL OR m.id < ?) ORDER BY m.id DESC LIMIT ?",
        (card_id, before, before, limit),
    )
    return [_comment(row) for row in rows]


def insert(conn: sqlite3.Connection, *, card_id: int, author_id: int, body: str, now: str) -> int:
    comment_id: int = conn.execute(
        "INSERT INTO comments (card_id, author_id, body, created_at) VALUES (?, ?, ?, ?)"
        " RETURNING id",
        (card_id, author_id, body, now),
    ).fetchone()[0]
    return comment_id


def edit(conn: sqlite3.Connection, comment_id: int, body: str, now: str) -> None:
    conn.execute(
        "UPDATE comments SET body = ?, edited_at = ? WHERE id = ?", (body, now, comment_id)
    )


def delete(conn: sqlite3.Connection, comment_id: int) -> None:
    conn.execute("DELETE FROM comments WHERE id = ?", (comment_id,))
