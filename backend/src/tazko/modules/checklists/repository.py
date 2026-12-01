"""SQL for checklists and their items, in the company's own file. Every
lookup by id is scoped to one board through the card's list; ranks are
written by tazko.db.rank."""

from __future__ import annotations

import sqlite3
from dataclasses import dataclass

# Fixed caps instead of paging: the card dialog reads a card's checklists whole.
CHECKLISTS_CAP = 20
ITEMS_CAP = 200

_ON_BOARD = "JOIN cards c ON c.id = k.card_id JOIN lists l ON l.id = c.list_id"
_CHECKLIST = "k.id, k.card_id, k.title, k.rank, k.created_at"
_ITEM = "i.id, i.checklist_id, k.card_id, i.text, i.rank, i.done_at, i.created_at"


@dataclass(frozen=True)
class Checklist:
    id: int
    card_id: int
    title: str
    rank: str
    created_at: str


@dataclass(frozen=True)
class Item:
    id: int
    checklist_id: int
    card_id: int
    text: str
    rank: str
    done_at: str | None
    created_at: str


def _checklist(row: sqlite3.Row) -> Checklist:
    return Checklist(
        id=row["id"],
        card_id=row["card_id"],
        title=row["title"],
        rank=row["rank"],
        created_at=row["created_at"],
    )


def _item(row: sqlite3.Row) -> Item:
    return Item(
        id=row["id"],
        checklist_id=row["checklist_id"],
        card_id=row["card_id"],
        text=row["text"],
        rank=row["rank"],
        done_at=row["done_at"],
        created_at=row["created_at"],
    )


def checklist_of(conn: sqlite3.Connection, board_id: int, checklist_id: int) -> Checklist | None:
    """The checklist, only if its card is on this board."""
    row = conn.execute(
        f"SELECT {_CHECKLIST} FROM checklists k {_ON_BOARD}"  # noqa: S608 (constant fragments; values are bound)
        " WHERE k.id = ? AND l.board_id = ?",
        (checklist_id, board_id),
    ).fetchone()
    return _checklist(row) if row else None


def item_of(conn: sqlite3.Connection, board_id: int, item_id: int) -> Item | None:
    """The item, only if its card is on this board."""
    row = conn.execute(
        f"SELECT {_ITEM} FROM checklist_items i JOIN checklists k ON k.id = i.checklist_id"  # noqa: S608 (constant fragments; values are bound)
        f" {_ON_BOARD} WHERE i.id = ? AND l.board_id = ?",
        (item_id, board_id),
    ).fetchone()
    return _item(row) if row else None


def checklists_of(conn: sqlite3.Connection, card_id: int) -> list[Checklist]:
    rows = conn.execute(
        f"SELECT {_CHECKLIST} FROM checklists k WHERE k.card_id = ? ORDER BY k.rank LIMIT ?",  # noqa: S608 (a constant column list; values are bound)
        (card_id, CHECKLISTS_CAP),
    )
    return [_checklist(row) for row in rows]


def items_of_card(conn: sqlite3.Connection, card_id: int) -> list[Item]:
    """Every item on the card, by checklist and rank, in one query."""
    rows = conn.execute(
        f"SELECT {_ITEM} FROM checklist_items i JOIN checklists k ON k.id = i.checklist_id"  # noqa: S608 (a constant column list; values are bound)
        " WHERE k.card_id = ? ORDER BY i.checklist_id, i.rank LIMIT ?",
        (card_id, CHECKLISTS_CAP * ITEMS_CAP),
    )
    return [_item(row) for row in rows]


def items_of_checklist(conn: sqlite3.Connection, checklist_id: int) -> list[Item]:
    rows = conn.execute(
        f"SELECT {_ITEM} FROM checklist_items i JOIN checklists k ON k.id = i.checklist_id"  # noqa: S608 (a constant column list; values are bound)
        " WHERE i.checklist_id = ? ORDER BY i.rank LIMIT ?",
        (checklist_id, ITEMS_CAP),
    )
    return [_item(row) for row in rows]


def count_checklists(conn: sqlite3.Connection, card_id: int) -> int:
    row = conn.execute("SELECT count(*) FROM checklists WHERE card_id = ?", (card_id,)).fetchone()
    return int(row[0])


def count_items(conn: sqlite3.Connection, checklist_id: int) -> int:
    row = conn.execute(
        "SELECT count(*) FROM checklist_items WHERE checklist_id = ?", (checklist_id,)
    ).fetchone()
    return int(row[0])


def insert_checklist(
    conn: sqlite3.Connection, *, card_id: int, title: str, rank: str, now: str
) -> int:
    checklist_id: int = conn.execute(
        "INSERT INTO checklists (card_id, title, rank, created_at) VALUES (?, ?, ?, ?)"
        " RETURNING id",
        (card_id, title, rank, now),
    ).fetchone()[0]
    return checklist_id


def insert_item(
    conn: sqlite3.Connection, *, checklist_id: int, text: str, rank: str, now: str
) -> int:
    item_id: int = conn.execute(
        "INSERT INTO checklist_items (checklist_id, text, rank, created_at) VALUES (?, ?, ?, ?)"
        " RETURNING id",
        (checklist_id, text, rank, now),
    ).fetchone()[0]
    return item_id


def rename_checklist(conn: sqlite3.Connection, checklist_id: int, title: str) -> None:
    conn.execute("UPDATE checklists SET title = ? WHERE id = ?", (title, checklist_id))


def set_item(conn: sqlite3.Connection, item_id: int, *, text: str, done_at: str | None) -> None:
    conn.execute(
        "UPDATE checklist_items SET text = ?, done_at = ? WHERE id = ?", (text, done_at, item_id)
    )


def delete_checklist(conn: sqlite3.Connection, checklist_id: int) -> None:
    """Its items go with it (foreign key)."""
    conn.execute("DELETE FROM checklists WHERE id = ?", (checklist_id,))


def delete_item(conn: sqlite3.Connection, item_id: int) -> None:
    conn.execute("DELETE FROM checklist_items WHERE id = ?", (item_id,))
